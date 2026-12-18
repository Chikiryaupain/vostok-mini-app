const app = document.querySelector('#app');
const telegram = window.Telegram?.WebApp;
const inTelegram = Boolean(telegram?.initData);
const telegramUser = telegram?.initDataUnsafe?.user?.id;
const storageKey = 'vostok-quest.v1' + (telegramUser ? '.' + telegramUser : '');
// Set to null after the playtest to use the individual exhibit codes in quest.js.
const testAnswer = '1111';
const localPreview = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
// The standalone demo and explicit motion preview show the complete status sequence.
const previewMotion = location.protocol === 'file:' ||
  (localPreview && new URLSearchParams(location.search).get('motion') === 'full');
document.documentElement.toggleAttribute('data-preview-motion', previewMotion);
const total = quest.sectors.length;
// opened counts fitted parts. A correct answer and a part awaiting
// installation are durable checkpoints, never two separate rewards.
const fresh = () => ({ started: false, opened: 0, pending: false, ready: false, rewarded: false, finished: false });
// The separate local review page never reads or advances a player's saved quest.
const review = localPreview && window.rafflePreview;
// If the SDK failed to load in a WebView, never simulate a successful registration.
const telegramLaunch = inTelegram || /(?:^#|&)tgWebApp(?:Data|Version|Platform)=/.test(location.hash);
const raffle = review || (typeof createRaffleScreens !== 'function' ? null :
  telegramLaunch ? createTelegramRaffle() : createRafflePlaytest());
let progress = review ? review.completedQuest() : load();
let screen = review ? review.start : initialScreen();
let selected = Math.min(progress.opened, total - 1);
let code = '';
let codeScreenHeight = 0;
let codeScreenWidth = 0;
let questionScrollTop = 0;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !Number.isInteger(saved.opened) || saved.opened < 0 || saved.opened > total) return fresh();
    return {
      opened: saved.opened,
      started: saved.started === true || saved.opened > 0 || saved.pending === true || saved.ready === true,
      pending: saved.pending === true && !saved.ready && saved.opened < total,
      ready: saved.ready === true && saved.opened < total,
      celebrated: saved.celebrated === true,
      // Earlier eight- and nine-sector quests already granted their prizes.
      rewarded: saved.rewarded === true && saved.opened >= 8,
      finished: saved.finished === true,
      demoEntered: saved.demoEntered === true && saved.rewarded === true && saved.opened >= 8,
      telegramEntered: saved.telegramEntered === true && saved.rewarded === true && saved.opened >= 8,
    };
  } catch {
    return fresh();
  }
}

function save() {
  if (review) return;
  try { localStorage.setItem(storageKey, JSON.stringify(progress)); } catch { /* Текущий сеанс продолжится в памяти. */ }
}

function initialScreen() {
  if (progress.rewarded) return progress.finished ? 'welcome' : 'reward';
  if (progress.ready) return 'unlocked';
  if (progress.pending) return 'confirmed';
  if (progress.opened === total) return 'mission';
  return progress.started ? 'map' : 'welcome';
}

const number = value => String(value).padStart(2, '0');
const sectorStatus = index => index < progress.opened ? 'opened' : index === progress.opened && index < total ? 'active' : 'locked';
const go = (next, focus = true) => {
  if (next === 'code' && screen === 'incorrect') code = '';
  screen = next;
  render();
  window.scrollTo(0, 0);
  if (focus) app.querySelector('h1')?.focus({ preventScroll: true });
};

function back() {
  const prizes = app.querySelector('#prizes[open], #draw-rules[open]');
  if (prizes) {
    prizes.close();
    return;
  }
  if (raffle?.back()) return;
  switch (screen) {
    case 'briefing': go('welcome'); break;
    case 'instructions': go('briefing'); break;
    case 'map': go(progress.opened ? 'welcome' : 'instructions'); break;
    case 'code':
      if (!closeAnswer()) go('map');
      break;
    case 'incorrect': go('code'); break;
    case 'confirmed': go('map'); break;
    case 'unlocked':
    case 'assembly':
    case 'mission': go('map'); break;
    case 'reward': go(progress.opened === total ? 'mission' : 'map'); break;
  }
}

const button = (label, action, type = 'primary') =>
  `<button class="button ${type}" type="button" data-action="${action}">${label}</button>`;
