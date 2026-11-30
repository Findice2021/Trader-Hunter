import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TRANSLATIONS } from '../js/config/translations.js';
import { I18nService, i18n } from '../js/services/I18nService.js';
import { validatePlayerName } from '../js/utils/validationUtils.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); }
  };
}

function createMockElement(attrs = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const listeners = {};
  const classes = new Set();
  return {
    dataset: {},
    textContent: '',
    classList: {
      toggle(cls, force) {
        if (force === undefined) {
          if (classes.has(cls)) { classes.delete(cls); return false; }
          classes.add(cls); return true;
        }
        if (force) classes.add(cls);
        else classes.delete(cls);
        return force;
      },
      contains(cls) { return classes.has(cls); }
    },
    getAttribute(k) { return attrMap.has(k) ? attrMap.get(k) : null; },
    setAttribute(k, v) { attrMap.set(k, String(v)); },
    addEventListener(type, fn) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(fn);
    },
    click() {
      (listeners.click || []).forEach(fn => fn({ preventDefault() {} }));
    }
  };
}

function extractPlaceholders(str) {
  return Array.from(String(str).matchAll(/\{\{(\w+)\}\}/g)).map(m => m[1]).sort();
}

describe('TRANSLATIONS dictionary parity', () => {
  it('has identical keys, non-empty strings, and matching placeholders between th and en', () => {
    const thKeys = Object.keys(TRANSLATIONS.th).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    assert.deepEqual(thKeys, enKeys);

    for (const key of thKeys) {
      const thVal = TRANSLATIONS.th[key];
      const enVal = TRANSLATIONS.en[key];
      assert.equal(typeof thVal, 'string', `Missing string for th.${key}`);
      assert.equal(typeof enVal, 'string', `Missing string for en.${key}`);
      assert.ok(thVal.trim().length > 0, `Empty string for th.${key}`);
      assert.ok(enVal.trim().length > 0, `Empty string for en.${key}`);
      assert.deepEqual(
        extractPlaceholders(thVal),
        extractPlaceholders(enVal),
        `Placeholder mismatch for key "${key}"`
      );
    }
  });
});

describe('I18nService', () => {
  it('defaults to th, persists language changes, toggles th <-> en, and handles invalid inputs', () => {
    const localStore = createMemoryStorage();
    const doc = { documentElement: { lang: '' }, querySelectorAll: () => [] };
    const svc = new I18nService({ doc, localStore });

    assert.equal(svc.getLang(), 'th');
    assert.equal(svc.toggleLang(), 'en');
    assert.equal(svc.getLang(), 'en');
    assert.equal(localStore.getItem(I18nService.STORAGE_KEY), 'en');
    assert.equal(doc.documentElement.lang, 'en');

    // Reloading reads persisted value
    const svc2 = new I18nService({ doc, localStore });
    assert.equal(svc2.getLang(), 'en');

    // Invalid language falls back to default 'th'
    svc2.setLang('fr');
    assert.equal(svc2.getLang(), 'th');
  });

  it('interpolates parameters and falls back cleanly for missing keys', () => {
    const svc = new I18nService({ doc: null, localStore: createMemoryStorage({ [I18nService.STORAGE_KEY]: 'en' }) });
    assert.equal(svc.t('toast.boardStockUp', { symbol: 'KTF', price: '5,500' }), 'KTF rose to 5,500 THB');
    assert.equal(svc.t('nonexistent.key'), 'nonexistent.key');
  });

  it('applies translations to DOM attributes and synchronizes multiple toggle switches', () => {
    const textEl = createMockElement({ 'data-i18n': 'nav.market' });
    const inputEl = createMockElement({ 'data-i18n-placeholder': 'lobby.codePlaceholder' });
    const titleEl = createMockElement({ 'data-i18n-title': 'nav.leaveRoomTitle' });
    const ariaEl = createMockElement({ 'data-i18n-aria': 'nav.switchLang' });
    const toggle1 = createMockElement({ 'data-lang-toggle': '' });
    const toggle2 = createMockElement({ 'data-lang-toggle': '' });

    const selectorMap = {
      '[data-i18n]': [textEl],
      '[data-i18n-placeholder]': [inputEl],
      '[data-i18n-title]': [titleEl],
      '[data-i18n-aria]': [ariaEl],
      '[data-lang-toggle]': [toggle1, toggle2]
    };

    const doc = {
      documentElement: { lang: 'th' },
      querySelectorAll: (sel) => selectorMap[sel] || []
    };

    const svc = new I18nService({ doc, localStore: createMemoryStorage() });
    const events = [];
    const unsub = svc.onChange(lang => events.push(lang));

    svc.bindToggleButtons();
    svc.applyToDOM();

    assert.equal(textEl.textContent, TRANSLATIONS.th['nav.market']);
    assert.equal(toggle1.getAttribute('aria-checked'), 'false');
    assert.equal(toggle1.classList.contains('is-en'), false);

    // Clicking first toggle switches both toggles and DOM to English
    toggle1.click();
    assert.equal(svc.getLang(), 'en');
    assert.equal(textEl.textContent, TRANSLATIONS.en['nav.market']);
    assert.equal(inputEl.getAttribute('placeholder'), TRANSLATIONS.en['lobby.codePlaceholder']);
    assert.equal(titleEl.getAttribute('title'), TRANSLATIONS.en['nav.leaveRoomTitle']);
    assert.equal(ariaEl.getAttribute('aria-label'), TRANSLATIONS.en['nav.switchLang']);
    assert.equal(toggle1.getAttribute('aria-checked'), 'true');
    assert.equal(toggle2.getAttribute('aria-checked'), 'true');
    assert.equal(toggle1.classList.contains('is-en'), true);
    assert.equal(toggle2.classList.contains('is-en'), true);
    assert.deepEqual(events, ['en']);

    // Unsubscribe stops further notifications
    unsub();
    toggle2.click();
    assert.equal(svc.getLang(), 'th');
    assert.deepEqual(events, ['en']);
  });

  it('works safely when localStorage throws in restricted/private mode', () => {
    const brokenStore = {
      getItem() { throw new Error('SecurityError'); },
      setItem() { throw new Error('QuotaExceededError'); }
    };
    const svc = new I18nService({ doc: null, localStore: brokenStore });
    assert.equal(svc.getLang(), 'th');
    assert.equal(svc.toggleLang(), 'en');
    assert.equal(svc.getLang(), 'en');
  });

  it('translates validatePlayerName errors dynamically across th and en', () => {
    const prev = i18n.getLang();
    try {
      i18n.setLang('th');
      assert.equal(validatePlayerName('').error, TRANSLATIONS.th['validation.nameRequired']);

      i18n.setLang('en');
      assert.equal(validatePlayerName('').error, TRANSLATIONS.en['validation.nameRequired']);
      assert.equal(
        validatePlayerName('Bob', new Set(['Bob'])).error,
        'Name "Bob" is already taken in this room. Please choose another.'
      );
    } finally {
      i18n.setLang(prev);
    }
  });
});
