import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePriceToHundreds,
  calculateExponentialBetaPrice,
  calculateStockStepUp,
  calculateStockStepDown,
  calculateResetStocks
} from '../js/services/MarketMathService.js';

describe('MarketMathService', () => {
  it('normalizes prices to hundreds with minimum floor of 100', () => {
    assert.equal(normalizePriceToHundreds(5238), 5200);
    assert.equal(normalizePriceToHundreds(5265), 5300);
    assert.equal(normalizePriceToHundreds('10,540'), 10500);
    assert.equal(normalizePriceToHundreds(40), 100);
    assert.equal(normalizePriceToHundreds(null), 100);
  });

  it('guarantees at least +-100 movement and floor of 100 in exponential beta pricing', () => {
    const up = calculateExponentialBetaPrice(100, 0.1, 1, 0.05);
    assert.equal(up, 200);

    const downAtFloor = calculateExponentialBetaPrice(100, 2.0, -1, 0.16);
    assert.equal(downAtFloor, 100);

    const normalUp = calculateExponentialBetaPrice(5000, 1.2, 1, 0.16);
    assert.ok(normalUp > 5000 && normalUp % 100 === 0);
  });

  it('computes step up, step down, and reset states cleanly', () => {
    const master = { name: 'KTF', steps: [4000, 5000, 6000], startStep: 2 };
    const stock = { name: 'KTF', step: 1, value: 5000, history: [5000] };

    const up = calculateStockStepUp(stock, master, 1.2);
    assert.equal(up.step, 2);
    assert.equal(up.direction, 'up');
    assert.equal(up.oldValue, 5000);
    assert.equal(up.history.length, 2);
    assert.ok(up.value > 5000);

    const down = calculateStockStepDown({ ...up }, master, 1.2);
    assert.equal(down.step, 1);
    assert.equal(down.direction, 'down');
    assert.ok(down.value < up.value);

    const reset = calculateResetStocks([up], { KTF: master });
    assert.equal(reset.length, 1);
    assert.equal(reset[0].value, 5000);
    assert.equal(reset[0].step, 1);
    assert.deepEqual(reset[0].history, [5000]);
  });
});
