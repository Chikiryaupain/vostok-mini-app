'use strict';

// Smooth discrete mouse-wheel steps. Trackpads, touch gestures, zoom and
// nested scroll areas retain their native behaviour and momentum.
function setupScroll() {
  const duration = 800;
  const step = 75;
  let frame = 0, lastWheel = 0, direction = 0, origin = 0, previous = 0;
  let pulses = [];
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    pulses.length = 0;
    direction = 0;
  }
  function tick(now) {
    // A scrollbar drag, focus jump or in-page link takes priority.
    if (Math.abs(scrollY-previous)>1 || document.querySelector('dialog[open],.menu-switch[aria-expanded=true]')) {
      stop();
      return;
    }
    let y = origin;
    for (const pulse of pulses) {
      const t = Math.max(0, Math.min(1, (now-pulse.time)/duration));
      y += pulse.delta * (1-(1+4*t)*(1-t)**4);
    }
    while (pulses.length && now-pulses[0].time >= duration) {
      origin += pulses.shift().delta;
    }
    window.scrollTo({top:y, behavior:'instant'});
    previous = scrollY;
    if (pulses.length && (direction>0 ? scrollY+innerHeight<root.scrollHeight : scrollY>0)) {
      frame = requestAnimationFrame(tick);
    } else stop();
  }
  function move(target) {
    stop();
    const start = scrollY;
    const inset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    const top = target ? target.getBoundingClientRect().top + start - inset : 0;
    const distance = Math.min(root.scrollHeight-innerHeight, Math.max(0,top)) - start;
    const began = performance.now();
    const ms = Math.min(duration, Math.max(320, Math.abs(distance)*.35));
    if (Math.abs(distance)<1) return;
    function travel(time) {
      const t = Math.max(0,Math.min(1,(time-began)/ms));
      const progress = t*t*(3-2*t);
      window.scrollTo({top:start+progress*distance,behavior:'instant'});
      if (t<1) frame = requestAnimationFrame(travel);
      else frame = 0;
    }
    frame = requestAnimationFrame(travel);
  }

  document.querySelectorAll('a[href^="#"]:not(.brand)').forEach(link=>{
    link.addEventListener('click',event=>{
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (location.hash!==link.hash) history.pushState(null,'',link.hash);
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({preventScroll:true});
      move(target);
    });
  });
  const fine = matchMedia('(any-pointer:fine)');
  window.addEventListener('wheel', event => {
    const delta = event.deltaY;
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL;
    if (document.querySelector('.menu-switch[aria-expanded=true]') || !fine.matches || event.defaultPrevented || !event.cancelable || event.ctrlKey || event.shiftKey ||
        event.altKey || event.metaKey || event.deltaX || !delta ||
        event.deltaMode === WheelEvent.DOM_DELTA_PAGE ||
        (pixels && (Math.abs(delta)<60 || !Number.isInteger(delta))) ||
        event.target.closest?.('dialog,textarea,select,[contenteditable]')) {
      stop();
      return;
    }
    const sign = Math.sign(delta);
    if ((sign<0 && scrollY<=0) || (sign>0 && scrollY+innerHeight>=root.scrollHeight)) return;
    event.preventDefault();
    const now = performance.now();
    if (direction!==sign) stop();
    if (!frame) {
      origin = previous = scrollY;
      frame = requestAnimationFrame(tick);
    }
    const acceleration = direction===sign ? Math.min(2,Math.max(1,90/(now-lastWheel))) : 1;
    const notches = Math.max(1,Math.round(Math.abs(delta)/(pixels ? 120 : 3)));
    pulses.push({time:now,delta:sign*step*acceleration*Math.min(4,notches)});
    direction = sign;
    lastWheel = now;
  }, {passive:false});
  for (const type of ['pointerdown','touchstart','keydown','hashchange','popstate','blur']) {
    window.addEventListener(type,stop,{passive:true});
  }
  return move;
}

function setupMenu() {
  const header = document.querySelector('header');
  const toggle = header.querySelector('.menu-switch');
  const links = header.querySelector('.header-actions');
  const mobile = matchMedia('(max-width:960px)');
  const expanded = () => toggle.getAttribute('aria-expanded') === 'true';
  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    links.inert = mobile.matches && !open;
  }
  header.classList.add('menu-enabled');
  setOpen(false);
  mobile.addEventListener('change', () => setOpen(false));
  toggle.addEventListener('click', () => setOpen(!expanded()));
  document.addEventListener('click', event => {
    if (expanded() && !toggle.contains(event.target) &&
        (!links.contains(event.target) || event.target.closest('a'))) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (expanded() && event.key === 'Escape') {
      setOpen(false);
      toggle.focus({preventScroll:true});
    }
  });
  document.addEventListener('focusin', event => {
    if (expanded() && !header.contains(event.target)) setOpen(false);
  });
  window.addEventListener('pageshow', () => setOpen(false));
}
setupMenu();

