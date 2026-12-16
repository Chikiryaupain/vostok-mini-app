'use strict';

// Coordinates are local to the viewport. Only focus() takes fractions of the plan.
function createMapGestures(viewport, world, options = {}) {
  const maxScale = 3.5;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  const limit = (pos, space) => space >= 0 ? space / 2 : clamp(pos, space, 0);
  const cleanup = [];
  function listen(node, type, fn, config) {
    node.addEventListener(type, fn, config);
    cleanup.push(() => node.removeEventListener(type, fn, config));
  }
  const original = {
    touch: viewport.style.touchAction,
    scale: viewport.style.getPropertyValue('--map-scale'),
    world: ['left','top','transformOrigin','transform'].map(key => [key, world.style[key]])
  };
  Object.assign(world.style, {left:'0', top:'0', transformOrigin:'0 0'});
  const points = new Map();
  let w = 0, h = 0, mapW = 0, mapH = 0;
  let current = {x:0, y:0, scale:1}, target = current;
  let frame = 0, anchor = null, moved = false, wheelActive = false, blockClickUntil = 0;
  const center = () => ({x:w/2, y:h/2});
  const local = event => {
    const r = viewport.getBoundingClientRect();
    return {x:event.clientX - r.left - viewport.clientLeft, y:event.clientY - r.top - viewport.clientTop};
  };
  const constrain = ({x,y,scale}) => ({
    x:limit(x,w-mapW*scale), y:limit(y,h-mapH*scale), scale
  });
  function paint(value) {
    current = constrain(value);
    const {x,y,scale} = current;
    world.style.transform = 'translate3d('+x+'px,'+y+'px,0) scale('+scale+')';
    viewport.style.setProperty('--map-scale',scale);
    viewport.style.touchAction = scale > 1 ? 'none' : 'pan-y';
    options.onChange?.({scale,x,y});
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    target = current;
  }
  function animate(next, duration = 240) {
    stop();
    target = constrain(next);
    if (reduced.matches || !duration) return paint(target);
    const from = current, start = performance.now();
    function tick(now) {
      const t = clamp((now-start)/duration,0,1);
      if (t >= 1) {
        frame = 0;
        paint(target);
        return;
      }
      const ease = 1 - (1-t)**3;
      const lerp = key => from[key] + (target[key]-from[key])*ease;
      paint({x:lerp('x'), y:lerp('y'), scale:lerp('scale')});
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  function focus(x, y, scale = current.scale) {
    scale = clamp(scale,1,maxScale);
    animate({x:w/2-x*mapW*scale, y:h/2-y*mapH*scale, scale});
  }
  function zoomBy(factor, pivot = center(), duration) {
    const scale = clamp(target.scale*factor,1,maxScale);
    const ratio = scale/current.scale;
    animate({scale, x:pivot.x-(pivot.x-current.x)*ratio, y:pivot.y-(pivot.y-current.y)*ratio},duration);
  }
  function resize() {
    const width = viewport.clientWidth, height = viewport.clientHeight;
    const planW = world.offsetWidth, planH = world.offsetHeight;
    if (!width || !height || !planW || !planH) return;
    if (w === width && h === height && mapW === planW && mapH === planH) return;
    stop();
    const {x,y,scale} = current;
    const u = mapW ? (w/2-x)/(mapW*scale) : .5;
    const v = mapH ? (h/2-y)/(mapH*scale) : .5;
    w = width;
    h = height;
    mapW = planW;
    mapH = planH;
    paint({x:w/2-u*mapW*scale, y:h/2-v*mapH*scale, scale});
    target = current;
    anchor = null;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);
  observer.observe(world);
  resize();

  function measure() {
    const [a,b] = points.values();
    if (!b) return a;
    return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function reanchor() {
    anchor = points.size ? {...measure(), view:current} : null;
  }
  const isControl = event => {
    const button = event.target.closest('button,a,input,select,textarea');
    return button && !world.contains(button);
  };
  function down(event) {
    if (event.button !== 0 || isControl(event) || points.size >= 2) return;
    if (event.pointerType === 'mouse') wheelActive = true;
    if (!points.size) {
      moved = false;
      blockClickUntil = 0;
    }
    stop();
    points.set(event.pointerId,local(event));
    if (points.size === 2) moved = true;
    reanchor();
  }
  function move(event) {
    if (!points.has(event.pointerId)) return;
    points.set(event.pointerId,local(event));
    if (!anchor) return reanchor();
    const point = measure();
    if (!moved && Math.hypot(point.x-anchor.x,point.y-anchor.y) < 5) return;
    moved = true;
    if (points.size === 1 && current.scale === 1) return;
    if (!viewport.hasPointerCapture(event.pointerId)) {
      try { viewport.setPointerCapture(event.pointerId); } catch { /* pointer ended */ }
    }
    const {view} = anchor;
    const scale = point.distance ? clamp(view.scale*point.distance/anchor.distance,1,maxScale) : view.scale;
    paint({
      scale,
      x:point.x-(anchor.x-view.x)*scale/view.scale,
      y:point.y-(anchor.y-view.y)*scale/view.scale
    });
    target = current;
  }
  function up(event) {
    if (!points.delete(event.pointerId)) return;
    if (moved) blockClickUntil = performance.now()+450;
    reanchor();
  }
  listen(viewport,'pointerdown',down);
  listen(window,'pointermove',move,{passive:true});
  listen(window,'pointerup',up);
  listen(window,'pointercancel',up);
  listen(window,'blur',() => {
    points.clear();
    wheelActive = false;
    anchor = null;
  });
  listen(viewport,'dragstart',e => e.preventDefault());
  listen(viewport,'click',e => {
    if (e.detail && performance.now()<blockClickUntil && !isControl(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },true);
  // iOS may also emit a native page zoom while we handle both pointers.
  listen(viewport,'gesturestart',e => e.preventDefault(),{passive:false});
  listen(viewport,'touchmove',e => {
    if (e.cancelable && (e.touches.length > 1 || current.scale > 1)) e.preventDefault();
  },{passive:false});
  listen(viewport,'pointerleave',e => {
    if (e.pointerType === 'mouse') wheelActive = false;
  });
  listen(viewport,'wheel',e => {
    if (!e.cancelable || !e.deltaY || points.size || (!e.ctrlKey && !wheelActive)) return;
    if (!e.ctrlKey && target.scale === 1 && e.deltaY > 0) return;
    e.preventDefault();
    const delta = e.deltaY*(e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1);
    zoomBy(Math.exp(clamp(-delta*.0025,-.5,.5)),local(e),155);
  },{passive:false});

  return {
    reset() { wheelActive = false; focus(.5,.5,1); },
    zoomBy, focus,
    getScale:() => current.scale,
    destroy() {
      observer.disconnect();
      cleanup.forEach(remove => remove());
      stop();
      viewport.style.touchAction = original.touch;
      viewport.style.setProperty('--map-scale',original.scale);
      for (const [key,value] of original.world) world.style[key] = value;
    }
  };
}
