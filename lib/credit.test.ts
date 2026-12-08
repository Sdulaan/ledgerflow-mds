import test from 'node:test';
import assert from 'node:assert/strict';
import { creditDays, incrementTrailing, isLongCredit } from './credit.ts';

test('credit days follow the requirement example', () => {
  assert.equal(creditDays('2026-11-01', '2026-11-20'), 19);
  assert.equal(creditDays('2026-11-01', '2026-11-01'), 0);
  assert.equal(creditDays('2026-02-30', '2026-03-05'), null);
  assert.equal(creditDays('', '2026-03-05'), null);
});

test('more than 80 days is highlighted', () => {
  assert.equal(isLongCredit(80), false);
  assert.equal(isLongCredit(81), true);
  assert.equal(isLongCredit(null), false);
});

test('fill series increments trailing digits', () => {
  assert.equal(incrementTrailing('INV-0041', 1), 'INV-0042');
  assert.equal(incrementTrailing('INV-0099', 2), 'INV-0101');
  assert.equal(incrementTrailing('ABC', 3), 'ABC');
});
