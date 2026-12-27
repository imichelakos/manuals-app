import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageOf } from '@/domain/coverage';
import { rulesFor } from '@/domain/insuranceRules';
import { emptyEstimate, type Estimate } from '@/domain/estimate';
import { emptyItem, itemSchema, type Item } from '@/domain/model';
import { emptyPolicy, type Policy } from '@/domain/policy';
import { isEstimate, parseRecord } from '@/domain/records';

const TODAY = '2026-12-25';
const item = (p: Partial<Item>): Item => itemSchema.parse({ ...emptyItem(1), ...p });
const policy = (p: Partial<Policy>): Policy => ({ ...emptyPolicy(1), ...p });
const estimate = (p: Partial<Estimate>): Estimate => ({ ...emptyEstimate(1), ...p });

test('κάλυψη: αξία αντικατάστασης πριν από τιμή αγοράς, χώροι, τι λείπει', () => {
  const items = [
    item({ room: 'Κουζίνα', purchase: { price: 500 }, insurance: { value: 800 } }),
    item({ room: 'Κουζίνα ', purchase: { price: 199.99 } }),
    item({ room: 'Σαλόνι', insurance: { value: 1000.01 } }),
    item({ room: '' }),                                                     // χωρίς αξία
    item({ purchase: { price: 300, currency: 'USD' } }),                    // άλλο νόμισμα
    item({ category: 'vehicle', purchase: { price: 9000 } }),               // όχημα: δεν μετρά
    item({ insurance: { value: 700, included: false } }),
  ];
  const c = coverageOf(items, [estimate({ name: 'Ρούχα', amount: 2000 }), estimate({ amount: 5, currency: 'USD' })], [policy({ contents: 3000 })], TODAY);
  assert.deepEqual([c.items, c.estimates, c.total, c.capital, c.over], [2000, 2000, 4000, 3000, 1000]);
  assert.equal(c.ratio, 0.75);
  assert.deepEqual(c.rooms, [{ room: 'Σαλόνι', count: 1, amount: 1000.01 }, { room: 'Κουζίνα', count: 2, amount: 999.99 }, { room: '', count: 2, amount: 0 }]);
  assert.deepEqual([c.noValue, c.otherCurrency, c.fromPurchase, c.noReceipt], [1, 2, 1, 5]);
  const withCar = coverageOf([item({ category: 'vehicle', insurance: { value: 100, included: true } })], [], [], TODAY);
  assert.deepEqual([withCar.total, withCar.capital, withCar.over, withCar.ratio], [100, null, 0, 1]);
});

test('κάλυψη: πολλά ασφαλιστήρια, λήξη, πρώτος κίνδυνος', () => {
  const one = [item({ insurance: { value: 100 } })];
  const run = (...p: Partial<Policy>[]) => coverageOf(one, [], p.map(policy), TODAY);
  assert.equal(run({ contents: 40 }, { contents: 30 }).capital, 70);
  assert.equal(run({ contents: 40 }, { contents: 30, currency: 'USD' }).capital, 40);
  assert.deepEqual([run({ contents: 40, until: '2026-12-24' }).capital, run({ contents: 40, until: '2026-12-24' }).expired], [null, true]);
  assert.deepEqual([run({ contents: 40, until: TODAY }).capital, run({}).expired], [40, false]);
  assert.deepEqual([run({ contents: 1, firstLoss: true }).firstLoss, run({ contents: 1 }).firstLoss, run({ contents: 1, firstLoss: true }, { contents: 1, firstLoss: false }).firstLoss, run().firstLoss], [true, undefined, false, undefined]);
  assert.equal(run({ contents: 100 }).over, 0);
});

test('κάλυψη: χωρίς ποσό σε ασφαλιστήριο, το νόμισμα είναι του χρήστη· κεφάλαιο χωρίς νόμισμα σημαίνει ευρώ', () => {
  const one = [item({ insurance: { value: 100, currency: 'PLN' } })];
  const run = (...p: Partial<Policy>[]) => { const c = coverageOf(one, [], p.map(policy), TODAY, 'PLN'); return [c.currency, c.total]; };
  assert.deepEqual([run(), run({}), run({ contents: 40 }), run({ currency: 'PLN', contents: 40 })], [['PLN', 100], ['PLN', 100], ['EUR', 0], ['PLN', 100]]);
});

test('κάλυψη: παράδειγμα μείωσης μόνο όπου έχει ελεγχθεί ο νόμος· η εκτίμηση είναι εγγραφή', () => {
  assert.deepEqual([['el-GR'], ['el', 'en-GR'], ['en-US', 'el-GR'], ['el'], ['zh-Hant-TW'], []].map((l) => rulesFor(l).proportional), [true, true, false, false, false, false]);
  const e = estimate({ name: 'Βιβλία', amount: 300 });
  assert.ok(isEstimate(parseRecord(e)!));
  assert.equal(parseRecord({ ...e, amount: -1 }), null);
});
