function raffleBanner(tag, heading) {
  return `<div class="prize-cover draw-hero">
    <div class="draw-heading">
      <p class="eyebrow operation-label">${tag}</p>
      ${title(heading, 'display')}
    </div>
    <img class="draw-phones" src="./assets/realme-pair.webp" width="416" height="416" alt="">
  </div>`;
}

function raffleCheckScreen(reopen = false, close = false) {
  const hasAction = !reopen || close;
  const heading = reopen ? 'Открой квест заново<br>через Telegram' : 'Не удалось<br>проверить заявку';
  return `<section class="screen draw draw-connection">
    <div class="draw-heading" role="alert">
      <p class="eyebrow operation-label">Тест · realme</p>
      ${title(heading, 'display')}
    </div>
    <div class="prize-cover draw-hero" aria-hidden="true">
      <img class="draw-phones" src="./assets/realme-pair.webp" width="416" height="416" alt="">
    </div>
    ${close ? button('Закрыть квест', 'draw-close') : !reopen ? button('Повторить попытку', 'draw-retry') : ''}
    ${button('На главную', 'draw-home', hasAction ? 'ghost demo-alt' : 'primary')}
  </section>`;
}

// Shared participant screens. The offline demo, local organizer and Telegram client have separate data sources.
function createRaffleScreens({entrant, playtest = false, connected = false, onSubmit, getResult, savesLocally = false}) {
  function idRow() {
    return `<div class="ticket-number">
      <span class="eyebrow mono mission-label">${playtest || connected ? 'Тестовый ID' : 'Твой ID'}</span>
      <strong>${entrant}</strong>
    </div>`;
  }

  function entry() {
    return `<section class="screen draw draw-entry">
      ${raffleBanner(playtest || connected ? 'Тест · realme' : 'Розыгрыш realme', 'Поздравляем,<br>ты прошёл<br>квест!')}
      <form class="card ticket draw-form" id="entry-form" novalidate autocomplete="off">
        ${idRow()}
        <div class="draw-fields">
          <p>${connected
            ? '<b>Тестовая заявка.</b> Оставь вымышленные контакты. Мы сохраним их для проверки розыгрыша.'
            : playtest
            ? '<b>Тестовая форма.</b> Используй вымышленные контакты. Они не сохраняются и никуда не отправляются.'
            : 'Хочешь выиграть <b>realme 17 Ultra</b>? Оставь контакты. Если ты выиграешь, мы с тобой свяжемся.'}</p>
          <div class="draw-field">
            <label for="entry-email">Электронная почта</label>
            <input id="entry-email" type="email" placeholder="name@example.ru" inputmode="email" enterkeyhint="next" autocapitalize="off" spellcheck="false" maxlength="254" aria-describedby="email-note" required>
            <small id="email-note" hidden></small>
          </div>
          <div class="draw-field">
            <label for="entry-phone">Номер телефона</label>
            <input id="entry-phone" type="tel" placeholder="+7 (000) 000-00-00" inputmode="tel" enterkeyhint="done" maxlength="24" aria-describedby="phone-note" required>
            <small id="phone-note" hidden></small>
          </div>
          <div class="draw-field">
            <label class="draw-agreement" for="entry-agree">
              <input id="entry-agree" type="checkbox" aria-describedby="agree-note" required>
              <span>${connected ? 'Принимаю <button type="button" class="draw-link" data-action="draw-rules" aria-haspopup="dialog">условия теста</button> и согласен на передачу данных организатору через Cloudflare' : 'Принимаю <button type="button" class="draw-link" data-action="draw-rules" aria-haspopup="dialog">условия розыгрыша</button> и даю согласие на обработку персональных данных'}</span>
            </label>
            <small id="agree-note" hidden></small>
            ${connected ? '<small class="draw-error" id="registration-error" role="alert" hidden></small>' : ''}
          </div>
        </div>
      </form>
      <button class="button primary" type="submit" form="entry-form">${connected ? 'Отправить тестовую заявку' : 'Участвовать в розыгрыше'}</button>
      ${button('Пропустить', 'skip-draw', 'ghost draw-skip')}
      <dialog class="prizes" id="draw-rules" aria-labelledby="rules-title">
        <div class="prize-copy">
          <h2 id="rules-title">${connected ? 'Условия теста' : 'Условия розыгрыша'}</h2>
          ${connected ? `<p>Это проверка регистрации без выдачи призов. Для одного аккаунта Telegram сохраняется одна заявка.</p>
          <p>Сервер проверяет подпись Telegram. Тестовые контакты и ID сохраняются на компьютере организатора. В итогах видны только ID победителей.</p>` :
          `<p>Пройди квест и заполни форму. По итогам розыгрыша на главной появятся ID победителей и их призы.</p>
          <p>${savesLocally ? 'Для теста используй вымышленные контакты. Заявка сохранится в базе на этом компьютере.' : 'Это тест. Данные не отправляются.'} Официальные правила и текст согласия ещё не добавлены.</p>`}
          ${button('Понятно', 'close-rules')}
        </div>
      </dialog>
    </section>`;
  }

  const errors = {
    email: 'Укажи почту в формате name@example.ru',
    phone: 'Проверь номер телефона и код страны',
    agree: 'Для участия подтверди согласие'
  };

  function validate(key, field, message) {
    const value = field.value.trim();
    const digits = value.replace(/\D/g, '');
    const valid = {
      email: field.validity.valid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      phone: /^\+?[\d ()-]+$/.test(value) && (/^[78]/.test(digits) ? digits.length === 11 : digits.length >= 10 && digits.length <= 15),
      agree: field.checked
    }[key];
    field.setAttribute('aria-invalid', String(!valid));
    message.textContent = valid ? '' : errors[key];
    message.hidden = valid;
    return valid;
  }

  function bindEntry() {
    const form = document.getElementById('entry-form');
    const fields = Object.keys(errors).map(key => {
      const field = form.querySelector('#entry-' + key);
      const note = form.querySelector('#' + key + '-note');
      const check = () => validate(key, field, note);
      field.addEventListener('input', () => { if (!note.hidden) check(); });
      return {field, check};
    });
    if (playtest || connected) {
      fields[0].field.value = connected ? 'test-' + entrant + '@example.org' : 'test@example.org';
      fields[1].field.value = '+7 (000) 000-00-00';
    }
    // Keep the focused control above the fixed actions while the keyboard opens.
    const viewport = form.closest('.screen-scroll');
    const keepVisible = new ResizeObserver(() => {
      if (!form.isConnected) { keepVisible.disconnect(); return; }
      if (form.contains(document.activeElement)) {
        document.activeElement.closest('.draw-field')?.scrollIntoView({block:'nearest'});
      }
    });
    keepVisible.observe(viewport);
    fields[0].field.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); fields[1].field.focus(); }
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (form.getAttribute('aria-busy') === 'true') return;
      const invalid = fields.filter(f => !f.check());
      if (invalid.length) {
        invalid[0].field.focus({preventScroll:true});
        invalid[0].field.closest('.draw-field').scrollIntoView({block:'center'});
        return;
      }
      if (playtest) {
        // Only a boolean is retained so the demo ticket can be reopened from home.
        progress.demoEntered = true;
      } else if (onSubmit) {
        form.setAttribute('aria-busy', 'true');
        try {
          if (!await onSubmit(fields) || !form.isConnected) return;
        } finally {
          form.removeAttribute('aria-busy');
        }
      }
      form.reset();
      progress.finished = true;
      if (playtest) save();
      if (form.isConnected) go('registered');
    });
    app.querySelector('.primary-dock').append(app.querySelector('.draw-skip'));
  }

  function registered() {
    return `<section class="screen draw draw-registered result confirmed">
      <div class="eyebrow operation-label">${playtest || connected ? 'Тестовый режим · realme' : 'Розыгрыш realme'}</div>
      <div class="result-center">
        ${statusMark('confirmed')}
        ${title(connected ? 'Заявка<br>сохранена' : playtest ? 'Тестовая форма<br>заполнена' : 'Ты участвуешь<br>в розыгрыше')}
      </div>
      <div class="card ticket">
        ${idRow()}
        <p>${connected
          ? 'Твой ID участвует в тестовом розыгрыше realme 17 Ultra. Чтобы проверить итоги, нажми «Мой ID» на главной.'
          : playtest
          ? 'Контакты не отправлены. Посмотри, как будут выглядеть итоги розыгрыша realme 17 Ultra.'
          : 'После акции нажми «Итоги розыгрыша» на главной. Если выиграешь <b>realme 17 Ultra</b>, мы с тобой свяжемся.'}</p>
      </div>
      ${playtest ? button('Посмотреть пример итогов', 'demo-results') : ''}
      ${button('На главную', 'draw-home', playtest ? 'ghost demo-alt' : 'primary')}
    </section>`;
  }

  function results() {
    const {viewer, winners, played} = getResult();
    const won = winners.includes(viewer);
    return `<section class="screen draw draw-winners">
      ${raffleBanner(playtest || connected ? 'Тестовый режим' : 'Акция завершена', playtest ? 'Пример<br>итогов' : 'Итоги<br>розыгрыша')}
      <div class="card ticket draw-list">
        <div class="draw-prize">
          <span class="eyebrow mono mission-label">Смартфон</span>
          <h2>realme 17 Ultra</h2>
        </div>
        <div class="draw-ids">
          <h3 class="eyebrow mono">ID победителей</h3>
          <ul>${winners.map(id => `<li class="${viewer === id ? 'mine' : ''}">
            <span>ID ${id}</span>${viewer === id ? '<b>Это ты</b>' : ''}
          </li>`).join('')}</ul>
        </div>
        <div class="draw-outcome">
          ${connected && won ? '<h3>Твой ID в списке</h3><p>Ты выиграл в тестовом розыгрыше. Призы в этом тесте не выдаются.</p>' :
            connected && !played ? '<h3>Приём заявок закрыт</h3><p>Это тестовый розыгрыш без выдачи призов.</p>' :
            playtest && won ? '<h3>Пример выигрыша</h3><p>Так мы отметим твой ID в списке. Настоящий розыгрыш ещё не проводился.</p>' :
            won ? '<h3>Ты выиграл смартфон</h3><p>Мы свяжемся с тобой и расскажем, как забрать приз.</p>' :
            played ? `<h3>В этот раз без приза</h3><p>Твой ID ${viewer} не попал в число победителей. Спасибо за участие в квесте.</p>` :
            '<h3>Розыгрыш завершён</h3><p>Мы свяжемся с победителями и расскажем, как забрать призы.</p>'}
        </div>
      </div>
      ${playtest ? button(won ? 'Пример без приза' : 'Пример с выигрышем', 'demo-switch', 'ghost demo-alt') : ''}
      ${button('На главную', 'draw-home')}
    </section>`;
  }


  function afterRender() {
    if (screen === 'entry') bindEntry();
    const secondary = app.querySelector('.demo-alt');
    if (secondary) app.querySelector('.primary-dock').append(secondary);
  }
  return {views: {entry, registered, winners: results}, afterRender};
}

