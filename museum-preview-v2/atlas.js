(() => {
  const section = document.querySelector('#map');
  const get = selector => section.querySelector(selector);
  const viewport = get('.map-viewport');
  const world = get('.map-world');
  const pins = [...world.querySelectorAll('[data-pin]')];
  const places = [...section.querySelectorAll('[data-place]')];
  const pages = [...section.querySelectorAll('[data-info]')];
  const reset = get('[data-zoom="reset"]');
  const plus = get('[data-zoom="in"]');
  const minus = get('[data-zoom="out"]');
  let active = -1;
  let dragging = false;
  let ignoreHoverUntil = 0;
  const gestures = createMapGestures(viewport,world,{
    onChange({scale}) {
      ignoreHoverUntil = performance.now() + 85;
      plus.disabled = scale >= 3.499;
      minus.disabled = scale <= 1.001;
      reset.textContent = Math.round(scale * 100) + '%';
    }
  });
  const point = pin => [parseFloat(pin.style.left)/100, parseFloat(pin.style.top)/100];
  const center = pin => pin.classList.contains('room') ? [.856,.12] : point(pin);
  function choose(i, pan = false) {
    const next = (i + pins.length) % pins.length;
    if (pan && gestures.getScale() > 1.01) gestures.focus(...center(pins[next]));
    if (active === next) return;
    active = next;
    pins.forEach((pin,j) => {
      const current = j === active;
      pin.setAttribute('aria-pressed',String(current));
      places[j].setAttribute('aria-pressed',String(current));
      pages[j].hidden = !current;
    });
    const large = pages[next].querySelector('.exhibit');
    if (!large.hasAttribute('src')) large.src = large.dataset.src;
    if (pan || active !== 0) large.loading = 'eager';
  }
  pins.forEach((pin,i) => {
    pin.addEventListener('pointerenter',e=>{
      if (e.pointerType === 'mouse' && !e.buttons && !dragging && performance.now() > ignoreHoverUntil) choose(i);
    });
    pin.addEventListener('pointermove',e=>{
      if (e.pointerType === 'mouse' && !e.buttons && !dragging && performance.now() > ignoreHoverUntil) choose(i);
    });
    pin.addEventListener('focus',()=>{if (!dragging && pin.matches(':focus-visible')) choose(i,true)});
    pin.addEventListener('click',()=>choose(i));
    places[i].addEventListener('click',()=>choose(i,true));
    for (const target of [pin,places[i]]) target.addEventListener('keydown',e=>{
      const dest = {ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:pins.length-1};
      if (!Object.hasOwn(dest,e.key)) return;
      e.preventDefault();
      choose(dest[e.key],true);
      (target === pin ? pins : places)[active].focus({preventScroll:true});
    });
  });
  viewport.addEventListener('pointerdown',()=>{dragging=true});
  for (const name of ['pointerup','pointercancel','blur']) window.addEventListener(name,()=>{dragging=false});
  plus.addEventListener('click',()=>gestures.focus(...center(pins[active]),gestures.getScale()*1.45));
  minus.addEventListener('click',()=>gestures.zoomBy(1/1.45));
  reset.addEventListener('click',gestures.reset);
  choose(0);
})();
