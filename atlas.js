// The quest state owns the selected stop. The camera survives a question,
// a return from assembly, and resizing of the Telegram viewport.
const QuestAtlas = (() => {
  const anchors = quest.sectors.map(e => quest.map.stops[e.id]);
  const partner = quest.map.partner;
  const anchor = i => i === -1 ? partner : anchors[i];
  const marks = [...anchors.keys(),-1];
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const memory = new Map();
  const variant = new URLSearchParams(location.search).get('variant');
  const layout = ['a','b','c'].includes(variant) ? variant : 'c';
  document.documentElement.dataset.layout = layout;
  const blueprint = layout==='b', compact = layout==='c';
  let overhead = blueprint, followNext = false;
  const active = () => Math.min(progress.opened, total-1);
  function reset() { memory.clear(); overhead=blueprint; followNext=false }
  function view(){
    return `<section class="screen map-screen">
      <div class="map-top">
        <div class="map-heading">
          ${title(blueprint?'Карта квеста':'Карта',compact?'visually-hidden':'map-title')}
          ${blueprint?`<div class="chart-progress" aria-hidden="true">${quest.sectors.map((s,i)=>`<i class="${sectorStatus(i)}"></i>`).join('')}</div>`:''}
        </div>
        <button type="button" class="build-link" data-action="assembly" aria-label="Сборка ракеты. Установлено ${progress.opened} из ${total}">
          Сборка <b>${number(progress.opened)}<span>/</span>${total}</b>
        </button>
      </div>
      <div class="map-art">
        <div class="map-pane" role="group" tabindex="0" aria-label="План музея. Стрелки перемещают карту, плюс и минус меняют масштаб.">
          <div class="map-world"></div>
          <div class="map-labels"></div>
        </div>
        <div class="map-nav">
          <button type="button" data-control="fit" aria-label="Показать весь маршрут">Вся карта</button>
          <button type="button" data-control="tilt"></button>
        </div>
      </div>
      <div class="map-info" aria-live="polite" aria-atomic="true"></div>
      <div class="actions">${button('К заданию', 'enter-code')}</div>
    </section>`;
  }
  function mount(){
    const area=app.querySelector('.map-art'), pane=area.querySelector('.map-pane');
    const world=pane.querySelector('.map-world'), labels=pane.querySelector('.map-labels');
    const tilt=area.querySelector('[data-control=tilt]');
    const info=app.querySelector('.map-info'), primary=app.querySelector('.primary-dock .primary');
    const topBar=app.querySelector('.map-top'),nav=area.querySelector('.map-nav');
    let sky,base,limits;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let model, width, height, unit, midY, zoom=1, dx=0, dy=0, key;
    let pins=[], captions=[], movement=0, refresh=0, disposed=false;
    const surface=document.createElement('canvas');
    world.append(surface);
    const ctx=surface.getContext('2d');
    // Do not scale up a full-floor bitmap. Keep one window in device pixels
    // and a little space around it for panning. Cap the backing store on
    // unusually large screens, irrespective of how far the user zooms.
    const maxPixels=5400000, maxSide=4096;
    let frame=null, refine=0;
    function raster(x,y,settled=false){
      const dpr=Math.min(devicePixelRatio||1,maxSide/Math.max(width,height),Math.sqrt(maxPixels/(width*height)));
      const w=Math.ceil(width*dpr),h=Math.ceil(height*dpr),scale=unit*zoom*dpr;
      const factor=frame ? scale/frame.scale : 1;
      let tx=frame ? Math.round(x*dpr-frame.x*factor) : 0;
      let ty=frame ? Math.round(y*dpr-frame.y*factor) : 0;
      const covered=frame && frame.dpr===dpr &&
        (frame.fullX || (tx<=0 && tx+surface.width*factor>=w)) &&
        (frame.fullY || (ty<=0 && ty+surface.height*factor>=h));
      cancelAnimationFrame(refine);
      if(!covered || factor>1.6 || (factor!==1 && (settled || zoom===1 || zoom===maxZoom))){
        const spare=Math.max(0,Math.min(.4,Math.sqrt(maxPixels/(w*h))-1,maxSide/Math.max(w,h)-1));
        // Keep CSS dimensions integral on 2x/3x screens. Otherwise a WebView
        // can resample one axis even when the zoom is exactly right.
        const extent=(units,size)=>Math.ceil(dpr*Math.min(
          Math.ceil((units*scale+1)/dpr),size+2*Math.floor(size*spare/2)
        ));
        const sw=extent(model.w,width),sh=extent(model.h,height);
        const fullX=sw>=model.w*scale+1,fullY=sh>=model.h*scale+1;
        if(surface.width!==sw)surface.width=sw;
        if(surface.height!==sh)surface.height=sh;
        world.style.width=sw/dpr+'px';
        world.style.height=sh/dpr+'px';
        tx=fullX ? Math.floor(x*dpr) : Math.round((w-sw)/2);
        ty=fullY ? Math.floor(y*dpr) : Math.round((h-sh)/2);
        frame={dpr,scale,x:x*dpr-tx,y:y*dpr-ty,fullX,fullY};
        model.draw(ctx,scale,frame.x,frame.y);
      }else if(factor!==1){
        // Wait for quiet frames, not a timer that could fire mid-gesture
        // when a slow WebView takes longer than usual to present a frame.
        let idle=0;
        const start=performance.now();
        function sharpen(now){
          if(disposed || refresh)return;
          if(++idle<3 || now-start<55)refine=requestAnimationFrame(sharpen);
          else raster(...screenPos([0,0]),true);
        }
        refine=requestAnimationFrame(sharpen);
      }
      const k=scale/frame.scale;
      world.style.transform='translate3d('+tx/dpr+'px,'+ty/dpr+'px,0)'+(k===1?'':' scale('+k+')');
    }
    const pointers=new Map();
    const maxZoom=5;
    const xy=({x,z})=>model.point(x,z);
    const screenPos=([x,y])=>[width/2+dx+(x-model.w/2)*unit*zoom,midY+dy+(y-model.h/2)*unit*zoom];
    function constrain(){
      // Fit mode stays centred. At high zoom a plain bounding box also
      // admits the empty corners of the isometric model. Limit the centre
      // to the actual floor surface with a small margin for edge exhibits.
      const k=unit*zoom, span=base-sky;
      const limit=(len,view)=>Math.max(0,(len*k-view)*.5+Math.min(.09,zoom-1)*view);
      const bx=limit(model.w,width),by=limit(model.h,span);
      if(zoom<=1){dx=dy=0;return}
      // Use physical stops for the limits, not the floating test marker.
      const left=Math.max(-bx,(model.w/2-limits.maxX)*k);
      const right=Math.min(bx,(model.w/2-limits.minX)*k);
      const top=Math.max(-by,(model.h/2-limits.maxY)*k);
      const bottom=Math.min(by,(model.h/2-limits.minY)*k);
      dx=clamp(dx,left,right);dy=clamp(dy,top,bottom);
      const [x,y]=model.nearestFloor(model.w/2-dx/k,model.h/2-dy/k);
      const distance=Math.hypot(x,y)*k;
      const slack=Math.min(width,span)*.07;
      if(distance>slack){
        const excess=k*(1-slack/distance);
        dx=clamp(dx-x*excess,left,right);
        dy=clamp(dy-y*excess,top,bottom);
      }
    }
    function remember(){
      if(model && unit)memory.set(key,{zoom,x:dx/unit,y:dy/unit});
    }
    // The projected distance between two exhibits can be smaller than a
    // fingertip at 1×. Separate their badges, keeping a leader to each anchor.
    let lastScale=0;
    function layoutPins(){
      const scale=unit*zoom;
      if(lastScale===scale)return;
      lastScale=scale;
      for(const pin of pins){
        pin.x=pin.pos[0]*scale;
        pin.y=pin.pos[1]*scale;
        pin.ox=0;
        pin.oy=pin.i===-1?-21:0;
      }
      for(let pass=0;pass<8;pass++){
        let moved=false;
        for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){
          const a=pins[i],b=pins[j];
          const x=a.x+a.ox-b.x-b.ox,y=a.y+a.oy-b.y-b.oy;
          const d=Math.hypot(x,y)||1, gap=b.i===-1?55:45;
          if(d>=gap-.05)continue;
          const shift=(gap-d)/d*.5;
          a.ox+=x*shift;a.oy+=y*shift;b.ox-=x*shift;b.oy-=y*shift;
          moved=true;
        }
        if(!moved)break;
      }
      for(const {el,ox,oy} of pins){
        const len=Math.hypot(ox,oy);
        el.style.setProperty('--leader',len+'px');
        el.style.setProperty('--bearing',Math.atan2(-oy,-ox)+'rad');
      }
    }
    function paint(){
      if(disposed || !width || !height)return;
      constrain();
      const [x,y]=screenPos([0,0]);
      raster(x,y);
      layoutPins();
      const occupied=[];
      for(const pin of pins){
        let [u,v]=screenPos(pin.pos);
        u+=pin.ox;v+=pin.oy;
        pin.el.style.transform='translate3d('+Math.round(u)+'px,'+Math.round(v)+'px,0) translate(-50%,-50%)';
        const half=pin.i===-1?32:20;
        const outside=u<half||u>width-half||v<sky+17||v>base-20;
        pin.el.classList.toggle('outside',outside);
        if(outside)continue;
        occupied.push([u-half,v-20,u+half,v+20]);
      }
      for(const label of captions){
        const [u,v]=screenPos(label.pos);
        const x=u+label.x,hw=label.hw;
        const y=v+label.y+(label.entry&&!overhead?28*clamp((1.6-zoom)/.6,0,1):0);
        const skip=zoom<label.min || x-hw<4 || x+hw>width-4 || y<sky+13 || y>base-12 ||
          occupied.some(([l,t,r,b])=>x+hw>l&&x-hw<r&&y+12>t&&y-12<b);
        if(label.el.hidden!==skip)label.el.hidden=skip;
        if(!skip){
          label.el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-50%)';
          occupied.push([x-hw,y-12,x+hw,y+12]);
        }
      }
    }
    function queue(){
      if(!refresh)refresh=requestAnimationFrame(()=>{refresh=0;paint()});
    }
    function moveTo(z,x,y,animate=true){
      cancelAnimationFrame(movement);
      const old=[zoom,dx,dy];
      if(!animate || reduce){zoom=z;dx=x;dy=y;paint();return}
      const start=performance.now();
      function tick(t){
        if(disposed)return;
        const p=clamp((t-start)/300,0,1),k=1-(1-p)**3;
        zoom=old[0]+(z-old[0])*k;dx=old[1]+(x-old[1])*k;dy=old[2]+(y-old[2])*k;
        paint();
        if(p<1)movement=requestAnimationFrame(tick);
      }
      movement=requestAnimationFrame(tick);
    }
    function focusPoint(i,animate=true){
      const [x,y]=xy(anchor(i));
      const z=anchor(i).temporary ? 1 : Math.max(zoom,overhead?1.9:compact?2.82:3.04);
      const lead=!overhead&&i===0?Math.min((base-sky)*.16,unit*z*9):0;
      moveTo(z,(model.w/2-x)*unit*z,(model.h/2-y)*unit*z+lead,animate);
    }
    function resize(repaint=true){
      if(disposed)return;
      const w=pane.clientWidth,h=pane.clientHeight;
      const top=compact ? info.offsetTop+info.offsetHeight : topBar.offsetTop+topBar.offsetHeight;
      const bottom=nav.offsetTop;
      if(!w||!h||bottom<=top||w===width&&h===height&&top===sky&&base===bottom)return;
      cancelAnimationFrame(movement);
      const oldUnit=unit;
      width=w;height=h;
      sky=top;base=bottom;
      midY=(sky+base)/2;
      unit=Math.min((w-50)/model.w,Math.max(104,base-sky-66)/model.h);
      frame=null;
      if(oldUnit){dx*=unit/oldUnit;dy*=unit/oldUnit}
      if(repaint)paint();
    }
    const statusText=i=>i===-1?'Партнёр':i===active()&&progress.ready?'Деталь получена':({active:'Текущее задание',locked:'Закрыто',opened:'Пройдено'})[sectorStatus(i)];
    const name=i=>i===-1?partner.name:quest.sectors[i].name;
    function prepare(viewMode){
      key=overhead;
      model=MuseumView.make(overhead);
      lastScale=0;
      labels.replaceChildren();
      pins=marks.map(i=>{
        const el=document.createElement('button');
        el.type='button';el.dataset.pin=i;
        el.className='map-pin '+(i===-1?'partner-pin':sectorStatus(i));
        if(anchor(i).temporary)el.classList.add('temporary');
        el.setAttribute('aria-label',i===-1?name(i):quest.sectors[i].id+' · '+name(i)+' · '+statusText(i));
        const badge=document.createElement('span');
        badge.textContent=i===-1?'realme':quest.sectors[i].id;el.append(badge);
        if(i===-1){
          const room=document.createElement('i');room.className='partner-room';room.setAttribute('aria-hidden','true');
          el.append(room);
        }
        labels.append(el);
        return {el,i,pos:xy(anchor(i))};
      });
      const fixed=pins.filter(p=>!anchor(p.i).temporary);
      const xs=fixed.map(p=>p.pos[0]),ys=fixed.map(p=>p.pos[1]);
      limits={minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
      const names=[
        ['Кафе',8.8,-60.5,-21,0,1,'#e6d6bc'],
        ['Вход / кассы',-6,53,0,0,1,'#e6d6bc'],
        ['Утро эры',-13,25,-30,3,1.35,'#f0b898'],
        ['Творцы',20,8,2,34,1.35,'#edcb6e'],
        ['Кинозал',0,3,-4,-1,1.4,'#c9bce4'],
        ['Станция «Мир»',1,-44,0,15,1.45,'#9cc4ea'],
        ['Луна и планеты',-22,-46,-6,-2,1.6,'#bdb0ea'],
        ['Космический парк',21,-30,16,-2,1.65,'#b5d592'],
        ['Класс',-30,4,0,0,1.7,'#e6d6bc']
      ];
      captions=names.map(([text,x,z,ox,oy,min,color])=>{
        const el=document.createElement('span');el.textContent=text;el.className='map-place';
        el.style.setProperty('--spot',color);
        labels.append(el);return {el,pos:model.point(x,z),x:ox,y:oy,min,entry:text==='Вход / кассы',hw:el.offsetWidth/2+3};
      });
      tilt.textContent=overhead?'3D':'2D';tilt.setAttribute('aria-label',overhead?'Показать объёмную карту':'Посмотреть сверху');
      const saved=memory.get(key);
      zoom=saved?.zoom||1;dx=dy=0;width=height=unit=0;
      resize(false);
      if(viewMode==='fit')moveTo(1,0,0,false);
      else if(viewMode==='focus' || (!saved && !overhead))focusPoint(selected,false);
      else {
        if(saved){dx=saved.x*unit;dy=saved.y*unit}
        paint();
      }
    }
    function detail(){
      const isPartner=selected===-1;
      const displayName=isPartner?'Комната <span class="partner-name">realme</span>':bindShortWords(name(selected));
      info.innerHTML=`<h2>${displayName}</h2>`;
      const done=progress.opened===total, here=selected===active();
      primary.dataset.action=done?'mission':here?'enter-code':'active-sector';
      primary.textContent=bindShortWords(done?'Перейти в ЦУП':!here?'К текущему заданию':progress.ready?'К сборке ракеты':progress.pending?'Открыть сектор':'К заданию');
      for(const {el,i} of pins)el.setAttribute('aria-pressed',String(i===selected));
    }
    function select(i,focus=false){
      if(!anchor(i))return;
      selected=i;
      detail();
      const el=pins.find(p=>p.i===i)?.el;
      if(focus){focusPoint(i);el?.focus({preventScroll:true})}
    }
    const control=(act)=>{
      if(act==='fit')moveTo(1,0,0);
      if(act==='tilt'){
        const full=zoom===1&&!dx&&!dy;
        remember();overhead=!overhead;
        prepare(full?'fit':'focus');detail();
      }
      if(act==='more'||act==='less'){
        const z=clamp(zoom*(act==='more'?1.45:1/1.45),1,maxZoom);
        if(z===1){moveTo(1,0,0);return}
        const [u,v]=screenPos(xy(anchor(selected)));
        const usePin=u>0&&u<width&&v>sky&&v<base;
        const [x,y]=usePin?xy(anchor(selected)):[model.w/2-dx/(unit*zoom),model.h/2-dy/(unit*zoom)];
        moveTo(z,(model.w/2-x)*z*unit,(model.h/2-y)*z*unit);
      }
    };
    // A native fling can swallow the first click after a fast drag on mobile.
    // Activate map controls from a clean touch release in that case, while
    // regular clicks (mouse, keyboard, screen readers) remain native.
    const taps=new Map();
    area.addEventListener('pointerdown',ev=>{
      if(ev.pointerType!=='touch')return;
      const button=ev.target.closest('button');
      if(!ev.isPrimary){taps.clear();return}
      if(button)taps.set(ev.pointerId,{button,x:ev.clientX,y:ev.clientY});
    },true);
    area.addEventListener('pointermove',ev=>{
      const tap=taps.get(ev.pointerId);
      if(tap&&Math.hypot(ev.clientX-tap.x,ev.clientY-tap.y)>5)taps.delete(ev.pointerId);
    },true);
    area.addEventListener('pointercancel',ev=>taps.delete(ev.pointerId),true);
    // On compact screens the 44px touch targets can overlap. Resolve the
    // shared area by distance, independent of the selected pin's z-index.
    function nearestPin(button,event){
      if(!button.hasAttribute('data-pin')||button.dataset.pin==='-1')return button;
      const rect=pane.getBoundingClientRect();
      let nearest=button,best=Infinity;
      for(const pin of pins){
        if(pin.i===-1)continue;
        const [u,v]=screenPos(pin.pos);
        const x=event.clientX-rect.left-u-pin.ox,y=event.clientY-rect.top-v-pin.oy,d=x*x+y*y;
        if(Math.max(Math.abs(x),Math.abs(y))<=22&&d<best){nearest=pin.el;best=d}
      }
      return nearest;
    }
    const touchTime=new WeakMap();
    area.addEventListener('pointerup',ev=>{
      const tap=taps.get(ev.pointerId);taps.delete(ev.pointerId);
      if(!tap || !tap.button.contains(ev.target) || tap.button.disabled || (pane.contains(tap.button)&&dragged))return;
      touchTime.set(tap.button,performance.now());
      nearestPin(tap.button,ev).click();
    });
    area.addEventListener('click',ev=>{
      const last=touchTime.get(ev.target.closest('button'));
      if(last && ev.detail>0 && performance.now()-last<500)ev.stopImmediatePropagation();
    },true);
    area.addEventListener('click',ev=>{
      const b=ev.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-control'))control(b.dataset.control);
      if(b.hasAttribute('data-pin')){
        const pin=ev.detail?nearestPin(b,ev):b;
        select(+pin.dataset.pin);
      }
    });
    let gesture=null, dragged=false, lastPress=0;
    function metrics(){
      const [p,q]=pointers.values();
      return !q?{x:p.x,y:p.y,d:1}:{x:(p.x+q.x)/2,y:(p.y+q.y)/2,d:Math.max(1,Math.hypot(p.x-q.x,p.y-q.y))};
    }
    function begin(){
      gesture={...metrics(),dx,dy,zoom};
    }
    function local(ev){
      const r=pane.getBoundingClientRect();
      return {x:ev.clientX-r.left-width/2,y:ev.clientY-r.top-midY};
    }
    pane.addEventListener('pointerdown',ev=>{
      if(ev.button!==0||pointers.size>=2)return;
      cancelAnimationFrame(movement);
      if(!pointers.size)dragged=false;
      // Capture on the original control so a short tap remains a real click.
      const target=ev.target.closest('button')||pane;
      target.setPointerCapture(ev.pointerId);
      pointers.set(ev.pointerId,local(ev));
      if(pointers.size===2)dragged=true;
      begin();
    });
    pane.addEventListener('pointermove',ev=>{
      if(!pointers.has(ev.pointerId))return;
      pointers.set(ev.pointerId,local(ev));
      const m=metrics();
      if(!dragged&&Math.hypot(m.x-gesture.x,m.y-gesture.y)<5)return;
      dragged=true;pane.classList.add('moving');
      zoom=clamp(gesture.zoom*m.d/gesture.d,1,maxZoom);
      dx=m.x-(gesture.x-gesture.dx)*zoom/gesture.zoom;
      dy=m.y-(gesture.y-gesture.dy)*zoom/gesture.zoom;
      const rawX=dx,rawY=dy;
      constrain();
      // Rebase the drag at a boundary so reversing direction works immediately.
      if(pointers.size===1&&(Math.abs(rawX-dx)>.1||Math.abs(rawY-dy)>.1))begin();
      queue();
    });
    const finish=ev=>{
      if(!pointers.delete(ev.pointerId))return;
      if(zoom===1&&gesture.zoom>1){dx=dy=0;queue()}
      if(pointers.size)begin();
      else {
        pane.classList.remove('moving');
        if(!dragged&&ev.type==='pointerup'&&!ev.target.closest('button')){
          const now=performance.now();
          if(lastPress&&now-lastPress<300){const {x,y}=local(ev);if(zoom>1.3)moveTo(1,0,0);else moveTo(2,(dx-x)*2/zoom,(dy-y)*2/zoom);lastPress=0}
          else lastPress=now;
        }
      }
    };
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])pane.addEventListener(ev,finish);
    pane.addEventListener('click',event=>{
      if(dragged&&event.detail!==0){event.preventDefault();event.stopPropagation()}
    },true);
    pane.addEventListener('wheel',ev=>{
      ev.preventDefault();cancelAnimationFrame(movement);
      const {x,y}=local(ev),factor=ev.deltaMode===1?16:ev.deltaMode===2?height:1;
      const z=clamp(zoom*Math.exp(-ev.deltaY*factor*.0024),1,maxZoom);
      dx=z===1?0:x-(x-dx)*z/zoom;dy=z===1?0:y-(y-dy)*z/zoom;
      zoom=z;constrain();queue();
    },{passive:false});
    pane.addEventListener('keydown',ev=>{
      if(ev.key==='+'||ev.key==='=')control('more');
      else if(ev.key==='-')control('less');
      else if(ev.key==='0')control('fit');
      else if(ev.key.startsWith('Arrow')){
        cancelAnimationFrame(movement);
        dx+=ev.key==='ArrowRight'?-42:ev.key==='ArrowLeft'?42:0;
        dy+=ev.key==='ArrowDown'?-42:ev.key==='ArrowUp'?42:0;queue();
      }else return;
      ev.preventDefault();
    });
    labels.addEventListener('focusin',ev=>{
      const pin=pins.find(p=>p.el===ev.target);
      if(!pin||pointers.size||!pin.el.matches(':focus-visible'))return;
      const [u,v]=screenPos(pin.pos);
      if(pin.el.classList.contains('outside')||u<32||u>width-32||v<sky+22||v>base-22)focusPoint(pin.i,false);
    });
    const follow=followNext && (!blueprint || (memory.get(overhead)?.zoom||1)!==1);
    prepare(follow?'focus':'restore');detail();
    followNext=false;
    const observer=new ResizeObserver(resize);
    for(const element of [pane,topBar,nav,info,primary])observer.observe(element);
    return {select,dispose(){
      remember();disposed=true;observer.disconnect();
      cancelAnimationFrame(refine);
      surface.width=surface.height=0;
      cancelAnimationFrame(movement);cancelAnimationFrame(refresh);
    }};
  }
  return {view,mount,reset,follow(){followNext=true}};
})();
