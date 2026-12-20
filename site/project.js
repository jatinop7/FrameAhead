'use strict';

const $ = id => document.getElementById(id);
const links = [...document.querySelectorAll('nav a')];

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

