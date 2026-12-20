/* FrameAhead: local predictions only. The host owns rendering, IO and persistence. */
(function (root) {
  'use strict';
  const lanes = [0, 1, 2];
  const features = 7;
  const budget = 1000 / 60;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const finite = x => Number.isFinite(x) ? x : 0;
  const validLane = i => Number.isInteger(i) && i >= 0 && i <= 2;

  function vector(data, length, lo, hi) {
    return Array.from({length}, (_, i) =>
      Array.isArray(data) && data.length === length ? clamp(finite(data[i]), lo, hi) : 0);
  }

  function dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  // The prior projects velocity briefly, then increases uncertainty with distance.
  // Each lane learns a correction to its prior logit under the same input.
  function estimate(weights, x, v, remaining) {
    x = clamp(finite(x), -1, 1);
    v = clamp(finite(v), -5, 5);
    const t = clamp(finite(remaining), 0, 30);
    const horizon = t / (t + 0.55);
    const projected = clamp(x + v * Math.min(t, 0.38), -1, 1);
    const sigma = 0.38 + 0.54 * horizon;
    const f = [1, x, Math.abs(x), v / 5, projected, horizon, horizon * x];
    const logits = lanes.map(i =>
      -0.5 * ((i - 1 - projected) / sigma) ** 2 + dot(weights[i], f));
    const top = Math.max(...logits);
    const p = logits.map(score => Math.exp(score - top));
    const total = p[0] + p[1] + p[2];
    return {f, p: p.map(s => s / total)};
  }

  class Engine {
    constructor(saved) {
      const s = saved && saved.version === 1 ? saved : {};
      this.weights = lanes.map(i => vector(s.weights && s.weights[i], features, -6, 6));
      this.samples = clamp(Math.floor(finite(s.samples)), 0, Number.MAX_SAFE_INTEGER);
      this.launches = vector(s.launches, 3, 0, 100);
      this.resetRuntime();
    }

    snapshot() {
      return {version: 1, samples: this.samples,
        weights: this.weights.map(w => w.slice()), launches: this.launches.slice()};
    }

    predict(x, v, remaining) {
      return estimate(this.weights, x, v, remaining).p;
    }

    observe(x, v, remaining, lane) {
      if (!validLane(lane) || ![x, v, remaining].every(Number.isFinite)) return;
      const {f, p} = estimate(this.weights, x, v, remaining);
      // Normalised cross-entropy gradient. Gentle decay lets preferences change.
      const rate = 0.55 / (1 + 0.35 * dot(f, f));
      for (const i of lanes) {
        const w = this.weights[i];
        const correction = rate * (Number(i === lane) - p[i]);
        for (let j = 0; j < features; j++) {
          w[j] = clamp(0.998 * w[j] + correction * f[j], -6, 6);
        }
      }
      this.samples = Math.min(Number.MAX_SAFE_INTEGER, this.samples + 1);
    }

    launchOrder() {
      // Stable ties default to centre, then left, then right.
      return [1, 0, 2].sort((a, b) => this.launches[b] - this.launches[a]);
    }

    recordLaunch(lane) {
      if (!validLane(lane)) return;
      for (const i of lanes) this.launches[i] = this.launches[i] * 0.95 + Number(i === lane);
    }

    resetRuntime() {
      this.fast = this.slow = this.misses = 0;
      this.warnMs = this.hotMs = this.safeMs = 0;
      this.quality = 2;
      this.prefetch = true;
      this.risk = 1 / (1 + Math.exp(3.6));
      this.previous = null;
      this.frameWeights = [0, 0, 0, 0, 0];
    }

    frame(dtMs, thermalStatus) {
      const status = Number.isInteger(thermalStatus) && thermalStatus >= 0 &&
        thermalStatus <= 6 ? thermalStatus : -1;
      const thermal = status < 0 ? 'Unavailable' : status === 0 ? 'Nominal' :
        status <= 2 ? 'Rising' : status === 3 ? 'Severe' : 'Critical';
      const valid = Number.isFinite(dtMs) && dtMs > 0 && dtMs <= 250;
      // Cap control timers so a single hitch cannot force a sustained-state change.
      const elapsed = valid ? Math.min(dtMs, 50) : 0;
      const miss = valid && dtMs > budget * 1.25;
      if (valid) {
        // First score the PREVIOUS prediction against this observed interval.
        if (this.previous) {
          const error = Number(miss) - this.risk;
          for (let i = 0; i < this.frameWeights.length; i++) {
            this.frameWeights[i] = clamp(0.999 * this.frameWeights[i] +
              0.035 * error * this.previous[i], -1.5, 1.5);
          }
        }
        const load = clamp(dtMs / budget - 1, -0.5, 1.5);
        this.fast += 0.14 * (load - this.fast);
        this.slow += 0.025 * (load - this.slow);
        this.misses += 0.10 * (Number(miss) - this.misses);
        const trend = this.fast - this.slow;
        const heat = Math.max(0, Math.min(3, status)) / 3;
        const f = [1, this.fast, this.misses, trend, heat];
        const base = -3.6 + 4 * this.fast + 5 * this.misses + 4 * trend + 1.5 * heat;
        this.risk = 1 / (1 + Math.exp(-(base + dot(this.frameWeights, f))));
        this.previous = f;
      } else {
        // Pauses break the label chain. Still honour current OS thermal signals.
        this.previous = null;
      }

      this.hotMs = status >= 1 ? this.hotMs + elapsed : 0;
      this.warnMs = this.risk >= 0.40 ? this.warnMs + elapsed : 0;
      const safe = status <= 0 && this.risk < 0.18 && !miss;
      this.safeMs = safe ? this.safeMs + elapsed : 0;
      if (status >= 3 || (this.warnMs >= 340 && this.risk >= 0.70)) {
        this.quality = 0;
      } else if (status >= 2 || this.hotMs >= 800 || this.warnMs >= 120) {
        this.quality = Math.min(this.quality, 1);
      } else if (this.safeMs >= 1500 && this.quality < 2) {
        this.quality++;
        this.safeMs = 0;
      }
      if (status >= 2 || this.hotMs >= 800 || this.risk >= 0.38 ||
          (valid && dtMs >= budget * 2)) {
        this.prefetch = false;
      } else if (this.safeMs >= 350) {
        this.prefetch = true;
      }
      return {quality: this.quality, allowPrefetch: this.prefetch,
        risk: this.risk, thermal};
    }
  }

  const api = {Engine};
  if (root) root.FrameAhead = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? null : window);