const title = (text, className = '') => `<h1 tabindex="-1" class="${className}">${text}</h1>`;
const brand = `<span class="brand" aria-hidden="true">
  <img src="./assets/Endfield.svg" width="1099" height="183" alt="">
  <span>×</span>
  <img src="./assets/museum.svg" width="982" height="221" alt="">
</span>`;
const earth = `<div class="earth" aria-hidden="true"></div>`;
const avatar = '<img class="avatar" src="./assets/yvonne-guide.webp" width="82" height="82" alt="">';
const exhibitPhoto = id => `./assets/exhibits/${id}.webp`;

// Keep just the next decoded image nearby, including when a quest resumes.
let nextImage;
function prepareNextImage() {
  if (navigator.connection?.saveData) return;
  let src;
  if (screen === 'welcome' && !progress.started) src = './assets/orbit.webp';
  if (screen === 'briefing') src = './assets/yvonne-guide.webp';
  if (screen === 'mission' || screen === 'reward') src = './assets/realme-pair.webp';
  if (screen === 'instructions' || screen === 'map' || screen === 'confirmed' ||
      screen === 'unlocked' || (screen === 'welcome' && progress.started)) {
    const next = quest.sectors[progress.opened + (progress.ready || progress.pending ? 1 : 0)];
    if (next) src = next.temporary ? './assets/orbit.webp' : exhibitPhoto(next.id);
  }
  if (!src || nextImage?.getAttribute('src') === src) return;
  const image = new Image();
  nextImage = image;
  image.fetchPriority = 'low';
  image.src = src;
  image.decode?.().catch(() => {
    if (nextImage === image) nextImage = undefined;
  });
}

let mapController;
let restoreSwipes = false;
function syncMapSwipes() {
  // Protect vertical pans from Telegram's swipe-to-collapse while on the map.
  // Leave the host's own gesture settings intact on all other screens.
  if (!inTelegram || !telegram.isVersionAtLeast?.('7.7') ||
      !telegram.disableVerticalSwipes || !telegram.enableVerticalSwipes) return;
  if (screen === 'map' && !restoreSwipes && telegram.isVerticalSwipesEnabled !== false) {
    telegram.disableVerticalSwipes();
    restoreSwipes = true;
  } else if (screen !== 'map' && restoreSwipes) {
    telegram.enableVerticalSwipes();
    restoreSwipes = false;
  }
}

const mapScreen = () => QuestAtlas.view();
function updateMapSelection(index, focus = false) {
  mapController?.select(index, focus);
}

function codeScreen() {
  const exhibit = quest.sectors[progress.opened];
  return `<section class="screen code-screen">
    ${exhibit.temporary ? earth : `<div class="card exhibit-photo">
      <img src="${exhibitPhoto(exhibit.id)}" fetchpriority="high" width="960" height="1280"
        alt="${exhibit.name} в экспозиции музея" style="object-position: center ${exhibit.focus}">
    </div>`}
    <article class="card briefing-card exhibit">
      <div class="eyebrow mono mission-label exhibit-stage">Этап ${exhibit.id}</div>
      ${title(exhibit.name)}
      <p>${exhibit.description}</p>
    </article>
    <div class="card guide exhibit-guide">
      <div class="eyebrow mono">Проводник</div>
      <h2 class="display">Ивонна</h2>
      <p id="exhibit-question">${exhibit.question}</p>
      ${avatar}
    </div>
    <div class="actions">
      <button class="button primary" type="button" data-action="open-answer"
        aria-controls="code-form" aria-expanded="false">Проверить ответ</button>
    </div>
  </section>`;
}

function answerForm() {
  const exhibit = quest.sectors[progress.opened];
  return `<form id="code-form" class="card code-entry" aria-label="Ввод ответа" hidden novalidate>
      <div class="code-field">
        <div class="code-slots" aria-hidden="true">${Array.from({ length: 4 }, (_, index) => `<span style="--order:${index}"><b>0</b></span>`).join('')}</div>
        <input id="code" name="code" type="text" inputmode="numeric" maxlength="4"
          pattern="[0-9]{4}" aria-label="${exhibit.format}, четыре цифры" aria-describedby="exhibit-question"
          autocomplete="off" enterkeyhint="done" required>
      </div>
      <button class="answer-close" type="button" data-action="close-answer" aria-label="Закрыть ввод ответа">×</button>
    </form>`;
}

