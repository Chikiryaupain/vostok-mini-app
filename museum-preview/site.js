'use strict';

const root = document.documentElement;
const art = document.querySelector('.art');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const breeze = [];
let onScreen = true;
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

let portraitStage=null;
let triedPortrait=false;

function preparePortrait() {
  if(triedPortrait) return;
  triedPortrait=true;
  if (typeof portraitRig==='undefined') return;
  // A folder opened as file:// cannot supply textures. The standalone HTML
  // embeds the same WebP layers, so it supports the complete rig offline.
  if(location.protocol==='file:' && !art.querySelector('[data-part]').src.startsWith('data:'))return;
  try {
    portraitStage=portraitRig.build(art,eyeMotion,windAt);
    portraitStage?.canvas.addEventListener('webglcontextlost',()=>{
      portraitStage?.stop();
      portraitStage=null;
      if(root.classList.contains('living')&&!root.classList.contains('play'))startWind();
    },{once:true});
  } catch (error) {
    console.warn('Poster uses the native layer animation.',error);
  }
}

// Values are in degrees and percent. Every joint receives the same seamless gust.
function windAt([lag,turn,bend,lift,spread,tucked=0],x,seconds) {
  const phase=2*Math.PI*(lag+x/2400*1.2)/18;
  const t=seconds/18*2*Math.PI-phase;
  const u=Math.min(1,seconds/1.125,(18-seconds)/1.125);
  const strength=u*u*(3-2*u);
  const gust=strength*(.59*Math.sin(3*t)+.27*Math.sin(5*t+1.4)+.14*Math.sin(8*t-.4));
  const drift=strength*(.68*Math.sin(3*t-.6)+.32*Math.sin(4*t+.9));
  const sway=tucked?(strength+gust)/2:gust;
  return [turn*sway, bend*(tucked?sway:.75*gust+.25*drift),
    lift*(tucked?(strength+drift)/2:drift), spread*(.55*strength+.45*gust)];
}

function startWind() {
  if (portraitStage) {
    portraitStage.play(false);
    syncWind();
    return;
  }
  if (breeze.length) return;
  // Fallback for browsers without WebGL. Coupled parts share a single pivot.
  for (const piece of art.querySelectorAll('[data-wind]')) {
    const params=piece.dataset.wind.split(' ').map(Number);
    const x=Math.round(parseFloat(piece.style.left)*24);
    const frames=Array.from({length:145},(_,i)=>{
      const [angle,flex,rise,open]=windAt(params,x,i/8);
      return {transform:`rotate(${angle}deg) skew(${flex}deg,${rise}deg) scaleX(${1+open/100})`};
    });
    breeze.push(piece.animate(frames,{duration:18000,iterations:Infinity}));
  }
  if (typeof portraitRig!=='undefined') {
    for(const [name,track] of Object.entries(portraitRig.tracks)){
      const rig=art.querySelector('.'+name+' .rig');
      rig.style.transformOrigin=track.neck[0]/24+'% '+track.neck[1]/13.5+'%';
      const poses=track.keys.map(([sec,angle])=>({offset:sec/60,transform:'rotate('+(angle*.32)+'deg)',easing:'ease-in-out'}));
      breeze.push(rig.animate(poses,{duration:60000,iterations:Infinity}));
      // Without a vertex mesh, keep the full stack together and reduce travel.
      // Keep the tip of the guard's horn inside the poster at maximum inhale.
      const breathing=Array.from({length:601},(_,i)=>{
        const lift=portraitRig.breathAt(track,(i/10)%60);
        const pad=name==='guard' ? track.breath.height : 0;
        return {transform:'translateY('+((pad-lift)*.45/13.5)+'%)'};
      });
      breeze.push(rig.parentElement.animate(breathing,{duration:60000,iterations:Infinity}));
    }
    const star=art.querySelector('[data-part="star"]');
    const twinkles=portraitRig.shineCues.flatMap(t=>[0,.31,.62].map((dt,i)=>({
      offset:(t+dt)/60,filter:i===1?'brightness(1.75)':'brightness(1)'
    })));
    breeze.push(star.animate(twinkles,{duration:60000,iterations:Infinity}));
  }
  startBlinks();
  syncWind();
}

function syncWind() {
  const running = onScreen && !document.hidden;
  portraitStage?.sync(running);
  for (const a of [...breeze, ...blinks]) {
    if (running && a.playState === 'paused') a.play();
    if (!running && a.playState === 'running') a.pause();
  }
}

function stopWind() {
  portraitStage?.stop();
  for (const a of [...breeze, ...blinks]) a.cancel();
  breeze.length = 0;
  blinks.length = 0;
}

function showStill() {
  root.classList.remove('intro', 'play', 'living', 'delayed');
  stopWind();
}

async function decodeLayer(img) {
  try {
    await img.decode();
  } catch (error) {
    // Rotating the phone can cancel a pending srcset candidate. Wait for its
    // replacement without abandoning the animation on a successful resize.
    if (!img.srcset || (img.complete && !img.naturalWidth)) throw error;
    await img.decode();
  }
}

async function startIntro() {
  if (root.classList.contains('play')) return;
  const id = ++startId;
  root.classList.add('intro');
  stopWind();
  // Show the still while loading on a slow connection, without losing the pending intro.
  const fallback = setTimeout(() => { if (id === startId) root.classList.add('delayed'); }, 6000);
  try {
    const decoded = Promise.all([...art.querySelectorAll('img')].map(decodeLayer));
    preparePortrait();
    await decoded;
    if (id !== startId) return;
    clearTimeout(fallback);
    // Keep the native layer animation available if texture upload fails.
    try {
      portraitStage?.upload();
    } catch {
      portraitStage?.stop();
      portraitStage=null;
    }
    root.classList.remove('delayed');
    root.classList.add('intro', 'living', 'play');
    portraitStage?.play(true);
    const entrance = art.getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations === 1);
    await Promise.all(entrance.map(a => a.finished));
    if (id !== startId) return;
    root.classList.remove('intro', 'play');
    startWind();
  } catch {
    if (id === startId) showStill();
  } finally {
    clearTimeout(fallback);
  }
}

document.querySelector('.brand').addEventListener('click', event => {
  event.preventDefault();
  window.scrollTo(0, 0);
  startIntro();
});
if ('IntersectionObserver' in window) {
  const decor = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('nearby');
      decor.unobserve(entry.target);
    }
  }, {rootMargin:'700px 0px'});
  document.querySelectorAll('.merch,.join').forEach(section => decor.observe(section));

  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncWind();
  }).observe(art);
}
document.addEventListener('visibilitychange', syncWind);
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
    const zoom = photo.cloneNode();
    zoom.loading = 'eager';
    openDetail(photo.alt, zoom);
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