// Standalone browser preview only. No registration or transmission of contacts.
function createRafflePlaytest() {
  const entrant = '004821';
  let showWin = true;
  let previous = 'welcome';
  const ui = createRaffleScreens({
    entrant, playtest: true,
    getResult: () => ({
      viewer: entrant, played: true,
      winners: ['001357', showWin ? entrant : '004822', '003491']
    })
  });

  function action(name) {
    if (name === 'draw-rules' || name === 'close-rules') {
      const dialog = document.getElementById('draw-rules');
      if (name === 'draw-rules') dialog.showModal();
      else dialog.close();
      return true;
    }
    if (progress.rewarded && (name === 'finish' || name === 'prizes')) {
      previous = screen;
      progress.finished = true;
      save();
      go(progress.demoEntered ? 'registered' : 'entry');
      return true;
    }
    if (name === 'skip-draw' || name === 'draw-home') {
      go('welcome');
      return true;
    }
    if (name === 'demo-results' || name === 'demo-switch') {
      showWin = name === 'demo-results' || !showWin;
      go('winners');
      return true;
    }
    return false;
  }

  function back() {
    if (screen === 'winners') go('registered');
    else if (screen === 'registered') go('welcome');
    else if (screen === 'entry') go(previous);
    else return false;
    return true;
  }

  return {
    ...ui, action, back,
    hasTicket: () => progress.rewarded,
    badge: () => progress.demoEntered ? 'Мой ID' : progress.rewarded ? 'Розыгрыш' : ''
  };
}

