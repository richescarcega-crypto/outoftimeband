// Unit tests for js/oot-money.js (pay arithmetic in whole cents).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const M = require(path.join(__dirname, '../../js/oot-money.js'));

test('M1 $100.10 minus $90.05 is exactly $10.05', () => {
  assert.equal(100.10 - 90.05 === 10.05, false, 'floating point would be wrong');
  const net = M.netCents({ gross: 100.10, exp: 90.05 });
  assert.equal(net, 1005);
  assert.equal(M.format(net), '$10.05');
  assert.equal(M.plain(net), '10.05');
});

test('M2 leftover pennies go one each to the first members; shares add back to the total', () => {
  assert.deepEqual(M.split(10000, 3), [3334, 3333, 3333]);
  assert.deepEqual(M.split(1005, 4), [252, 251, 251, 251]);
  assert.deepEqual(M.split(1005, 3), [335, 335, 335]);
  assert.deepEqual(M.split(-100, 3), [-34, -33, -33]);
  assert.deepEqual(M.split(500, 0), []);
  for (let cents = -2003; cents <= 2003; cents += 7) {
    for (let n = 1; n <= 9; n++) {
      const s = M.split(cents, n);
      assert.equal(s.reduce((a, b) => a + b, 0), cents);
      assert.ok(Math.max(...s) - Math.min(...s) <= 1);
    }
  }
});

test('M3 formatting and parsing', () => {
  assert.equal(M.format(123456789), '$1,234,567.89');
  assert.equal(M.format(-500), '-$5.00');
  assert.equal(M.format(0), '$0.00');
  assert.equal(M.plain(-5), '-0.05');
  assert.equal(M.toCents('$1,234.5'), 123450);
  assert.equal(M.toCents(''), 0);
  assert.equal(M.toCents('abc'), 0);
  assert.equal(M.toCents(0.1 + 0.2), 30);
});

test('M4 payout totals per member add up to the net total', () => {
  const p = M.payout([{ gross: 100.10, exp: 90.05 }, { gross: 100, exp: 0 }, { gross: 0.01, exp: 0 }], [{}, {}, {}]);
  assert.equal(p.netTotal, 1005 + 10000 + 1);
  assert.deepEqual(p.memberTotals, [335 + 3334 + 1, 335 + 3333, 335 + 3333]);
  assert.equal(p.memberTotals.reduce((a, b) => a + b, 0), p.netTotal);
});