function statusMark(kind) {
  const perimeter = 'M160 3 264 107 160 211 56 107Z';
  const middle = 'M160 23 244 107 160 191 76 107Z';
  const inner = 'M160 35 232 107 160 179 88 107Z';
  return `<div class="status-icon" aria-hidden="true">
    <svg class="sector-diamonds" viewBox="0 0 320 214" fill="none">
      <g id="sector-rings" stroke="currentColor" stroke-linejoin="round">
        <g class="diamond-outer">
          <path class="diamond-track" d="${perimeter}" pathLength="100" stroke-dasharray="6 1 .4 1"/>
          <path class="diamond-tracer" d="${perimeter}" pathLength="100" stroke-dasharray="8 42" stroke-linecap="round"/>
        </g>
        <g class="diamond-middle">
          <path class="diamond-rail" d="${middle}"/>
          <path class="inner-tracer" d="${middle}" pathLength="100" stroke-dasharray="14 86"/>
        </g>
        <g class="diamond-light">
          <path class="diamond-rail" d="${inner}"/>
          <path class="inner-tracer" d="${inner}" pathLength="100" stroke-dasharray="10 90"/>
        </g>
        <path class="diamond-accents" d="m151 36 9-9 9 9m62 62 9 9-9 9m-62 62-9 9-9-9m-62-62-9-9 9-9" stroke-width="2"/>
      </g>
    </svg>
    <svg class="unlock-symbol" viewBox="0 0 100 100">
      ${kind === 'reward' || kind === 'mission' ? `<g fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round">
      <path d="M29 26H15v8q0 17 21 18m35-26h14v8q0 17-21 18"/>
      <path d="M28 20h44l-3 23q-3 17-19 21-16-4-19-21Z" fill="currentColor"/>
      <path d="M50 62v14m-14 5h28l-6-6H42Z"/>
    </g>` : kind === 'unlocked' ? `<path class="shackle" d="M34 33V29a16 16 0 0 1 32 0v31" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
    <rect x="24" y="48" width="52" height="38" rx="8" fill="currentColor"/>
    <path d="M50 61v10" stroke="#12232b" stroke-width="6" stroke-linecap="round"/>` : `<g fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
      ${kind === 'confirmed' ? '<path class="mark-stroke" pathLength="1" d="M20 51l20 20 40-43"/>' :
        '<path class="mark-stroke" pathLength="1" d="M27 27l46 46"/><path class="mark-stroke" pathLength="1" d="M73 27L27 73"/>'}
    </g>`}
    </svg>
  </div>`;
}

function statusScreen(kind) {
  const messages = {
    confirmed: { title: 'Данные успешно<br>подтверждены', credit: 'Доступ разрешён',
      body: 'Ты верно ответил на вопрос.<br>Открой сектор, чтобы получить<br>ещё одну деталь «Востока».', button: 'Открыть сектор', action: 'unlock' },
    incorrect: { title: 'Этот код<br>не подошёл', credit: 'Можно повторить',
      body: 'Прочитай вопрос Ивонны,<br>сверь ответ у экспоната<br>и введи четыре цифры ещё раз.', button: 'Попробовать ещё раз', action: 'retry' },
    mission: { tag: 'Операция «Восток»', title: 'Миссия успешно<br>выполнена', credit: '<b>100%</b> прогресс',
      body: 'Все детали «Востока» в сборе.<br>Запусти ракету в ЦУП<br>и забери награду.',
      button: 'Получить награду', action: 'claim' },
    reward: { tag: 'Операция «Восток»', title: 'Награда<br>разблокирована', credit: 'Забери в ЦУП',
      body: `Тебя ждут мерч коллаборации<br>и бонусы в Arknights: Endfield.<br>${quest.reward}`,
      button: 'Закончить путешествие', action: 'finish' },
  };
  const result = messages[kind];
  if(quest.sectors[progress.opened]?.temporary) {
    if(kind==='incorrect')result.body='Чтобы проверить сборку, введи тестовый код 1111.';
    if(kind==='confirmed')result.body='Открой последний сектор и установи десятую деталь «Востока».';
  }
  return `<section class="screen result ${kind}">
    ${result.tag ? `<div class="eyebrow mono result-tag">${result.tag}</div>` : ''}
    <div class="result-center">
      ${statusMark(kind)}
      ${title(result.title)}
      <p>${result.body}</p>
    </div>
    <div class="actions">
      <p class="eyebrow mono result-footer"><span class="sector-credit">${result.credit}</span></p>
      ${button(result.button, result.action)}
    </div>
  </section>`;
}

