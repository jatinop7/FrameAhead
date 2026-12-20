/* Gate Rush. All inputs and measurements stay on this device. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('world'), panel = $('panel');
  const {Engine} = FrameAhead;
  const {Device, districts, labels, route, driver, laneOf, choose, report, round} = GateLab;
  const {textureLoader, DistrictCache} = DistrictStream;
  const strategies = [...document.querySelectorAll('[data-mode]')];
  const buttons = [...document.querySelectorAll('[data-lane]')];
  const device = new Device(window.FrameAheadDevice);
  const oldWebView = device.bridge && /Chrome\/[78]\d\./.test(navigator.userAgent);
  const savedKey = 'frameahead.model.v1';
  const getModel = () => {
    try { return new Engine(JSON.parse(localStorage.getItem(savedKey))); }
    catch (_) { return new Engine(); }
  };
  let model = getModel(), storage = true;
  const likelyStart = () => model.launches.some(n => n > 0) ? model.launchOrder()[0] : 0;
  let start = likelyStart();
  let strategy = 'ml', menuCache, loader, renderer, run, series, lastResults;
  let noticeTimer, lastMenuDraw = -Infinity, animation = 0, pausedAt = 0;
  const short = ['City', 'Canyon', 'Ridge'];
  const now = () => performance.now();
  const digits = n => String(n).padStart(2, '0');
  const warn = text => {
    $('notice').textContent = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => $('notice').textContent = '', 3000);
  };
  function persist() {
    try { localStorage.setItem(savedKey, JSON.stringify(model.snapshot())); }
    catch (_) { storage = false; }
  }
  function modal(content, handlers, escape) {
    $('dialogBody').innerHTML = content;
    for (const [id, fn] of Object.entries(handlers)) $(id).onclick = fn;
    panel.oncancel = e => { e.preventDefault(); if (escape) escape(); };
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  const close = () => panel.close();
  const backButton = '<button id="dismiss" class="close" aria-label="Close"><svg><use href="#close"/></svg></button>';
  function fail(e) {
    console.error(e);
    cancelAnimationFrame(animation);
    modal('<div class="kicker">FrameAhead</div><h2>Unable to start the track</h2>' +
      '<p>Use a recent browser with WebGL and hardware acceleration enabled. On Android, check that System WebView is up to date.</p>' +
      '<p id="errorText"></p><button id="retry" class="primary">Reload</button>',
      {retry:() => location.reload()});
    $('errorText').textContent = e.message;
  }
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const pixels = oldWebView ? 460800 : 1900000;
    const scale = Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(pixels / (w*h || 1)));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    lastMenuDraw = -Infinity;
  }
  function updateHome() {
    $('district').textContent = districts[start];
    $('experience').textContent = model.samples + ' learned gates';
    $('platform').textContent = !storage ? 'Session only' : oldWebView ? 'Android · Lite' : device.bridge ? 'Android' : 'Browser';
    $('previous').hidden = !lastResults;
    strategies.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === strategy));
    lastMenuDraw = -Infinity;
  }
  function prepare() {
    // LaunchIQ warms one atlas only, while the player is in the menu.
    // A change to the selector never leaks the player's actual choice to LaunchIQ.
    menuCache = new DistrictCache(loader.load);
    const cache = menuCache;
    const guess = cache.guess = likelyStart();
    if (strategy === 'ml' && device.sample(now()) < 2) {
      $('ready').textContent = 'Preparing ' + short[guess];
      cache.request(guess, true).then(() => {
        if (cache === menuCache) $('ready').textContent = 'Primed • ' + short[guess];
      }, e => console.warn('Optional warm-up failed', e));
    } else {
      $('ready').textContent = strategy === 'ml' ? 'Thermal hold' : 'Cold start';
    }
    updateHome();
  }
  function home() {
    run = series = null;
    pausedAt = 0;
    close();
    $('home').hidden = $('topTools').hidden = false;
    $('drive').hidden = $('runTools').hidden = true;
    document.body.dataset.screen = 'home';
    size();
    prepare();
  }
  function guide() {
    modal(backButton + '<div class="kicker">Engine guide</div><h2>Behind the run</h2>' +
      '<p><strong>Drive.</strong> Tap a district or use ← → or 1 / 2 / 3. The gold underline marks the scoring lane. Cross a gate in any lane to enter its district.</p>' +
      '<p><strong>LaunchIQ</strong> prepares one likely starting district in the menu. Your previous starts influence the next guess.</p>' +
      '<p><strong>HyperLoad</strong> learns from each gate. Heading uses a short steering projection. On demand waits until you cross.</p>' +
      '<p><strong>ZeroStutter</strong> estimates the risk of a slow frame and adjusts scene detail. All modes share the same controller.</p>' +
      '<p><strong>ThermalMind</strong> limits work when Android reports heat or forecasts pressure. The browser has no thermal reading.</p>' +
      '<small>Only model weights and counts are stored locally. Reset clears both. The benchmark never updates your saved model.</small>' +
      '<div class="row"><button class="primary" id="gotIt">Got it</button><button id="reset">Reset learning</button></div>',
      {dismiss:close, gotIt:close, reset:() => {
        modal('<h2>Reset learning?</h2><p>Clear saved lane preferences and launch history on this device.</p><div class="row"><button id="cancel">Cancel</button><button id="clear" class="primary">Reset</button></div>',
          {cancel:guide, clear:() => { model = new Engine(); persist(); home(); warn('Learning reset'); }}, guide);
      }}, close);
  }
  function benchmark() {
    modal(backButton + '<div class="kicker">Automated benchmark</div><h2>Three runs, one route</h2>' +
      '<p>Watch the same six gates with on-demand loading, a heading heuristic and FrameAhead. The driver makes a late turn at gate four.</p>' +
      '<p>Every pass starts with an empty texture cache and the same two-slot limit. LaunchIQ menu warming is excluded. The engine adapts detail in every mode.</p>' +
      '<small>About 45 seconds. Keep the app visible. The first policy rotates on each test in this session.</small>' +
      '<div class="row"><button id="begin" class="primary">Run benchmark</button><button id="cancel">Cancel</button></div>',
      {dismiss:close, cancel:close, begin:() => {
        const order = ['demand','heading','ml'];
        const offset = batch++ % 3;
        series = {order:order.slice(offset).concat(order.slice(0,offset)), results:[], snapshot:model.snapshot()};
        menuCache = null;
        launch(series.order[0]);
      }}, close);
  }
  let batch = 0;
  function newRoute() {
    const result = [];
    let last = 1;
    for (let i=0;i<route.length;i++) {
      last = (last + (Math.random() > 0.5 ? 1 : 2)) % 3;
      result.push(last);
    }
    return result;
  }
  async function launch(mode) {
    const started = now();
    close();
    const auto = !!series;
    const engine = auto ? new Engine(series.snapshot) : model;
    engine.resetRuntime();
    const cache = auto ? new DistrictCache(loader.load) : menuCache;
    const guess = !auto && mode === 'ml' && cache.loads ? cache.guess : null;
    const duration = auto ? 2.4 : 4.5;
    const r = run = {
      start, mode, cache, engine, started, guess, auto, duration, remaining:duration,
      launchReady:cache.ready(start), targets:auto ? route : newRoute(), gate:0, gates:[], score:0,
      distance:0, time:0, x:0, v:0, aim:1, district:start, frames:[], qualityFrames:[0,0,0],
      loading:true, maxHeat:-1, maxForecast:-1, thermalFrames:0, riskFrames:0,
      sample:null, prev:null, nextUpdate:0,
      prediction:null, heatBlocked:false, prefetchAt:null, toastUntil:0, interrupted:false
    };
    menuCache = null;
    document.body.dataset.screen = 'drive';
    $('home').hidden = $('topTools').hidden = true;
    $('drive').hidden = $('runTools').hidden = false;
    $('toast').textContent = '';
    $('loading').hidden = false;
    $('loading').textContent = 'Preparing ' + districts[start] + '…';
    $('policyName').textContent = (auto ? (series.results.length+1) + '/3 · ' : '') + labels[mode];
    $('instruct').textContent = auto ? 'Replay active • automatic steering' : 'Tap the gold-marked lane or use ← →';
    buttons.forEach(b => b.disabled = auto);
    for (const id of ['fps','risk','heat','quality','guess']) $(id).textContent = '—';
    size();
    display(r);
    try {
      const texture = await cache.enter(start);
      if (r !== run) return;
      r.texture = texture;
      r.loading = false;
      $('loading').hidden = true;
      if (!auto) { model.recordLaunch(start); persist(); }
    } catch (error) { if (r === run) fail(error); }
  }

  function display(r) {
    $('gateNo').textContent = 'Gate ' + digits(r.gate+1) + ' / 06';
    $('challenge').textContent = r.score + ' / 6 rings';
    $('eta').textContent = r.remaining.toFixed(1) + ' s';
    $('progress').style.transform = 'scaleX(' + (r.remaining/r.duration) + ')';
    buttons.forEach((b,i) => {
      b.classList.toggle('target', i === r.targets[r.gate]);
      b.classList.toggle('active', i === laneOf(r.x));
    });
    if (!r.control) return;
    const frames = r.frames.slice(-40);
    $('fps').textContent = frames.length ? Math.round(1000 * frames.length / frames.reduce((a,b)=>a+b)) : '—';
    $('risk').textContent = Math.round(r.control.risk*100) + '%';
    $('quality').textContent = ['Low','Medium','High'][r.control.quality];
    $('heat').textContent = r.control.thermal === 'Unavailable' ? 'N/A' : r.control.thermal;
    $('guess').textContent = r.mode === 'demand' ? 'On gate' : r.heatBlocked ? 'Held' :
      r.prediction === null ? 'Watching' : short[r.prediction];
  }
  function predict(r) {
    const s = r.sample = r.auto ? {...driver(r.gate,1), seconds:1} :
      {x:r.x, v:r.v, seconds:r.remaining};
    r.prediction = choose(r.mode, r.engine, s.x, s.v, s.seconds);
  }
  function stagePrefetch(r, dt) {
    if (r.prediction === null || r.prefetchAt !== null) return;
    r.heatBlocked = !GateLab.canStream(r.control, loader.background, r.remaining, dt);
    if (r.heatBlocked) return;
    r.prefetchAt = round(r.remaining * 1000);
    r.cache.request(r.prediction, true).catch(e => console.warn('Prefetch skipped',e));
  }
  async function cross(r) {
    const lane = laneOf(r.x), ready = r.cache.ready(lane);
    const captured = lane === r.targets[r.gate];
    if (captured) r.score++;
    r.loading = true;
    const before = now();
    try {
      const texture = await r.cache.enter(lane);
      if (r !== run) return;
      const waitMs = ready ? 0 : round(now() - before);
      const s = r.sample;
      r.gates.push({lane, target:r.targets[r.gate], prediction:r.prediction, ready, waitMs,
        prefetchHeld:r.prediction !== null && r.heatBlocked, requestedMsBeforeGate:r.prefetchAt, input:s,
        thermalStatus:device.status, forecast:device.forecast});
      if (!r.auto && s) r.engine.observe(s.x, s.v, s.seconds, lane);
      r.district = lane;
      r.texture = texture;
      r.loading = false;
      if (++r.gate === route.length) {
        // Draw the final texture before collecting the last timing sample.
        // Completion stays in the animation loop so a pause always wins.
        r.finishAt = r.time + 0.45;
        $('challenge').textContent = r.score + ' / 6 rings';
        $('toast').textContent = captured ? '+1  Finish' : 'Finish';
        return;
      }
      r.remaining = r.duration;
      r.sample = r.prediction = null;
      r.prefetchAt = null;
      r.heatBlocked = false;
      r.toastUntil = r.time + 0.85;
      $('toast').textContent = (captured ? '+1  ' : 'Miss  ·  ') + districts[lane];
      display(r);
    } catch (error) { if (r === run) fail(error); }
  }
  function finish(r) {
    const result = {...report(r), interrupted:r.interrupted,
      thermalFrames:r.thermalFrames, riskFrames:r.riskFrames};
    if (series) {
      series.results.push(result);
      if (series.results.length < 3) return launch(series.order[series.results.length]);
    } else persist();
    lastResults = {
      version:1, created:new Date().toISOString(), kind:series ? 'benchmark' : 'drive',
      platform:device.bridge ? 'Android' : 'Browser', renderer:oldWebView ? 'Canvas2D' : 'WebGL',
      viewport:[canvas.width,canvas.height], learnedGates:series ? series.snapshot.samples : model.samples,
      runs:series ? series.results : [result]
    };
    home();
    results();
  }
  function componentReport(run, replay) {
    const start = replay ? 'Menu warm-up excluded from replay' :
      run.launchGuess === null ? 'No menu warm-up' :
      'Requested ' + districts[run.launchGuess] + ' · ' +
        (run.launchWasReady ? 'starting texture ready' : 'starting texture needed work');
    const smaller = run.qualityFrames[0] + run.qualityFrames[1];
    const thermal = run.maxThermalStatus < 0 && run.maxForecast < 0 ? 'No thermal signal available' :
      run.thermalFrames + ' frames at moderate or higher pressure, including forecasts';
    return '<details id="componentReport"><summary>What the four components did</summary>' +
      '<p><strong>LaunchIQ</strong> · ' + start + '</p>' +
      '<p><strong>HyperLoad</strong> · ' + run.correctPredictions + '/' + run.predictions +
      ' correct turns · ' + run.readyGates + '/6 textures ready at the gate</p>' +
      '<p><strong>ZeroStutter</strong> · ' + run.riskFrames + ' frames at elevated risk · ' +
      smaller + ' frames drawn below high detail across all causes</p>' +
      '<p><strong>ThermalMind</strong> · ' + thermal + '</p></details>';
  }
  function results() {
    const rows = lastResults.runs, multiple = rows.length > 1, r = rows[0];
    const table = rows.map(o =>
      '<tr><td>' + labels[o.policy] + '</td><td>' + o.gateWaitMs.toFixed(1) +
      '</td><td>' + o.readyGates + '/6</td><td>' + (o.p95Ms ?? '—') + '</td><td>' + (o.fps ?? '—') + '</td></tr>').join('');
    const ml = rows.find(o => o.policy === 'ml');
    const extra = ml ? '<p><strong>FrameAhead</strong> predicted ' + ml.correctPredictions + '/' + ml.predictions +
      ' lanes correctly. ' + ml.unusedPrefetches + ' speculative loads went unused.</p>' : '';
    const title = multiple ? 'Replay results' : r.score + ' of 6 rings';
    const subtitle = multiple ? 'Cold caches · six gates per pass' : labels[r.policy] + ' · ' + districts[r.startDistrict];
    const warning = rows.some(o => o.interrupted) ? '<p><strong>Interrupted run.</strong> Repeat without pausing before comparing results.</p>' : '';
    modal(backButton + '<div class="kicker">' + subtitle + '</div><h2>' + title + '</h2>' +
      '<table><thead><tr><th>Strategy</th><th>Wait ms</th><th>Ready</th><th>P95 ms</th><th>FPS</th></tr></thead><tbody>' +
      table + '</tbody></table>' + warning + extra +
      (multiple ? '' : '<p>Start to first draw <strong>' + r.startToFirstDrawMs.toFixed(1) +
        ' ms</strong> · starting atlas ' + (r.launchWasReady ? 'ready' : 'built on request') + '</p>') +
      '<div class="row"><button class="primary" id="again">' + (multiple ? 'Repeat test' : 'Drive again') +
      '</button><button id="export">Export JSON</button><button id="exit">Home</button></div><small id="saveStatus" role="status"></small>' +
      (ml ? componentReport(ml, multiple) : '') +
      '<small>Wait adds up the time spent waiting for textures at gates. Ready counts gates with the texture already in cache. P95 is the 95th percentile of animation frame intervals. Lower times are better.</small>' +
      '<small>Two slots · up to 4 MiB of atlas pixels. The JSON includes per-gate decisions and frame counts by quality.</small>',
      {dismiss:close, exit:close, again:multiple ? benchmark : () => launch(strategy), export:save}, close);
  }
  function save() {
    const json = JSON.stringify(lastResults, null, 2);
    try {
      if (device.bridge) {
        if (!device.bridge.saveReport(json)) throw new Error('Could not write to Downloads.');
        $('saveStatus').textContent = 'Saved to Downloads.';
      } else {
        const anchor = document.createElement('a');
        anchor.href = URL.createObjectURL(new Blob([json], {type:'application/json'}));
        anchor.download = 'frameahead-' + Date.now() + '.json';
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(anchor.href), 5000);
        $('saveStatus').textContent = 'Download requested.';
      }
    } catch (err) { $('saveStatus').textContent = err.message; }
  }
  function resume() {
    if (run) { run.prev = null; run.engine.frame(0, device.sample(now())); }
    pausedAt = 0;
    close();
  }
  function pause() {
    if (!run || pausedAt) return;
    pausedAt = now() || 1;
    run.interrupted = true;
    modal('<div class="kicker">Gate Rush</div><h2>Paused</h2>' +
      '<p>Tap Resume to continue. Pauses are flagged in exported results.</p>' +
      '<div class="row"><button class="primary" id="resume">Resume</button><button id="quit">End run</button></div>',
      {resume,quit:() => { if (!series) persist(); home(); }},resume);
  }
  function step(r, t) {
    const dt = r.prev === null ? 0 : t - r.prev;
    r.prev = t;
    if (dt > 0) r.frames.push(dt);
    const status = device.sample(t);
    r.control = r.engine.frame(dt, status);
    if (dt > 0 && status >= 2) r.thermalFrames++;
    if (dt > 0 && r.control.risk >= 0.40) r.riskFrames++;
    r.maxHeat = Math.max(device.status, r.maxHeat);
    r.maxForecast = Math.max(device.forecast, r.maxForecast);
    const delta = Math.min(0.1, dt / 1000);
    r.time += delta;
    r.distance += 55 * delta;
    if (r.finishAt !== undefined) {
      if (r.time >= r.finishAt) return finish(r);
      r.qualityFrames[r.control.quality]++;
      renderer.render({distance:r.distance, x:r.x*0.72, time:r.time, quality:r.control.quality,
        district:r.district, texture:r.texture, speed:55});
      return;
    }
    r.remaining = Math.max(0,r.remaining-delta);
    if (r.auto) {
      const p = driver(r.gate,r.remaining);
      r.x = p.x; r.v = p.v;
    } else {
      const error = r.aim - 1 - r.x;
      const dx = error * (1 - Math.exp(-10 * delta));
      r.x += dx;
      r.v = delta ? dx / delta : 0;
    }
    if (!r.sample && r.remaining <= 1) predict(r);
    stagePrefetch(r, dt);
    if (r.time >= r.toastUntil && $('toast').textContent) $('toast').textContent = '';
    if (t >= r.nextUpdate) { display(r); r.nextUpdate = t + 90; }
    const quality = r.control.quality;
    r.qualityFrames[quality]++;
    renderer.render({distance:r.distance, x:r.x*0.72, time:r.time, quality,
      district:r.district, texture:r.texture, steer:Math.max(-1, Math.min(1, r.v/5)), speed:55,
      target:r.targets[r.gate], gateRemaining:r.remaining});
    if (r.startMs === undefined) r.startMs = now() - r.started;
    if (r.remaining === 0) cross(r);
  }
  function tick(t) {
    try {
      if (!document.hidden && !panel.open) {
        if (run) {
          if (!pausedAt && !run.loading) step(run,t);
        } else if (t - lastMenuDraw >= 65) {
          lastMenuDraw = t;
          renderer.render({distance:32,x:0,time:t/1000,quality:device.sample(t) >= 2 ? 0 : 2,
            district:start,texture:menuCache.slots.get(start)?.value || null,steer:0,speed:18});
        }
      }
      animation = requestAnimationFrame(tick);
    } catch (error) { fail(error); }
  }

  function steer(lane) {
    if (run && !run.auto && !pausedAt) run.aim = Math.max(0,Math.min(2,lane));
  }
  $('playRun').onclick = () => launch(strategy);
  $('benchmark').onclick = benchmark;
  $('previous').onclick = results;
  $('pause').onclick = pause;
  $('help').onclick = guide;
  $('back').onclick = () => { start = (start+2)%3; updateHome(); };
  $('next').onclick = () => { start = (start+1)%3; updateHome(); };
  for (const b of strategies) b.onclick = () => {
    if (strategy !== b.dataset.mode) { strategy = b.dataset.mode; prepare(); }
  };
  buttons.forEach((b,i) => {
    b.onpointerdown = () => steer(i);
    b.onclick = () => steer(i);
  });
  document.addEventListener('keydown', event => {
    if (!run || panel.open || event.repeat) return;
    if (event.key === 'Escape' || event.code === 'Space') {
      event.preventDefault();
      pause();
    } else if (event.key === 'ArrowLeft' || event.code === 'KeyA') steer(run.aim - 1);
    else if (event.key === 'ArrowRight' || event.code === 'KeyD') steer(run.aim + 1);
    else if (['1','2','3'].includes(event.key)) steer(Number(event.key)-1);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('frameaheadpause',pause);
  window.addEventListener('resize',size);
  canvas.addEventListener('webglcontextlost',pause);
  try {
    renderer = oldWebView ? new LegacyRenderer(canvas) : new FlightRenderer(canvas);
    loader = textureLoader();
    home();
    animation = requestAnimationFrame(tick);
  } catch (error) { fail(error); }
})();