const root = document.documentElement;
const moveToSection = setupScroll();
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
  moveToSection(null);
  startIntro();
});
if ('IntersectionObserver' in window) {
  if (!reduced.matches) {
    const entrance = new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting) continue;
        entry.target.classList.add('arrived');
        entrance.unobserve(entry.target);
      }
    },{threshold:.12});
    document.querySelectorAll('.quest-copy,.steps,.atlas-side,.program-head,.section-title,.join,.faq').forEach(el=>entrance.observe(el));
  }
  const decor = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('nearby');
      // Load all six small portraits when the guest section approaches.
      for (const img of entry.target.querySelectorAll('.guest-photo img')) img.loading='eager';
      decor.unobserve(entry.target);
    }
  }, {rootMargin:'700px 0px'});
  document.querySelectorAll('.quest,.speakers').forEach(section => decor.observe(section));
  const valley = document.querySelector('.join');
  const joinDecor = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) valley.classList.add('nearby');
    valley.classList.toggle('in-range', entry.isIntersecting);
  }, {rootMargin:'240px 0px'});
  joinDecor.observe(valley);

  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncWind();
  }).observe(art);
}
document.addEventListener('visibilitychange', syncWind);
startIntro();

// The print board and the museum map use exactly the same four photos.
// Reuse those sources in the standalone file instead of embedding them twice.
document.querySelectorAll('.field-board [data-print]').forEach(frame => {
  const exhibit = document.querySelector('[data-info="' + frame.dataset.print + '"] .exhibit');
  if (!exhibit) return;
  const print = exhibit.cloneNode(false);
  print.className = 'print-photo';
  print.src = print.dataset.src;
  print.removeAttribute('data-src');
  print.alt = '';
  print.loading = 'lazy';
  frame.prepend(print);
});

// Capture the visible height before cancelling a transition, so a second
// click reverses the movement without jumping to either endpoint.
const panels = new WeakMap();
function slide(panel, opening, prepare, finish) {
  const prior = panels.get(panel);
  // Chromium may return a child's full layout height inside closed details.
  const closed = panel.parentElement.matches('details:not([open])');
  const height = closed ? 0 : panel.getBoundingClientRect().height;
  const opacity = height ? Number(getComputedStyle(panel).opacity) : 0;
  prior?.cancel();
  panels.delete(panel);
  prepare();
  const target = opening ? panel.getBoundingClientRect().height : 0;
  if (!panel.animate || Math.abs(height - target) < .5) {
    finish();
    return;
  }
  // A brief height transition keeps adjacent questions in view in reduced-motion mode.
  const duration = reduced.matches ? 260 : (panel.id === 'agenda' ? 450 : 420);
  const motion = panel.animate([
    {height: height+'px', opacity},
    {height: target+'px', opacity: opening ? 1 : 0}
  ], {duration, easing:'cubic-bezier(.32,0,.2,1)', fill:'both'});
  panels.set(panel,motion);
  motion.onfinish = () => {
    if (panels.get(panel)!==motion) return;
    panels.delete(panel);
    finish();
    motion.cancel();
  };
}

document.querySelectorAll('.faq details').forEach(item => {
  const title = item.querySelector('summary');
  const answer = item.querySelector('.answer');
  title.addEventListener('click', event => {
    event.preventDefault();
    const opening = !item.open || item.classList.contains('closing');
    slide(answer,opening,()=>{
      item.open = true;
      item.classList.toggle('closing',!opening);
      answer.inert = !opening;
    },()=>{
      item.open = opening;
      item.classList.remove('closing');
      answer.inert = false;
    });
  });
});