// Telegram test only. The destination must never come from the launch URL or local storage.
function createTelegramRaffle() {
  const endpoint = 'https://kiss-tablets-held-carries.trycloudflare.com';
  let active;
  let ui;
  let state;
  let reason;
  const isID = id => typeof id === 'string' && /^\d{6}$/.test(id);
  const valid = data => data && typeof data.registered === 'boolean' &&
    (isID(data.id) || (data.id === null && !data.registered && data.winners)) &&
    (data.winners === null || (Array.isArray(data.winners) && data.winners.length === 3 &&
      data.winners.every(isID) && new Set(data.winners).size === 3));

  function cancel() {
    active?.abort();
    active = null;
  }

  async function request(path, fields = {}) {
    if (!telegram?.initData) throw Error('reopen');
    cancel();
    const controller = active = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const response = await fetch(endpoint + '/v1/' + path, {
        method:'POST', redirect:'error', credentials:'omit', cache:'no-store',
        referrerPolicy:'no-referrer', signal:controller.signal,
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({initData:telegram.initData, ...fields})
      });
      const result = await response.json();
      if (!response.ok) throw Error(result?.error || 'unavailable');
      if (!valid(result)) throw Error('unavailable');
      return result;
    } finally {
      clearTimeout(timer);
      if (active === controller) active = null;
    }
  }

  function describe(code) {
    if (code === 'invalid_telegram' || code === 'reopen') {
      return 'Закрой мини-приложение и открой квест заново через бота в Telegram.';
    }
    if (code === 'check_form') return 'Проверь почту, телефон и согласие на передачу данных.';
    return 'Сервер не ответил. Проверь соединение и попробуй ещё раз.';
  }

  function remember(data) {
    state = data;
    progress.telegramEntered = data.registered;
    save();
  }

  async function submit([{field: email}, {field: phone}, {field: consent}]) {
    const form = email.form;
    const alert = form.querySelector('#registration-error');
    const send = app.querySelector('[form="entry-form"]');
    const label = send.textContent;
    send.disabled = true;
    send.textContent = 'Отправляем заявку…';
    alert.hidden = true;
    const fields = {id:state.id, email:email.value.trim(), phone:phone.value.trim(), consent:consent.checked};
    email.readOnly = phone.readOnly = consent.disabled = true;
    try {
      const data = await request('register', fields);
      if (!form.isConnected) return false;
      if (!data.registered || data.id !== fields.id) throw Error('refresh');
      remember(data);
      return true;
    } catch (error) {
      if (!form.isConnected) return false;
      if (error.message === 'closed' || error.message === 'refresh') {
        await refresh();
      } else {
        alert.textContent = describe(error.message);
        alert.hidden = false;
        alert.scrollIntoView({block:'nearest'});
      }
      return false;
    } finally {
      email.readOnly = phone.readOnly = consent.disabled = false;
      send.disabled = false;
      send.textContent = label;
    }
  }

  async function refresh() {
    // Keep the current screen mounted while the status request is in flight.
    const source = app.querySelector('.app-shell');
    if (source.hasAttribute('aria-busy')) return;
    source.setAttribute('aria-busy', 'true');
    progress.finished = true;
    save();
    try {
      const data = await request('status');
      if (!source.isConnected) return;
      remember(data);
      ui = createRaffleScreens({
        entrant:state.id, connected:true, onSubmit:submit,
        getResult:() => ({viewer:state.id, played:state.registered, winners:state.winners})
      });
      go(state.winners ? 'winners' : state.registered ? 'registered' : 'entry');
    } catch (error) {
      if (!source.isConnected) return;
      reason = error.message;
      go('drawError');
    } finally {
      source.removeAttribute('aria-busy');
    }
  }

  function drawError() {
    const reopen = reason === 'invalid_telegram' || reason === 'reopen';
    const close = reopen && typeof telegram?.close === 'function';
    return raffleCheckScreen(reopen, close);
  }

  function home() {
    go('welcome');
  }
  function action(name) {
    if (name === 'draw-rules' || name === 'close-rules') {
      const dialog = app.querySelector('#draw-rules');
      if (name === 'draw-rules') dialog.showModal();
      else dialog.close();
    } else if (name === 'draw-close') {
      telegram.close();
    } else if (progress.rewarded && ['finish','prizes','draw-retry'].includes(name)) {
      refresh();
    } else if (name === 'skip-draw' || name === 'draw-home') {
      home();
    } else {
      return false;
    }
    return true;
  }
  const views = {
    drawError,
    entry:() => ui.views.entry(), registered:() => ui.views.registered(), winners:() => ui.views.winners()
  };
  return {
    views, action,
    afterRender() {
      // Navigation replaced the source screen. A late reply must not reopen it.
      cancel();
      const secondary = app.querySelector('.demo-alt');
      if (screen === 'drawError' && secondary) app.querySelector('.primary-dock').append(secondary);
      else ui?.afterRender();
    },
    back() {
      if (!Object.prototype.hasOwnProperty.call(views,screen)) return false;
      home();
      return true;
    },
    hasTicket:() => progress.rewarded,
    badge:() => progress.rewarded ? state?.winners ? 'Итоги' : progress.telegramEntered ? 'Мой ID' : 'Розыгрыш' : ''
  };
}