function prizeDialog() {
  return `<dialog id="prizes" class="prizes" aria-labelledby="prize-title">
    <div class="prize-cover">
      <button type="button" class="prize-close" data-action="close-prizes" aria-label="Закрыть окно призов" autofocus>×</button>
      <h2 id="prize-title" class="display">Призы<br>квеста</h2>
      <img src="./assets/realme-pair.webp" class="prize-pair" width="416" height="416" alt="">
    </div>
    <div class="prize-copy">
      <p>Собери ракету «Восток» и запусти её в Центре управления полётами (ЦУП).</p>
      <section class="prize-detail">
        <h3>За прохождение</h3>
        <p>Ты получишь мерч коллаборации и бонусы в Arknights: Endfield.</p>
      </section>
      <section class="prize-detail">
        <h3>Розыгрыш realme 17 Ultra</h3>
        <p>У тебя будет шанс выиграть смартфон от realme, технологического партнёра мероприятия.</p>
      </section>
      ${button('Понятно', 'close-prizes')}
    </div>
  </dialog>`;
}

function showPrizes() {
  const dialog = app.querySelector('#prizes');
  if (!dialog || dialog.open) return;
  const backButton = inTelegram && telegram.isVersionAtLeast?.('6.1') ? telegram.BackButton : null;
  dialog.addEventListener('close', () => {
    if (screen === 'welcome') backButton?.hide();
    app.querySelector('[data-action="prizes"]')?.focus({ preventScroll: true });
  }, { once: true });
  dialog.showModal();
  dialog.scrollTop = 0;
  backButton?.show();
  haptic('light');
}

const views = {
  welcome: () => `<section class="screen welcome">
    <div class="hero">
      ${title('<span class="operation-label">Операция</span> «Восток»', 'display')}
      <div class="hero-portrait" aria-hidden="true"></div>
      <button type="button" class="prize-badge" data-action="prizes" ${raffle?.hasTicket() ? '' : 'aria-haspopup="dialog" aria-controls="prizes"'}>
        <span class="phones" aria-hidden="true"><img src="./assets/realme-17-ultra.webp" width="3840" height="1300" alt=""></span>
        <span class="prize-label">${raffle?.badge() || 'Получай призы'}</span>
      </button>
    </div>
    <div class="welcome-intro">
      <p>Исследуй музей,<br>ответь на вопросы Ивонны<br>и собери ракету к старту.</p>
      ${progress.rewarded ? button(raffle ? 'Пройти ещё раз' : 'Принять участие', 'participate') :
        button(progress.started ? 'Продолжить квест' : 'Отправиться в путь', 'start')}
    </div>
    ${prizeDialog()}
  </section>`,
  briefing: () => `<section class="screen briefing">
    <div class="orbit-window">
      ${earth}
      <div class="orbit-signal">
        <button type="button" class="orbit-mark" data-action="replay-signal" aria-label="Повторить анимацию знака задания">
          <span class="orbit-light" aria-hidden="true"></span>
          <span class="orbit-triangles" aria-hidden="true">
            ${['left','right','bottom'].map(side => `<img class="${side}" src="./assets/sector-mark.svg#gold" width="24" height="21" alt="">`).join('')}
          </span>
        </button>
        <div class="eyebrow mono mission-label">Новое задание</div>
      </div>
    </div>
    <div class="briefing-card">
      ${title('Исследовательская<br>операция: космос','display')}
      <p>Исследуй залы Музея космонавтики. Находи экспонаты, отвечай на вопросы и открывай новые&nbsp;секторы.</p>
    </div>
    <div class="actions">${button('Принять задание', 'instructions')}</div>
  </section>`,
  instructions: () => `<section class="screen instructions">
    <div class="card guide">
      <div class="eyebrow mono">Проводник</div>
      ${title('Ивонна', 'display')}
      <p>Осмотри экспонаты в музее. Подсказки к моим вопросам ищи на табличках рядом с ними.</p>
      ${avatar}
    </div>
    <div class="card instructions-card">
      <h2 class="eyebrow mono">Цели операции <img src="./assets/stripes.svg" alt=""></h2>
      <ol>
        <li><span>Выбери золотую метку на карте. Карту можно двигать и приближать двумя пальцами.</span></li>
        <li>Найди экспонат по фотографии и прочитай вопрос Ивонны.</li>
        <li>Введи четыре цифры, открой сектор и установи деталь ракеты.</li>
      </ol>
      <p>Пройди десять этапов, собери ракету и запусти её в ЦУП.</p>
    </div>
    <div class="actions">${button('Перейти к карте', 'begin')}</div>
  </section>`,
  map: mapScreen,
  code: codeScreen,
  confirmed: () => statusScreen('confirmed'),
  incorrect: () => statusScreen('incorrect'),
  unlocked: Assembly.unlocked,
  mission: () => statusScreen('mission'),
  reward: () => statusScreen('reward'),
  assembly: Assembly.overview,
  ...raffle?.views,
};

