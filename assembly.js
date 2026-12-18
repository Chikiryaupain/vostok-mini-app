// Fit one part at a time. Progress is committed on activation, independently
// of animation timing or the user returning to the map mid-flight.
const Assembly = (() => {
  let frame=0, observer;
  const inspected = () => Math.min(progress.opened,total-1);
  function status(index) {
    if(index<progress.opened)return 'Установлена';
    if(index===progress.opened && progress.ready)return 'К установке';
    return 'Ещё не получена';
  }
  const meter=()=>`<div class="assembly-meter" role="progressbar" aria-label="Установлено деталей" aria-valuenow="${progress.opened}" aria-valuemin="0" aria-valuemax="${total}">
      ${quest.sectors.map((_,i)=>`<span class="${i<progress.opened?'collected':''}"></span>`).join('')}
    </div>`;
  const count=()=>`<span class="part-total"><strong>${number(progress.opened)}</strong> / ${number(total)}</span>`;
  const drawing='<canvas class="vehicle" aria-label="Модель ракеты «Восток»" role="img"></canvas>';
  function unlocked(){
    const part=quest.sectors[progress.opened];
    return `<section class="screen hangar">
      <div class="hangar-intro">
        ${title('Сектор '+part.id+' открыт')}
      </div>
      <div class="launchpad">
        <div class="projection">${drawing}</div>
        <div class="inventory">
          <div class="inventory-line">${count()}</div>
          ${meter()}
        </div>
      </div>
      <div class="payload" aria-live="polite">
        <div class="eyebrow mono">Новая деталь</div>
        <h2>${part.part}</h2>
      </div>
      <div class="actions">${button('Установить деталь','install')}</div>
    </section>`;
  }
  function overview(){
    const current=inspected();
    return `<section class="screen assembly blueprint">
      <div class="hangar-heading">
        ${title('Сборка ракеты')}
        <div class="hangar-count"><span class="visually-hidden">Собрано деталей </span>${count()}</div>
      </div>
      <div class="drawing-board">
        ${drawing}
        <div class="blueprint-measure" aria-hidden="true"></div>
        <div class="part-readout" aria-live="polite" aria-atomic="true">
          <div class="eyebrow mono"><span>Деталь ${quest.sectors[current].id}</span></div>
          <h2>${quest.sectors[current].part}</h2>
        </div>
      </div>
      <div class="assembly-meter select-parts" role="group" aria-label="Детали ракеты">
        ${quest.sectors.map(({id,part},index)=>`<button type="button" class="${index<progress.opened?'collected':''}"
          data-part="${index}" aria-pressed="${index===current}" aria-label="Деталь ${id}. ${part}. ${status(index)}">${id}</button>`).join('')}
      </div>
      <div class="actions">${progress.ready?button('К установке детали','resume-install'):button('Вернуться к карте','map')}</div>
    </section>`;
  }
  function dispose(){
    cancelAnimationFrame(frame);
    frame=0;
    observer?.disconnect();
  }
  function mount(){
    const canvas=app.querySelector('.vehicle');
    let inspection=screen==='assembly' ? inspected() : null;
    const draw=()=>{
      if(canvas.isConnected && !frame) VostokModel.draw(canvas,progress.opened,
        screen==='unlocked' && progress.ready ? 0 : null, inspection);
    };
    if(inspection!==null){
      const buttons=[...app.querySelectorAll('[data-part]')];
      const readout=app.querySelector('.part-readout');
      function inspect(i){
        const part=quest.sectors[i];
        buttons[inspection].setAttribute('aria-pressed','false');
        inspection=i;
        buttons[i].setAttribute('aria-pressed','true');
        readout.querySelector('span').textContent='Деталь '+part.id;
        readout.querySelector('h2').textContent=part.part;
        canvas.setAttribute('aria-label','Ракета «Восток». '+part.part);
        const scroll=readout.closest('.screen-scroll');
        const label=readout.getBoundingClientRect();
        const view=scroll.getBoundingClientRect();
        if (label.top < view.top) scroll.scrollTop+=label.top-view.top;
        else if (label.bottom > view.bottom) scroll.scrollTop+=label.bottom-view.bottom;
        draw();
      }
      buttons.forEach((b,i)=>{
        b.addEventListener('click',()=>inspect(i));
        b.addEventListener('keydown',e=>{
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
          e.preventDefault();
          const next=e.key==='Home'?0:e.key==='End'?total-1:(i+total+(e.key==='ArrowRight'?1:-1))%total;
          buttons[next].focus();inspect(next);
        });
      });
    }
    observer=new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
  }
  function install(){
    const canvas=app.querySelector('.hangar .vehicle');
    const primary=app.querySelector('[data-action="install"]');
    if(!canvas||!primary||primary.disabled||!progress.ready)return;
    const before=progress.opened;
    const part=quest.sectors[before];
    progress.opened++;
    progress.ready=false;
    selected=Math.min(progress.opened,total-1);
    QuestAtlas.follow();
    save();
    const done=progress.opened===total;
    const payload=app.querySelector('.payload .eyebrow');
    primary.disabled=true;
    primary.textContent='Устанавливаем…';
    payload.textContent='Идёт стыковка';
    haptic('light');
    const start=performance.now();
    const duration=!previewMotion&&matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 950;
    function tick(time){
      if(!canvas.isConnected)return;
      const t=Math.max(0,Math.min(1,(time-start)/duration));
      VostokModel.draw(canvas,before,t);
      if(t<1){frame=requestAnimationFrame(tick);return}
      frame=0;
      const strip=app.querySelector('.assembly-meter');
      strip.children[before].classList.add('collected');
      strip.setAttribute('aria-valuenow',progress.opened);
      app.querySelector('.part-total strong').textContent=number(progress.opened);
      app.querySelector('.hangar').classList.add('installed');
      payload.textContent=done?'Все детали установлены':'Деталь установлена';
      if(done)app.querySelector('.payload h2').textContent='«Восток» готов к старту';
      app.querySelector('.hangar h1').textContent=done?'Ракета собрана':'Сектор '+part.id+' открыт';
      primary.dataset.action=done?'mission':'next-sector';
      primary.textContent=done?'Перейти в ЦУП':'К следующему сектору';
      primary.disabled=false;
      haptic('success',22);
    }
    frame=requestAnimationFrame(tick);
  }
  return {unlocked,overview,mount,dispose,install};
})();
