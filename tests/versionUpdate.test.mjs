import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { VersionUpdateService } from '../js/services/VersionUpdateService.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    _dump() { return Object.fromEntries(map.entries()); }
  };
}

function createMockDoc(metaVersion) {
  return {
    querySelector(selector) {
      if (selector === 'meta[name="app-version"]' && metaVersion !== null && metaVersion !== undefined) {
        return { getAttribute: () => metaVersion };
      }
      return null;
    }
  };
}

describe('VersionUpdateService.needsUpdate', () => {
  it('evaluates fresh, stale, legacy, up-to-date, and offline states accurately', () => {
    // Brand new user on latest index.html -> no reload
    assert.equal(VersionUpdateService.needsUpdate({
      serverVersion: '20261129_01',
      embeddedVersion: '20261129_01',
      storedVersion: null,
      hasLegacyUserData: false
    }), false);

    // Already on latest stored & embedded version -> no reload
    assert.equal(VersionUpdateService.needsUpdate({
      serverVersion: '20261129_01',
      embeddedVersion: '20261129_01',
      storedVersion: '20261129_01',
      hasLegacyUserData: true
    }), false);

    // Stale cached index.html -> reload
    assert.equal(VersionUpdateService.needsUpdate({
      serverVersion: '20261129_02',
      embeddedVersion: '20261129_01',
      storedVersion: '20261129_01',
      hasLegacyUserData: true
    }), true);

    // Old pre-versioning index.html without meta tag -> reload
    assert.equal(VersionUpdateService.needsUpdate({
      serverVersion: '20261129_01',
      embeddedVersion: null,
      storedVersion: null,
      hasLegacyUserData: false
    }), true);

    // Stored version mismatch even if embedded matches -> reload to purge cached modules
    assert.equal(VersionUpdateService.needsUpdate({
      serverVersion: '20261129_02',
      embeddedVersion: '20261129_02',
      storedVersion: '20261129_01',
      hasLegacyUserData: true
    }), true);

    // Legacy v1.1 returning user with playerName and no th_app_version -> reload
    assert.equal(VersionUpdateService.needsUpdate({
      serverVersion: '20261129_01',
      embeddedVersion: '20261129_01',
      storedVersion: null,
      hasLegacyUserData: true
    }), true);

    // Offline / null server version -> never reload
    assert.equal(VersionUpdateService.needsUpdate({
      serverVersion: null,
      embeddedVersion: '20261129_01',
      storedVersion: '20261129_01',
      hasLegacyUserData: true
    }), false);
  });
});

