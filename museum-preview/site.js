'use strict';

const root = document.documentElement;
const art = document.querySelector('.art');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const showIntro = () => !reduced.matches || root.hasAttribute('data-preview-motion');
const toggle = document.querySelector('.motion-toggle');
const breeze = [];
let onScreen = true;
let userPaused = false;
let startId = 0;

// Each actor has a distinct blink rhythm. Cues are in ms after the entrance.
const eyeMotion = {
  perlica: {duration: 210, cues: [6700, 20600, 38300, 51600]},
  guard: {duration: 195, cues: [10100, 24700, 42500, 55100]},
  warfarin: {duration: 225, cues: [13600, 26400, 40300, 57800]},
  yvonne: {duration: 180, cues: [2800, 16200, 33600, 46200]}
};

const blinks = [];
function startBlinks() {
  const cycle = 60000;
  for (const [name, track] of Object.entries(eyeMotion)) {
    const strip = art.querySelector('.person.' + name + ' .eyelids img');
    const frames = [];
    const pose = (ms, row) => frames.push({
      offset: ms/cycle, transform: `translateY(${-row*12.5}%)`, easing:'steps(1,end)'
    });
    pose(0,0);
    track.cues.forEach((start, i) => {
      const duration = track.duration * [1, .92, 1.06, .98][i%4];
      // Quick close, short rest, more gradual opening.
      [0, .08, .14, .19, .23, .28, .34, .41, .54, .61, .68, .75, .83, .91, 1]
        .forEach((t,index) => pose(start+t*duration, Math.min(index,14-index)));
    });
    pose(cycle,0);
    blinks.push(strip.animate(frames,{duration:cycle, iterations:Infinity}));
  }
}

// One common, seamless gust with smaller ripples. Position along the poster,
// material weight and length determine the delay and amplitude of each joint.
function startWind() {
  if (breeze.length) return;
  const duration = 18000;
  for (const piece of art.querySelectorAll('[data-wind]')) {
    const [lag, turn, bend, lift, spread] = piece.dataset.wind.split(' ').map(Number);
    const travel = parseFloat(piece.style.left) / 100;
    const phase = 2 * Math.PI * (lag + travel * 1.2) / 18;
    const frames = Array.from({length: 145}, (_, i) => {
      const t = i / 144 * 2 * Math.PI - phase;
      // Ease into and out of a lull at the original painted pose.
      const u = Math.min(1, i / 9, (144 - i) / 9);
      const strength = u * u * (3 - 2 * u);
      const gust = strength * (.59 * Math.sin(3*t) + .27 * Math.sin(5*t + 1.4) + .14 * Math.sin(8*t - .4));
      const drift = strength * (.68 * Math.sin(3*t - .6) + .32 * Math.sin(4*t + .9));
      const angle = turn * gust;
      const flex = bend * (.75 * gust + .25 * drift);
      const rise = lift * drift;
      const open = 1 + spread * (.55 * strength + .45 * gust) / 100;
      return {transform: `rotate(${angle}deg) skew(${flex}deg,${rise}deg) scaleX(${open})`};
    });
    breeze.push(piece.animate(frames, {duration, iterations: Infinity}));
  }
  startBlinks();
  syncWind();
}

function syncWind() {
  const running = onScreen && !document.hidden && !userPaused;
  for (const a of [...breeze, ...blinks]) {
    if (running && a.playState === 'paused') a.play();
    if (!running && a.playState === 'running') a.pause();
  }
}

function stopWind() {
  for (const a of [...breeze, ...blinks]) a.cancel();
  breeze.length = 0;
  blinks.length = 0;
}

function showStill() {
  root.classList.remove('intro', 'play', 'living');
  stopWind();
  toggle.title = 'Запустить анимацию афиши';
  toggle.setAttribute('aria-label', toggle.title);
  toggle.hidden = false;
}

function staticPoster() {
  startId++;
  showStill();
}

function replayPoster() {
  // A tap opts in for this page only. Keep the team's explicit URL setting.
  if (!showIntro()) root.dataset.previewMotion = 'manual';
  startIntro();
}

async function startIntro() {
  if (!showIntro()) return staticPoster();
  if (root.classList.contains('play')) return;
  const id = ++startId;
  root.classList.add('intro');
  stopWind();
  toggle.hidden = true;
  // Show the still while loading on a slow connection, without losing the pending intro.
  const fallback = setTimeout(() => { if (id === startId) showStill(); }, 6000);
  try {
    await Promise.all([...art.querySelectorAll('img:not(.keyvisual)')].map(img => img.decode()));
    if (id !== startId) return;
    if (!showIntro()) return staticPoster();
    clearTimeout(fallback);
    userPaused = false;
    // Keep the separated parts on screen when the entrance finishes.
    toggle.hidden = true;
    root.classList.add('intro', 'living', 'play');
    const entrance = art.getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations === 1);
    await Promise.all(entrance.map(a => a.finished));
    if (id !== startId) return;
    root.classList.remove('intro', 'play');
    startWind();
    toggle.hidden = false;
    showControl();
  } catch {
    if (id === startId) staticPoster();
  } finally {
    clearTimeout(fallback);
  }
}

