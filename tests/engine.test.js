'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const {Engine} = require('../web/engine.js');

const best = p => p.indexOf(Math.max(...p));
const smooth = 1000 / 60;
function run(e, count, dt = smooth, status = -1) {
  let output;
  for (let i = 0; i < count; i++) output = e.frame(dt, status);
  return output;
}

test('the same script runs in an ordinary browser global without CommonJS', () => {
  const context = {window: {}};
  vm.runInNewContext(readFileSync(require.resolve('../web/engine.js'), 'utf8'), context);
  const e = new context.window.FrameAhead.Engine(null);
  assert.deepEqual(Array.from(e.predict(0, 0, 1)), new Engine().predict(0, 0, 1));
});

test('cold model uses motion, shortens projection at arrival and stays normalised', () => {
  const e = new Engine(null);
  assert.equal(best(e.predict(0, -3, 0.5)), 0);
  assert.equal(best(e.predict(0, 3, 0.5)), 2);
  assert.equal(best(e.predict(0, 3, 0)), 1);
  assert.ok(e.predict(1, 0, 0)[2] > e.predict(1, 0, 2)[2]);
  for (const x of [-1, 0, 1, 50, NaN]) {
    for (const t of [0, 0.1, 1, 10, Infinity]) {
      const p = e.predict(x, x * 5, t);
      assert.equal(p.length, 3);
      assert.ok(p.every(v => v >= 0 && v <= 1));
      assert.ok(Math.abs(1 - p.reduce((a, b) => a + b)) < 1e-12);
    }
  }
  assert.equal(e.snapshot().samples, 0);
});

test('learns opposing patterns from context, beyond a constant favourite lane', () => {
  const e = new Engine();
  for (let i = 0; i < 60; i++) {
    e.observe(-0.42, 0, 1.2, 2);
    e.observe(0.42, 0, 1.2, 0);
  }
  assert.equal(best(e.predict(-0.4, 0, 1.1)), 2);
  assert.equal(best(e.predict(0.4, 0, 1.1)), 0);
  for (let i = 0; i < 40; i++) e.observe(0.42, 0, 1.2, 1);
  assert.equal(best(e.predict(0.42, 0, 1.2)), 1);
  assert.equal(e.snapshot().samples, 160);
});

test('launch preference is independent of lane samples and adapts over time', () => {
  const e = new Engine();
  e.observe(0, 0, 1, 2);
  assert.deepEqual(e.launchOrder(), [1, 0, 2]);
  for (let i = 0; i < 5; i++) e.recordLaunch(2);
  assert.deepEqual(e.launchOrder(), [2, 1, 0]);
  for (let i = 0; i < 5; i++) e.recordLaunch(0);
  assert.deepEqual(e.launchOrder(), [0, 2, 1]);
});

test('JSON round trip is detached and excludes runtime pressure', () => {
  const e = new Engine();
  e.observe(0.2, 1, 0.5, 1);
  e.recordLaunch(0);
  const state = e.snapshot();
  run(e, 100, 35, 4);
  assert.deepEqual(e.snapshot(), state);
  const copy = new Engine(JSON.parse(JSON.stringify(state)));
  state.weights[0][0] = 99;
  state.launches[0] = 0;
  assert.deepEqual(e.snapshot(), copy.snapshot());
  assert.deepEqual(e.predict(0.2, 1, 0.5), copy.predict(0.2, 1, 0.5));
  assert.equal(copy.frame(smooth, -1).quality, 2);
  e.resetRuntime();
  copy.resetRuntime();
  assert.deepEqual(e.frame(smooth, 0), copy.frame(smooth, 0));
  assert.deepEqual(e.snapshot(), copy.snapshot());
});

test('malformed persisted arrays, invalid lanes and invalid samples cannot poison the model', () => {
  const e = new Engine({version: 1, weights: [null, [42], 'x'], launches: [NaN, -1, null]});
  e.observe(0, 1, Infinity, 1);
  e.observe(0, 1, 1, -1);
  e.recordLaunch(0.2);
  assert.deepEqual(e.snapshot(), new Engine().snapshot());
  assert.deepEqual(new Engine({version: 2, samples: 45}).snapshot(), e.snapshot());
});

test('one hitch pauses prefetch without degrading visual quality', () => {
  const e = new Engine();
  const smoothState = run(e, 200);
  const hitch = e.frame(90, -1);
  assert.equal(hitch.thermal, 'Unavailable');
  assert.ok(hitch.risk > smoothState.risk);
  assert.equal(hitch.allowPrefetch, false);
  assert.equal(hitch.quality, 2);
  assert.equal(run(e, 35).allowPrefetch, true);
});

test('frame risk rises before degradation and recovers only after stable intervals', () => {
  const e = new Engine();
  const calm = run(e, 200);
  const warning = run(e, 7, 22);
  assert.ok(warning.risk > calm.risk + 0.2);
  assert.equal(warning.quality, 2);
  assert.equal(warning.allowPrefetch, false);
  assert.equal(run(e, 8, 22).quality, 1);
  const slow = run(e, 40, 22);
  assert.ok(slow.risk > 0.7 && slow.risk <= 1);
  assert.equal(slow.quality, 0);
  assert.equal(slow.thermal, 'Unavailable');
  assert.equal(run(e, 40).quality, 0);
  assert.equal(run(e, 90).quality, 1);
  assert.equal(run(e, 90).quality, 2);
});

test('real thermal pressure overrides smooth timing and unsupported signals stay unknown', () => {
  const e = new Engine();
  assert.equal(e.frame(smooth, 0).thermal, 'Nominal');
  assert.equal(run(e, 10, smooth, 1).quality, 2);
  const sustained = run(e, 45, smooth, 1);
  assert.equal(sustained.thermal, 'Rising');
  assert.equal(sustained.quality, 1);
  assert.equal(sustained.allowPrefetch, false);
  assert.equal(new Engine().frame(smooth, 2).quality, 1);
  for (let status = 3; status <= 6; status++) {
    const hot = e.frame(smooth, status);
    assert.equal(hot.quality, 0);
    assert.equal(hot.allowPrefetch, false);
    assert.equal(hot.thermal, status === 3 ? 'Severe' : 'Critical');
  }
  assert.equal(e.frame(smooth, 0).quality, 0);
  for (const status of [-1, undefined, 10, 0.1, null]) {
    assert.equal(e.frame(smooth, status).thermal, 'Unavailable');
  }
});

test('suspension gaps neither train on pauses nor count as safe recovery time', () => {
  const e = new Engine();
  const baseline = e.frame(smooth, 0);
  for (const dt of [NaN, -1, 0, 5000]) assert.equal(e.frame(dt, -1).risk, baseline.risk);
  assert.equal(e.frame(5000, 3).quality, 0);
  assert.equal(e.frame(5000, 0).quality, 0);
});
