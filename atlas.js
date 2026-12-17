// The quest state owns the selected stop. The camera survives a question,
// a return from assembly, and resizing of the Telegram viewport.
const QuestAtlas = (() => {
  const anchors = quest.sectors.map(e => quest.map.stops[e.id]);
  const partner = quest.map.partner;
  const anchor = i => i === -1 ? partner : anchors[i];
  const marks = [...anchors.keys(),-1];
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const memory = new Map();
  let overhead = false, followNext = false;
  const active = () => Math.min(progress.opened, total-1);
  function reset() { memory.clear(); overhead=false; followNext=false }
  function view(){
    return `<section class="screen map-screen">
      <div class="map-top">
        ${title('Карта квеста','map-title')}
        <button type="button" class="build-link" data-action="assembly" aria-label="Сборка ракеты. Установлено ${progress.opened} из ${total}">
          Сборка <b>${progress.opened}/${total}</b>
        </button>
      </div>
      <div class="map-art">
        <div class="map-toolbar" role="group" aria-label="Вид маршрута">
          <button type="button" class="chart-toggle" aria-pressed="true" aria-controls="route-chart">Карта</button>
          <button type="button" class="list-toggle" aria-pressed="false" aria-controls="route-list">Список</button>
        </div>
        <div id="route-chart" class="map-pane" role="group" tabindex="0" aria-label="План музея. Стрелки перемещают карту, плюс и минус меняют масштаб.">
          <div class="map-world"></div>
          <div class="map-labels"></div>
        </div>
        <div class="map-nav">
          <div class="map-zoom">
            <button type="button" data-control="more" aria-label="Приблизить">+</button>
            <button type="button" data-control="less" aria-label="Отдалить">−</button>
          </div>
          <button type="button" data-control="fit" aria-label="Показать весь маршрут">Вся карта</button>
          <button type="button" data-control="tilt"></button>
        </div>
        <div id="route-list" class="route-list" hidden></div>
      </div>
      <div class="map-info" aria-live="polite" aria-atomic="true"></div>
      <div class="actions">${button('К заданию', 'enter-code')}</div>
    </section>`;
  }
  function mount(){
    const area=app.querySelector('.map-art'), pane=area.querySelector('.map-pane');
    const world=pane.querySelector('.map-world'), labels=pane.querySelector('.map-labels');
    const list=area.querySelector('#route-list'), toggle=area.querySelector('.list-toggle');
    const chart=area.querySelector('.chart-toggle');
    const nav=area.querySelector('.map-nav'), tilt=nav.querySelector('[data-control=tilt]');
    const more=nav.querySelector('[data-control=more]'), less=nav.querySelector('[data-control=less]');
    const info=app.querySelector('.map-info'), primary=app.querySelector('.primary-dock .primary');
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let model, width, height, unit, midY, zoom=1, dx=0, dy=0, key;
    let pins=[], captions=[], movement=0, refresh=0, onList=false, disposed=false;
    const surface=document.createElement('canvas');
    world.append(surface);
    let quality=0;
    function raster(){
      // Downsample the projected geometry at the display resolution. A few
      // discrete detail levels keep the small walls crisp without painting
      // tens of thousands of triangles on every movement.
      const k=Math.min(model.canvas.width/model.w,unit*Math.min(2.5,devicePixelRatio||1)*(zoom>2.25?4:zoom>1.25?2:1));
      if(k===quality)return;
      quality=k;
      surface.width=Math.round(model.w*k);
      surface.height=Math.round(model.h*k);
      const ctx=surface.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(model.canvas,0,0,surface.width,surface.height);
    }
    const pointers=new Map();
    const maxZoom=5;
    const xy=({x,y})=>model.point(x,y);
    const screenPos=([x,y])=>[width/2+dx+(x-model.w/2)*unit*zoom,midY+dy+(y-model.h/2)*unit*zoom];
    function constrain(){
      const boundX=(model.w*unit*zoom+width)*.5-width*.30;
      const boundY=(model.h*unit*zoom+height)*.5-height*.34;
      dx=clamp(dx,-boundX,boundX);
      dy=clamp(dy,-boundY,boundY);
    }
    function remember(){
      if(model && unit)memory.set(key,{zoom,x:dx/unit,y:dy/unit});
    }
    function paint(){
      if(disposed || !width || !height)return;
      constrain();
      const [x,y]=screenPos([0,0]);
      raster();
      world.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+zoom+')';
      const occupied=[[0,0,width,56],[width-62,height-108,width,height],[0,height-54,160,height]];
      for(const pin of pins){
        let [u,v]=screenPos(pin.pos);
        if(pin.i===-1)u+=53;
        pin.el.style.transform='translate3d('+Math.round(u)+'px,'+Math.round(v)+'px,0) translate(-50%,-50%)';
        const half=pin.i===-1?36:20;
        occupied.push([u-half,v-20,u+half,v+20]);
      }
      for(const label of captions){
        const [u,v]=screenPos(label.pos);
        const x=u+label.x,y=v+label.y,hw=label.hw;
        const skip=zoom<label.min || x-hw<4 || x+hw>width-4 || y<13 || y>height-12 ||
          occupied.some(([l,t,r,b])=>x+hw>l&&x-hw<r&&y+12>t&&y-12<b);
        if(label.el.hidden!==skip)label.el.hidden=skip;
        if(!skip){
          label.el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-50%)';
          occupied.push([x-hw,y-12,x+hw,y+12]);
        }
      }
      more.disabled=zoom>=maxZoom-.001;
      less.disabled=zoom<=1.001;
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
      const [x,y]=xy(anchor(i)),z=Math.max(zoom,1.75);
      moveTo(z,(model.w/2-x)*unit*z,(model.h/2-y)*unit*z,animate);
    }
    function resize(){
      if(onList||disposed)return;
      const w=pane.clientWidth,h=pane.clientHeight;
      if(!w||!h||w===width&&h===height)return;
      cancelAnimationFrame(movement);
      const oldUnit=unit;
      width=w;height=h;
      const top=h<375?56:65,bottom=h<375?50:48;
      midY=(h+top-bottom)/2;
      unit=Math.min((w-26)/model.w,(h-top-bottom)/model.h);
      const entrance=captions.find(label=>label.el.classList.contains('map-entry'));
      if(entrance){
        const edge=w/2+(entrance.pos[0]-model.w/2)*unit;
        entrance.x=overhead?Math.max(36,Math.ceil(188-edge)):36;
        entrance.el.style.setProperty('--leader',entrance.x-21+'px');
      }
      world.style.width=model.w*unit+'px';world.style.height=model.h*unit+'px';
      if(oldUnit){dx*=unit/oldUnit;dy*=unit/oldUnit}
      paint();
    }
    const statusText=i=>i===-1?'Партнёр':i===active()&&progress.ready?'Деталь получена':({active:'Текущее задание',locked:'Закрыто',opened:'Пройдено'})[sectorStatus(i)];
    const name=i=>i===-1?partner.name:quest.sectors[i].name;
    function prepare(){
      key=overhead;
      model=MuseumView.make(overhead);
      quality=0;
      labels.replaceChildren();
      pins=marks.map(i=>{
        const el=document.createElement('button');
        el.type='button';el.dataset.pin=i;
        el.className='map-pin '+(i===-1?'partner-pin':sectorStatus(i));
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
      const names=[
        ['Кафе',165,-4,-27,1,1],['Вход',117,648,36,0,1],
        ['ЦУП',248,59,1,0,1],['Творцы',229,545,0,8,1.25],
        ['Утро эры',32,529,-5,0,1.4],['Станция «Мир»',102,275,-25,-2,1.6],
        ['Луна и планеты',144,114,-12,-12,1.65],['Космический парк',378,464,0,8,1.5]
      ];
      captions=names.map(([text,x,z,ox,oy,min])=>{
        const el=document.createElement('span');el.textContent=text;el.className='map-place';
        if(text==='Вход')el.classList.add('map-entry');
        labels.append(el);return {el,pos:model.point(x,z),x:ox,y:oy,min,hw:el.offsetWidth/2+3};
      });
      tilt.textContent=overhead?'3D':'2D';tilt.setAttribute('aria-label',overhead?'Показать объёмную карту':'Посмотреть сверху');
      const saved=memory.get(key);
      zoom=saved?.zoom||1;dx=dy=0;width=height=unit=0;
      resize();
      if(saved){dx=saved.x*unit;dy=saved.y*unit;paint()}
    }
    function detail(){
      // An exhibit's data stays separate from the position of its pin.
      const item=anchor(selected), isPartner=selected===-1;
      const caption=isPartner?'Зона партнёра':statusText(selected);
      const status=isPartner?'':quest.sectors[selected].id+' / '+number(total);
      const photo=isPartner?'./assets/realme-pair.png':exhibitPhoto(quest.sectors[selected].id);
      info.innerHTML=`<div class="stop-copy">
        <div class="eyebrow map-caption"><span>${caption}</span> <b>${status}</b></div>
        <h2>${isPartner?'Комната <span class="partner-name">realme</span>':bindShortWords(name(selected))}</h2>
        <p class="map-location">${bindShortWords(item.location)}</p>
      </div><img class="stop-image${isPartner?' partner-image':''}" src="${photo}" alt="">`;
      const done=progress.opened===total, here=selected===active();
      primary.dataset.action=done?'mission':here?'enter-code':'active-sector';
      primary.textContent=bindShortWords(done?'Перейти в ЦУП':!here?'К текущему заданию':progress.ready?'К сборке ракеты':progress.pending?'Открыть сектор':'К заданию');
      for(const {el,i} of pins)el.setAttribute('aria-pressed',String(i===selected));
    }
    function closeList(){
      if(!onList)return false;
      onList=false;list.hidden=true;pane.hidden=nav.hidden=false;
      chart.setAttribute('aria-pressed','true');toggle.setAttribute('aria-pressed','false');
      resize();paint();return true;
    }
    function select(i,focus=false){
      if(!anchor(i))return;
      const fromList=closeList();
      selected=i;
      detail();
      const el=pins.find(p=>p.i===i)?.el;
      if(focus||fromList){focusPoint(i);el?.focus({preventScroll:true})}
    }
    function showList(){
      if(onList)return;
      onList=true;pane.hidden=nav.hidden=true;
      chart.setAttribute('aria-pressed','false');toggle.setAttribute('aria-pressed','true');
      list.hidden=false;
      list.innerHTML=marks.map(i=>`<button type="button" data-jump="${i}" aria-pressed="${selected===i}">
        <strong>${i===-1?'R':quest.sectors[i].id}</strong><span>${bindShortWords(name(i))}
        <small>${statusText(i)}</small></span></button>`).join('');
      const current=list.querySelector('[aria-pressed=true]');
      const visibleRows=Math.floor(list.clientHeight/current.offsetHeight);
      list.scrollTop=Math.max(0, current.offsetTop-Math.floor(visibleRows/2)*current.offsetHeight);
    }
    chart.addEventListener('click',closeList);
    toggle.addEventListener('click',showList);
    const control=(act)=>{
      if(act==='fit')moveTo(1,0,0);
      if(act==='tilt'){
        remember();overhead=!overhead;prepare();detail();
      }
      if(act==='more'||act==='less'){
        const z=clamp(zoom*(act==='more'?1.45:1/1.45),1,maxZoom);
        if(z===1){moveTo(1,0,0);return}
        const [u,v]=screenPos(xy(anchor(selected)));
        const usePin=u>0&&u<width&&v>50&&v<height-10;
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
      if(button && !list.contains(button))taps.set(ev.pointerId,{button,x:ev.clientX,y:ev.clientY});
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
        const x=event.clientX-rect.left-u,y=event.clientY-rect.top-v,d=x*x+y*y;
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
      if(b.hasAttribute('data-jump'))select(+b.dataset.jump,true);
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
      constrain();queue();
    });
    const finish=ev=>{
      if(!pointers.delete(ev.pointerId))return;
      if(pointers.size)begin();
      else {
        pane.classList.remove('moving');
        if(!dragged&&ev.type==='pointerup'&&!ev.target.closest('button')){
          const now=performance.now();
          if(now-lastPress<300){const {x,y}=local(ev);if(zoom>1.3)moveTo(1,0,0);else moveTo(2,(dx-x)*2/zoom,(dy-y)*2/zoom);lastPress=0}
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
      if(!pin||!pin.el.matches(':focus-visible'))return;
      const [u,v]=screenPos(pin.pos);
      if(u<22||u>width-22||v<80||v>height-52)focusPoint(pin.i,false);
    });
    prepare();detail();
    if(followNext){if(zoom>1||dx||dy)focusPoint(selected,false);followNext=false}
    const observer=new ResizeObserver(resize);observer.observe(pane);
    return {select,closeList,dispose(){
      remember();disposed=true;observer.disconnect();
      cancelAnimationFrame(movement);cancelAnimationFrame(refresh);
    }};
  }
  return {view,mount,reset,follow(){followNext=true}};
})();