describe('VersionUpdateService.checkAndApplyUpdate', () => {
  it('clears CacheStorage, SW, stale sessionStorage, revalidates same-origin assets, preserves player session, and reloads', async () => {
    const deletedCaches = [];
    let unregisteredSw = 0;
    const revalidatedRequests = [];
    let reloaded = 0;
    const statusMessages = [];

    const localStore = createMemoryStorage({
      th_app_version: '20261124_02',
      traderHunter_playerName: 'Alice',
      th_last_active_room: 'ABCD',
      th_session_ABCD: '{"sessionToken":"tok1"}'
    });
    const sessionStore = createMemoryStorage({
      traderHunter_roomCodes: '["ABCD"]',
      traderHunter_roomCodes_time: '12345',
      scrolled_market: '100',
      th_session_ABCD: '{"sessionToken":"tok1"}'
    });

    const service = new VersionUpdateService({
      doc: createMockDoc('20261124_02'),
      localStore,
      sessionStore,
      win: {
        location: {
          origin: 'https://findice.app',
          href: 'https://findice.app/?room=ABCD',
          reload: () => { reloaded++; }
        },
        caches: {
          keys: async () => ['cache-v1', 'cache-v2'],
          delete: async (k) => { deletedCaches.push(k); return true; }
        }
      },
      nav: {
        serviceWorker: {
          getRegistrations: async () => [{ unregister: async () => { unregisteredSw++; return true; } }]
        }
      },
      perf: {
        getEntriesByType: () => [
          { name: 'https://findice.app/js/app.js?v=20261124_02' },
          { name: 'https://findice.app/css/styles.css?v=20261124_02' },
          { name: 'https://cdn.jsdelivr.net/npm/sweetalert2@11.12.0/dist/sweetalert2.min.css' }
        ]
      },
      fetchFn: async (url, opts) => {
        if (String(url).startsWith('version.json')) {
          return { ok: true, json: async () => ({ version: '20261129_01' }) };
        }
        revalidatedRequests.push({ url, opts });
        return { ok: true };
      }
    });

    const res = await service.checkAndApplyUpdate({
      onStatus: (msg) => statusMessages.push(msg)
    });

    assert.equal(res.updated, true);
    assert.equal(res.reloaded, true);
    assert.equal(res.version, '20261129_01');
    assert.equal(reloaded, 1);
    assert.equal(statusMessages.length, 1);

    // Cleared CacheStorage & Service Workers
    assert.deepEqual(deletedCaches, ['cache-v1', 'cache-v2']);
    assert.equal(unregisteredSw, 1);

    // Cleared stale sessionStorage caches while keeping session & localStorage identity intact
    assert.equal(sessionStore.getItem('traderHunter_roomCodes'), null);
    assert.equal(sessionStore.getItem('traderHunter_roomCodes_time'), null);
    assert.equal(sessionStore.getItem('scrolled_market'), null);
    assert.equal(sessionStore.getItem('th_session_ABCD'), '{"sessionToken":"tok1"}');
    assert.equal(sessionStore.getItem(VersionUpdateService.RELOAD_GUARD_KEY), '20261129_01');

    assert.equal(localStore.getItem('traderHunter_playerName'), 'Alice');
    assert.equal(localStore.getItem('th_last_active_room'), 'ABCD');
    assert.equal(localStore.getItem('th_session_ABCD'), '{"sessionToken":"tok1"}');
    assert.equal(localStore.getItem(VersionUpdateService.STORAGE_KEY), '20261129_01');

    // Revalidated same-origin assets & document only (not CDN)
    const revalidatedUrls = revalidatedRequests.map(r => r.url);
    assert.deepEqual(revalidatedUrls, [
      'https://findice.app/?room=ABCD',
      'https://findice.app/js/app.js?v=20261124_02',
      'https://findice.app/css/styles.css?v=20261124_02'
    ]);
    assert.ok(revalidatedRequests.every(r => r.opts.cache === 'reload'));
  });

  it('prevents infinite reload loop when guard already matches serverVersion', async () => {
    let reloaded = 0;
    const localStore = createMemoryStorage();
    const sessionStore = createMemoryStorage({
      [VersionUpdateService.RELOAD_GUARD_KEY]: '20261129_01'
    });

    const service = new VersionUpdateService({
      doc: createMockDoc('20261124_02'),
      localStore,
      sessionStore,
      reloadFn: () => { reloaded++; },
      fetchFn: async () => ({ ok: true, json: async () => ({ version: '20261129_01' }) })
    });

    const res = await service.checkAndApplyUpdate();
    assert.equal(res.updated, false);
    assert.equal(res.reloaded, false);
    assert.equal(res.guarded, true);
    assert.equal(reloaded, 0);
  });

  it('fails safe without reloading when sessionStorage throws (Private Browsing)', async () => {
    let reloaded = 0;
    const brokenStorage = {
      getItem() { throw new Error('SecurityError'); },
      setItem() { throw new Error('QuotaExceededError'); },
      removeItem() {}
    };

    const service = new VersionUpdateService({
      doc: createMockDoc('20261124_02'),
      localStore: brokenStorage,
      sessionStore: brokenStorage,
      reloadFn: () => { reloaded++; },
      fetchFn: async () => ({ ok: true, json: async () => ({ version: '20261129_01' }) })
    });

    const res = await service.checkAndApplyUpdate();
    assert.equal(res.reloaded, false);
    assert.equal(res.guarded, true);
    assert.equal(reloaded, 0);
  });

  it('fails open when version.json fetch rejects or returns HTTP 404', async () => {
    let reloaded = 0;
    const service404 = new VersionUpdateService({
      doc: createMockDoc('20261129_01'),
      localStore: createMemoryStorage(),
      sessionStore: createMemoryStorage(),
      reloadFn: () => { reloaded++; },
      fetchFn: async () => ({ ok: false, status: 404 })
    });
    const res404 = await service404.checkAndApplyUpdate();
    assert.equal(res404.updated, false);
    assert.equal(res404.reloaded, false);

    const serviceErr = new VersionUpdateService({
      doc: createMockDoc('20261129_01'),
      localStore: createMemoryStorage(),
      sessionStore: createMemoryStorage(),
      reloadFn: () => { reloaded++; },
      fetchFn: async () => { throw new Error('Network down'); }
    });
    const resErr = await serviceErr.checkAndApplyUpdate();
    assert.equal(resErr.updated, false);
    assert.equal(resErr.reloaded, false);
    assert.equal(reloaded, 0);
  });
});
