'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Engine} = require('../web/engine');
const {DistrictCache, bake} = require('../web/stream');
const {driver, route, laneOf, choose, canStream, Device, summarize} = require('../web/lab');

test('each reproducible district texture is unique and uses 2 MiB of pixels', () => {
  const first = bake(0);
  assert.equal(first.byteLength, 2 * 1024 * 1024);
  assert.deepEqual(first, bake(0));
  assert.notDeepEqual(first.slice(0,1024), bake(1).slice(0,1024));
  assert.notDeepEqual(first.slice(0,1024), bake(2).slice(0,1024));
});

test('a pending prefetch is shared by the player, and a hit is not wasted', async () => {
  const cache = new DistrictCache(async id => ({id}));
  await cache.enter(0);
  const pending = cache.request(2,true);
  assert.equal(cache.request(2,true), pending);
  assert.equal(cache.ready(2), false);
  const city = await cache.enter(2);
  assert.equal(city, await pending);
  assert.equal(cache.ready(2), true);
  assert.equal(cache.loads,2);
  assert.equal(cache.unused(),0);
});

test('wrong prediction never evicts active district, even on out-of-order completion', async () => {
  let finish;
  const cache = new DistrictCache(id =>
    id === 1 ? new Promise(resolve => { finish = resolve; }) : {id});
  await cache.enter(0);
  const wrong = cache.request(1,true);
  const next = await cache.enter(2);
  finish({id:1});
  await wrong;
  assert.equal(next.id, 2);
  assert.equal(cache.active,2);
  assert.equal(cache.ready(0),true);
  assert.equal(cache.ready(1),false);
  assert.equal(cache.unused(),1);
  assert.equal(cache.peak,2);
  assert.deepEqual([...cache.slots.keys()],[0,2]);
});

test('an unsuccessful prefetch is retryable at the gate', async () => {
  let attempt = 0;
  const cache = new DistrictCache(async id => {
    if (!attempt++) throw new Error('Interrupted');
    return {id};
  });
  await assert.rejects(cache.request(1,true), /Interrupted/);
  assert.equal(cache.ready(1),false);
  assert.deepEqual(await cache.enter(1),{id:1});
});

test('replay crosses every target, including a change after the sampling point', () => {
  const engine = new Engine();
  route.forEach((lane,i) => {
    const start = driver(i,2.4);
    assert.equal(laneOf(start.x), i ? route[i-1] : 1);
    assert.equal(laneOf(driver(i,0).x),lane);
    assert.equal(choose('demand',engine,start.x,start.v,1),null);
  });
  const late = driver(3,1);
  assert.notEqual(choose('ml',engine,late.x,late.v,1), route[3]);
  assert.equal(engine.samples,0);
});

test('thermal forecast is rate limited, can only raise caution and never masks severity', () => {
  let forecast = 0.90, status = 0, calls = 0;
  const device = new Device({
    thermalStatus:() => status,
    thermalForecast:() => { calls++; return forecast; }
  });
  assert.equal(device.sample(0),2);
  status = 4;
  assert.equal(device.sample(999),2);
  assert.equal(device.sample(1000),4);
  assert.equal(device.sample(11999),4);
  assert.equal(calls,1);
  status = 0;
  forecast = 0.3;
  assert.equal(device.sample(13000),0);
  assert.equal(calls,2);
  assert.equal(new Device().sample(0),-1);
  assert.equal(new Device({}).sample(0),-1);
});

test('delayed fallback only runs on a worker with no thermal warning', () => {
  const hold = {allowPrefetch:false, thermal:'Unavailable'};
  assert.equal(canStream(hold,true,0.75,42),false);
  assert.equal(canStream(hold,true,0.45,42),true);
  assert.equal(canStream(hold,false,0.45,42),false);
  assert.equal(canStream(hold,true,0.45,120),false);
  for (const thermal of ['Rising','Severe','Critical']) {
    assert.equal(canStream({...hold,thermal},true,0.4,42),false);
  }
});

test('frame metrics use full intervals, nearest-rank p95 and no dummy defaults', () => {
  assert.equal(summarize([]).fps,null);
  const frames = Array(19).fill(16).concat(256);
  assert.deepEqual(summarize(frames),{frames:20,p95Ms:16,fps:35.71,longFrames:1});
  assert.equal(frames[19],256);
});
