/**
 * SoundService - Handles sound effects playback with Web Audio API (primary on iOS/modern browsers),
 * HTML5 Audio pool fallback, iOS user-activation unlocking, and error handling.
 */
export class SoundService {
  constructor() {
    this.soundPaths = {
      approve: 'Assets/Sounds/Approve.mp3',
      reject: 'Assets/Sounds/Reject.mp3',
      receiveMoney: 'Assets/Sounds/Receive_money.mp3',
      warning: 'Assets/Sounds/Warning.mp3',
      raisePrice: 'Assets/Sounds/Raise_price.mp3',
      downPrice: 'Assets/Sounds/Down_price.mp3'
    };

    this.audioPool = {};
    this._poolInitialized = false;
    this.audioBuffers = {};
    this.bufferLoadingPromises = {};
    this.audioCtx = null;
    this.isMuted = false;
    this.unlocked = false;
    this._unlocking = false;
    this._listenersBound = false;

    // Bind valid transient user activation events (touchend/pointerup/click/keydown — NOT touchstart)
    this._unlockHandler = this._unlockAudio.bind(this);
    this._bindUnlockListeners();
  }

  _ensureAudioPool() {
    if (this._poolInitialized || typeof Audio === 'undefined') return;
    this._poolInitialized = true;

    for (const key in this.soundPaths) {
      this.audioPool[key] = {
        instances: [],
        currentIndex: 0
      };
      for (let i = 0; i < 3; i++) {
        const audio = new Audio(this.soundPaths[key]);
        audio.preload = 'none';
        audio.playsInline = true;
        if (typeof audio.setAttribute === 'function') {
          audio.setAttribute('playsinline', '');
        }
        this.audioPool[key].instances.push(audio);
      }
    }
  }

  _bindUnlockListeners() {
    if (this._listenersBound || typeof document === 'undefined') return;
    this._listenersBound = true;
    const events = ['touchend', 'pointerup', 'click', 'keydown'];
    events.forEach((evt) => {
      document.addEventListener(evt, this._unlockHandler, { capture: true, passive: true });
    });
  }

  _removeUnlockListeners() {
    if (!this._listenersBound || typeof document === 'undefined') return;
    this._listenersBound = false;
    const events = ['touchend', 'pointerup', 'click', 'keydown'];
    events.forEach((evt) => {
      document.removeEventListener(evt, this._unlockHandler, { capture: true });
    });
  }

  _getAudioContext() {
    if (this.audioCtx) return this.audioCtx;
    if (typeof window === 'undefined') return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      this.audioCtx = new AudioContextClass();
      if (typeof this.audioCtx.addEventListener === 'function') {
        this.audioCtx.addEventListener('statechange', () => {
          if (this.audioCtx && (this.audioCtx.state === 'interrupted' || this.audioCtx.state === 'suspended')) {
            this.unlocked = false;
            this._bindUnlockListeners();
          }
        });
      }
    } catch (e) {
      this.audioCtx = null;
    }
    return this.audioCtx;
  }

  _preloadAllBuffers() {
    const ctx = this._getAudioContext();
    if (!ctx || typeof fetch !== 'function') return;
    for (const key in this.soundPaths) {
      this._loadBuffer(key).catch(() => {});
    }
  }

  async _loadBuffer(key) {
    if (this.audioBuffers[key]) return this.audioBuffers[key];
    if (this.bufferLoadingPromises[key]) return this.bufferLoadingPromises[key];

    const ctx = this._getAudioContext();
    const path = this.soundPaths[key];
    if (!ctx || !path || typeof fetch !== 'function') return null;

    this.bufferLoadingPromises[key] = (async () => {
      try {
        const res = await fetch(path);
        if (!res.ok) return null;
        const arrayBuffer = await res.arrayBuffer();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
        this.audioBuffers[key] = audioBuffer;
        return audioBuffer;
      } catch (e) {
        return null;
      } finally {
        delete this.bufferLoadingPromises[key];
      }
    })();

    return this.bufferLoadingPromises[key];
  }

  async _unlockAudio() {
    if (this.unlocked || this._unlocking) return;
    this._unlocking = true;

    try {
      let webAudioUnlocked = false;
      const ctx = this._getAudioContext();

      if (ctx) {
        try {
          if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
            await ctx.resume();
          }
          // Play a silent 1-sample buffer to fully unlock iOS WebKit audio hardware
          const silentBuffer = ctx.createBuffer(1, 1, 22050);
          const source = ctx.createBufferSource();
          source.buffer = silentBuffer;
          source.connect(ctx.destination);
          source.start(0);
          webAudioUnlocked = ctx.state === 'running';
          if (webAudioUnlocked) {
            this._preloadAllBuffers();
            this.unlocked = true;
            this._removeUnlockListeners();
            return;
          }
        } catch (e) {
          webAudioUnlocked = false;
        }
      }

      // Silently unlock fallback HTML5 Audio elements only when Web Audio is unavailable or locked
      this._ensureAudioPool();
      let htmlAudioUnlocked = false;
      const keys = Object.keys(this.audioPool);
      for (const key of keys) {
        const instances = this.audioPool[key].instances;
        for (const audio of instances) {
          try {
            audio.muted = true;
            const playPromise = audio.play();
            if (playPromise !== undefined) {
              await playPromise;
            }
            audio.pause();
            audio.currentTime = 0;
            htmlAudioUnlocked = true;
          } catch (e) {
            // Keep trying remaining instances or rely on next user gesture
          } finally {
            audio.muted = false;
          }
        }
      }

      if (webAudioUnlocked || htmlAudioUnlocked) {
        this.unlocked = true;
        this._removeUnlockListeners();
      }
    } finally {
      this._unlocking = false;
    }
  }

  _playWithPool(key) {
    this._ensureAudioPool();
    const poolItem = this.audioPool[key];
    if (!poolItem || !poolItem.instances.length) return;

    try {
      const audio = poolItem.instances[poolItem.currentIndex];
      poolItem.currentIndex = (poolItem.currentIndex + 1) % poolItem.instances.length;

      audio.muted = false;
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          if (err && err.name === 'NotAllowedError') {
            this.unlocked = false;
            this._bindUnlockListeners();
          }
          console.warn(`[SoundService] Could not play sound "${key}":`, err.message);
        });
      }
    } catch (err) {
      console.warn(`[SoundService] Audio error on "${key}":`, err);
    }
  }

  /**
   * Helper to safely play a sound via Web Audio API or fallback HTML5 Audio pool.
   * @param {string} key - The key in this.soundPaths
   */
  playSound(key) {
    if (this.isMuted) return;
    if (!this.soundPaths[key]) return;

    const ctx = this._getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        ctx.resume().catch(() => {});
      }

      const buffer = this.audioBuffers[key];
      if (buffer && ctx.state === 'running') {
        try {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.start(0);
          return;
        } catch (e) {
          // Fall through to HTML5 pool
        }
      } else {
        // Trigger background decode for subsequent plays while playing immediately via pool
        this._loadBuffer(key).catch(() => {});
      }
    }

    this._playWithPool(key);
  }

  playApprove() {
    this.playSound('approve');
  }

  playReject() {
    this.playSound('reject');
  }

  playReceiveMoney() {
    this.playSound('receiveMoney');
  }

  playWarning() {
    this.playSound('warning');
  }

  playRaisePrice() {
    this.playSound('raisePrice');
  }

  playDownPrice() {
    this.playSound('downPrice');
  }
}