function bindShortWords(text) {
  return text
    .replace(/([\p{L}\p{N}]+) +(?=\S)/gu, (match, word) =>
      /^(а|и|к|в|с|у|о|на|из|за|от|до|по|во|со|об|ко|не|но|без|для)$/iu.test(word) ? word + '\u00a0' : match)
    .replace(/(сектор|секторе|блок|№) +(?=\d|[А-ЯЁ](?!\p{L}))/giu, '$1\u00a0')
    .replace(/ +(?=[—·])/gu, '\u00a0');
}

const dockSize = new ResizeObserver(([entry]) => {
  if (entry.target.isConnected) measureDock(entry.target);
});

function measureDock(dock) {
  dock.parentElement.style.setProperty('--dock-space', dock.offsetHeight + 'px');
}

// Keep the question above the answer panel as the keyboard changes the available height.
const codeViewport = new ResizeObserver(([{ target: scroll }]) => {
  if (document.activeElement?.id === 'code' && scroll.isConnected) scroll.scrollTop = scroll.scrollHeight;
});

function visibleAnswerHeight(shell) {
  const viewport = window.visualViewport;
  const bottom = viewport?.scale === 1 ? viewport.offsetTop + viewport.height : innerHeight;
  const hostHeight = inTelegram && telegram.viewportHeight > 0 ? telegram.viewportHeight : Infinity;
  return Math.min(hostHeight, bottom - shell.getBoundingClientRect().top);
}

function syncAnswerViewport() {
  if (!codeScreenHeight) return;
  const form = app.querySelector('#code-form');
  if (!form) return;
  const shell = form.closest('.app-shell');
  if (codeScreenWidth !== innerWidth) {
    // The host may still report the keyboard height in the new orientation.
    // Until we leave this question, let the native viewport grow as the keyboard retreats.
    shell.style.setProperty('--rotated-answer-height', '100dvh');
    shell.style.removeProperty('--answer-rest-height');
    shell.style.removeProperty('--nav-height');
    codeScreenHeight = shell.clientHeight;
    codeScreenWidth = innerWidth;
  }
  const visible = visibleAnswerHeight(shell);
  if (form.hidden) {
    shell.style.removeProperty('--answer-keyboard-space');
    // Telegram can still report the keyboard height after the native keyboard has gone.
    const stable = inTelegram && telegram.viewportStableHeight > 0 ? telegram.viewportStableHeight : Infinity;
    if (Math.min(visible, stable) >= codeScreenHeight - 80) {
      shell.style.removeProperty('--answer-rest-height');
      shell.style.removeProperty('--nav-height');
      codeScreenHeight = 0;
    }
  } else {
    shell.style.setProperty('--answer-rest-height', codeScreenHeight + 'px');
    const inset = Math.max(0, shell.clientHeight - visible) + 'px';
    if (shell.style.getPropertyValue('--answer-keyboard-space') !== inset) {
      shell.style.setProperty('--answer-keyboard-space', inset);
      const scroll = shell.querySelector('.screen-scroll');
      scroll.scrollTop = scroll.scrollHeight;
    }
  }
}

