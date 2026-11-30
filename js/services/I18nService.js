import { TRANSLATIONS } from '../config/translations.js';

/**
 * I18nService - Manages active language state ('th' | 'en'), persistence in localStorage,
 * DOM attribute translation ([data-i18n*]), synchronized toggle buttons, and change listeners.
 */
export class I18nService {
  static STORAGE_KEY = 'th_app_lang';
  static DEFAULT_LANG = 'th';
  static SUPPORTED_LANGS = ['th', 'en'];

  constructor(deps = {}) {
    this.doc = deps.doc !== undefined ? deps.doc : (typeof document !== 'undefined' ? document : null);
    this.localStore = deps.localStore !== undefined ? deps.localStore : this._safeLocalStorage();
    this.listeners = new Set();
    this.lang = this._loadInitialLang();
  }

  _safeLocalStorage() {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch (e) {
      return null;
    }
  }

  _loadInitialLang() {
    try {
      if (this.localStore && typeof this.localStore.getItem === 'function') {
        const saved = this.localStore.getItem(I18nService.STORAGE_KEY);
        if (I18nService.SUPPORTED_LANGS.includes(saved)) {
          return saved;
        }
      }
    } catch (e) {}
    return I18nService.DEFAULT_LANG;
  }

  getLang() {
    return this.lang;
  }

  setLang(nextLang) {
    const normalized = I18nService.SUPPORTED_LANGS.includes(nextLang)
      ? nextLang
      : I18nService.DEFAULT_LANG;

    const changed = this.lang !== normalized;
    this.lang = normalized;

    try {
      if (this.localStore && typeof this.localStore.setItem === 'function') {
        this.localStore.setItem(I18nService.STORAGE_KEY, normalized);
      }
    } catch (e) {}

    if (this.doc && this.doc.documentElement) {
      this.doc.documentElement.lang = normalized;
    }

    this.applyToDOM();
    this.syncToggleButtons();

    if (changed) {
      this.listeners.forEach(fn => {
        try {
          fn(normalized);
        } catch (e) {
          console.error('[I18nService] Listener error:', e);
        }
      });
    }

    return normalized;
  }

  toggleLang() {
    return this.setLang(this.lang === 'th' ? 'en' : 'th');
  }

  t(key, params = {}) {
    const dict = TRANSLATIONS[this.lang] || TRANSLATIONS[I18nService.DEFAULT_LANG];
    const fallbackDict = TRANSLATIONS[I18nService.DEFAULT_LANG];
    let template = (dict && dict[key] !== undefined)
      ? dict[key]
      : (fallbackDict && fallbackDict[key] !== undefined ? fallbackDict[key] : key);

    if (params && typeof template === 'string') {
      Object.entries(params).forEach(([k, v]) => {
        template = template.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v ?? ''));
      });
    }
    return template;
  }

  applyToDOM(root = this.doc) {
    if (!root || typeof root.querySelectorAll !== 'function') return;

    if (root === this.doc && this.doc.documentElement) {
      this.doc.documentElement.lang = this.lang;
    }

    root.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = this.t(key);
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', this.t(key));
    });

    root.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', this.t(key));
    });

    root.querySelectorAll('[data-i18n-aria]').forEach(el => {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', this.t(key));
    });
  }

  syncToggleButtons(root = this.doc) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const isEn = this.lang === 'en';
    const label = this.t('nav.switchLang');

    root.querySelectorAll('[data-lang-toggle]').forEach(btn => {
      btn.setAttribute('aria-checked', isEn ? 'true' : 'false');
      btn.setAttribute('aria-label', label);
      if (btn.classList) {
        btn.classList.toggle('is-en', isEn);
      }
    });
  }

  bindToggleButtons(root = this.doc) {
    if (!root || typeof root.querySelectorAll !== 'function') return;

    root.querySelectorAll('[data-lang-toggle]').forEach(btn => {
      if (btn.dataset && btn.dataset.langBound === 'true') return;
      if (btn.dataset) btn.dataset.langBound = 'true';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        this.toggleLang();
      });
    });

    this.syncToggleButtons(root);
  }

  onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

export const i18n = new I18nService();
export const t = (key, params) => i18n.t(key, params);
