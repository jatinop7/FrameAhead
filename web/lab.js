/* Navigation, temperature inputs and measurements shared by live runs and replays. */
(function (root) {
  'use strict';
  const districts = ['Azure City', 'Sol Canyon', 'Violet Ridge'];
  const labels = {ml:'FrameAhead', heading:'Heading', demand:'On demand'};
  const route = [2, 0, 1, 2, 1, 0];
  const laneOf = x => x < -0.5 ? 0 : x > 0.5 ? 2 : 1;
  const clamp = x => Math.max(0, Math.min(1, x));
  const round = x => Math.round(x * 100) / 100;

  // Both the model and the heuristic see an identical sample at T minus 1 s.
  // The route belongs to the replay driver. It is never a model feature.
  function driver(gate, remaining) {
    const start = gate ? route[gate - 1] - 1 : 0;
    const end = route[gate] - 1;
    const duration = 0.63;
    // Three early changes, two in progress, and a turn after the decision.
    const starts = [1.78, 1.24, 1.54, 0.72, 1.68, 1.18];
    const t = clamp((starts[gate] - remaining) / duration);
    return {
      x: start + (end - start) * (3 - 2 * t) * t * t,
      v: (end - start) * 6 * t * (1 - t) / duration
    };
  }
  function choose(mode, engine, x, v, seconds) {
    if (mode === 'demand') return null;
    if (mode === 'heading') return laneOf(x + 0.12 * v);
    const p = engine.predict(x, v, seconds);
    return p.indexOf(Math.max(...p));
  }

  function canStream(control, background, remaining, frameMs) {
    if (remaining <= 0) return false;
    if (control.allowPrefetch) return true;
    // Slow rendering need not starve a separate worker forever. Hold off
    // until the last half second and never override a heat warning.
    return background && (control.thermal === 'Nominal' || control.thermal === 'Unavailable') &&
      remaining <= 0.5 && frameMs > 0 && frameMs < 80;
  }

  class Device {
    constructor(bridge) {
      this.bridge = bridge;
      this.status = this.forecast = -1;
      this.nextStatus = this.nextForecast = 0;
    }
    sample(now) {
      if (this.bridge && now >= this.nextStatus) {
        this.nextStatus = now + 1000;
        try { this.status = this.bridge.thermalStatus(); } catch (_) { this.status = -1; }
      }
      // The OS forecasts 30 seconds ahead. Some devices don't expose headroom.
      if (this.bridge && now >= this.nextForecast) {
        this.nextForecast = now + 12000;
        try { this.forecast = this.bridge.thermalForecast(); } catch (_) { this.forecast = -1; }
      }
      // A forecast can raise caution, never suppress a stronger platform signal.
      return this.forecast >= 0.85 ? Math.max(2, this.status) : this.status;
    }
  }

  function summarize(ms) {
    if (!ms.length) return {frames:0, p95Ms:null, fps:null, longFrames:0};
    const sorted = ms.slice().sort((a,b) => a - b);
    return {frames:ms.length, p95Ms:round(sorted[Math.ceil(sorted.length * 0.95) - 1]),
      fps:round(1000 * ms.length / ms.reduce((a,b) => a+b, 0)),
      longFrames:ms.filter(t => t > 1000/60*1.25).length};
  }

  function report(run) {
    const predictions = run.gates.filter(g => g.prediction !== null);
    return {
      policy:run.mode, startDistrict:run.start, launchGuess:run.guess,
      launchWasReady:run.launchReady, startToFirstDrawMs:round(run.startMs),
      score:run.score, ...summarize(run.frames),
      gateWaitMs:round(run.gates.reduce((sum,g) => sum + g.waitMs,0)),
      readyGates:run.gates.filter(g => g.ready).length,
      correctPredictions:predictions.filter(g => g.prediction === g.lane).length,
      predictions:predictions.length, loads:run.cache.loads,
      unusedPrefetches:run.cache.unused(), peakAtlasMiB:run.cache.peak * 2,
      qualityFrames:run.qualityFrames.slice(), maxThermalStatus:run.maxHeat,
      maxForecast:run.maxForecast, gates:run.gates
    };
  }
  const api = {districts, labels, route, laneOf, driver, choose, canStream, Device, summarize, round, report};
  if (root) root.GateLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? null : window);