function openAnswer() {
  const form = app.querySelector('#code-form');
  if (!form?.hidden) return;
  const shell = form.closest('.app-shell');
  const scroll = shell.querySelector('.screen-scroll');
  const opener = shell.querySelector('[data-action="open-answer"]');
  questionScrollTop = scroll.scrollTop;
  shell.style.setProperty('--nav-height', getComputedStyle(shell).getPropertyValue('--nav-height'));
  codeScreenHeight = shell.clientHeight;
  codeScreenWidth = innerWidth;
  opener.setAttribute('aria-expanded', 'true');
  opener.hidden = true;
  form.hidden = false;
  syncAnswerViewport();
  measureDock(shell.querySelector('.floating-controls'));
  form.elements.code.focus({ preventScroll: true });
  scroll.scrollTop = scroll.scrollHeight;
  codeViewport.observe(scroll);
}

function closeAnswer() {
  const form = app.querySelector('#code-form');
  if (!form || form.hidden) return false;
  if (form.elements.code.readOnly) return true;
  codeViewport.disconnect();
  form.elements.code.blur();
  form.hidden = true;
  const opener = app.querySelector('[data-action="open-answer"]');
  opener.setAttribute('aria-expanded', 'false');
  opener.hidden = false;
  syncAnswerViewport();
  measureDock(form.closest('.floating-controls'));
  opener.focus({ preventScroll: true });
  app.querySelector('.screen-scroll').scrollTop = questionScrollTop;
  return true;
}

function render(animate = true) {
  Assembly.dispose();
  mapController?.dispose();
  mapController = null;
  codeViewport.disconnect();
  codeScreenHeight = 0;
  dockSize.disconnect();
  const showBrand = !['map','unlocked'].includes(screen);
  const localBack = screen !== 'welcome' && !inTelegram ? button('←', 'back', 'back ghost') : '';
  app.innerHTML = `<div class="app-shell" data-screen="${screen}" ${animate ? 'data-enter' : ''}>
    ${localBack}
    ${showBrand ? `<header>
      <button class="brand-restart" type="button" data-action="restart" aria-label="Начать квест заново — Endfield × Музей космонавтики" title="Начать квест заново">${brand}</button>
    </header>` : ''}
    ${screen === 'unlocked' ? '<header class="install-header"><p class="eyebrow mono mission-label">Сборка ракеты</p></header>' : ''}
    <div class="screen-scroll">
      ${views[screen]()}
    </div>
    <footer class="floating-controls">
      <div class="primary-dock">${screen === 'code' ? answerForm() : ''}</div>
    </footer>
  </div>`;
  const primary = app.querySelector('.screen .button.primary');
  app.querySelector('.primary-dock').prepend(primary);
  raffle?.afterRender();
  if (screen === 'map') {
    measureDock(app.querySelector('.floating-controls'));
    mapController = QuestAtlas.mount();
  }
  syncMapSwipes();
  if (screen === 'assembly' || screen === 'unlocked') Assembly.mount();
  prepareNextImage();
  const actions = app.querySelector('.screen .actions');
  if (actions && !actions.childElementCount) actions.remove();
  const words = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const node = words.currentNode;
    node.data = bindShortWords(node.data);
  }
  app.querySelector('[data-action="back"]')?.setAttribute('aria-label', 'Назад');
  if (inTelegram && telegram.isVersionAtLeast?.('6.1')) {
    if (screen === 'welcome') telegram.BackButton.hide();
    else telegram.BackButton.show();
  }
  const dock = app.querySelector('.floating-controls');
  measureDock(dock);
  dockSize.observe(dock);
  if (screen === 'code') syncCode();
  if (screen === 'mission' && !progress.celebrated) {
    progress.celebrated = true;
    save();
    celebrateMission();
  }
}

function syncCode() {
  const field = app.querySelector('#code');
  if (field.value !== code) field.value = code;
  const row = field.parentElement;
  row.style.setProperty('--cursor', Math.min(code.length, 3));
  row.classList.toggle('complete', code.length === 4);
  row.querySelectorAll('.code-slots b').forEach((digit, index) => {
    const value = code[index] || '';
    if ((digit.dataset.value || '') === value) return;
    digit.dataset.value = value;
    digit.textContent = value || '0';
    digit.animate([{ opacity: 0, transform: 'translateY(45%)' }, { opacity: 1, transform: 'none' }], { duration: 150, easing: 'ease-out' });
  });
}

function haptic(type, fallbackMs = 0) {
  try {
    if (!telegram?.isVersionAtLeast?.('6.1') || !telegram.HapticFeedback) {
      if (fallbackMs) navigator.vibrate?.(fallbackMs);
      return;
    }
    const feedback = telegram.HapticFeedback;
    if (type === 'light') feedback?.impactOccurred?.('light');
    else feedback?.notificationOccurred?.(type);
  } catch { /* Сбой тактильного отклика не должен прерывать квест. */ }
}

