import { API_ENDPOINTS, NETWORK_TIMEOUTS } from '../config/apiConfig.js';
import { withTimeout } from '../utils/asyncUtils.js';
import { t } from './I18nService.js';

/**
 * VersionUpdateService - Detects newly deployed app versions via version.json,
 * clears stale browser/HTTP/CacheStorage/ServiceWorker caches while preserving
 * player identity and active room sessions, and reloads into the latest version.
 */
export class VersionUpdateService {
  static STORAGE_KEY = 'th_app_version';
  static RELOAD_GUARD_KEY = 'th_cache_bust_version';

  constructor(deps = {}) {
    this.win = deps.win !== undefined ? deps.win : (typeof window !== 'undefined' ? window : null);
    this.doc = deps.doc !== undefined ? deps.doc : (typeof document !== 'undefined' ? document : null);
    this.nav = deps.nav !== undefined ? deps.nav : (typeof navigator !== 'undefined' ? navigator : null);
    this.perf = deps.perf !== undefined ? deps.perf : (typeof performance !== 'undefined' ? performance : null);
    this.fetchFn = deps.fetchFn !== undefined ? deps.fetchFn : (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.localStore = deps.localStore !== undefined ? deps.localStore : this._safeStorage(() => localStorage);
    this.sessionStore = deps.sessionStore !== undefined ? deps.sessionStore : this._safeStorage(() => sessionStorage);
    this.reloadFn = deps.reloadFn || (() => {
      if (this.win && this.win.location && typeof this.win.location.reload === 'function') {
        this.win.location.reload();
      }
    });
    this.manifestUrl = deps.manifestUrl || API_ENDPOINTS.VERSION_MANIFEST;
    this.checkTimeoutMs = deps.checkTimeoutMs ?? NETWORK_TIMEOUTS.VERSION_CHECK_MS;
    this.refreshTimeoutMs = deps.refreshTimeoutMs ?? NETWORK_TIMEOUTS.CACHE_REFRESH_MS;

    this._isChecking = false;
    this._lastCheckAt = 0;
    this._visibilityHandler = null;
  }

  _safeStorage(getter) {
    try {
      return getter();
    } catch (e) {
      return null;
    }
  }

  /**
   * Reads the embedded version string from <meta name="app-version" content="...">.
   */
  getEmbeddedVersion(doc = this.doc) {
    if (!doc || typeof doc.querySelector !== 'function') return null;
    try {
      const meta = doc.querySelector('meta[name="app-version"]');
      const content = meta && typeof meta.getAttribute === 'function' ? meta.getAttribute('content') : meta?.content;
      const trimmed = typeof content === 'string' ? content.trim() : '';
      return trimmed || null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Fetches the latest deployed version string from version.json bypassing HTTP cache.
   */
  async fetchServerVersion({
    fetchFn = this.fetchFn,
    manifestUrl = this.manifestUrl,
    timeoutMs = this.checkTimeoutMs
  } = {}) {
    if (typeof fetchFn !== 'function' || !manifestUrl) return null;
    try {
      const sep = manifestUrl.includes('?') ? '&' : '?';
      const url = `${manifestUrl}${sep}t=${Date.now()}`;
      const res = await withTimeout(
        fetchFn(url, { cache: 'no-store', credentials: 'same-origin' }),
        timeoutMs,
        'Version check timeout'
      );
      if (!res || !res.ok) return null;
      const data = await res.json();
      const version = typeof data?.version === 'string' ? data.version.trim() : '';
      return version || null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Pure decision helper determining whether stale cached files must be cleared and reloaded.
   */
  static needsUpdate({ serverVersion, embeddedVersion, storedVersion, hasLegacyUserData }) {
    if (!serverVersion) return false;
    if (embeddedVersion && embeddedVersion !== serverVersion) return true;
    if (!embeddedVersion) return true;
    if (storedVersion && storedVersion !== serverVersion) return true;
    if (!storedVersion && hasLegacyUserData) return true;
    return false;
  }

  /**
   * Clears CacheStorage, Service Workers, stale sessionStorage caches, and revalidates
   * same-origin loaded JS/CSS/HTML resources. Preserves localStorage player identity & sessions.
   */
  async clearOldCaches({
    win = this.win,
    nav = this.nav,
    perf = this.perf,
    fetchFn = this.fetchFn,
    sessionStore = this.sessionStore,
    timeoutMs = this.refreshTimeoutMs
  } = {}) {
    // 1. Clear CacheStorage entries if supported
    try {
      if (win && win.caches && typeof win.caches.keys === 'function') {
        const keys = await win.caches.keys();
        await Promise.allSettled(keys.map(key => win.caches.delete(key)));
      }
    } catch (e) {}

    // 2. Unregister any Service Workers if present
    try {
      if (nav && nav.serviceWorker && typeof nav.serviceWorker.getRegistrations === 'function') {
        const regs = await nav.serviceWorker.getRegistrations();
        await Promise.allSettled(regs.map(reg => reg.unregister()));
      }
    } catch (e) {}

    // 3. Clear only stale sessionStorage caches (never touch localStorage player identity/sessions)
    try {
      if (sessionStore && typeof sessionStore.removeItem === 'function') {
        sessionStore.removeItem('traderHunter_roomCodes');
        sessionStore.removeItem('traderHunter_roomCodes_time');
        if (typeof sessionStore.length === 'number' && typeof sessionStore.key === 'function') {
          const toRemove = [];
          for (let i = 0; i < sessionStore.length; i++) {
            const k = sessionStore.key(i);
            if (k && k.startsWith('scrolled_')) {
              toRemove.push(k);
            }
          }
          toRemove.forEach(k => sessionStore.removeItem(k));
        }
      }
    } catch (e) {}

    // 4. Revalidate same-origin loaded JS, CSS, and document URLs with cache: 'reload'
    if (typeof fetchFn !== 'function') return;
    try {
      const urls = new Set();
      const origin = win?.location?.origin || null;
      const href = win?.location?.href || null;

      if (href) {
        urls.add(href);
      }

      if (perf && typeof perf.getEntriesByType === 'function') {
        const entries = perf.getEntriesByType('resource') || [];
        for (const entry of entries) {
          if (!entry || !entry.name) continue;
          try {
            const parsed = origin ? new URL(entry.name, origin) : new URL(entry.name);
            if (origin && parsed.origin !== origin) continue;
            if (/\.(js|css)$/i.test(parsed.pathname)) {
              urls.add(parsed.href);
            }
          } catch (e) {}
        }
      }

      if (urls.size > 0) {
        const revalidateAll = Promise.allSettled(
          Array.from(urls).map(u => fetchFn(u, { cache: 'reload', credentials: 'same-origin' }))
        );
        await Promise.race([
          revalidateAll,
          new Promise(resolve => setTimeout(resolve, timeoutMs))
        ]);
      }
    } catch (e) {}
  }

  /**
   * Checks server version and clears old caches + reloads when a new deployment is detected.
   */
  async checkAndApplyUpdate({ onStatus, ...overrides } = {}) {
    if (this._isChecking) {
      return { updated: false, reloaded: false, skipped: true };
    }
    this._isChecking = true;
    this._lastCheckAt = Date.now();

    try {
      const doc = overrides.doc !== undefined ? overrides.doc : this.doc;
      const localStore = overrides.localStore !== undefined ? overrides.localStore : this.localStore;
      const sessionStore = overrides.sessionStore !== undefined ? overrides.sessionStore : this.sessionStore;
      const reloadFn = overrides.reloadFn || this.reloadFn;

      const serverVersion = await this.fetchServerVersion(overrides);
      if (!serverVersion) {
        return { updated: false, reloaded: false };
      }

      const embeddedVersion = this.getEmbeddedVersion(doc);

      let storedVersion = null;
      let hasLegacyUserData = false;
      try {
        if (localStore && typeof localStore.getItem === 'function') {
          storedVersion = localStore.getItem(VersionUpdateService.STORAGE_KEY) || null;
          hasLegacyUserData = Boolean(
            localStore.getItem('th_last_active_room') ||
            localStore.getItem('traderHunter_playerName')
          );
        }
      } catch (e) {}

      let guardVersion = null;
      let sessionAvailable = false;
      try {
        if (sessionStore && typeof sessionStore.getItem === 'function' && typeof sessionStore.setItem === 'function') {
          guardVersion = sessionStore.getItem(VersionUpdateService.RELOAD_GUARD_KEY) || null;
          sessionAvailable = true;
        }
      } catch (e) {
        sessionAvailable = false;
      }

      const shouldUpdate = VersionUpdateService.needsUpdate({
        serverVersion,
        embeddedVersion,
        storedVersion,
        hasLegacyUserData
      });

      if (!shouldUpdate) {
        try {
          if (localStore && typeof localStore.setItem === 'function' && storedVersion !== serverVersion) {
            localStore.setItem(VersionUpdateService.STORAGE_KEY, serverVersion);
          }
        } catch (e) {}
        return { updated: false, reloaded: false, version: serverVersion };
      }

      // Prevent infinite reload loops when sessionStorage is unavailable or already reloaded for this version
      if (!sessionAvailable || guardVersion === serverVersion) {
        try {
          if (localStore && typeof localStore.setItem === 'function') {
            localStore.setItem(VersionUpdateService.STORAGE_KEY, serverVersion);
          }
        } catch (e) {}
        return { updated: false, reloaded: false, guarded: true, version: serverVersion };
      }

      try {
        sessionStore.setItem(VersionUpdateService.RELOAD_GUARD_KEY, serverVersion);
      } catch (e) {
        // Cannot persist reload guard (e.g. private browsing quota): abort reload safely
        try {
          if (localStore && typeof localStore.setItem === 'function') {
            localStore.setItem(VersionUpdateService.STORAGE_KEY, serverVersion);
          }
        } catch (err) {}
        return { updated: false, reloaded: false, guarded: true, version: serverVersion };
      }

      if (typeof onStatus === 'function') {
        onStatus(t('update.updating'));
      }

      try {
        if (localStore && typeof localStore.setItem === 'function') {
          localStore.setItem(VersionUpdateService.STORAGE_KEY, serverVersion);
        }
      } catch (e) {}

      await this.clearOldCaches({ ...overrides, sessionStore });

      if (typeof reloadFn === 'function') {
        reloadFn();
      }

      return { updated: true, reloaded: true, version: serverVersion };
    } finally {
      this._isChecking = false;
    }
  }

  /**
   * Re-checks version when returning to the browser tab while still in the lobby (never mid-game).
   */
  bindLobbyAutoUpdate({ isInRoom, minIntervalMs = 30000 } = {}) {
    if (!this.doc || typeof this.doc.addEventListener !== 'function') return;
    if (this._visibilityHandler && typeof this.doc.removeEventListener === 'function') {
      this.doc.removeEventListener('visibilitychange', this._visibilityHandler);
    }

    this._visibilityHandler = () => {
      if (this.doc.visibilityState !== 'visible') return;
      if (typeof isInRoom === 'function' && isInRoom()) return;
      if (Date.now() - this._lastCheckAt < minIntervalMs) return;
      this.checkAndApplyUpdate();
    };

    this.doc.addEventListener('visibilitychange', this._visibilityHandler);
  }
}
