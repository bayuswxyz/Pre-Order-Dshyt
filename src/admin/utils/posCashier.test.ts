import test from 'node:test';
import assert from 'node:assert/strict';
import { MENU_ITEMS } from '../../data/menu';
import { EXTRA_SHOT_PRICE } from '../../utils/order';
import {
  addPosMenuItem,
  computeCashChange,
  countPosMenuQuantities,
  countTotalPosCups,
  getQuickCashSuggestions,
  stepPosItemQty,
} from './posCashier';

test('addPosMenuItem groups identical variants, separates different variants, and handles Espresso Pouch', () => {
  const coffeeMilk = MENU_ITEMS.find((m) => m.id === 'coffee-milk-dshyt')!;
  const espressoPouch = MENU_ITEMS.find((m) => m.id === 'espresso-pouch')!;

  let items = addPosMenuItem([], coffeeMilk, {
    iceLevel: 'Normal Ice',
    sugarLevel: 'Normal Sugar',
    extraShot: false,
  });
  items = addPosMenuItem(items, coffeeMilk, {
    iceLevel: 'Normal Ice',
    sugarLevel: 'Normal Sugar',
    extraShot: false,
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].qty, 2);
  assert.equal(items[0].subtotal, coffeeMilk.price * 2);

  items = addPosMenuItem(items, coffeeMilk, {
    iceLevel: 'Less Ice',
    sugarLevel: 'Less Sugar',
    extraShot: true,
  });
  assert.equal(items.length, 2);
  assert.equal(items[1].unitPrice, coffeeMilk.price + EXTRA_SHOT_PRICE);

  items = addPosMenuItem(items, espressoPouch, {
    iceLevel: 'Less Ice',
    sugarLevel: 'No Sugar',
    extraShot: true,
  });
  assert.equal(items.length, 3);
  assert.equal(items[2].optionsSummary, '');
  assert.equal(items[2].unitPrice, espressoPouch.price);

  const counts = countPosMenuQuantities(items);
  assert.equal(counts['coffee-milk-dshyt'], 3);
  assert.equal(counts['espresso-pouch'], 1);
  assert.equal(countTotalPosCups(items), 4);
});

test('stepPosItemQty adjusts quantity and removes item at zero', () => {
  const coffeeMilk = MENU_ITEMS.find((m) => m.id === 'coffee-milk-dshyt')!;
  const items = addPosMenuItem([], coffeeMilk, {
    iceLevel: 'Normal Ice',
    sugarLevel: 'Normal Sugar',
    extraShot: false,
  });

  const incremented = stepPosItemQty(items, items[0].id, 2);
  assert.equal(incremented[0].qty, 3);
  assert.equal(incremented[0].subtotal, coffeeMilk.price * 3);

  const cleared = stepPosItemQty(incremented, items[0].id, -3);
  assert.equal(cleared.length, 0);
});

test('computeCashChange and getQuickCashSuggestions compute exact change and denominations', () => {
  const exact = computeCashChange(28000, 50000);
  assert.equal(exact.isSufficient, true);
  assert.equal(exact.change, 22000);
  assert.equal(exact.shortfall, 0);

  const short = computeCashChange(28000, 20000);
  assert.equal(short.isSufficient, false);
  assert.equal(short.change, 0);
  assert.equal(short.shortfall, 8000);

  assert.deepEqual(getQuickCashSuggestions(28000), [28000, 50000, 100000, 150000]);
  assert.deepEqual(getQuickCashSuggestions(15000), [15000, 20000, 50000, 100000]);
});
