import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TradeService, DEBT_INSTRUMENTS } from '../js/services/TradeService.js';

describe('TradeService', () => {
  it('reserves cash for pending BUY and DEBT INVEST orders only', () => {
    const pending = {
      o1: { uid: 'U1', type: 'BUY', price: 5000, volume: 2 },
      o2: { uid: 'u1', category: 'DEBT', type: 'INVEST', unitPrice: 10000, volume: 1 },
      o3: { uid: 'U1', type: 'SELL', price: 7000, volume: 1 },
      o4: { uid: 'U2', type: 'BUY', price: 5000, volume: 1 }
    };
    const res = TradeService.calculateAvailableCash(25000, pending, 'u1');
    assert.equal(res.pendingBuyTotal, 20000);
    assert.equal(res.effectiveAvailableCash, 5000);
  });

  it('calculates BUY average price and SELL stock deletion when volume reaches 0', () => {
    const afterFirstBuy = TradeService.calculateBuyPortfolio(20000, {}, 'KTF', 1, 5000);
    assert.equal(afterFirstBuy.cash, 15000);
    assert.deepEqual(afterFirstBuy.stocks.KTF, { volume: 1, avgPrice: 5000 });

    const afterSecondBuy = TradeService.calculateBuyPortfolio(afterFirstBuy.cash, afterFirstBuy.stocks, 'KTF', 1, 6000);
    assert.equal(afterSecondBuy.cash, 9000);
    assert.deepEqual(afterSecondBuy.stocks.KTF, { volume: 2, avgPrice: 5500 });

    const afterPartialSell = TradeService.calculateSellPortfolio(afterSecondBuy.cash, afterSecondBuy.stocks, 'KTF', 1, 7000);
    assert.equal(afterPartialSell.cash, 16000);
    assert.deepEqual(afterPartialSell.stocks.KTF, { volume: 1, avgPrice: 5500 });

    const afterFullSell = TradeService.calculateSellPortfolio(afterPartialSell.cash, afterPartialSell.stocks, 'KTF', 1, 7000);
    assert.equal(afterFullSell.cash, 23000);
    assert.equal(afterFullSell.stocks.KTF, undefined);
  });

  it('calculates dividends by stock size and debt instruments value/interest', () => {
    assert.equal(TradeService.getInterestRateBySize('s'), 1000);
    assert.equal(TradeService.getInterestRateBySize('M'), 2000);
    assert.equal(TradeService.getInterestRateBySize('L'), 3000);

    const div = TradeService.calculatePlayerDividend(
      { KTF: { volume: 2 }, ABF: { volume: 1 } },
      { KTF: { size: 'M' }, ABF: { size: 'S' } }
    );
    assert.equal(div.totalDividend, 5000);
    assert.equal(div.breakdown.length, 2);

    const debt = { fixAccount: 2, bond10Y: 1, bond20Y: 0 };
    const debtVal = TradeService.calculateDebtInstrumentsValue(debt);
    assert.equal(debtVal.totalValue, 2 * DEBT_INSTRUMENTS.fixAccount.unitPrice + DEBT_INSTRUMENTS.bond10Y.unitPrice);

    const debtInt = TradeService.calculatePlayerDebtInterest(debt);
    assert.equal(debtInt.totalInterest, 2 * DEBT_INSTRUMENTS.fixAccount.interestRate + DEBT_INSTRUMENTS.bond10Y.interestRate);
  });
});
