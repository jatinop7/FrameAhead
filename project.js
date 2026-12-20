'use strict';

const $ = id => document.getElementById(id);
const links = [...document.querySelectorAll('nav a')];
const modules = [...document.querySelectorAll('[role=tab]')];
const districts = ['Azure City', 'Sol Canyon', 'Violet Ridge'];

function menu(open) {
  $('menu').setAttribute('aria-expanded', String(open));
  $('links').classList.toggle('open', open);
}
$('menu').onclick = () => menu(!$('links').classList.contains('open'));
document.addEventListener('click', e => {
  if (!e.target.closest('#menu')) menu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('links').classList.contains('open')) {
    menu(false);
    $('menu').focus();
  }
});
function locationIndicator() {
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const active = atEnd ? links.at(-1) : links.filter(a =>
    $(a.hash.slice(1)).getBoundingClientRect().top < 110).at(-1) || links[0];
  for (const a of links) {
    if (a === active) a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  }
}
addEventListener('scroll', locationIndicator, {passive:true});
locationIndicator();

// All inputs here are examples. Reuse the same local model as the playable track.
function meters(names, values, selected, unit = '%') {
  const rows = names.map((name,i) => {
    const row = document.createElement('div');
    if (i === selected) row.className = 'highlight';
    const track = document.createElement('span');
    const bar = document.createElement('b');
    bar.style.width = Math.min(100,values[i]) + '%';
    track.append(bar);
    const label = document.createElement('strong');
    label.textContent = Math.round(values[i]) + unit;
    row.append(name, track, label);
    return row;
  });
  $('meters').replaceChildren(...rows);
}
function options(names, action, initial) {
  const buttons = names.map((name,i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => {
      if (initial !== undefined) buttons.forEach((el,j) => el.setAttribute('aria-pressed',i===j));
      action(i);
    };
    return b;
  });
  $('controls').replaceChildren(...buttons);
  if (initial !== undefined) buttons[initial].click();
}
function starts() {
  const model = new FrameAhead.Engine();
  const show = () => {
    const total = model.launches.reduce((a,b) => a+b,0);
    const pick = total ? model.launchOrder()[0] : 0;
    meters(districts,model.launches.map(n => n * 100 / (total || 1)),pick);
    $('out').textContent = total ? 'Prepare first · ' + districts[pick] : 'First run · Azure City by default';
  };
  options(districts, i => {model.recordLaunch(i); show();});
  show();
}
function turns() {
  const model = new FrameAhead.Engine();
  const input = document.createElement('input');
  input.type = 'range';
  input.min = -100;
  input.max = 100;
  input.value = 38;
  input.setAttribute('aria-label','Steering velocity, left to right');
  input.oninput = () => {
    const p = model.predict(0, Number(input.value) / 32, 1);
    const pick = p.indexOf(Math.max(...p));
    meters(districts, p.map(v => v*100),pick);
    $('out').textContent = 'Predicted turn · ' + districts[pick];
  };
  $('controls').replaceChildren(input);
  input.oninput();
}
function trial(duration,status) {
  const model = new FrameAhead.Engine();
  let result;
  for (let i=0; i<60; i++) result = model.frame(duration,status);
  const levels = ['Low','Medium','High'];
  const counts = [0,0,0];
  for (let i=0; i<60; i++) {
    result = model.frame(duration,status);
    counts[result.quality]++;
  }
  meters(levels.map(s => s+' detail'),counts.map(n => 100*n/60),result.quality);
  $('out').textContent = (result.allowPrefetch ? 'Preload allowed' : 'Preload held') +
    ' · ' + levels[result.quality].toLowerCase() + ' detail';
}
const examples = [
  ['A head start that learns from you.',
   'LaunchIQ turns recent choices into a prediction of what comes next. The Android launcher learns your game launches. Inside the included game, it prioritises a likely starting scene so preparation can begin before play.',
   'Pick a starting district a few times. Watch the share of recent starts change.', starts],
  ['Prepare the next moment.',
   'HyperLoad brings prediction to resource preparation. In the included game, it combines motion forecasts with learned steering patterns to prepare a likely next texture within a fixed memory budget. The launcher prepares FrameAhead’s own resources.',
   'Steer left or right from the centre. These are the model’s initial predictions one second before a turn.', turns],
  ['Give every frame room to breathe.',
   'ZeroStutter watches frame timing and defers optional work when pressure rises. In the included game, sustained pressure can also lower scene detail. In the launcher, it keeps resource preparation aware of FrameAhead’s own frame budget.',
   'Pick a simulated frame interval. See the share of the next 60 frames at each detail level after a 60-frame warm-up.',
   () => options(['16 ms','25 ms','40 ms'],i => trial([16,25,40][i],0),0)],
  ['Know when to push. Know when to pause.',
   'ThermalMind brings device heat into the decision. It reads Android’s thermal status and a 30-second forecast when available, holding speculative loading under thermal pressure while essential assets remain available on demand.',
   'Choose a simulated thermal status at 16 ms per frame. Bars show detail over 60 frames after warm-up. This page does not read your phone.',
   () => options(['Normal','Moderate','Severe'],i => trial(16,[0,2,3][i]),0)]
];
function select(index) {
  modules.forEach((tab,i) => {
    tab.setAttribute('aria-selected',String(i===index));
    tab.tabIndex = i === index ? 0 : -1;
  });
  $('experiment').setAttribute('aria-labelledby',modules[index].id);
  const [title,text,instruction,run] = examples[index];
  $('question').textContent = title;
  $('answer').textContent = text;
  $('number').textContent = '0'+(index+1)+' / 04';
  $('instruction').textContent = instruction;
  $('reset').onclick = run;
  run();
}
modules.forEach((tab,i) => {
  tab.onclick = () => {
    select(i);
    if ($('experiment').getBoundingClientRect().bottom > innerHeight) {
      $('engine').scrollIntoView({block:'start'});
    }
  };
  tab.onkeydown = e => {
    const next = {ArrowRight:(i+1)%4, ArrowLeft:(i+3)%4, Home:0, End:3}[e.key];
    if (next === undefined) return;
    e.preventDefault();
    modules[next].focus();
    select(next);
  };
});
select(0);