// Only the final unlock celebrates. Restoring progress or going back never replays it.
function celebrateMission() {
  const icon = app.querySelector('.mission .status-icon');
  const motion = document.documentElement.dataset.motion === 'on' &&
    (previewMotion || !matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!motion || !icon?.animate) {
    haptic('success', 45);
    return;
  }
  // Wait for the cup to appear, then emit the paper and the tactile cue together.
  setTimeout(() => {
    if (!icon.isConnected) return;
    haptic('success', 45);
    const height = icon.clientHeight;
    const radius = icon.closest('.screen-scroll').clientWidth / 2 - 18;
    const colors = ['var(--gold)', 'var(--panel)', '#a4e1fc', '#90efc5', '#ff9193'];
    for (let i = 0; i < 50; i++) {
      const piece = document.createElement('i');
      piece.className = 'confetti';
      piece.style.background = colors[i % colors.length];
      if (i % 3 === 0) piece.style.height = '5px';
      else if (i % 4 === 0) piece.style.width = '3px';
      icon.prepend(piece);
      const side = i % 2 ? 1 : -1;
      const reach = radius * (.15 + .85 * Math.sqrt(i / 50));
      const lift = height * (.15 + Math.random() * .77);
      const spin = side * (240 + Math.random() * 420);
      const phase = i * 2.4;
      const frames = Array.from({ length: 21 }, (_, step) => {
        const t = step / 20;
        // Fast outward travel, a ballistic arc, then a short flutter as the paper falls.
        const x = side * reach * (1 - (1 - t) ** 3) + 10 * t * Math.sin(phase + 10 * t);
        const y = .53 * height * t * t - 4 * lift * t * (1 - t);
        return {
          transform: `translate(${x}px, ${y}px) rotate(${spin * t + i * 31}deg) rotateY(${spin * 1.6 * t}deg)`,
          opacity: Math.min(1, (1 - t) * 4),
        };
      });
      const flight = piece.animate(frames, {
        duration: 1050 + Math.random() * 770, delay: Math.random() * 65, fill: 'both',
      });
      flight.onfinish = () => piece.remove();
    }
  }, 260);
}

function restart(firstScreen = 'welcome') {
  QuestAtlas.reset();
  progress = fresh();
  selected = 0;
  code = '';
  save();
  go(firstScreen);
}

function handleAction(action) {
  if (raffle?.action(action)) return;
  switch (action) {
    case 'replay-signal':
      for (const layer of app.querySelectorAll('.orbit-light, .orbit-triangles img')) {
        for (const animation of layer.getAnimations()) {
          animation.currentTime = 0;
          animation.play();
        }
      }
      break;
    case 'prizes': showPrizes(); break;
    case 'close-prizes': app.querySelector('#prizes')?.close(); break;
    case 'start': go(progress.started ? initialScreen() : 'briefing'); break;
    case 'participate':
      if (progress.rewarded) restart('briefing');
      break;
    case 'begin':
      progress.started = true;
      save();
      go('map');
      break;
    case 'enter-code':
      if (progress.opened === total) break;
      haptic('light');
      if (progress.ready) { go('unlocked'); break; }
      if (progress.pending) { go('confirmed'); break; }
      code = '';
      go('code');
      break;
    case 'open-answer': openAnswer(); break;
    case 'close-answer': closeAnswer(); break;
    case 'retry':
      code = '';
      go('code', false);
      openAnswer();
      break;
    case 'unlock':
      if (!progress.pending || progress.opened === total) break;
      progress.ready = true;
      progress.pending = false;
      selected = progress.opened;
      save();
      code = '';
      go('unlocked');
      haptic('success');
      break;
    case 'install':
      if (screen === 'unlocked' && progress.ready && progress.opened < total) Assembly.install();
      break;
    case 'resume-install':
      if (progress.ready) go('unlocked');
      break;
    case 'next-sector':
      selected = Math.min(progress.opened, total - 1);
      QuestAtlas.follow();
      go('map');
      break;
    case 'active-sector':
      updateMapSelection(progress.opened, true);
      break;
    case 'mission':
      if (progress.opened === total) go('mission');
      break;
    case 'claim':
      if (progress.opened !== total) break;
      if (!progress.rewarded) haptic('success');
      progress.rewarded = true;
      save();
      go('reward');
      break;
    case 'finish':
      progress.finished = true;
      save();
      go('welcome');
      break;
    case 'restart':
      if (inTelegram && telegram.isVersionAtLeast?.('6.2')) {
        telegram.showConfirm('Начать заново и сбросить прогресс?', ok => { if (ok) restart(); });
      } else if (window.confirm('Начать заново и сбросить прогресс?')) restart();
      break;
    case 'back': back(); break;
    case 'map':
    case 'assembly':
    case 'instructions': go(action); break;
  }
}

