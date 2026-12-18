'use strict';


(function () {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  class BasePlayer {
    constructor(video, mount, hooks) {
      this.video = video;
      this.mount = mount;
      this.hooks = hooks || {};
      this.destroyed = false;
      this.ready = false;
      this.controlAvailable = false;
      this.playing = false;
      this.adPlaying = false;
      this.duration = 0;
      this.lastTime = 0;
      this.lastTimeAt = performance.now();
      this.lastVolume = 1;
      this.muted = false;
    }

    emitTime(time, duration) {
      if (this.destroyed) return;
      const value = Number(time);
      if (!Number.isFinite(value) || value < 0) return;
      this.lastTime = value;
      this.lastTimeAt = performance.now();
      if (Number.isFinite(Number(duration)) && Number(duration) > 0) {
        this.duration = Number(duration);
      }
      if (this.hooks.onTime) this.hooks.onTime(value, this.duration, this);
    }

    setPlaying(value) {
      const next = Boolean(value);
      if (this.playing === next) return;
      this.playing = next;
      if (!next) {
        this.lastTime = this.getTime();
        this.lastTimeAt = performance.now();
      }
      if (this.hooks.onPlayState) this.hooks.onPlayState(next, this);
    }

    setAd(value) {
      const next = Boolean(value);
      if (this.adPlaying === next) return;
      this.adPlaying = next;
      if (this.hooks.onAd) this.hooks.onAd(next, this);
    }

    getTime() {
      if (!this.playing) return this.lastTime;
      const elapsed = clamp((performance.now() - this.lastTimeAt) / 1000, 0, 3);
      const estimate = this.lastTime + elapsed;
      return this.duration > 0 ? Math.min(estimate, this.duration) : estimate;
    }

    getDuration() {
      return this.duration || 0;
    }

    isPlaying() {
      return this.playing;
    }

    warn(message) {
      if (this.warningShown) return;
      this.warningShown = true;
      if (this.hooks.onWarning) this.hooks.onWarning(message, this);
    }

    seek() {}
    play() {}
    pause() {}
    setVolume() {}
    setMuted() {}
    destroy() { this.destroyed = true; }
  }

  class DirectPlayer extends BasePlayer {
    constructor(video, mount, hooks) {
      super(video, mount, hooks);
      this.element = document.createElement('video');
      this.element.className = 'native-video';
      this.element.playsInline = true;
      this.element.preload = 'metadata';
      this.element.controls = false;
      if (video.src) this.element.src = video.src;
      this.element.setAttribute('aria-label', video.title || 'Видео');
      this.bindEvents();
      mount.appendChild(this.element);
    }

    bindEvents() {
      const el = this.element;
      this.onLoaded = () => {
        if (this.destroyed || this.ready) return;
        this.duration = Number(el.duration) || 0;
        this.ready = true;
        this.controlAvailable = true;
        if (this.hooks.onReady) this.hooks.onReady(this);
      };
      this.onTimeUpdate = () => {
        this.emitTime(el.currentTime, el.duration);
      };
      this.onPlay = () => this.setPlaying(true);
      this.onPause = () => this.setPlaying(false);
      this.onEnded = () => {
        this.playing = false;
        this.lastTime = this.duration || el.currentTime;
        if (this.hooks.onEnded) this.hooks.onEnded(this);
        if (this.hooks.onPlayState) this.hooks.onPlayState(false, this);
      };
      this.onVolume = () => {
        this.lastVolume = el.volume;
        this.muted = el.muted;
        if (this.hooks.onVolume) this.hooks.onVolume(el.volume, el.muted, this);
      };
      this.onError = () => {
        if (this.hooks.onError) {
          this.hooks.onError('Не удалось воспроизвести видео. Проверьте прямую ссылку и формат файла.', this);
        }
      };
      this.onSeeked = () => this.emitTime(el.currentTime, el.duration);
      el.addEventListener('loadedmetadata', this.onLoaded);
      el.addEventListener('timeupdate', this.onTimeUpdate);
      el.addEventListener('seeked', this.onSeeked);
      el.addEventListener('play', this.onPlay);
      el.addEventListener('pause', this.onPause);
      el.addEventListener('ended', this.onEnded);
      el.addEventListener('volumechange', this.onVolume);
      el.addEventListener('error', this.onError);
    }

    play() {
      const promise = this.element.play();
      if (promise && promise.catch) {
        promise.catch((err) => {
          if (err && err.name === 'NotAllowedError') return;
          if (this.hooks.onError) this.hooks.onError('Браузер не смог запустить воспроизведение.', this);
        });
      }
    }

    pause() {
      this.element.pause();
    }

    seek(time) {
      const target = clamp(Number(time) || 0, 0, this.duration || 1e9);
      try {
        this.element.currentTime = target;
        this.emitTime(target, this.duration);
      } catch {}
    }

    setVolume(volume) {
      this.element.volume = clamp(Number(volume), 0, 1);
      this.lastVolume = this.element.volume;
    }

    setMuted(muted) {
      this.element.muted = Boolean(muted);
      this.muted = this.element.muted;
    }

    getTime() {
      return Number(this.element.currentTime) || 0;
    }

    getDuration() {
      return Number(this.element.duration) || this.duration || 0;
    }

    isPlaying() {
      return !this.element.paused && !this.element.ended;
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      const el = this.element;
      el.removeEventListener('loadedmetadata', this.onLoaded);
      el.removeEventListener('timeupdate', this.onTimeUpdate);
      el.removeEventListener('seeked', this.onSeeked);
      el.removeEventListener('play', this.onPlay);
      el.removeEventListener('pause', this.onPause);
      el.removeEventListener('ended', this.onEnded);
      el.removeEventListener('volumechange', this.onVolume);
      el.removeEventListener('error', this.onError);
      try { el.pause(); } catch {}
      try { el.removeAttribute('src'); el.load(); } catch {}
      el.remove();
    }
  }

  class HlsPlayer extends DirectPlayer {
    constructor(video, mount, hooks) {
      super({ ...video, src: '' }, mount, hooks);
      this.mode = 'hls';
      this.hls = null;
      this.recoveries = 0;
      this.label = video.provider === 'vk' ? 'VK' : 'RuTube';
      this.attachStream();
    }

    attachStream() {
      const el = this.element;
      const url = this.video.hlsUrl;
      if (window.Hls && window.Hls.isSupported()) {
        const hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 90,
          maxBufferLength: 30
        });
        this.hls = hls;
        hls.on(window.Hls.Events.ERROR, (event, data) => {
          if (this.destroyed || !data) return;
          if (!data.fatal) return;
          if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && this.recoveries < 2) {
            this.recoveries += 1;
            try { hls.recoverMediaError(); return; } catch {}
          }
          if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && this.recoveries < 1) {
            this.recoveries += 1;
            try { hls.startLoad(); return; } catch {}
          }
          this.warn('Прямой поток ' + this.label + ' не открылся.');
          if (this.hooks.onError) {
            this.hooks.onError('Прямой поток ' + this.label + ' недоступен — включаем встроенный плеер.', this);
          }
        });
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          if (this.destroyed || this.ready) return;
          this.ready = true;
          this.controlAvailable = true;
          if (this.hooks.onReady) this.hooks.onReady(this);
        });
        hls.loadSource(url);
        hls.attachMedia(el);
        return;
      }
      if (el.canPlayType('application/vnd.apple.mpegurl')) {
        el.src = url;
        return;
      }
      this.warn('Браузер не поддерживает HLS.');
      if (this.hooks.onError) this.hooks.onError('Браузер не поддерживает прямой поток ' + this.label + '.', this);
    }

    destroy() {
      if (this.destroyed) return;
      try { if (this.hls) this.hls.destroy(); } catch {}
      this.hls = null;
      super.destroy();
    }
  }

  class RutubePlayer extends BasePlayer {
    constructor(video, mount, hooks) {
      super(video, mount, hooks);
      this.commandQueue = [];
      this.ready = false;
      this.iframe = document.createElement('iframe');
      const src = new URL(video.embedUrl);
      src.searchParams.set('autoplay', 'false');
      src.searchParams.set('skinColor', 'e0b062');
      this.iframe.src = src.toString();
      this.iframe.title = video.title || 'Видео RuTube';
      this.iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write';
      this.iframe.allowFullscreen = true;
      this.iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      this.iframe.className = 'player-frame';
      this.iframe.addEventListener('load', () => {
        if (this.destroyed) return;
        if (this.hooks.onFrameLoad) this.hooks.onFrameLoad(this);
      });

      this.onMessage = (event) => {
        if (this.destroyed) return;
        if (event.source !== this.iframe.contentWindow) return;
        let message = event.data;
        if (typeof message === 'string') {
          try { message = JSON.parse(message); } catch { return; }
        }
        if (!message || typeof message !== 'object' || typeof message.type !== 'string') return;
        this.handleRuTubeEvent(message);
      };
      window.addEventListener('message', this.onMessage);
      mount.appendChild(this.iframe);
    }

    send(type, data) {
      if (this.destroyed) return;
      const message = { type, data: data || {} };
      if (!this.ready) {
        if (this.commandQueue.length < 20) this.commandQueue.push(message);
        return;
      }
      try {
        this.iframe.contentWindow.postMessage(JSON.stringify(message), '*');
      } catch {}
    }

    handleRuTubeEvent(message) {
      const data = message.data || {};
      switch (message.type) {
        case 'player:ready':
          this.ready = true;
          this.controlAvailable = true;
          for (const item of this.commandQueue.splice(0)) {
            try { this.iframe.contentWindow.postMessage(JSON.stringify(item), '*'); } catch {}
          }
          if (this.hooks.onReady) this.hooks.onReady(this);
          break;
        case 'player:changeState':
          if (data.state === 'playing') {
            this.setPlaying(true);
          } else if (data.state === 'paused' || data.state === 'pause') {
            this.setPlaying(false);
          } else if (data.state === 'stopped' || data.state === 'completed') {
            this.setPlaying(false);
            if (this.hooks.onEnded) this.hooks.onEnded(this);
          }
          break;
        case 'player:currentTime':
          if (Number.isFinite(Number(data.time))) {
            const duration = Number(data.duration);
            if (Number.isFinite(duration) && duration > 0) this.duration = duration;
            this.emitTime(Number(data.time), this.duration);
          }
          break;
        case 'player:durationChange':
          if (Number.isFinite(Number(data.duration)) && Number(data.duration) > 0) {
            this.duration = Number(data.duration);
            if (this.hooks.onTime) this.hooks.onTime(this.getTime(), this.duration, this);
          }
          break;
        case 'player:playComplete':
          this.setPlaying(false);
          if (this.hooks.onEnded) this.hooks.onEnded(this);
          break;
        case 'player:rollState': {
          const state = String(data.state || '');
          if (state === 'play' || state === 'start' || state === 'started') this.setAd(true);
          else if (state === 'complete' || state === 'end' || state === 'ended') this.setAd(false);
          break;
        }
        case 'player:adStart':
          this.setAd(true);
          break;
        case 'player:adEnd':
          this.setAd(false);
          break;
        case 'player:volumeChange':
          if (Number.isFinite(Number(data.volume))) {
            this.lastVolume = Number(data.volume);
            this.muted = Boolean(data.muted);
            if (this.hooks.onVolume) this.hooks.onVolume(this.lastVolume, this.muted, this);
          }
          break;
        case 'player:error':
          if (this.hooks.onError) {
            this.hooks.onError(data.text || data.message || 'RuTube сообщил об ошибке воспроизведения.', this);
          }
          break;
        default:
          break;
      }
    }

    play() {
      this.setPlaying(true);
      this.send('player:play');
    }

    pause() {
      this.setPlaying(false);
      this.send('player:pause');
    }

    seek(time) {
      const target = clamp(Number(time) || 0, 0, this.duration || 1e9);
      this.emitTime(target, this.duration);
      this.send('player:setCurrentTime', { time: target });
    }

    setVolume(volume) {
      this.lastVolume = clamp(Number(volume) || 0, 0, 1);
      this.send('player:setVolume', { volume: this.lastVolume });
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this.send(this.muted ? 'player:mute' : 'player:unMute');
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      window.removeEventListener('message', this.onMessage);
      this.commandQueue.length = 0;
      this.iframe.remove();
    }
  }

  let vkApiPromise = null;

  function loadVkApi() {
    if (window.VK && window.VK.VideoPlayer) return Promise.resolve();
    if (vkApiPromise) return vkApiPromise;
    vkApiPromise = new Promise((resolve, reject) => {
      const sources = [
        'https://vk.ru/js/api/videoplayer.js',
        'https://vk.com/js/api/videoplayer.js'
      ];
      let index = 0;
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('VK API не загрузился за 12 секунд.'));
      }, 12000);
      const tryNext = () => {
        if (settled) return;
        if (window.VK && window.VK.VideoPlayer) {
          settled = true;
          clearTimeout(timeout);
          resolve();
          return;
        }
        if (index >= sources.length) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error('Скрипт VK Video API заблокирован или недоступен.'));
          return;
        }
        const script = document.createElement('script');
        script.src = sources[index++];
        script.async = true;
        script.onload = () => {
          if (window.VK && window.VK.VideoPlayer) {
            settled = true;
            clearTimeout(timeout);
            resolve();
          } else {
            tryNext();
          }
        };
        script.onerror = tryNext;
        document.head.appendChild(script);
      };
      tryNext();
    }).catch((err) => {
      vkApiPromise = null;
      throw err;
    });
    return vkApiPromise;
  }

  class VkPlayer extends BasePlayer {
    constructor(video, mount, hooks) {
      super(video, mount, hooks);
      this.iframe = document.createElement('iframe');
      const src = new URL(video.embedUrl);
      src.searchParams.set('js_api', '1');
      this.iframe.src = src.toString();
      this.iframe.title = video.title || 'Видео ВКонтакте';
      this.iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write';
      this.iframe.allowFullscreen = true;
      this.iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      this.iframe.className = 'player-frame';
      mount.appendChild(this.iframe);
      this.init();
    }

    init() {
      let frameLoaded = false;
      let apiLoaded = false;
      const maybeCreate = () => {
        if (this.destroyed || this.player) return;
        if (!frameLoaded || !apiLoaded) return;
        try {
          this.player = window.VK.VideoPlayer(this.iframe);
        } catch (err) {
          this.warn('VK Video API не смог подключиться к плееру.');
          return;
        }
        this.bindVkEvents();
        this.controlAvailable = true;
        this.pollTimer = setInterval(() => this.poll(), 1000);
        setTimeout(() => {
          if (!this.destroyed && !this.ready) {
            this.ready = true;
            if (this.hooks.onReady) this.hooks.onReady(this);
          }
        }, 2500);
      };

      this.iframe.addEventListener('load', () => {
        frameLoaded = true;
        maybeCreate();
      }, { once: true });

      loadVkApi().then(() => {
        apiLoaded = true;
        maybeCreate();
      }).catch(() => {
        this.warn('Не удалось подключить API VK. Проверьте блокировщик рекламы и обновите страницу.');
      });
    }

    warn(message) {
      if (this.warningShown) return;
      this.warningShown = true;
      if (this.hooks.onWarning) this.hooks.onWarning(message, this);
    }

    bindVkEvents() {
      const events = window.VK && window.VK.VideoPlayer && window.VK.VideoPlayer.Events;
      const fallback = {
        INITED: 'inited',
        STARTED: 'started',
        RESUMED: 'resumed',
        PAUSED: 'paused',
        ENDED: 'ended',
        TIMEUPDATE: 'timeupdate',
        VOLUMECHANGE: 'volumechange',
        ADSTARTED: 'adStarted',
        ADCOMPLETED: 'adCompleted',
        ERROR: 'error'
      };
      const name = (key) => (events && events[key]) || fallback[key] || key.toLowerCase();
      const player = this.player;
      const safeOn = (key, handler) => {
        try { player.on(name(key), handler); } catch {}
      };

      safeOn('INITED', () => {
        if (this.destroyed) return;
        this.ready = true;
        this.controlAvailable = true;
        if (this.hooks.onReady) this.hooks.onReady(this);
      });
      safeOn('STARTED', () => this.setPlaying(true));
      safeOn('RESUMED', () => this.setPlaying(true));
      safeOn('PAUSED', () => this.setPlaying(false));
      safeOn('ENDED', () => {
        this.setPlaying(false);
        if (this.hooks.onEnded) this.hooks.onEnded(this);
      });
      safeOn('TIMEUPDATE', (state) => {
        if (!state) return;
        const time = Number(state.time);
        const duration = Number(state.duration);
        if (Number.isFinite(time)) this.emitTime(time, duration);
        if (Number.isFinite(duration) && duration > 0) this.duration = duration;
      });
      safeOn('VOLUMECHANGE', (state) => {
        if (!state) return;
        if (Number.isFinite(Number(state.volume))) this.lastVolume = Number(state.volume);
        this.muted = Boolean(state.muted);
        if (this.hooks.onVolume) this.hooks.onVolume(this.lastVolume, this.muted, this);
      });
      safeOn('ADSTARTED', () => this.setAd(true));
      safeOn('ADCOMPLETED', () => this.setAd(false));
      safeOn('ERROR', () => {
        if (this.hooks.onError) this.hooks.onError('VK Видео сообщил об ошибке. Возможно, видео недоступно для встраивания.', this);
      });
    }

    poll() {
      if (this.destroyed || !this.player) return;
      try {
        const state = this.player.getState && this.player.getState();
        const time = this.player.getCurrentTime && Number(this.player.getCurrentTime());
        const duration = this.player.getDuration && Number(this.player.getDuration());
        if (Number.isFinite(duration) && duration > 0) this.duration = duration;
        if (Number.isFinite(time)) this.emitTime(time, this.duration);
        const playing = state === 'playing';
        if (playing !== this.playing) this.setPlaying(playing);
      } catch {}
    }

    play() {
      this.setPlaying(true);
      try { this.player && this.player.play(); } catch {}
    }

    pause() {
      this.setPlaying(false);
      try { this.player && this.player.pause(); } catch {}
    }

    seek(time) {
      const target = clamp(Number(time) || 0, 0, this.duration || 1e9);
      this.emitTime(target, this.duration);
      try { this.player && this.player.seek(target); } catch {}
    }

    setVolume(volume) {
      this.lastVolume = clamp(Number(volume) || 0, 0, 1);
      try { this.player && this.player.setVolume(this.lastVolume); } catch {}
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      try {
        if (!this.player) return;
        if (this.muted) this.player.mute();
        else this.player.unmute();
      } catch {}
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      clearInterval(this.pollTimer);
      try { this.player && this.player.destroy && this.player.destroy(); } catch {}
      this.iframe.remove();
    }
  }

  class YouTubePlayer extends BasePlayer {
    constructor(video, mount, hooks) {
      super(video, mount, hooks);
      this.commandQueue = [];
      this.ready = false;
      this.controlAvailable = false;
      this.ytApiPromise = null;
      this.element = document.createElement('div');
      this.element.className = 'player-frame';
      mount.appendChild(this.element);
      this.loadApi();
    }

    loadApi() {
      if (window.YT && window.YT.Player) { this.createPlayer(); return Promise.resolve(); }
      if (this.ytApiPromise) return this.ytApiPromise;
      this.ytApiPromise = new Promise((resolve) => {
        let settled = false;
        const done = () => { if (settled) return; settled = true; resolve(); };
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.onload = () => { try { window.YT.ready(() => done()); } catch { done(); } };
        document.head.appendChild(script);
        setTimeout(done, 12000);
      });
      return this.ytApiPromise.then(() => { if (!this.destroyed) this.createPlayer(); });
    }

    createPlayer() {
      if (this.destroyed || this.player) return;
      if (!window.YT || !window.YT.Player) return;
      this.player = new window.YT.Player(this.element, {
        videoId: this.video.id,
        width: '100%',
        height: '100%',
        playerVars: { autoplay: 0, controls: 0, rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          'onReady': () => {
            this.ready = true;
            this.controlAvailable = true;
            this.pollTimer = setInterval(() => this.poll(), 1000);
            if (this.hooks.onReady) this.hooks.onReady(this);
          },
          'onStateChange': (event) => {
            const state = Number(event && event.data);
            if (state === 1) this.setPlaying(true);
            else if (state === 2 || state === 5) this.setPlaying(false);
            else if (state === 0) { this.setPlaying(false); if (this.hooks.onEnded) this.hooks.onEnded(this); }
          }
        }
      });
    }

    poll() {
      if (this.destroyed || !this.player) return;
      try {
        const time = this.player.getCurrentTime && this.player.getCurrentTime();
        const duration = this.player.getDuration && this.player.getDuration();
        if (Number.isFinite(duration) && duration > 0) this.duration = duration;
        if (Number.isFinite(time)) this.emitTime(time, this.duration);
        const state = this.player.getPlayerState && this.player.getPlayerState();
        const playing = state === 1;
        if (playing !== this.playing) this.setPlaying(playing);
      } catch {}
    }

    play() { this.setPlaying(true); try { this.player && this.player.playVideo(); } catch {} }
    pause() { this.setPlaying(false); try { this.player && this.player.pauseVideo(); } catch {} }
    seek(time) {
      const target = clamp(Number(time) || 0, 0, this.duration || 1e9);
      this.emitTime(target, this.duration);
      try { this.player && this.player.seekTo(target, true); } catch {}
    }
    setVolume(volume) {
      this.lastVolume = clamp(Number(volume) || 0, 0, 1);
      try { this.player && this.player.setVolume(Math.round(this.lastVolume * 100)); } catch {}
    }
    setMuted(muted) {
      this.muted = Boolean(muted);
      try { this.player && (muted ? this.player.mute() : this.player.unMute()); } catch {}
    }
    getTime() { return this.player.getCurrentTime && this.player.getCurrentTime() ? this.player.getCurrentTime() : 0; }
    getDuration() { const d = this.player && this.player.getDuration && this.player.getDuration(); return Number.isFinite(d) && d > 0 ? d : this.duration; }
    isPlaying() { const state = this.player && this.player.getPlayerState && this.player.getPlayerState(); return state === 1; }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      clearInterval(this.pollTimer);
      try { this.player && this.player.destroy && this.player.destroy(); } catch {}
      this.element.remove();
    }
  }

  function hlsSupported() {
    if (window.Hls && window.Hls.isSupported()) return true;
    try {
      return Boolean(document.createElement('video').canPlayType('application/vnd.apple.mpegurl'));
    } catch {
      return false;
    }
  }

  function create(video, mount, hooks) {
    if (!video || !mount) throw new Error('Нет видео или контейнера.');
    if (video.provider === 'direct') return new DirectPlayer(video, mount, hooks);
    if (video.provider === 'rutube') {
      if (video.hlsUrl && hlsSupported()) return new HlsPlayer(video, mount, hooks);
      return new RutubePlayer(video, mount, hooks);
    }
    if (video.provider === 'vk') {
      if (video.hlsUrl && hlsSupported()) return new HlsPlayer(video, mount, hooks);
      return new VkPlayer(video, mount, hooks);
    }
    if (video.provider === 'youtube') return new YouTubePlayer(video, mount, hooks);
    throw new Error('Неизвестный тип видео.');
  }

  window.PlayerKit = { create };
})();
