// Fit one part at a time. Progress is committed on activation, independently
// of animation timing or the user returning to the map mid-flight.
const Assembly = (() => {
  let frame=0, observer;
  const meter=()=>`<div class="assembly-meter" role="progressbar" aria-label="Установлено деталей" aria-valuenow="${progress.opened}" aria-valuemin="0" aria-valuemax="${total}">
      ${quest.sectors.map((_,i)=>`<span class="${i<progress.opened?'collected':''}"></span>`).join('')}
    </div>`;
  const count=()=>`<span class="part-total"><strong>${number(progress.opened)}</strong> / ${number(total)}</span>`;
  const drawing='<canvas class="vehicle" aria-label="Модель ракеты «Восток»" role="img"></canvas>';
  function unlocked(){
    const part=quest.sectors[progress.opened];
    return `<section class="screen hangar">
      <div class="hangar-intro">
        <p class="eyebrow mono mission-label">Сборка ракеты</p>
        ${title('Сектор '+part.id+' открыт')}
      </div>
      <div class="launchpad">
        <div class="projection">${drawing}</div>
        <div class="inventory">
          <div class="inventory-line"><span>Установлено</span>${count()}</div>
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
    return `<section class="screen assembly">
      <div class="card assembly-header">
        <div class="assembly-count">
          <span class="eyebrow mono">Установлено</span>
          ${count()}
        </div>
        ${title('Сборка ракеты')}
        ${drawing}
        ${meter()}
      </div>
      <ol class="parts">
        ${quest.sectors.map(({id,part},index)=>{
          const fitted=index<progress.opened;
          const ready=index===progress.opened&&progress.ready;
          return `<li class="card ${fitted?'collected':ready?'available':'locked'}">
            <small class="eyebrow mono">Сектор ${id}</small>
            <strong>${fitted||ready?part:'Под замком'}</strong>
            <span class="part-caption">${fitted?'<span class="part-check" aria-hidden="true">✓</span> Установлена':ready?'Можно установить':'Открой сектор '+id}</span>
          </li>`;
        }).join('')}
      </ol>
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
    const draw=()=>{
      if(canvas.isConnected && !frame) VostokModel.draw(canvas,progress.opened,
        screen==='unlocked' && progress.ready ? 0 : null);
    };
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