app.addEventListener('click', event => {
  if (event.target.id === 'prizes') {
    const box = event.target.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
      event.target.close();
    }
    return;
  }
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action) handleAction(action);
});

app.addEventListener('keydown', event => {
  if (event.key === 'Escape' && closeAnswer()) {
    event.preventDefault();
    return;
  }
});

app.addEventListener('input', event => {
  const field = event.target;
  if (field.id !== 'code' || field.readOnly || field.form.hidden) return;
  code = field.value.replace(/[^0-9]/g, '').slice(0, 4);
  syncCode();
  if (code.length === 4) checkAnswer(field.form);
});

// The native keyboard, visual viewport and Telegram sheet can finish resizing
// in different frames. Lay out the result at the height measured before focus.
function holdResultHeight(height, width, navHeight) {
  const shell = app.querySelector('.app-shell');
  const deadline = performance.now() + 1000;
  function settle() {
    if (!shell.isConnected) return;
    const stable = inTelegram && telegram.viewportStableHeight > 0 ? telegram.viewportStableHeight : Infinity;
    const restored = Math.min(visibleAnswerHeight(shell), stable) >= height - 8;
    if (restored || innerWidth !== width || performance.now() >= deadline) {
      shell.style.removeProperty('min-height');
      shell.style.removeProperty('--nav-height');
      if (!restored) shell.style.height = '100dvh';
      return;
    }
    requestAnimationFrame(settle);
  }
  shell.style.minHeight = height + 'px';
  shell.style.setProperty('--nav-height', navHeight);
  settle();
}

app.addEventListener('submit', event => {
  if (event.target.id !== 'code-form') return;
  event.preventDefault();
  checkAnswer(event.target);
});

function checkAnswer(form) {
  if (screen !== 'code' || progress.opened >= total || code.length !== 4 || form.hidden || form.elements.code.readOnly) return;
  form.elements.code.readOnly = true;
  form.querySelector('.answer-close').disabled = true;
  codeViewport.disconnect();
  const expectedCode = testAnswer ?? quest.sectors[progress.opened].code;
  const valid = code === expectedCode;
  haptic(valid ? 'success' : 'error');
  if (valid) {
    progress.pending = true;
    save();
  }
  const shell = form.closest('.app-shell');
  const height = shell.clientHeight;
  const width = innerWidth;
  const navHeight = getComputedStyle(shell).getPropertyValue('--nav-height');
  // Never leave a completed PIN visible in the space reserved for the keyboard.
  form.hidden = true;
  form.elements.code.blur();
  go(valid ? 'confirmed' : 'incorrect');
  holdResultHeight(height, width, navHeight);
}

// iOS can resize the visible viewport without resizing the layout viewport.
function syncViewport() {
  const viewport = window.visualViewport;
  if (viewport && viewport.scale === 1) {
    app.style.setProperty('--visible-height', viewport.height + 'px');
  } else {
    app.style.removeProperty('--visible-height');
  }
  syncAnswerViewport();
}
syncViewport();
window.visualViewport?.addEventListener('resize', syncViewport);
window.visualViewport?.addEventListener('scroll', syncAnswerViewport);
window.addEventListener('resize', syncViewport);
if (inTelegram) {
  telegram.onEvent?.('viewportChanged', syncViewport);
  app.classList.add('telegram');
  telegram.expand();
  if (telegram.isVersionAtLeast?.('6.1')) {
    telegram.BackButton.onClick(back);
    const theme = document.querySelector('meta[name="theme-color"]').content;
    telegram.setHeaderColor(telegram.isVersionAtLeast('6.9') ? theme : 'bg_color');
    telegram.setBackgroundColor(theme);
  }
}
render();
if (inTelegram) telegram.ready();
