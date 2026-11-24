import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlayerName } from '../js/utils/validationUtils.js';
import { withTimeout } from '../js/utils/asyncUtils.js';
import { GAME_CONFIG } from '../js/config/gameConfig.js';
import { FIREBASE_CONFIG, API_ENDPOINTS, NETWORK_TIMEOUTS } from '../js/config/apiConfig.js';
import { MarketState } from '../js/MarketState.js';

describe('validationUtils.validatePlayerName', () => {
  it('accepts valid unique names and rejects invalid or reserved ones', () => {
    assert.deepEqual(validatePlayerName('  Alice  ', new Set(['Bob'])), {
      valid: true,
      name: 'Alice',
      error: null
    });

    assert.equal(validatePlayerName('   ').valid, false);
    assert.equal(validatePlayerName('A'.repeat(21)).valid, false);
    assert.equal(validatePlayerName('GM').valid, false);
    assert.equal(validatePlayerName('Game Master').valid, false);
    assert.equal(validatePlayerName('Bob', new Set(['Bob'])).valid, false);
  });
});

describe('asyncUtils.withTimeout', () => {
  it('resolves fast promises and rejects timed-out promises', async () => {
    const ok = await withTimeout(Promise.resolve(42), 200, 'Timed out');
    assert.equal(ok, 42);

    await assert.rejects(
      () => withTimeout(new Promise(() => {}), 20, 'Custom Timeout'),
      /Custom Timeout/
    );
  });
});

describe('Centralized Config & MarketState Metadata', () => {
  it('exposes apiConfig and gameConfig constants', () => {
    assert.ok(FIREBASE_CONFIG.projectId);
    assert.ok(API_ENDPOINTS.PUBLIC_IP.startsWith('https://'));
    assert.equal(NETWORK_TIMEOUTS.FIRESTORE_MS, 8000);
    assert.equal(GAME_CONFIG.INITIAL_CASH, 20000);
    assert.equal(GAME_CONFIG.DEFAULT_SALARY, 10000);
    assert.equal(GAME_CONFIG.MAX_UNDO_HISTORY, 50);
  });

  it('extracts stockMetadata once in MarketState without re-querying DOM', () => {
    let queryCount = 0;
    const mockCard = {
      getAttribute: (k) => {
        queryCount++;
        return ({ 'data-sector': 'TECH', 'data-price': '7500', 'data-beta': '2.11', 'data-size': 'S' })[k] ?? null;
      },
      querySelector: (sel) => {
        queryCount++;
        return sel === '.card-icon' ? { textContent: 'SICF' } : null;
      }
    };
    const state = new MarketState([mockCard]);
    const initialQueries = queryCount;
    assert.equal(state.getStockBeta('SICF'), 2.11);
    assert.equal(state.getStockSize('SICF'), 'S');
    assert.equal(queryCount, initialQueries);
  });
});