const days = document.querySelectorAll('[data-day]');
const program = document.querySelector('#agenda');
days.forEach(button => button.addEventListener('click', () => {
  const opening = button.getAttribute('aria-expanded') === 'false';
  days.forEach(day => day.setAttribute('aria-expanded', String(day === button && opening)));
  slide(program,opening,()=>{
    program.inert = !opening;
    if (!opening) return;
    program.hidden = false;
    const hasEvents = button.dataset.day === '2';
    document.querySelector('.events').hidden = !hasEvents;
    document.querySelector('#day-empty').hidden = hasEvents;
  },()=>{
    program.hidden = !opening;
    program.inert = false;
  });
}));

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
// The labels and the overlay share one set of names, roles and photos.
const portraitRow = document.querySelector('.speaker-row');
const portraits = [...portraitRow.querySelectorAll('.guest-portrait')];
// Mouse and keyboard share a single expanded column, even if the pointer
// stays over a different portrait while the visitor tabs through the row.
let featured;
function featurePortrait(card) {
  if (featured === card) return;
  featured?.classList.remove('featured');
  featured = card;
  featured?.classList.add('featured');
  // Each neighbour yields 9% of its track. Always change all tracks at once.
  portraitRow.style.gridTemplateColumns = card ? portraits.map(button =>
    card.contains(button) ? (1 + .09 * (portraits.length - 1)) + 'fr' : '.91fr'
  ).join(' ') : '';
}
portraitRow.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch') return;
  const card = event.target.closest('.speaker');
  if (card) featurePortrait(card);
}, {passive:true});
portraitRow.addEventListener('pointerleave', () => {
  featurePortrait(portraitRow.querySelector('.guest-portrait:focus-visible')?.closest('.speaker'));
});
portraits.forEach((button, index) => {
  button.addEventListener('focus', () => featurePortrait(button.closest('.speaker')));
  button.addEventListener('blur', () => {
    if (featured?.contains(button)) featurePortrait(null);
  });
  button.addEventListener('click', () => {
    const profile = button.nextElementSibling.content.cloneNode(true);
    profile.querySelector('.guest-role').textContent = button.querySelector('.guest-bio span').textContent;
    const photo = button.querySelector('.guest-photo').cloneNode(true);
    photo.querySelector('img').loading = 'eager';
    profile.prepend(photo);
    openDetail(button.querySelector('strong').textContent, profile);
  });
  button.addEventListener('keydown', event => {
    const next = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:portraits.length-1};
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    portraits[(next[event.key] + portraits.length) % portraits.length].focus();
  });
});

// The seven product families open a single keyboard-accessible gallery.
const editions = [...document.querySelectorAll('.product-art img')];
// Only small previews appear in the catalogue. Fetch the print when it is opened.
const products = document.querySelectorAll('.product');
const viewer = document.createElement('div');
viewer.className = 'viewer';
viewer.innerHTML = '<img class="viewer-image" alt=""><div class="controls"><button type="button" aria-label="Назад, предыдущий макет">Назад</button><p aria-live="polite"></p><button type="button" aria-label="Далее, следующий макет">Далее</button></div>';
const promoInfo = document.querySelector('#promo-info').content.firstElementChild.cloneNode(true);
viewer.insertBefore(promoInfo, viewer.querySelector('.controls'));
let currentEdition = 0;
function showEdition(index) {
  currentEdition = (index + editions.length) % editions.length;
  const original = editions[currentEdition];
  const button = original.closest('.product');
  const label = button.querySelector('strong').textContent;
  const isCodeCard = button.classList.contains('card');
  promoInfo.hidden = !isCodeCard;
  viewer.classList.toggle('with-promo', isCodeCard);
  const picture = viewer.querySelector('.viewer-image');
  picture.dataset.kind = button.classList.contains('badge') ? 'badge' : 'art';
  picture.alt = original.alt;
  picture.src = original.dataset.src || original.src;
  const caption = viewer.querySelector('.controls p');
  const count = document.createElement('small');
  count.textContent = String(currentEdition+1).padStart(2,'0') + ' / ' + editions.length;
  const description = original.alt === label ? button.querySelector('small').textContent : original.alt;
  caption.replaceChildren(isCodeCard ? '55 × 85 мм' : description, count);
  if (!detail.open) openDetail(label,viewer);
  else {
    detail.querySelector('h2').textContent = label;
    detail.scrollTop = 0;
  }
}
products.forEach(button => {
  button.addEventListener('click',()=>showEdition(editions.indexOf(button.querySelector('img'))));
});
viewer.querySelectorAll('button').forEach((button,i)=>{
  button.addEventListener('click',()=>showEdition(currentEdition+(i ? 1 : -1)));
});
detail.addEventListener('keydown', event=>{
  if (!viewer.isConnected || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  showEdition(currentEdition + (event.key === 'ArrowLeft' ? -1 : 1));
});
let startX;
viewer.addEventListener('pointerdown', e=>{ if(e.pointerType==='touch') startX=e.clientX; });
viewer.addEventListener('pointercancel', ()=>{ startX=undefined; });
viewer.addEventListener('pointerup', e=>{
  if (Math.abs(e.clientX-startX)>48) showEdition(currentEdition+Math.sign(startX-e.clientX));
  startX=undefined;
});

// No event booking URL in the source frame. No form data is collected.
document.querySelectorAll('[data-event]').forEach(button => button.addEventListener('click', () => {
  const info = document.createElement('div');
  const when = document.createElement('p');
  const note = document.createElement('p');
  when.textContent = document.querySelector('[data-day="2"] time').textContent + ' · ' +
    button.closest('article').querySelector('time').textContent;
  note.textContent = 'Онлайн-запись пока недоступна. Уточнить условия можно в справочной службе музея.';
  info.append(when, note, document.querySelector('.inquiry a').cloneNode(true));
  openDetail(button.dataset.event, info);
}));