function showControl() {
  toggle.title = userPaused ? 'Продолжить анимацию' : 'Приостановить анимацию';
  toggle.setAttribute('aria-label', toggle.title);
}
toggle.addEventListener('click', () => {
  if (!root.classList.contains('living')) return replayPoster();
  userPaused = !userPaused;
  syncWind();
  showControl();
});
document.querySelector('.brand').addEventListener('click', event => {
  event.preventDefault();
  window.scrollTo(0, 0);
  replayPoster();
});
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncWind();
  }).observe(art);
}
document.addEventListener('visibilitychange', syncWind);
reduced.addEventListener('change', () => {
  if (root.dataset.previewMotion === 'manual') delete root.dataset.previewMotion;
  if (!showIntro()) return staticPoster();
  if (!root.matches('.intro, .living')) startIntro();
});
startIntro();

const days = document.querySelectorAll('[data-day]');
const program = document.querySelector('.program');
days.forEach(button => button.addEventListener('click', () => {
  const opening = button.getAttribute('aria-expanded') === 'false';
  days.forEach(day => day.setAttribute('aria-expanded', String(day === button && opening)));
  program.hidden = !opening;
  const hasEvents = button.dataset.day === '2';
  document.querySelector('.events').hidden = !hasEvents;
  document.querySelector('.monument').hidden = !hasEvents;
  document.querySelector('#day-empty').hidden = hasEvents;
}));

const speakers = document.querySelector('.speaker-row');
function changeSpeaker(direction) {
  if (direction > 0) speakers.append(speakers.firstElementChild);
  else speakers.prepend(speakers.lastElementChild);
  if (!reduced.matches) speakers.animate([
    {opacity: .45, transform: 'translateX(' + direction * 10 + 'px)'},
    {opacity: 1, transform: 'none'}
  ], {duration: 220, easing: 'ease-out'});
}
document.querySelectorAll('[data-slide]').forEach(button =>
  button.addEventListener('click', () => changeSpeaker(Number(button.dataset.slide))));
let swipeStart;
speakers.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') swipeStart = e.clientX; });
speakers.addEventListener('pointercancel', () => swipeStart = undefined);
speakers.addEventListener('pointerup', e => {
  const travel = swipeStart - e.clientX;
  if (Math.abs(travel) > 48) changeSpeaker(Math.sign(travel));
  swipeStart = undefined;
});

const detail = document.querySelector('#detail');
const detailBody = detail.querySelector('.detail-body');
function openDetail(title, content) {
  detail.querySelector('h2').textContent = title;
  detailBody.replaceChildren(content);
  detail.showModal();
  detail.scrollTop = 0;
}
detail.querySelector('.close').addEventListener('click', () => detail.close());
detail.addEventListener('click', e => {
  const box = detail.getBoundingClientRect();
  if (e.target === detail && (e.clientX < box.left || e.clientX > box.right ||
      e.clientY < box.top || e.clientY > box.bottom)) detail.close();
});
document.querySelectorAll('.products button').forEach(button => {
  button.addEventListener('click', () => {
    const photo = button.querySelector('img');
    openDetail(photo.alt, photo.cloneNode());
  });
});

const exhibits = [
  'Третий искусственный спутник Земли', 'Скафандр «Беркут»', 'Межпланетная ракета Циолковского',
  'Стыковка «Союза-4» и «Союза-5»', 'Шлюзовой отсек станции «Мир»', 'Биопринтер «Орган.Авт»',
  'Спускаемый аппарат «Марс-3»', 'Спускаемый аппарат «Союз ТМА-12М»', 'Орбитальный корабль «Буран»'
];
document.querySelectorAll('[data-map]').forEach(button => button.addEventListener('click', () => {
  const route = document.querySelector('#route-template').content.cloneNode(true);
  for (const name of exhibits) {
    const item = document.createElement('li');
    item.textContent = name;
    route.querySelector('ol').append(item);
  }
  openDetail('Схема квеста «Восток»', route);
}));

// No event booking URL in the source frame. No form data is collected.
document.querySelectorAll('[data-event]').forEach(button => button.addEventListener('click', () => {
  const info = document.createElement('div');
  const when = document.createElement('p');
  const note = document.createElement('p');
  when.textContent = document.querySelector('[data-day="2"] time').textContent + ' · ' +
    button.closest('article').querySelector('p:last-of-type b').textContent;
  note.textContent = 'Онлайн-запись пока недоступна. Уточнить условия можно в справочной службе музея.';
  info.append(when, note, document.querySelector('.inquiry a').cloneNode(true));
  openDetail(button.dataset.event, info);
}));
