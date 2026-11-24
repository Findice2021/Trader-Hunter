import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MarketState } from '../js/MarketState.js';

function createMockCard({ symbol, sector, price, beta, size }) {
  const attrs = {
    'data-sector': sector,
    'data-price': String(price),
    'data-beta': String(beta),
    'data-size': size
  };
  return {
    getAttribute: (k) => attrs[k] ?? null,
    querySelector: (sel) => (sel === '.card-icon' ? { textContent: symbol } : null)
  };
}

describe('MarketState', () => {
  it('filters/sorts cards, computes board price steps, portfolio stats, and undo history', () => {
    const cards = [
      createMockCard({ symbol: 'KTF', sector: 'FINCIAL', price: 5000, beta: 1.2, size: 'M' }),
      createMockCard({ symbol: 'ABF', sector: 'AGRO', price: 5000, beta: 2.03, size: 'S' })
    ];
    const state = new MarketState(cards);
    state.setMasterStocks([
      { name: 'KTF', steps: [4000, 5000, 6000], startStep: 2 },
      { name: 'ABF', steps: [4000, 5000, 6000], startStep: 2 }
    ]);
    state.updateFromFirebaseBoard({
      stocks: [
        { name: 'KTF', step: 1, value: 5000 },
        { name: 'ABF', step: 1, value: 5000 }
      ]
    });

    state.selectedSectors.add('AGRO');
    assert.equal(state.getFilteredAndSortedCards().length, 1);
    state.resetFilters();
    assert.equal(state.getFilteredAndSortedCards().length, 2);

    const upBoard = state.getUpdatedStocksForUp('KTF');
    assert.ok(upBoard.find(s => s.name === 'KTF').value > 5000);

    state.updatePortfolioFromMemberData({
      role: 'player',
      displayName: 'Alice',
      portfolio: { cash: 10000, stocks: { KTF: { volume: 2, avgPrice: 4000 } }, debt: { fixAccount: 1 } }
    });
    const stats = state.getPortfolioStats();
    assert.equal(stats.cash, 10000);
    assert.equal(stats.stocksValue, 10000);
    assert.equal(stats.debtValue, 10000);
    assert.equal(stats.totalAssets, 30000);
    assert.equal(stats.totalPnL, 2000);

    state.pushUndoSnapshot({ members: { u1: { role: 'player' } } });
    assert.equal(state.canUndo(), true);
    state.removeMemberFromHistory('u1');
    const popped = state.popUndoSnapshot();
    assert.equal(popped.members.u1, undefined);

    state.reset();
    assert.equal(state.roomCode, null);
    assert.equal(state.canUndo(), false);
  });
});
