'use strict';

(function () {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const params = new URLSearchParams(location.search);
  const storedVolume = localStorage.getItem('seans.volume');
  const parsedVolume = storedVolume === null ? 0.8 : Number(storedVolume);
  const initialVolume = Number.isFinite(parsedVolume)
    ? Math.min(1, Math.max(0, parsedVolume))
    : 0.8;

  const icons = {
    play: 'i-play', pause: 'i-pause', volume: 'i-volume', volumeOff: 'i-volume-off',
    fullscreen: 'i-fullscreen', fullscreenExit: 'i-fullscreen-exit',
    back: 'i-back', forward: 'i-forward', skipBack: 'i-skip-back', skipForward: 'i-skip-forward',
    copy: 'i-copy', users: 'i-users', user: 'i-user', plus: 'i-plus', link: 'i-link',
    logout: 'i-logout', lock: 'i-lock', send: 'i-send', close: 'i-close', film: 'i-film',
    clock: 'i-clock', check: 'i-check', wifi: 'i-wifi', screen: 'i-screen',
    edit: 'i-edit', chevron: 'i-chevron', external: 'i-arrow-up-right', settings: 'i-settings', logo: 'i-logo',
    panel: 'i-panel'
  };

  function icon(name, cls = '') {
    return `<svg class="icon${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#${icons[name] || name}"></use></svg>`;
  }

  const modeOptions = [
    { id: 'light', label: 'Светлая', hint: 'бумага' },
    { id: 'dark', label: 'Тёмная', hint: 'зал' },
    { id: 'system', label: 'Системная', hint: 'авто' }
  ];
  const accentOptions = [
    { id: 'amber', label: 'Сигнал', swatch: '#e8452b' },
    { id: 'lime', label: 'Лайм', swatch: '#a8d631' },
    { id: 'violet', label: 'Ирис', swatch: '#6f5bf0' },
    { id: 'ice', label: 'Бирюза', swatch: '#17b8c9' },
    { id: 'mono', label: 'Тушь', swatch: '#17130e' }
  ];
  const glassOptions = [
    { id: 'soft', label: 'Мягкое' },
    { id: 'medium', label: 'Среднее' },
    { id: 'strong', label: 'Плотное' }
  ];

  if (localStorage.getItem('seans.design') !== '2') {
    ['seans.mode', 'seans.accent', 'seans.glass', 'seans.glassStrength', 'seans.theme', 'seans.compact', 'seans.motion']
      .forEach((key) => localStorage.removeItem(key));
    localStorage.setItem('seans.design', '2');
  }

  let currentMode = ['dark', 'light', 'system'].includes(localStorage.getItem('seans.mode') || '')
    ? localStorage.getItem('seans.mode')
    : 'light';
  let currentAccent = accentOptions.some((item) => item.id === localStorage.getItem('seans.accent'))
    ? localStorage.getItem('seans.accent')
    : 'amber';
  let glass = localStorage.getItem('seans.glass') !== '0';
  let glassStrength = ['soft', 'medium', 'strong'].includes(localStorage.getItem('seans.glassStrength') || '')
    ? localStorage.getItem('seans.glassStrength')
    : 'medium';
  let motion = localStorage.getItem('seans.motion') !== '0';
  let compact = localStorage.getItem('seans.compact') === '1';
  let sounds = localStorage.getItem('seans.sounds') === '1';
  let sidebarHidden = localStorage.getItem('seans.sidebar') === 'hidden';

  function resolveMode() {
    if (currentMode !== 'system') return currentMode;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function applyAppearance() {
    const root = document.documentElement;
    root.dataset.mode = currentMode === 'system' ? resolveMode() : currentMode;
    root.dataset.accent = currentAccent;
    root.dataset.glass = glass ? glassStrength : 'off';
    root.classList.toggle('glass', glass);
    root.classList.toggle('no-motion', !motion);
    root.classList.toggle('compact', compact);
  }

  applyAppearance();

  if (typeof window !== 'undefined' && window.matchMedia) {
    const schemeQuery = window.matchMedia('(prefers-color-scheme: light)');
    const onSchemeChange = () => { if (currentMode === 'system') applyAppearance(); };
    if (schemeQuery.addEventListener) schemeQuery.addEventListener('change', onSchemeChange);
    else if (schemeQuery.addListener) schemeQuery.addListener(onSchemeChange);
  }

  function persistPreferences() {
    localStorage.setItem('seans.mode', currentMode);
    localStorage.setItem('seans.accent', currentAccent);
    localStorage.setItem('seans.glass', glass ? '1' : '0');
    localStorage.setItem('seans.glassStrength', glassStrength);
    localStorage.setItem('seans.motion', motion ? '1' : '0');
    localStorage.setItem('seans.compact', compact ? '1' : '0');
    localStorage.removeItem('seans.theme');
  }

  function openSettings() {
    const initial = {
      mode: currentMode,
      accent: currentAccent,
      glass,
      glassStrength,
      motion,
      compact,
      volume: state.volume
    };
    let saved = false;
    const { dialog, close } = openDialog(`
      ${modalHeader('Настройки', 'Свой сеанс')}
      <div class="settings-body">
        <div class="settings-columns">
          <section class="settings-column">
            <div class="settings-head">
              <p class="settings-kicker">Оформление</p>
              <h3 class="settings-title">Тема и фактура</h3>
              <p class="settings-hint">Режим, акцент и сила размытия. Всё применяется сразу — можно сравнить до сохранения.</p>
            </div>

            <div class="settings-section">
              <span class="settings-label">Режим</span>
              <div class="setting-segment" role="group" aria-label="Режим темы">
                ${modeOptions.map((item) => `<button class="segment-button ${item.id === currentMode ? 'is-active' : ''}" type="button" data-mode-option="${item.id}"><strong>${item.label}</strong><small>${item.hint}</small></button>`).join('')}
              </div>
            </div>

            <div class="settings-section">
              <span class="settings-label">Акцент</span>
              <div class="accent-row" role="group" aria-label="Акцентный цвет">
                ${accentOptions.map((item) => `<button class="accent-chip accent-${item.id} ${item.id === currentAccent ? 'is-active' : ''}" type="button" data-accent-option="${item.id}" style="--swatch:${item.swatch}" aria-label="${item.label}"><span class="accent-dot"></span><span>${item.label}</span></button>`).join('')}
              </div>
            </div>

            <label class="setting-card">
              <span class="setting-icon">${icon('screen')}</span>
              <span class="setting-copy"><strong>Матовое стекло</strong><small>Полупрозрачные панели и размытие фона под ними</small></span>
              <input type="checkbox" class="setting-switch" id="setting-glass" ${glass ? 'checked' : ''}>
            </label>

            <label class="setting-card setting-card-range">
              <span class="setting-icon">${icon('settings')}</span>
              <span class="setting-copy"><strong>Сила размытия</strong><small>Насколько сильно размывается фон</small></span>
              <input type="range" class="setting-range" id="setting-strength" min="0" max="2" step="1" value="${Math.max(0, glassOptions.findIndex((item) => item.id === glassStrength))}" ${glass ? '' : 'disabled'}>
              <span class="setting-range-value" id="setting-strength-label">${(glassOptions.find((item) => item.id === glassStrength) || glassOptions[1]).label}</span>
            </label>
          </section>

          <section class="settings-column">
            <div class="settings-head">
              <p class="settings-kicker">Интерфейс</p>
              <h3 class="settings-title">Под себя</h3>
              <p class="settings-hint">Плеер и поведение интерфейса.</p>
            </div>

            <label class="setting-card setting-card-range">
              <span class="setting-icon">${icon('volume')}</span>
              <span class="setting-copy"><strong>Громкость по умолчанию</strong><small>С неё начинается каждый новый сеанс</small></span>
              <input type="range" class="setting-range" id="setting-volume" min="0" max="100" step="5" value="${Math.round(state.volume * 100)}">
              <span class="setting-range-value" id="setting-volume-label">${Math.round(state.volume * 100)}%</span>
            </label>

            <label class="setting-card">
              <span class="setting-icon">${icon('film')}</span>
              <span class="setting-copy"><strong>Компактный режим</strong><small>Меньше отступов — больше на экране</small></span>
              <input type="checkbox" class="setting-switch" id="setting-compact" ${compact ? 'checked' : ''}>
            </label>

            <label class="setting-card">
              <span class="setting-icon">${icon('play')}</span>
              <span class="setting-copy"><strong>Плавные анимации</strong><small>Появления, наведения и переходы</small></span>
              <input type="checkbox" class="setting-switch" id="setting-motion" ${motion ? 'checked' : ''}>
            </label>
          </section>
        </div>

        <div class="modal-actions">
          <button class="btn btn-ghost settings-reset" type="button" id="setting-default">Сбросить</button>
          <button class="btn btn-ghost" type="button" data-close-dialog>Отмена</button>
          <button class="btn btn-primary" type="button" id="setting-save">Сохранить</button>
        </div>
      </div>
    `, 'modal-small modal-settings');

    const strengthInput = $('#setting-strength');
    const strengthLabel = $('#setting-strength-label');
    const volumeInput = $('#setting-volume');
    const volumeLabel = $('#setting-volume-label');

    const paintRange = (input) => {
      const min = Number(input.min) || 0;
      const max = Number(input.max) || 100;
      const value = Number(input.value) || 0;
      const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
      input.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct))}%`);
    };

    const syncControls = () => {
      $$('[data-mode-option]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.modeOption === currentMode);
      });
      $$('[data-accent-option]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.accentOption === currentAccent);
      });
      $('#setting-glass').checked = glass;
      strengthInput.disabled = !glass;
      const strengthIndex = Math.max(0, glassOptions.findIndex((item) => item.id === glassStrength));
      strengthInput.value = String(strengthIndex);
      strengthLabel.textContent = glassOptions[strengthIndex].label;
      volumeInput.value = String(Math.round(state.volume * 100));
      volumeLabel.textContent = `${Math.round(state.volume * 100)}%`;
      paintRange(strengthInput);
      paintRange(volumeInput);
      $('#setting-compact').checked = compact;
      $('#setting-motion').checked = motion;
    };

    const restore = (data) => {
      currentMode = data.mode;
      currentAccent = data.accent;
      glass = data.glass;
      glassStrength = data.glassStrength;
      motion = data.motion;
      compact = data.compact;
      state.volume = data.volume;
      if (state.player) {
        try { state.player.setVolume(state.volume); } catch {}
      }
      updateVolumeUI();
      applyAppearance();
    };

    const save = () => {
      saved = true;
      persistPreferences();
      localStorage.setItem('seans.volume', String(state.volume));
      if (state.player) {
        try { state.player.setVolume(state.volume); } catch {}
      }
      updateVolumeUI();
      close();
      toast('Настройки сохранены');
    };

    $$('[data-mode-option]').forEach((button) => {
      button.addEventListener('click', () => {
        currentMode = button.dataset.modeOption;
        syncControls();
        applyAppearance();
      });
    });
    $$('[data-accent-option]').forEach((button) => {
      button.addEventListener('click', () => {
        currentAccent = button.dataset.accentOption;
        syncControls();
        applyAppearance();
      });
    });
    $('#setting-glass').addEventListener('change', (event) => {
      glass = event.target.checked;
      syncControls();
      applyAppearance();
    });
    strengthInput.addEventListener('input', () => {
      glassStrength = glassOptions[Number(strengthInput.value)]?.id || 'medium';
      strengthLabel.textContent = glassOptions[Number(strengthInput.value)]?.label || 'Среднее';
      paintRange(strengthInput);
      applyAppearance();
    });
    volumeInput.addEventListener('input', () => {
      state.volume = Number(volumeInput.value) / 100;
      volumeLabel.textContent = `${Math.round(state.volume * 100)}%`;
      paintRange(volumeInput);
      if (state.player) {
        try { state.player.setVolume(state.volume); } catch {}
      }
      updateVolumeUI();
    });
    $('#setting-compact').addEventListener('change', (event) => {
      compact = event.target.checked;
      applyAppearance();
    });
    $('#setting-motion').addEventListener('change', (event) => {
      motion = event.target.checked;
      applyAppearance();
    });
    $('#setting-default').addEventListener('click', () => {
      currentMode = 'light';
      currentAccent = 'amber';
      glass = true;
      glassStrength = 'medium';
      motion = true;
      compact = false;
      state.volume = 0.8;
      persistPreferences();
      localStorage.setItem('seans.volume', '0.8');
      if (state.player) {
        try { state.player.setVolume(0.8); } catch {}
      }
      applyAppearance();
      updateVolumeUI();
      saved = true;
      close();
      toast('Настройки сброшены');
    });
    $('#setting-save').addEventListener('click', save);
    dialog.addEventListener('close', () => { if (!saved) restore(initial); }, { once: true });
    syncControls();
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  const avatarColors = ['#ff6b4a', '#f6c445', '#9ed94a', '#4fd1d9', '#9b86ff', '#ff8fb0', '#f2a65a', '#6fa8ff'];

  function avatarColor(nickname) {
    let hash = 0;
    for (const char of String(nickname || '?')) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
    return avatarColors[hash % avatarColors.length];
  }

  function avatar(nickname, extraClass = '') {
    const letter = Array.from(String(nickname || '?'))[0] || '?';
    const color = avatarColor(nickname);
    return `<span class="avatar ${extraClass}" style="--avatar:${color}" aria-hidden="true">${esc(letter.toUpperCase())}</span>`;
  }

  function formatDuration(seconds, short = false) {
    const value = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(value / 3600);
    const m = Math.floor((value % 3600) / 60);
    const s = value % 60;
    if (short) {
      if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    if (h > 0) return `${h} ч ${m} мин`;
    if (m > 0) return `${m} мин`;
    return 'меньше минуты';
  }

  function formatClock(seconds) {
    const value = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(value / 3600);
    const m = Math.floor((value % 3600) / 60);
    const s = value % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function formatDate(iso, withTime = false) {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    const options = { day: 'numeric', month: 'long' };
    if (withTime) Object.assign(options, { hour: '2-digit', minute: '2-digit' });
    return new Intl.DateTimeFormat('ru-RU', options).format(date);
  }

  function plural(count, one, few, many) {
    const n = Math.abs(count) % 100;
    const last = n % 10;
    if (n > 10 && n < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
  }

  async function api(path, options = {}) {
    const init = {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers: {}
    };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    const res = await fetch(path, init);
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      const error = new Error((data && data.error) || `Ошибка ${res.status}`);
      error.status = res.status;
      throw error;
    }
    return data;
  }


  const state = {
    user: null,
    pendingRoomCode: null,
    view: 'boot',
    authMode: 'login',
    room: null,
    ws: null,
    wsStatus: 'idle',
    selfId: null,
    isHost: false,
    sync: null,
    video: null,
    users: [],
    chat: [],
    player: null,
    playerKey: null,
    playerReady: false,
    playerUnlocked: false,
    playerAd: false,
    playerWarning: '',
    hlsFallbackKey: null,
    applyingInitial: false,
    scrubbing: false,
    scrubWasPlaying: false,
    volume: initialVolume,
    muted: localStorage.getItem('seans.muted') === '1',
    hostLoop: null,
    hostSnapshot: null,
    ignoreHostEventsUntil: 0,
    uiTimer: null,
    reconnectTimer: null,
    reconnectAttempt: 0,
    lastSyncSentAt: 0,
    lastSyncSignature: '',
    playWatchdog: null,
    activationReason: '',
    elapsedTimer: null,
    activity: {
      timer: null,
      lastTick: Date.now(),
      online: 0,
      watch: 0,
      sending: false
    },
    lobby: null
  };

  function brand() {
    return `<a class="brand" href="/" data-nav-home aria-label="Сеанс — на главную">
      <span class="brand-mark">${icon('logo')}</span>
      <span class="brand-text"><span class="brand-word">Сеанс</span><span class="brand-sub">кино на всех</span></span>
    </a>`;
  }

  function sidebar(active = 'home') {
    const user = state.user;
    if (!user) return '';
    const stats = user.stats || {};
    return `<aside class="sidebar" id="app-sidebar">
      ${brand()}
      <nav class="side-nav" aria-label="Навигация">
        <button class="side-link ${active === 'home' ? 'is-active' : ''}" type="button" data-nav-home>
          ${icon('screen')}<span>Главная</span>
        </button>
        <button class="side-link" type="button" data-create-room>
          ${icon('plus')}<span>Создать зал</span>
        </button>
        <button class="side-link" type="button" data-profile>
          ${icon('user')}<span>Профиль</span>
        </button>
        <button class="side-link" type="button" data-settings>
          ${icon('settings')}<span>Настройки</span>
        </button>
      </nav>
      <div class="side-note" aria-hidden="true">
        <span class="side-note-kicker">Сеанс на всех</span>
        <p>Один экран, одно кино. Пауза и перемотка — у каждого.</p>
        <span class="side-note-meta">VK · RuTube · YouTube</span>
      </div>
      <div class="side-spacer"></div>
      <div class="side-user">
        <button class="side-user-main" type="button" data-profile title="Профиль">
          ${avatar(user.nickname, 'avatar-small')}
          <span class="side-user-text">
            <strong>${esc(user.nickname)}</strong>
            <small>${formatDuration(stats.watchSeconds || 0)} в кино</small>
          </span>
        </button>
        <button class="icon-button side-logout" type="button" data-logout title="Выйти" aria-label="Выйти">
          ${icon('logout')}
        </button>
      </div>
    </aside>`;
  }

  function mobilebar() {
    if (!state.user) return '';
    return `<header class="mobilebar">
      ${brand()}
      <div class="mobilebar-actions">
        <button class="icon-button" type="button" data-create-room title="Создать зал" aria-label="Создать зал">${icon('plus')}</button>
        <button class="icon-button" type="button" data-profile title="Профиль" aria-label="Профиль">${avatar(state.user.nickname, 'avatar-tiny')}</button>
        <button class="icon-button" type="button" data-settings title="Настройки" aria-label="Настройки">${icon('settings')}</button>
        <button class="icon-button" type="button" data-logout title="Выйти" aria-label="Выйти">${icon('logout')}</button>
      </div>
    </header>`;
  }

  function setApp(html) {
    $('#app').innerHTML = html;
  }

  function applySidebarState() {
    const shell = $('.app-shell.lobby-shell');
    if (!shell) return;
    shell.classList.toggle('is-sidebar-hidden', sidebarHidden);
    const toggle = $('#sidebar-toggle', shell);
    if (toggle) {
      const label = sidebarHidden ? 'Показать левую панель' : 'Скрыть левую панель';
      toggle.title = label;
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('aria-expanded', sidebarHidden ? 'false' : 'true');
    }
  }

  function toggleSidebar() {
    sidebarHidden = !sidebarHidden;
    localStorage.setItem('seans.sidebar', sidebarHidden ? 'hidden' : 'shown');
    applySidebarState();
  }


  function toast(message, type = 'info', timeout = 3600) {
    const root = $('#toast-root');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${esc(message)}</span>`;
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-visible'));
    setTimeout(() => {
      el.classList.remove('is-visible');
      setTimeout(() => el.remove(), 220);
    }, timeout);
  }

  function openDialog(html, className = '') {
    const root = $('#dialog-root');
    const dialog = document.createElement('dialog');
    dialog.className = `modal ${className}`.trim();
    dialog.innerHTML = `<div class="modal-card">${html}</div>`;
    root.appendChild(dialog);
    const close = () => {
      if (!dialog.open) return;
      dialog.close();
      setTimeout(() => dialog.remove(), 160);
    };
    dialog.querySelectorAll('[data-close-dialog]').forEach((button) => {
      button.addEventListener('click', close);
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) close();
    });
    dialog.addEventListener('close', () => setTimeout(() => dialog.remove(), 160), { once: true });
    dialog.showModal();
    document.body.classList.add('modal-open');
    dialog.addEventListener('close', () => {
      if (!$('dialog[open]')) document.body.classList.remove('modal-open');
    });
    return { dialog, close, card: dialog.querySelector('.modal-card') };
  }

  function modalHeader(eyebrow, title) {
    return `<button class="modal-close icon-button" type="button" data-close-dialog aria-label="Закрыть">${icon('close')}</button>
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h2 class="modal-title">${esc(title)}</h2>`;
  }


  function applyProfile(profile) {
    if (!profile) return;
    state.user = profile;
    $$('[data-stat]').forEach((el) => {
      const key = el.dataset.stat;
      if (key in profile.stats) {
        el.textContent = statValue(key, profile.stats[key]);
      }
    });
  }

  function statValue(key, value) {
    if (key === 'onlineSeconds' || key === 'watchSeconds') return formatDuration(value);
    return String(value || 0);
  }


  function startActivity() {
    stopActivity();
    state.activity.lastTick = Date.now();
    state.activity.timer = setInterval(() => {
      tickActivity();
      flushActivity(false);
    }, 20000);
    state.activity.tickTimer = setInterval(tickActivity, 1000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
  }

  function stopActivity() {
    clearInterval(state.activity.timer);
    clearInterval(state.activity.tickTimer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', onPageHide);
    state.activity.online = 0;
    state.activity.watch = 0;
  }

  function isActuallyWatching() {
    if (!state.video || !state.player || state.playerAd) return false;
    try {
      return Boolean(state.player.isPlaying());
    } catch {
      return false;
    }
  }

  function tickActivity() {
    const now = Date.now();
    const delta = Math.max(0, Math.min(15, (now - state.activity.lastTick) / 1000));
    state.activity.lastTick = now;
    if (!state.user || document.visibilityState !== 'visible') return;
    state.activity.online += delta;
    if (state.view === 'lobby' && state.room && state.playerUnlocked && isActuallyWatching()) {
      state.activity.watch += delta;
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') {
      tickActivity();
      flushActivity(true);
    }
    state.activity.lastTick = Date.now();
  }

  function onPageHide() {
    tickActivity();
    flushActivity(true);
  }

  async function flushActivity(beacon = false) {
    if (!state.user || state.activity.sending) return;
    const online = Math.floor(state.activity.online);
    const watch = Math.floor(state.activity.watch);
    if (online < 1 && watch < 1) return;
    const payload = {
      online,
      watch,
      roomCode: state.room?.code || null
    };
    state.activity.online -= online;
    state.activity.watch -= watch;
    if (online === 0) state.activity.online = 0;
    if (watch === 0) state.activity.watch = 0;

    if (beacon && navigator.sendBeacon) {
      try {
        navigator.sendBeacon('/api/heartbeat', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
        return;
      } catch {}
    }
    state.activity.sending = true;
    try {
      const data = await api('/api/heartbeat', { method: 'POST', body: payload });
      if (data.user) applyProfile(data.user);
    } catch {
      state.activity.online += online;
      state.activity.watch += watch;
    } finally {
      state.activity.sending = false;
    }
  }


  function roomCodeFromLocation() {
    const pathMatch = location.pathname.match(/^\/room\/([A-Za-z0-9]{1,12})\/?$/);
    if (pathMatch) return pathMatch[1].toUpperCase();
    const query = params.get('room');
    if (query) return query.replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase();
    return null;
  }

  async function boot() {
    const code = roomCodeFromLocation();
    state.pendingRoomCode = code;
    try {
      const data = await api('/api/me');
      state.user = data.user;
    } catch {
      state.user = null;
    }
    if (state.user) {
      startActivity();
      if (code) enterLobby(code);
      else {
        history.replaceState({}, '', '/');
        renderHome();
      }
    } else {
      renderAuth();
    }
  }

  function goHome() {
    cleanupLobby();
    state.pendingRoomCode = null;
    if (state.view !== 'home') history.pushState({}, '', '/');
    renderHome();
  }

  function goAuth() {
    cleanupLobby();
    if (state.view !== 'auth') history.replaceState({}, '', '/');
    renderAuth();
  }

  window.addEventListener('popstate', () => {
    const code = roomCodeFromLocation();
    if (!state.user) {
      state.pendingRoomCode = code;
      renderAuth();
      return;
    }
    if (code) enterLobby(code);
    else {
      cleanupLobby();
      renderHome();
    }
  });


  function renderAuth(error = '') {
    cleanupLobby();
    stopActivity();
    state.view = 'auth';
    const isRegister = state.authMode === 'register';
    const pending = state.pendingRoomCode;
    const html = `<div class="auth-view view-enter">
      <section class="auth-stage">
        <header class="auth-stage-top">
          ${brand()} 
          <span class="auth-badge">локальный кинотеатр</span>
        </header>
        <div class="auth-poster">
          <p class="poster-kicker">Совместный просмотр</p>
          <h1 class="poster-title">Кино<br><em>на всех.</em></h1>
          <p class="poster-lead">Соберите зал, вставьте ссылку на VK Видео, RuTube или YouTube — и смотрите синхронно. Пауза и перемотка сработают у всех.</p>
          <div class="poster-strip" aria-hidden="true">
            <div class="poster-frame pf-red"><span class="pf-icon">${icon('play')} </span><span class="pf-cap">хост включает</span></div>
            <div class="poster-frame pf-paper"><span class="pf-icon">${icon('users')} </span><span class="pf-cap">гости входят</span></div>
            <div class="poster-frame pf-ink"><span class="pf-icon">${icon('screen')} </span><span class="pf-cap">один экран</span></div>
          </div>
        </div>
        <footer class="auth-stage-foot">
          <span>VK Видео · RuTube · YouTube · .mp4</span>
          <span>без облака</span>
        </footer>
      </section>
      <section class="auth-panel">
        <div class="auth-panel-top">
          <button class="icon-button" type="button" data-settings title="Настройки" aria-label="Настройки">
            ${icon('settings')} 
          </button>
        </div>
        <div class="auth-box">
          ${pending ? `<div class="invite-note">${icon('link')} <span>Вас пригласили в зал <strong>${esc(pending)}</strong>. Войдите, чтобы присоединиться.</span></div>` : ''}
          <p class="kicker auth-kicker">${isRegister ? 'Регистрация' : 'Вход в кинотеатр'}</p>
          <h2 class="auth-title">${isRegister ? 'Новый зритель' : 'С возвращением'}</h2>
          <p class="auth-sub">${isRegister ? 'Аккаунт и статистика сохранятся на этом компьютере.' : 'Войдите, чтобы создать зал или присоединиться по коду.'}</p>
          <div class="auth-tabs" role="tablist" aria-label="Вход или регистрация">
            <button type="button" class="auth-tab ${isRegister ? '' : 'is-active'}" data-auth-tab="login" role="tab" aria-selected="${!isRegister}">Вход</button>
            <button type="button" class="auth-tab ${isRegister ? 'is-active' : ''}" data-auth-tab="register" role="tab" aria-selected="${isRegister}">Регистрация</button>
          </div>
          <form class="auth-form" id="auth-form" novalidate>
            <label class="field">
              <span>Ник</span>
              <input name="nickname" type="text" autocomplete="username" minlength="2" maxlength="24" placeholder="Как вас называть" required value="${esc(state.lastNick || '')}">
            </label>
            <label class="field">
              <span>Пароль</span>
              <input name="password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" minlength="4" placeholder="${isRegister ? 'Минимум 4 символа' : 'Ваш пароль'}" required>
            </label>
            <p class="form-error" id="auth-error" role="alert">${esc(error)}</p>
            <button class="btn btn-primary btn-wide auth-submit" type="submit" id="auth-submit">
              ${isRegister ? 'Создать аккаунт' : 'Войти в зал'} ${icon(isRegister ? 'plus' : 'forward')}
            </button>
          </form>
          <p class="auth-fineprint">${icon('lock')} <span>Пароль сохраняется в аккаунте на этом сервере.</span></p>
        </div>
        <p class="auth-note">Wi-Fi или локальная сеть · без облака</p>
      </section>
    </div>`;
    setApp(html);

    $$('[data-auth-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        state.authMode = button.dataset.authTab;
        renderAuth();
      });
    });

    const form = $('#auth-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const nickname = form.nickname.value.trim();
      const password = form.password.value;
      state.lastNick = nickname;
      const errorEl = $('#auth-error');
      const submit = $('#auth-submit');
      errorEl.textContent = '';
      if (nickname.length < 2) {
        errorEl.textContent = 'Введите ник — хотя бы 2 символа.';
        return;
      }
      if (password.length < 4) {
        errorEl.textContent = 'Пароль должен быть хотя бы 4 символа.';
        return;
      }
      submit.disabled = true;
      const original = submit.innerHTML;
      submit.innerHTML = 'Подключаемся…';
      try {
        const data = await api(state.authMode === 'register' ? '/api/register' : '/api/login', {
          method: 'POST',
          body: { nickname, password }
        });
        state.user = data.user;
        startActivity();
        const code = state.pendingRoomCode || roomCodeFromLocation();
        if (code) {
          state.pendingRoomCode = null;
          enterLobby(code);
        } else {
          history.replaceState({}, '', '/');
          renderHome();
        }
      } catch (err) {
        errorEl.textContent = err.message;
        submit.disabled = false;
        submit.innerHTML = original;
      }
    });
  }


  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Скопировано', 'success');
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); toast('Скопировано', 'success'); }
      catch { toast('Не удалось скопировать', 'error'); }
      area.remove();
    }
  }

  async function logout() {
    await flushActivity(false);
    stopActivity();
    cleanupLobby();
    try { await api('/api/logout', { method: 'POST' }); } catch {}
    state.user = null;
    state.room = null;
    history.replaceState({}, '', '/');
    renderAuth();
  }

  document.addEventListener('click', (event) => {
    const nav = event.target.closest('[data-nav-home]');
    if (nav) {
      event.preventDefault();
      if (state.user) goHome();
      return;
    }
    if (event.target.closest('[data-create-room]')) {
      event.preventDefault();
      if (state.user) openCreateRoom();
      return;
    }
    const copy = event.target.closest('[data-copy]');
    if (copy) {
      event.preventDefault();
      copyText(copy.dataset.copy);
      return;
    }
    if (event.target.closest('[data-profile]')) {
      openProfile();
      return;
    }
    if (event.target.closest('[data-settings]')) {
      openSettings();
      return;
    }
    if (event.target.closest('[data-logout]')) {
      logout();
    }
  });

  window.addEventListener('online', () => {
    if (state.view === 'lobby' && state.room) {
      scheduleReconnect(0);
    }
  });


  function greetingForNow() {
    const hour = new Date().getHours();
    if (hour < 5) return 'Доброй ночи';
    if (hour < 12) return 'Доброе утро';
    if (hour < 18) return 'Добрый день';
    return 'Добрый вечер';
  }

  function providerName(provider) {
    if (provider === 'vk') return 'VK Видео';
    if (provider === 'rutube') return 'RuTube';
    if (provider === 'youtube') return 'YouTube';
    if (provider === 'direct') return 'Видеофайл';
    return 'Видео';
  }

  function renderHome() {
    if (!state.user) {
      renderAuth();
      return;
    }
    if (state.view === 'lobby') cleanupLobby();
    state.view = 'home';
    const user = state.user;
    const stats = user.stats || {};
    const history = (stats.history || []).slice(0, 5);
    const created = stats.lobbiesCreated || 0;
    const joined = stats.lobbiesJoined || 0;

    const today = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    const ticker = ['VK Видео', 'RuTube', 'YouTube', '.mp4 и .webm', 'один сеанс на всех', 'пауза и перемотка', 'Wi-Fi и локальная сеть'];
    const tickerHtml = ticker.map((item) => `<span class="ticker-item">${item}</span><span class="ticker-star">✦</span>`).join('');

    const html = `<div class="app-shell view-enter">
      ${sidebar('home')}
      <div class="shell-content">
        ${mobilebar()}
        <main class="home-main">
          <section class="hero">
            <div class="hero-top">
              <p class="kicker"><span class="pulse-dot"></span>${greetingForNow()}, ${esc(user.nickname)}</p>
              <p class="hero-date">${esc(today)}</p>
            </div>
            <h1 class="hero-title">
              <span class="hero-line">Соберите своих.</span>
              <span class="hero-line"><span class="hero-serif">включите</span> кино.</span>
            </h1>
            <div class="hero-body">
              <p class="hero-lead">Один хост ведёт показ — пауза и перемотка срабатывают у всех. VK Видео, RuTube, YouTube и прямые ссылки в одном зале.</p>
              <div class="hero-actions">
                <button class="btn btn-primary btn-hero" type="button" id="create-room-button">
                  ${icon('plus')} Создать зал
                </button>
                <form class="join-form" id="join-room-form" autocomplete="off">
                  <label class="join-field" for="join-code">
                    <span>Войти по коду</span>
                    <input id="join-code" name="code" type="text" inputmode="text" maxlength="6" placeholder="код зала" aria-label="Код зала">
                  </label>
                  <button class="btn btn-outline join-submit" type="submit">Войти ${icon('forward')}</button>
                </form>
              </div>
            </div>
          </section>

          <div class="ticker" aria-hidden="true">
            <div class="ticker-track">${tickerHtml}${tickerHtml}</div>
          </div>

          <div class="home-grid">
            <section class="card how-card">
              <div class="card-head">
                <div>
                  <p class="kicker">Как это работает</p>
                  <h2 class="card-title">Три шага до сеанса</h2>
                </div>
              </div>
              <ol class="steps">
                <li class="step">
                  <span class="step-num">01</span>
                  <h3>Хост ставит ссылку</h3>
                  <p>VK Видео, RuTube, YouTube или прямой файл — плеер откроется у всех сам.</p>
                </li>
                <li class="step">
                  <span class="step-num">02</span>
                  <h3>Друзья входят по коду</h3>
                  <p>С телефона или компьютера. Один код — и вы уже в одном зале.</p>
                </li>
                <li class="step">
                  <span class="step-num">03</span>
                  <h3>Смотрите синхронно</h3>
                  <p>Пауза, перемотка и продолжение срабатывают у каждого зрителя.</p>
                </li>
              </ol>
            </section>

            <section class="feature-card stats-card">
              <div class="feature-head">
                <p class="feature-kicker">Статистика</p>
                <button class="feature-arrow" type="button" data-profile aria-label="Открыть профиль">${icon('forward')}</button>
              </div>
              <h2 class="feature-title">Ваш сеанс</h2>
              <div class="stats-grid">
                <div class="stat-cell">
                  <span class="stat-label">${icon('clock')} На сайте</span>
                  <strong data-stat="onlineSeconds">${formatDuration(stats.onlineSeconds || 0)}</strong>
                </div>
                <div class="stat-cell">
                  <span class="stat-label">${icon('film')} В кино</span>
                  <strong data-stat="watchSeconds">${formatDuration(stats.watchSeconds || 0)}</strong>
                </div>
                <div class="stat-cell">
                  <span class="stat-label">${icon('screen')} Создано залов</span>
                  <strong data-stat="lobbiesCreated">${created}</strong>
                </div>
                <div class="stat-cell">
                  <span class="stat-label">${icon('check')} Фильмов</span>
                  <strong data-stat="filmsWatched">${stats.filmsWatched || 0}</strong>
                </div>
              </div>
              <button class="feature-link" type="button" data-profile>Подробнее о профиле ${icon('forward')}</button>
            </section>

            <section class="card history-card">
              <div class="card-head">
                <div>
                  <p class="kicker">Архив</p>
                  <h2 class="card-title">Недавно смотрели</h2>
                </div>
                ${joined ? `<span class="quiet-label">${joined} ${plural(joined, 'зал посещён', 'зала посещено', 'залов посещено')}</span>` : ''}
              </div>
              ${history.length ? `<ul class="history-list">
                ${history.map((item, index) => `<li class="history-row">
                  <span class="history-num">${String(index + 1).padStart(2, '0')}</span>
                  <div class="history-text">
                    <strong>${esc(item.title || 'Видео')}</strong>
                    <span>${esc(providerName(item.provider))} · ${formatDate(item.at)} · ${formatDuration(item.watchedSeconds || 0)}</span>
                  </div>
                  ${item.roomCode ? `<span class="history-room">${esc(item.roomCode)}</span>` : ''}
                </li>`).join('')}
              </ul>` : `<div class="empty-state compact">
                <span class="empty-icon">${icon('film')}</span>
                <div><strong>Пока пусто</strong><p>Включите первый фильм — он появится здесь.</p></div>
              </div>`}
            </section>
          </div>

          <footer class="home-footer">
            <span>Сеанс · локальный кинотеатр</span>
            <span>${icon('lock')} аккаунты хранятся на этом компьютере</span>
          </footer>
        </main>
      </div>
    </div>`;
    setApp(html);

    $('#create-room-button').addEventListener('click', openCreateRoom);
    $('#join-room-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = $('#join-code');
      const code = input.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (code.length < 4) {
        input.focus();
        input.classList.add('is-shaking');
        setTimeout(() => input.classList.remove('is-shaking'), 400);
        toast('Введите код зала', 'error');
        return;
      }
      navigateToRoom(code);
    });
    $('#join-code').addEventListener('input', (event) => {
      const input = event.target;
      const start = input.selectionStart;
      input.value = input.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
      input.setSelectionRange(Math.min(start, input.value.length), Math.min(start, input.value.length));
    });
  }

  function openCreateRoom() {
    const { close, card } = openDialog(`
      ${modalHeader('Новый зал', 'Соберите своих')}
      <p class="modal-lead">Название можно придумать любое или оставить пустым — подставим ваше.</p>
      <form class="modal-form" id="create-room-form">
        <label class="field">
          <span>Название зала</span>
          <input name="name" type="text" maxlength="48" placeholder="Например, «Пятничный сеанс»" autofocus>
        </label>
        <p class="form-error" data-form-error></p>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-close-dialog>Отмена</button>
          <button class="btn btn-primary" type="submit">Создать зал ${icon('plus')}</button>
        </div>
      </form>
    `, 'modal-small');

    const form = $('#create-room-form', card);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      const error = form.querySelector('[data-form-error]');
      const original = submit.innerHTML;
      error.textContent = '';
      submit.disabled = true;
      submit.innerHTML = 'Создаём…';
      try {
        const data = await api('/api/rooms', {
          method: 'POST',
          body: { name: form.name.value.trim() }
        });
        close();
        navigateToRoom(data.room.code);
      } catch (err) {
        if (err.status === 401) {
          close();
          state.user = null;
          renderAuth();
          return;
        }
        error.textContent = err.message;
        submit.disabled = false;
        submit.innerHTML = original;
      }
    });
  }

  function openProfile() {
    if (!state.user) return;
    const stats = state.user.stats || {};
    const totalSessions = (stats.lobbiesCreated || 0) + (stats.lobbiesJoined || 0);
    const { close } = openDialog(`
      ${modalHeader('Аккаунт', state.user.nickname)}
      <div class="profile-hero">
        ${avatar(state.user.nickname, 'avatar-large')}
        <div class="profile-id">
          <p class="profile-name">${esc(state.user.nickname)}</p>
          <p class="profile-since">В «Сеансе» с ${formatDate(state.user.createdAt)}</p>
        </div>
      </div>
      <div class="profile-grid">
        <div><span>На сайте</span><strong>${formatDuration(stats.onlineSeconds || 0)}</strong></div>
        <div><span>В кино</span><strong>${formatDuration(stats.watchSeconds || 0)}</strong></div>
        <div><span>Сеансов</span><strong>${totalSessions}</strong></div>
        <div><span>Фильмов</span><strong>${stats.filmsWatched || 0}</strong></div>
        <div><span>Создано залов</span><strong>${stats.lobbiesCreated || 0}</strong></div>
        <div><span>Входов</span><strong>${stats.sessions || 1}</strong></div>
      </div>
      <div class="modal-actions profile-actions">
        <button class="btn btn-ghost" type="button" data-close-dialog>Закрыть</button>
        <button class="btn btn-danger-ghost" type="button" id="profile-logout">${icon('logout')} Выйти из аккаунта</button>
      </div>
    `, 'modal-small');
    $('#profile-logout').addEventListener('click', () => {
      close();
      logout();
    });
  }

  function navigateToRoom(code) {
    const clean = String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    if (!state.user) {
      state.pendingRoomCode = clean;
      renderAuth();
      return;
    }
    if (!clean) return;
    state.pendingRoomCode = null;
    history.pushState({}, '', `/room/${encodeURIComponent(clean)}`);
    enterLobby(clean);
  }


  function enterLobby(code) {
    const clean = String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    if (!clean) {
      goHome();
      return;
    }
    if (!state.user) {
      state.pendingRoomCode = clean;
      renderAuth();
      return;
    }
    if (state.view === 'lobby' && state.lobbyCode === clean &&
        state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    cleanupLobby();
    state.view = 'lobby';
    state.lobbyCode = clean;
    state.pendingRoomCode = null;
    if (location.pathname !== `/room/${clean}`) {
      history.pushState({}, '', `/room/${clean}`);
    }
    renderLobbyLoading(clean);
    openRoomSocket(clean);
  }

  function renderLobbyLoading(code) {
    setApp(`<div class="app-shell lobby-shell view-enter${sidebarHidden ? ' is-sidebar-hidden' : ''}">
      ${sidebar('home')}
      <div class="shell-content">
        ${mobilebar()}
        <main class="lobby-loading">
          <div class="loading-room">
            <span class="loader-ring"></span>
            <p class="kicker">Зал · ${esc(code)}</p>
            <h1>Подключаемся<span class="ink-dots">…</span></h1>
            <p id="loading-status">Ищем сеанс и участников</p>
            <button class="btn btn-outline" type="button" data-nav-home>${icon('back')} На главную</button>
          </div>
        </main>
      </div>
    </div>`);
  }

  function wsUrl() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${location.host}/ws`;
  }

  function openRoomSocket(code) {
    if (!state.user) return;
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
    if (state.ws) {
      try {
        state.ws._manual = true;
        state.ws.close();
      } catch {}
      state.ws = null;
    }
    state.wsStatus = 'connecting';
    updateConnectionUI();
    let ws;
    try {
      ws = new WebSocket(wsUrl());
    } catch {
      state.wsStatus = 'closed';
      updateConnectionUI();
      scheduleReconnect();
      return;
    }
    state.ws = ws;
    let joinedRoom = false;

    ws.addEventListener('open', () => {
      if (state.ws !== ws) return;
      state.wsStatus = 'joining';
      updateConnectionUI();
      ws.send(JSON.stringify({ type: 'join', code }));
    });

    ws.addEventListener('message', (event) => {
      if (state.ws !== ws) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.type === 'joined') joinedRoom = true;
      handleWsMessage(message);
    });

    ws.addEventListener('close', () => {
      if (state.ws !== ws) return;
      state.ws = null;
      state.wsStatus = 'closed';
      updateConnectionUI();
      if (ws._manual || state.view !== 'lobby' || state.lobbyCode !== code) return;
      scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      if (state.ws !== ws) return;
      state.wsStatus = 'closed';
      updateConnectionUI();
    });
  }

  function scheduleReconnect(immediate) {
    if (state.view !== 'lobby' || !state.lobbyCode || !state.user) return;
    if (state.reconnectTimer) return;
    state.reconnectAttempt = (state.reconnectAttempt || 0) + 1;
    if (state.reconnectAttempt === 3) {
      api('/api/me').catch((err) => {
        if (err.status === 401) {
          const pending = state.lobbyCode;
          cleanupLobby();
          state.user = null;
          state.pendingRoomCode = pending;
          renderAuth('Сессия истекла. Войдите снова.');
        }
      });
    }
    const delay = immediate ? 100 : Math.min(10000, 800 * Math.pow(1.8, state.reconnectAttempt - 1));
    state.wsStatus = 'reconnecting';
    updateConnectionUI();
    state.reconnectTimer = setTimeout(() => {
      state.reconnectTimer = null;
      if (state.view === 'lobby' && state.lobbyCode) openRoomSocket(state.lobbyCode);
    }, delay);
  }

  function handleWsMessage(message) {
    if (!message || typeof message.type !== 'string') return;
    switch (message.type) {
      case 'joined': {
        const wasRendered = Boolean(state.lobby && state.room);
        const previousVideoKey = state.video?.key || null;
        const room = message.room;
        state.room = room;
        state.lobbyCode = room.code;
        state.selfId = message.selfId;
        state.isHost = Boolean(message.youAreHost);
        state.hostSocketId = room.hostSocketId;
        state.hostAccountId = room.hostAccountId;
        state.users = room.users || [];
        state.chat = room.chat || [];
        state.video = room.video || null;
        state.sync = syncSnapshot(room.state);
        state.wsStatus = 'open';
        state.reconnectAttempt = 0;
        if (!wasRendered) {
          renderLobby();
        } else {
          const roomTitle = $('#room-title');
          if (roomTitle) roomTitle.textContent = room.name;
          if (previousVideoKey !== (state.video?.key || null)) {
            mountVideo();
          } else {
            applyInitialState();
          }
          renderPeople();
          renderChat();
          updateVideoUI();
          if (state.isHost) startHostLoop();
          else stopHostLoop();
        }
        updateConnectionUI();
        break;
      }

      case 'presence':
      case 'host': {
        state.users = message.users || state.users;
        state.hostSocketId = message.hostSocketId;
        state.hostAccountId = message.hostAccountId;
        const wasHost = state.isHost;
        state.isHost = message.hostSocketId === state.selfId;
        if (state.isHost !== wasHost) {
          if (state.isHost) {
            state.playerUnlocked = true;
            hideActivation();
            toast('Теперь вы ведёте показ', 'info');
            startHostLoop();
          } else {
            stopHostLoop();
            if (state.playerReady) state.playerUnlocked = true;
          }
        }
        renderPeople();
        updateVideoUI();
        updateControlsUI();
        updateSyncNote();
        updateConnectionUI();
        break;
      }

      case 'video': {
        const previous = state.video?.key || null;
        state.video = message.video || null;
        state.sync = syncSnapshot(message.state);
        const next = state.video?.key || null;
        if (previous !== next) {
          state.hlsFallbackKey = null;
          state.playerUnlocked = state.isHost;
          mountVideo();
        } else {
          applyInitialState();
        }
        updateVideoUI();
        updateControlsUI();
        updateSyncNote();
        break;
      }

      case 'sync': {
        if (state.selfId === state.hostSocketId) break;
        state.sync = syncSnapshot(message.state);
        state.playWatchdog = null;
        applyGuestSync(message.action);
        updateControlsUI();
        updateSyncNote();
        break;
      }

      case 'chat': {
        if (!message.message) return;
        state.chat.push(message.message);
        if (state.chat.length > 80) state.chat.splice(0, state.chat.length - 80);
        renderChat();
        break;
      }

      case 'error': {
        toast(message.message || 'Ошибка', 'error');
        if (message.code === 'ROOM_NOT_FOUND') {
          state.lobbyCode = null;
          cleanupLobby();
          history.replaceState({}, '', '/');
          renderHome();
          toast('Зал не найден или уже закрыт', 'error');
        }
        return;
      }

      default:
        return;
    }
  }

  function updateHostBadge() {
    if (!state.lobby) return;
    renderPeople();
    updateVideoUI();
    updateControlsUI();
    updateSyncNote();
  }

  function renderLobby() {
    const room = state.room;
    if (!room) return;
    cleanupLobbyTimers();
    destroyPlayer();
    state.lobby = {};
    const html = `<div class="app-shell lobby-shell view-enter${sidebarHidden ? ' is-sidebar-hidden' : ''}">
      ${sidebar('lobby')}
      <div class="shell-content">
        ${mobilebar()}
        <main class="lobby-main">
        <header class="room-header">
          <div class="room-title-wrap">
            <button class="icon-button sidebar-toggle" type="button" id="sidebar-toggle" aria-controls="app-sidebar" aria-expanded="${sidebarHidden ? 'false' : 'true'}" title="${sidebarHidden ? 'Показать левую панель' : 'Скрыть левую панель'}" aria-label="${sidebarHidden ? 'Показать левую панель' : 'Скрыть левую панель'}">${icon('panel')}</button>
            <button class="icon-button room-back" type="button" data-leave-room title="Выйти из зала" aria-label="Выйти из зала">${icon('back')}</button>
            <div class="room-heading">
              <p class="kicker">Зал <span class="room-kicker-code">№ ${esc(room.code)}</span></p>
              <h1 id="room-title">${esc(room.name)}</h1>
            </div>
          </div>
          <div class="room-actions">
            <span class="connection-badge" id="connection-badge"><i></i><span>на связи</span></span>
            <button class="ticket-code" type="button" data-copy="${esc(room.code)}" title="Скопировать код зала" aria-label="Скопировать код зала ${esc(room.code)}">
              <span class="ticket-code-label">код</span>
              <strong>${esc(room.code)}</strong>
              ${icon('copy')}
            </button>
            <button class="btn btn-primary btn-small" type="button" id="invite-button">${icon('link')} Пригласить</button>
          </div>
        </header>

        <div class="lobby-grid">
          <section class="stage-column">
            <div class="stage-card" id="stage-card">
              <div class="player-stage" id="player-stage">
                <div class="player-mount" id="player-mount" hidden></div>
                <div class="stage-empty" id="stage-empty"></div>
                <div class="player-loading" id="player-loading" hidden><span class="loader-ring small"></span><span>Загружаем плеер</span></div>
                <div class="guest-guard" id="guest-guard" hidden></div>
                <div class="ad-badge" id="ad-badge" hidden><span class="ad-dot"></span> Реклама</div>
                <div class="stage-warning" id="stage-warning" hidden></div>
                <div class="activation-overlay" id="activation-overlay" hidden>
                  <button class="activation-button" type="button" id="activate-button">
                    <span class="activation-play">${icon('play')}</span>
                    <span class="activation-text">Присоединиться к сеансу</span>
                    <span class="activation-sub" id="activation-sub">Включите звук, чтобы смотреть вместе</span>
                  </button>
                </div>
              </div>

              <div class="fullscreen-wake" id="fullscreen-wake" aria-hidden="true"></div>

              <div class="player-controls" id="player-controls" hidden>
                <div class="controls-main">
                  <button class="control-button control-play" type="button" id="play-toggle" aria-label="Воспроизвести">${icon('play')}</button>
                  <button class="icon-button control-skip" type="button" id="skip-back" title="Назад на 10 секунд" aria-label="Назад на 10 секунд">${icon('skipBack')}</button>
                  <button class="icon-button control-skip" type="button" id="skip-forward" title="Вперёд на 10 секунд" aria-label="Вперёд на 10 секунд">${icon('skipForward')}</button>
                  <div class="timeline-wrap">
                    <input class="timeline" id="seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Позиция в видео">
                  </div>
                  <div class="time-display"><span id="time-current">0:00</span><span class="time-divider">/</span><span id="time-duration">0:00</span></div>
                </div>
                <div class="controls-side">
                  <div class="volume-control">
                    <button class="icon-button" type="button" id="mute-toggle" aria-label="Выключить звук">${icon('volume')}</button>
                    <input class="volume-slider" id="volume" type="range" min="0" max="100" step="1" value="${Math.round(state.volume * 100)}" aria-label="Громкость">
                  </div>
                  <button class="icon-button" type="button" id="fullscreen-toggle" title="На весь экран" aria-label="На весь экран">${icon('fullscreen')}</button>
                </div>
              </div>
            </div>

            <div class="video-under">
              <div class="video-meta" id="video-meta"></div>
              <div class="host-tools" id="host-tools"></div>
            </div>
            <p class="sync-note" id="sync-note"></p>
          </section>

          <aside class="side-panel">
            <section class="people-section">
              <div class="side-heading">
                <h2>В зале</h2>
                <span class="side-count" id="people-count">0</span>
              </div>
              <ul class="people-list" id="people-list"></ul>
            </section>
            <section class="chat-section">
              <div class="side-heading"><h2>Обсуждение</h2></div>
              <div class="chat-log" id="chat-log"></div>
              <form class="chat-form" id="chat-form" autocomplete="off">
                <label class="sr-only" for="chat-input">Сообщение</label>
                <input id="chat-input" type="text" maxlength="300" placeholder="Написать в зал…" autocomplete="off">
                <button class="chat-send" type="submit" aria-label="Отправить">${icon('send')}</button>
              </form>
            </section>
          </aside>
        </div>
        </main>
      </div>
    </div>`;
    setApp(html);
    state.lobby = {
      stage: $('#stage-card'),
      stageInner: $('#player-stage'),
      mount: $('#player-mount'),
      empty: $('#stage-empty'),
      activation: $('#activation-overlay'),
      guard: $('#guest-guard'),
      loading: $('#player-loading'),
      warning: $('#stage-warning'),
      ad: $('#ad-badge'),
      controls: $('#player-controls'),
      meta: $('#video-meta'),
      tools: $('#host-tools'),
      syncNote: $('#sync-note'),
      chatLog: $('#chat-log'),
      chatInput: $('#chat-input')
    };

    $('[data-leave-room]').addEventListener('click', leaveRoom);
    $('#invite-button').addEventListener('click', openInviteDialog);
    $('#chat-form').addEventListener('submit', sendChatMessage);
    $('#activate-button').addEventListener('click', activatePlayback);
    const sidebarToggle = $('#sidebar-toggle');
    if (sidebarToggle) sidebarToggle.addEventListener('click', toggleSidebar);
    applySidebarState();
    wirePlayerControls();

    renderPeople();
    renderChat();
    updateVideoUI();
    updateConnectionUI();
    updateSyncNote();
    startLobbyTimers();
    mountVideo();
  }

  function leaveRoom() {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      try { state.ws.send(JSON.stringify({ type: 'leave' })); } catch {}
    }
    cleanupLobby();
    history.pushState({}, '', '/');
    renderHome();
  }

  function cleanupLobbyTimers() {
    stopHostLoop();
    clearInterval(state.uiTimer);
    clearInterval(state.elapsedTimer);
    state.uiTimer = null;
    state.elapsedTimer = null;
    clearInterval(state.playWatchdog);
    state.playWatchdog = null;
  }

  function destroyPlayer() {
    if (state.player) {
      try { state.player.destroy(); } catch {}
    }
    state.player = null;
    state.playerKey = null;
    state.playerReady = false;
    state.playerUnlocked = false;
    state.playerAd = false;
    state.playerWarning = '';
    state.applyingInitial = false;
    state.playWatchdog = null;
    const mount = $('#player-mount');
    if (mount) mount.innerHTML = '';
  }

  function cleanupLobby() {
    stopFullscreenIdle();
    cleanupLobbyTimers();
    destroyPlayer();
    if (state.ws) {
      const ws = state.ws;
      state.ws = null;
      try {
        ws._manual = true;
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'leave' }));
        ws.close();
      } catch {}
    }
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
    state.reconnectAttempt = 0;
    $$('dialog[open]').forEach((dialog) => dialog.close());
    state.room = null;
    state.lobbyCode = null;
    state.lobby = null;
    state.selfId = null;
    state.isHost = false;
    state.hostSocketId = null;
    state.hostAccountId = null;
    state.video = null;
    state.sync = null;
    state.users = [];
    state.chat = [];
    state.wsStatus = 'idle';
  }

  function updateConnectionUI() {
    const badge = $('#connection-badge');
    if (badge) {
      const status = state.wsStatus;
      badge.className = 'connection-badge ' + (
        status === 'open' ? 'is-open' :
        status === 'connecting' || status === 'joining' ? 'is-waiting' :
        status === 'reconnecting' ? 'is-waiting' : 'is-offline'
      );
      const label = badge.querySelector('span');
      if (label) {
        label.textContent = status === 'open' ? 'на связи' :
          status === 'reconnecting' ? 'переподключение…' :
          status === 'connecting' ? 'подключаемся…' :
          status === 'joining' ? 'входим в зал…' : 'нет связи';
      }
    }
    const loading = $('#loading-status');
    if (loading) {
      loading.textContent = state.wsStatus === 'closed'
        ? 'Соединение потеряно. Пробуем ещё раз…'
        : state.wsStatus === 'reconnecting'
          ? 'Переподключаемся к залу…'
          : 'Ищем сеанс и участников';
    }
    const chatInput = $('#chat-input');
    const chatButton = $('.chat-send');
    if (chatInput) {
      const enabled = state.wsStatus === 'open';
      chatInput.disabled = !enabled;
      if (chatButton) chatButton.disabled = !enabled;
      chatInput.placeholder = enabled ? 'Написать в зал…' : 'Нет связи с залом…';
    }
  }

  function renderPeople() {
    const list = $('#people-list');
    const count = $('#people-count');
    if (!list) return;
    if (count) count.textContent = String(state.users.length);
    if (!state.users.length) {
      list.innerHTML = '<li class="people-empty">Пока никого</li>';
      return;
    }
    list.innerHTML = state.users.map((user) => `<li class="person ${user.host ? 'is-host' : ''}">
      ${avatar(user.nickname, 'avatar-small')}
      <span class="person-name">${esc(user.nickname)}</span>
      ${user.id === state.user?.id ? '<span class="you-tag">вы</span>' : ''}
      ${user.host ? '<span class="host-tag">хост</span>' : ''}
    </li>`).join('');
  }

  function chatTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(date);
  }

  function renderChat() {
    const log = $('#chat-log');
    if (!log) return;
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    const last = state.chat[state.chat.length - 1];
    if (!state.chat.length) {
      log.innerHTML = `<div class="chat-empty">${icon('send')}<span>Скажите что-нибудь — сообщение увидят все в зале.</span></div>`;
      return;
    }
    log.innerHTML = state.chat.map((message) => {
      if (message.system) {
        return `<div class="chat-system">${esc(message.text)}</div>`;
      }
      const mine = message.userId === state.user?.id;
      return `<div class="chat-message ${mine ? 'is-mine' : ''}">
        ${avatar(message.nick || '?', 'avatar-tiny')}
        <div class="chat-bubble-wrap">
          <div class="chat-meta"><span class="chat-nick">${esc(message.nick || 'Гость')}</span><time>${chatTime(message.at)}</time></div>
          <div class="chat-bubble">${esc(message.text)}</div>
        </div>
      </div>`;
    }).join('');
    if (nearBottom || (last && last.userId === state.user?.id)) {
      log.scrollTop = log.scrollHeight;
    }
  }

  function sendChatMessage(event) {
    event.preventDefault();
    const input = $('#chat-input');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
      toast('Нет связи с залом', 'error');
      return;
    }
    state.ws.send(JSON.stringify({ type: 'chat', text }));
    input.value = '';
    input.focus({ preventScroll: true });
  }

  function openInviteDialog() {
    const code = state.room?.code || state.lobbyCode;
    if (!code) return;
    const link = `${location.origin}/room/${encodeURIComponent(code)}`;
    openDialog(`
      ${modalHeader('Приглашение', 'Позвать в зал')}
      <p class="modal-lead">Отправьте другу код или ссылку. После входа он сразу попадёт в этот сеанс.</p>
      <div class="invite-ticket">
        <span class="invite-ticket-label">Код зала</span>
        <strong class="invite-ticket-code">${esc(code)}</strong>
        <button class="btn btn-primary btn-small" type="button" data-copy="${esc(code)}">${icon('copy')} Скопировать код</button>
      </div>
      <div class="invite-links">
        <p class="invite-label">Ссылка на зал</p>
        <div class="link-row">
          <span class="link-row-icon">${icon('link')}</span>
          <code>${esc(link)}</code>
          <button class="icon-button copy-button" type="button" data-copy="${esc(link)}" aria-label="Скопировать ссылку" title="Скопировать ссылку">${icon('copy')}</button>
        </div>
      </div>
      <p class="invite-hint">${icon('wifi')} Друзья должны быть в той же Wi-Fi или локальной сети. Если не открывается — разрешите Node.js в брандмауэре Windows.</p>
      <div class="modal-actions"><button class="btn btn-outline" type="button" data-close-dialog>Готово</button></div>
    `, 'modal-invite');
  }

  function openVideoDialog() {
    if (!state.isHost) {
      toast('Видео выбирает хост', 'info');
      return;
    }
    const hasVideo = Boolean(state.video);
    const { close, card } = openDialog(`
      ${modalHeader('Показ', 'Что смотрим?')}
      <p class="modal-lead">Вставьте ссылку на VK Видео, RuTube, YouTube или прямой видеофайл.</p>
      <form class="modal-form" id="video-form">
        <label class="field">
          <span>Ссылка на видео</span>
          <input name="url" type="text" inputmode="url" placeholder="https://youtube.com/watch?v=… или https://rutube.ru/video/…" autofocus required>
        </label>
        <label class="field">
          <span>Название <em>необязательно</em></span>
          <input name="title" type="text" maxlength="120" placeholder="Подпишем видео">
        </label>
        <div class="provider-pills"><span>VK Видео</span><span>RuTube</span><span>YouTube</span><span>.mp4 · .webm</span></div>
        <p class="field-hint">Для закрытого VK-видео откройте «Экспортировать» и вставьте весь код — в нём есть ключ доступа.</p>
        <p class="form-error" data-form-error></p>
        <div class="modal-actions">
          ${hasVideo ? `<button class="btn btn-danger-ghost" type="button" id="clear-video-button">Убрать видео</button>` : ''}
          <button class="btn btn-primary" type="submit" id="set-video-button">Поставить в зал ${icon('forward')}</button>
        </div>
      </form>
    `, 'modal-video');

    const form = $('#video-form', card);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const url = form.url.value.trim();
      if (!url) {
        form.querySelector('[data-form-error]').textContent = 'Вставьте ссылку на видео.';
        return;
      }
      if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
        form.querySelector('[data-form-error]').textContent = 'Нет связи с залом. Попробуйте ещё раз.';
        return;
      }
      state.ws.send(JSON.stringify({ type: 'setVideo', url, title: form.title.value.trim() }));
      close();
    });
    const clear = $('#clear-video-button', card);
    if (clear) {
      clear.addEventListener('click', () => {
        if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return;
        state.ws.send(JSON.stringify({ type: 'clearVideo' }));
        close();
      });
    }
  }

  function syncSnapshot(snapshot) {
    if (!snapshot) return null;
    return {
      playing: Boolean(snapshot.playing),
      time: Math.max(0, Number(snapshot.time) || 0),
      receivedAt: performance.now(),
      seq: snapshot.seq || 0
    };
  }

  function expectedSyncTime() {
    const sync = state.sync;
    if (!sync) return 0;
    if (!sync.playing) return sync.time;
    return sync.time + Math.max(0, performance.now() - sync.receivedAt) / 1000;
  }

  function updateSyncNote() {
    const note = $('#sync-note');
    if (!note) return;
    if (!state.video) {
      note.innerHTML = `${icon('lock')} <span>Видео выбирает хост. Как только он включит показ, оно появится здесь.</span>`;
      return;
    }
    if (state.wsStatus !== 'open') {
      note.innerHTML = `<span class="sync-dot is-waiting"></span><span>Связь с залом потеряна. Переподключаемся…</span>`;
      return;
    }
    if (state.isHost) {
      note.innerHTML = `<span class="sync-dot"></span><span>Вы ведёте показ. Пауза и перемотка повторятся у всех.</span>`;
    } else {
      note.innerHTML = `${icon('lock')} <span>Управление у хоста. Ваши пауза и перемотка не собьют общий сеанс.</span>`;
    }
  }


  function playerHooks() {
    return {
      onReady: () => {
        state.playerReady = true;
        const loading = $('#player-loading');
        if (loading) loading.hidden = true;
        applyLocalVolume();
        applyInitialState();
        updateGuard();
        updateControlsUI();
      },
      onTime: (time, duration) => {
        if (Number.isFinite(duration) && duration > 0) state.duration = duration;
        updateControlsUI();
      },
      onPlayState: (playing) => {
        if (state.isHost && state.player && !state.applyingInitial && !state.playerAd &&
            performance.now() > state.ignoreHostEventsUntil) {
          sendHostSync(playing ? 'play' : 'pause', state.player.getTime(), playing);
        }
        updateControlsUI();
      },
      onEnded: () => {
        const endTime = state.player ? state.player.getDuration() : 0;
        if (state.isHost && !state.playerAd) sendHostSync('pause', endTime, false);
        updateControlsUI();
      },
      onAd: (active) => {
        state.playerAd = Boolean(active);
        const badge = $('#ad-badge');
        if (badge) badge.hidden = !state.playerAd;
        if (!state.playerAd && !state.isHost) {
          applyGuestSync('ad-end', true);
        }
        updateControlsUI();
      },
      onVolume: (volume, muted) => {
        if (Number.isFinite(Number(volume))) {
          state.volume = Math.max(0, Math.min(1, Number(volume)));
          localStorage.setItem('seans.volume', String(state.volume));
        }
        if (typeof muted === 'boolean') {
          state.muted = muted;
          localStorage.setItem('seans.muted', muted ? '1' : '0');
        }
        updateVolumeUI();
      },
      onWarning: (message) => {
        state.playerWarning = message;
        showPlayerMessage(message, true);
        updateGuard();
      },
      onError: (message) => {
        const canFallback = state.video && state.video.hlsUrl && state.video.embedUrl &&
          (state.video.provider === 'rutube' || state.video.provider === 'vk') &&
          state.player && state.player.mode === 'hls' &&
          state.hlsFallbackKey !== state.video.key;
        if (canFallback) {
          state.hlsFallbackKey = state.video.key;
          const failedPlayer = state.player;
          const fallbackVideo = { ...state.video };
          delete fallbackVideo.hlsUrl;
          const label = fallbackVideo.provider === 'vk' ? 'VK' : 'RuTube';
          setTimeout(() => {
            if (state.player !== failedPlayer || !state.video || state.video.key !== fallbackVideo.key) return;
            state.video = fallbackVideo;
            mountVideo();
            showPlayerMessage('Прямой поток не открылся — включили встроенный плеер ' + label + '.', true);
          }, 0);
          return;
        }
        state.playerWarning = message;
        showPlayerMessage(message, true);
        toast(message, 'error', 6000);
        updateGuard();
        if (state.isHost && state.player && !state.applyingInitial && !state.playerAd) {
          sendHostSync('pause', state.player.getTime(), false);
        }
      }
    };
  }

  function applyLocalVolume() {
    if (!state.player) return;
    try {
      state.player.setVolume(state.volume);
      state.player.setMuted(state.muted);
    } catch {}
    updateVolumeUI();
  }

  function showPlayerMessage(message, warning) {
    const holder = $('#stage-warning');
    if (!holder) return;
    holder.hidden = false;
    holder.className = 'stage-warning' + (warning ? ' is-warning' : '');
    holder.innerHTML = `<span class="warning-dot"></span><span>${esc(message)}</span>`;
  }

  function hidePlayerMessage() {
    const holder = $('#stage-warning');
    if (holder) {
      holder.hidden = true;
      holder.innerHTML = '';
    }
  }

  function mountVideo() {
    const video = state.video;
    destroyPlayer();
    clearTimeout(state.loadingTimeout);
    hidePlayerMessage();
    const ad = $('#ad-badge');
    if (ad) ad.hidden = true;
    const loading = $('#player-loading');
    if (loading) loading.hidden = true;
    updateVideoUI();
    if (!video || !state.lobby || !state.lobby.mount) return;
    state.playerUnlocked = state.isHost;
    state.duration = 0;
    state.playerKey = video.key;
    state.lobby.mount.hidden = false;
    state.lobby.mount.innerHTML = '';
    if (loading) loading.hidden = false;
    try {
      state.player = window.PlayerKit.create(video, state.lobby.mount, playerHooks());
    } catch (err) {
      showPlayerMessage(err.message || 'Не удалось открыть плеер', true);
      if (loading) loading.hidden = true;
      return;
    }
    applyLocalVolume();
    state.loadingTimeout = setTimeout(() => {
      if (!state.playerReady && state.playerKey === video.key) {
        const holder = $('#player-loading');
        if (holder) holder.hidden = true;
      }
    }, 15000);
    updateGuard();
    updateControlsUI();
  }

  function getEffectiveDuration() {
    if (state.player) {
      try {
        const value = Number(state.player.getDuration());
        if (Number.isFinite(value) && value > 0) return value;
      } catch {}
    }
    return Number(state.duration) || 0;
  }

  function getDisplayTime() {
    if (state.scrubbing) {
      const input = $('#seek');
      const duration = getEffectiveDuration();
      if (input && duration) return (Number(input.value) / 1000) * duration;
    }
    if (state.playerReady && state.player) {
      try { return Number(state.player.getTime()) || 0; } catch {}
    }
    if (!state.isHost && state.sync) return expectedSyncTime();
    return Number(state.sync?.time) || 0;
  }

  function updateVolumeUI() {
    const muteButton = $('#mute-toggle');
    const slider = $('#volume');
    if (slider) {
      const percent = Math.round((state.muted ? 0 : state.volume) * 100);
      slider.value = String(percent);
      slider.style.setProperty('--fill', `${percent}%`);
    }
    if (muteButton) {
      const wanted = state.muted || state.volume === 0 ? 'volumeOff' : 'volume';
      if (muteButton.dataset.icon !== wanted) {
        muteButton.innerHTML = icon(wanted);
        muteButton.dataset.icon = wanted;
      }
      muteButton.setAttribute('aria-label', state.muted ? 'Включить звук' : 'Выключить звук');
    }
  }

  function updateControlsUI() {
    if (!state.lobby) return;
    const controls = state.lobby.controls;
    if (!controls) return;
    controls.hidden = !state.video;
    if (!state.video) return;
    const isHost = state.isHost;
    const playing = isHost
      ? Boolean(state.player && state.player.isPlaying())
      : Boolean(state.sync?.playing);
    const duration = getEffectiveDuration();
    let position = getDisplayTime();
    if (duration > 0) position = Math.min(position, duration);
    position = Math.max(0, position);

    const playButton = $('#play-toggle');
    if (playButton) {
      playButton.disabled = !isHost;
      playButton.title = isHost ? (playing ? 'Пауза' : 'Воспроизвести') : 'Управляет хост';
      const wanted = playing ? 'pause' : 'play';
      if (playButton.dataset.icon !== wanted) {
        playButton.innerHTML = icon(wanted);
        playButton.dataset.icon = wanted;
      }
      playButton.setAttribute('aria-label', isHost ? (playing ? 'Пауза' : 'Воспроизвести') : 'Управляет хост');
    }

    const seek = $('#seek');
    if (seek) {
      const maxValue = duration > 0 ? Math.round((position / duration) * 1000) : 0;
      if (!state.scrubbing) {
        seek.value = String(Math.max(0, Math.min(1000, maxValue)));
        seek.style.setProperty('--fill', `${seek.value / 10}%`);
      }
      seek.disabled = !isHost || duration <= 0;
      seek.title = isHost ? 'Перемотать видео' : 'Перемотка у хоста';
    }

    const currentLabel = $('#time-current');
    const durationLabel = $('#time-duration');
    if (currentLabel) currentLabel.textContent = formatClock(position);
    if (durationLabel) durationLabel.textContent = duration > 0 ? formatClock(duration) : '--:--';

    const back = $('#skip-back');
    const forward = $('#skip-forward');
    for (const button of [back, forward]) {
      if (button) {
        button.disabled = !isHost;
        button.title = isHost ? button.title : 'Управляет хост';
      }
    }
    updateVolumeUI();
    updateGuard();
  }

  function updateVideoUI() {
    if (!state.lobby) return;
    const video = state.video;
    const stage = $('#player-stage');
    if (stage) stage.classList.toggle('has-video', Boolean(video));
    const mount = state.lobby.mount;
    if (mount) mount.hidden = !video;
    const controls = state.lobby.controls;
    if (controls) controls.hidden = !video;
    const empty = state.lobby.empty;
    if (empty) {
      empty.hidden = Boolean(video);
      if (!video) renderStageEmpty();
    }
    if (!video) {
      hideActivation();
      const guard = state.lobby.guard;
      if (guard) guard.hidden = true;
      const ad = state.lobby.ad;
      if (ad) ad.hidden = true;
      state.playerAd = false;
    }
    renderVideoMeta();
    updateGuard();
    updateSyncNote();
    updateControlsUI();
  }

  function renderStageEmpty() {
    const empty = state.lobby && state.lobby.empty;
    if (!empty) return;
    const isHost = state.isHost;
    empty.innerHTML = `<div class="empty-stage-inner">
      <span class="empty-stage-mark">${icon(isHost ? 'screen' : 'film')}</span>
      <p class="eyebrow">${isHost ? 'Хост зала' : 'Ждём хоста'}</p>
      <h2>${isHost ? 'Что будем смотреть?' : 'Хост готовит сеанс'}</h2>
      <p>${isHost
        ? 'Вставьте ссылку на VK Видео, RuTube, YouTube или прямой видеофайл. Гости увидят его автоматически.'
        : 'Как только фильм будет выбран, он появится здесь. Можно пока поболтать в обсуждении.'}</p>
      ${isHost ? `<button class="btn btn-primary" type="button" id="empty-choose-video">${icon('plus')} Выбрать видео</button>` : `<span class="waiting-dots" aria-hidden="true"><i></i><i></i><i></i></span>`}
    </div>`;
    const choose = $('#empty-choose-video');
    if (choose) choose.addEventListener('click', openVideoDialog);
  }

  function renderVideoMeta() {
    if (!state.lobby) return;
    const meta = state.lobby.meta;
    const tools = state.lobby.tools;
    if (!meta) return;
    const video = state.video;
    if (!video) {
      meta.innerHTML = `<div class="video-meta-empty"><p class="eyebrow">Сейчас в зале</p><p class="video-placeholder">Видео ещё не выбрано</p></div>`;
      if (tools) tools.innerHTML = '';
      return;
    }
    const label = providerName(video.provider);
    meta.innerHTML = `<div class="video-heading">
      <span class="provider-badge provider-${esc(video.provider)}">${esc(label)}</span>
      <h2>${esc(video.title || 'Видео')}</h2>
    </div>
    ${video.sourceUrl ? `<a class="source-link" href="${esc(video.sourceUrl)}" target="_blank" rel="noopener noreferrer">Открыть оригинал ${icon('external')}</a>` : ''}`;
    if (tools) {
      tools.innerHTML = state.isHost
        ? `<button class="btn btn-secondary btn-small" type="button" id="change-video-button">${icon('edit')} Сменить видео</button>`
        : '';
      const change = $('#change-video-button');
      if (change) change.addEventListener('click', openVideoDialog);
    }
  }

  function updateGuard() {
    if (!state.lobby) return;
    const guard = state.lobby.guard;
    if (!guard) return;
    const available = Boolean(state.player && state.player.controlAvailable);
    const show = Boolean(
      state.video &&
      !state.isHost &&
      state.playerReady &&
      state.playerUnlocked &&
      available
    );
    guard.hidden = !show;
  }

  function showActivation(reason) {
    if (!state.lobby || state.isHost || !state.playerReady || !state.video) return;
    const overlay = state.lobby.activation;
    if (!overlay) return;
    state.activationReason = reason || 'join';
    const title = overlay.querySelector('.activation-text');
    const sub = $('#activation-sub');
    if (title) {
      title.textContent = state.activationReason === 'stuck'
        ? 'Включить воспроизведение'
        : 'Присоединиться к сеансу';
    }
    if (sub) {
      const sync = state.sync;
      if (state.activationReason === 'stuck') {
        sub.textContent = 'Браузер остановил автозапуск — нажмите ещё раз';
      } else if (sync && sync.playing) {
        sub.textContent = `Сеанс идёт · ${formatClock(expectedSyncTime())}`;
      } else {
        sub.textContent = 'Включите звук, чтобы смотреть вместе';
      }
    }
    overlay.hidden = false;
    updateGuard();
  }

  function hideActivation() {
    if (state.lobby && state.lobby.activation) {
      state.lobby.activation.hidden = true;
    }
  }

  function activatePlayback() {
    if (!state.player || !state.playerReady || state.isHost) return;
    state.playerUnlocked = true;
    hideActivation();
    try {
      state.player.setVolume(state.volume);
      state.player.setMuted(state.muted);
    } catch {}
    if (state.sync && state.sync.playing) {
      const expected = expectedSyncTime();
      state.player.seek(expected);
      state.player.play();
      armWatchdog();
    } else if (state.sync) {
      state.player.pause();
      state.player.seek(state.sync.time);
    }
    updateGuard();
    updateControlsUI();
  }

  function applyInitialState() {
    if (!state.playerReady || !state.player || !state.video || state.applyingInitial) return;
    state.applyingInitial = true;
    const sync = state.sync || { playing: false, time: 0 };
    try {
      if (state.isHost) {
        state.ignoreHostEventsUntil = performance.now() + 1500;
        state.player.seek(expectedSyncTime());
        if (sync.playing) state.player.play();
        else state.player.pause();
        hideActivation();
        state.playerUnlocked = true;
        state.hostSnapshot = {
          time: expectedSyncTime(),
          playing: sync.playing,
          at: performance.now()
        };
        startHostLoop();
        updateGuard();
      } else {
        applyLocalVolume();
        if (sync.playing) {
          if (!state.playerUnlocked) {
            state.player.pause();
            state.player.seek(expectedSyncTime());
            showActivation('join');
          } else {
            applyGuestSync('initial', true);
          }
        } else {
          hideActivation();
          state.player.pause();
          state.player.seek(sync.time);
        }
        updateGuard();
      }
    } finally {
      state.applyingInitial = false;
    }
    updateControlsUI();
  }

  function applyGuestSync(action, force = false) {
    if (state.isHost || !state.player || !state.playerReady || !state.video || !state.sync) return;
    if (state.playerAd) return;
    const sync = state.sync;
    const player = state.player;

    if (!sync.playing) {
      hideActivation();
      if (player.isPlaying()) player.pause();
      const drift = Math.abs(player.getTime() - sync.time);
      if (force || drift > 1.6) player.seek(sync.time);
      updateGuard();
      return;
    }

    if (!state.playerUnlocked) {
      const overlayVisible = state.lobby && state.lobby.activation && !state.lobby.activation.hidden;
      if (!overlayVisible) {
        if (player.isPlaying()) player.pause();
        if (Math.abs(player.getTime() - expectedSyncTime()) > 0.8) {
          player.seek(expectedSyncTime());
        }
        showActivation('join');
      }
      return;
    }

    hideActivation();
    const expected = expectedSyncTime();
    const drift = player.getTime() - expected;
    const threshold = action === 'seek' || action === 'play' ? 1.2 : 2.4;
    if (force || Math.abs(drift) > threshold) {
      player.seek(expected);
    }
    if (!player.isPlaying()) {
      player.play();
      armWatchdog();
    }
    updateGuard();
  }

  function armWatchdog() {
    clearInterval(state.playWatchdog);
    const started = performance.now();
    const startTime = state.player ? state.player.getTime() : 0;
    state.playWatchdog = setInterval(() => {
      if (state.isHost || !state.player || !state.playerUnlocked || !state.sync?.playing) {
        clearInterval(state.playWatchdog);
        state.playWatchdog = null;
        return;
      }
      if (performance.now() - started > 6000) {
        clearInterval(state.playWatchdog);
        state.playWatchdog = null;
        return;
      }
      if (state.playerAd) return;
      const advanced = Math.abs(state.player.getTime() - startTime) > 0.5;
      if (advanced) {
        clearInterval(state.playWatchdog);
        state.playWatchdog = null;
      } else if (Math.abs(state.player.getTime() - expectedSyncTime()) > 1.5) {
        state.player.seek(expectedSyncTime());
        state.player.play();
      } else {
        showActivation('stuck');
      }
    }, 1800);
  }

  function sendHostSync(action, time, playing) {
    if (!state.isHost || state.playerAd || !state.ws || state.ws.readyState !== WebSocket.OPEN || !state.video) return;
    const cleanTime = Math.max(0, Number(time) || 0);
    const signature = `${action}:${playing ? 1 : 0}:${Math.round(cleanTime)}`;
    const now = performance.now();
    const duplicateWindow = action === 'tick' ? 1800 : 500;
    if (signature === state.lastSyncSignature && now - state.lastSyncSentAt < duplicateWindow) return;
    state.lastSyncSignature = signature;
    state.lastSyncSentAt = now;
    state.hostSnapshot = { time: cleanTime, playing: Boolean(playing), at: now };
    try {
      state.ws.send(JSON.stringify({
        type: 'sync',
        action,
        time: cleanTime,
        playing: Boolean(playing)
      }));
    } catch {}
  }

  function startHostLoop() {
    if (!state.isHost) return;
    if (state.hostLoop) return;
    state.hostSnapshot = null;
    state.hostLoop = setInterval(() => {
      if (!state.isHost || state.view !== 'lobby' || !state.player || !state.playerReady ||
          !state.video || !state.ws || state.ws.readyState !== WebSocket.OPEN) {
        return;
      }
      if (performance.now() < state.ignoreHostEventsUntil) return;
      if (state.playerAd || state.player.adPlaying) return;
      const time = state.player.getTime();
      const playing = state.player.isPlaying();
      const snapshot = state.hostSnapshot;
      if (snapshot) {
        const elapsed = Math.max(0, performance.now() - snapshot.at) / 1000;
        const expected = snapshot.time + (snapshot.playing ? elapsed : 0);
        if (playing !== snapshot.playing) {
          sendHostSync(playing ? 'play' : 'pause', time, playing);
          return;
        }
        if (Math.abs(time - expected) > 3.2) {
          sendHostSync('seek', time, playing);
          return;
        }
      }
      if (state.users.length > 1) sendHostSync('tick', time, playing);
    }, 2500);
  }

  function stopHostLoop() {
    clearInterval(state.hostLoop);
    state.hostLoop = null;
    state.hostSnapshot = null;
  }

  function startLobbyTimers() {
    clearInterval(state.uiTimer);
    clearInterval(state.elapsedTimer);
    state.uiTimer = setInterval(() => {
      if (state.view === 'lobby') updateControlsUI();
    }, 500);
    state.elapsedTimer = setInterval(() => {
      if (state.view !== 'lobby') return;
      if (!state.isHost) applyGuestSync('tick');
      updateControlsUI();
    }, 1000);
  }

  function seekRelative(seconds) {
    if (!state.isHost || !state.player) return;
    const duration = getEffectiveDuration();
    let target = Math.max(0, state.player.getTime() + seconds);
    if (duration > 0) target = Math.min(duration, target);
    state.player.seek(target);
    sendHostSync('seek', target, state.player.isPlaying());
    updateControlsUI();
  }

  function togglePlayback() {
    if (!state.isHost) {
      toast('Пауза и перемотка — у хоста', 'info');
      return;
    }
    if (!state.player) {
      if (!state.video) openVideoDialog();
      return;
    }
    if (!state.playerReady) {
      toast('Плеер ещё загружается', 'info');
      return;
    }
    if (state.player.isPlaying()) state.player.pause();
    else state.player.play();
  }

  async function toggleFullscreen() {
    const stage = state.lobby && state.lobby.stage;
    if (!stage) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {
      toast('Полноэкранный режим недоступен', 'error');
    }
  }

  let fullscreenIdleTimer = null;
  const FULLSCREEN_IDLE_MS = 2800;

  function isStageFullscreen() {
    return Boolean(state.lobby && state.lobby.stage && document.fullscreenElement === state.lobby.stage);
  }

  function stopFullscreenIdle() {
    clearTimeout(fullscreenIdleTimer);
    fullscreenIdleTimer = null;
    const stage = state.lobby && state.lobby.stage;
    if (stage) stage.classList.remove('is-idle');
  }

  function wakeFullscreenControls() {
    const stage = state.lobby && state.lobby.stage;
    if (!stage) return;
    stage.classList.remove('is-idle');
    clearTimeout(fullscreenIdleTimer);
    fullscreenIdleTimer = null;
    if (!isStageFullscreen()) return;
    fullscreenIdleTimer = setTimeout(() => {
      fullscreenIdleTimer = null;
      if (!isStageFullscreen()) return;
      if (state.scrubbing || $('dialog[open]')) {
        wakeFullscreenControls();
        return;
      }
      stage.classList.add('is-idle');
    }, FULLSCREEN_IDLE_MS);
  }

  function syncFullscreenIcon() {
    const button = $('#fullscreen-toggle');
    const active = Boolean(document.fullscreenElement);
    if (button) {
      button.innerHTML = active
        ? `${icon('fullscreenExit')}<span class="fullscreen-label">Выйти</span>`
        : icon('fullscreen');
      button.title = active ? 'Выйти из полноэкранного режима' : 'На весь экран';
      button.setAttribute('aria-label', active ? 'Выйти из полноэкранного режима' : 'На весь экран');
    }
    if (active && state.lobby && state.lobby.stage) wakeFullscreenControls();
    else stopFullscreenIdle();
  }

  function wirePlayerControls() {
    const playButton = $('#play-toggle');
    if (playButton) playButton.addEventListener('click', togglePlayback);

    const back = $('#skip-back');
    if (back) back.addEventListener('click', () => seekRelative(-10));
    const forward = $('#skip-forward');
    if (forward) forward.addEventListener('click', () => seekRelative(10));

    const seek = $('#seek');
    if (seek) {
      seek.addEventListener('pointerdown', () => {
        if (!state.isHost) return;
        state.scrubbing = true;
      });
      seek.addEventListener('input', () => {
        if (!state.isHost) return;
        state.scrubbing = true;
        const duration = getEffectiveDuration();
        const current = $('#time-current');
        if (current && duration) {
          current.textContent = formatClock((Number(seek.value) / 1000) * duration);
        }
        seek.style.setProperty('--fill', `${Number(seek.value) / 10}%`);
      });
      seek.addEventListener('change', () => {
        if (!state.isHost) {
          state.scrubbing = false;
          return;
        }
        const duration = getEffectiveDuration();
        if (duration > 0 && state.player) {
          const target = (Number(seek.value) / 1000) * duration;
          state.player.seek(target);
          sendHostSync('seek', target, state.player.isPlaying());
        }
        state.scrubbing = false;
        updateControlsUI();
      });
    }

    const mute = $('#mute-toggle');
    if (mute) {
      mute.addEventListener('click', () => {
        state.muted = !state.muted;
        if (!state.muted && state.volume === 0) {
          state.volume = 0.6;
          if (state.player) state.player.setVolume(state.volume);
        }
        localStorage.setItem('seans.muted', state.muted ? '1' : '0');
        localStorage.setItem('seans.volume', String(state.volume));
        if (state.player) state.player.setMuted(state.muted);
        updateVolumeUI();
      });
    }

    const volume = $('#volume');
    if (volume) {
      volume.addEventListener('input', () => {
        state.volume = Number(volume.value) / 100;
        volume.style.setProperty('--fill', `${volume.value}%`);
        if (state.player) state.player.setVolume(state.volume);
        if (state.volume > 0 && state.muted) {
          state.muted = false;
          localStorage.setItem('seans.muted', '0');
          if (state.player) state.player.setMuted(false);
        }
        localStorage.setItem('seans.volume', String(state.volume));
        updateVolumeUI();
      });
    }

    const fullscreen = $('#fullscreen-toggle');
    if (fullscreen) fullscreen.addEventListener('click', toggleFullscreen);
    updateVolumeUI();
  }

  document.addEventListener('fullscreenchange', syncFullscreenIcon);
  ['pointermove', 'pointerdown', 'touchstart'].forEach((type) => {
    document.addEventListener(type, () => {
      if (isStageFullscreen()) wakeFullscreenControls();
    }, { passive: true });
  });
  document.addEventListener('focusin', () => {
    if (isStageFullscreen()) wakeFullscreenControls();
  });
  document.addEventListener('keydown', () => {
    if (isStageFullscreen()) wakeFullscreenControls();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (state.view !== 'lobby' || $('dialog[open]')) return;
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Space') {
      if (!state.isHost) return;
      event.preventDefault();
      togglePlayback();
    } else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      if (!state.isHost) return;
      event.preventDefault();
      seekRelative(event.code === 'ArrowLeft' ? -10 : 10);
    } else if (event.code === 'KeyM') {
      const mute = $('#mute-toggle');
      if (mute) mute.click();
    } else if (event.code === 'KeyF') {
      toggleFullscreen();
    }
  });

  window.Seans = { state, api, esc, icon, avatar, formatDuration, formatClock, formatDate, plural, toast, copyText };
  window.addEventListener('DOMContentLoaded', boot);
})();



