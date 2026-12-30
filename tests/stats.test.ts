import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyItem, type Item } from '@/domain/model';
import { emptyTask, type Task } from '@/domain/task';
import { isMissing } from '@/domain/missing';
import { buildIndex, facets, NO_FILTERS, search } from '@/domain/search';
import { ownershipList, ownershipOf, spendByYear } from '@/domain/stats';

const item = (p: Partial<Item>): Item => ({ ...emptyItem(1), ...p });
const washer = item({ name: 'Πλυντήριο', category: 'laundry', purchase: { date: '2020-12-30', price: 500 } });
const chair = item({ name: 'Καρέκλα', category: 'furniture', purchase: { price: 40, currency: 'EUR' } });
const phone = item({ name: 'Phone', category: 'computing', purchase: { date: '2026-10-01', price: 900, currency: 'USD' } });
const work = (kind: Task['kind'], itemId: string | undefined, done: [string, number | undefined, string?][]): Task =>
  ({ ...emptyTask(1), kind, itemId, done: done.map(([date, cost, currency], i) => ({ id: `done-000${i}`, date, cost, currency, note: '', files: [] })) });
const tasks = [work('repair', washer.id, [['2024-05-01', 80], ['2026-01-01', 20.5]]), work('maintenance', washer.id, [['2024-06-01', 19.5], ['2025-06-01', undefined]]), work('repair', undefined, [['2024-01-01', 100, 'USD']])];

test('έξοδα ανά έτος: αγορές, επισκευές, συντηρήσεις· άλλο νόμισμα και χωρίς ημερομηνία μετριούνται χωριστά', () => {
  const s = spendByYear([washer, chair, phone], tasks, 'EUR');
  assert.deepEqual(s.years, [
    { year: 2026, purchases: 0, repairs: 20.5, maintenance: 0, total: 20.5, sold: 0 },
    { year: 2024, purchases: 0, repairs: 80, maintenance: 19.5, total: 99.5, sold: 0 },
    { year: 2020, purchases: 500, repairs: 0, maintenance: 0, total: 500, sold: 0 },
  ]);
  assert.deepEqual([s.undated, s.otherCurrency], [1, 2]);
});

test('κόστος κατοχής: σύνολο και ανά έτος, μόνο όταν έχει νόημα', () => {
  const o = ownershipOf(washer, tasks, 'EUR', '2026-12-30');
  assert.deepEqual([o.total, o.purchases, o.repairs, o.maintenance], [620, 500, 100.5, 19.5]);
  assert.ok(Math.abs(o.years! - 6) < 0.01 && o.perYear === 103);
  assert.equal(ownershipOf(phone, [], 'USD', '2026-12-30').perYear, null);                                   // λιγότερο από έτος
  assert.equal(ownershipOf(chair, [], 'EUR', '2026-12-30').perYear, null);                                   // χωρίς ημερομηνία
  assert.equal(ownershipOf(item({ ...washer, purchase: { date: '2020-12-30' } }), tasks, 'EUR', '2026-12-30').perYear, null); // χωρίς τιμή
  assert.deepEqual(ownershipList([chair, phone, washer], tasks, 'EUR', '2026-12-30').map((x) => x.item.name), ['Πλυντήριο', 'Καρέκλα']);
});

test('τι λείπει: ο σειριακός δεν ζητείται από έπιπλα· φίλτρο και πλήθη στη Βιβλιοθήκη', () => {
  assert.deepEqual([isMissing(washer, 'serial'), isMissing(chair, 'serial'), isMissing(chair, 'date'), isMissing(chair, 'value')], [true, false, true, false]);
  const index = buildIndex([washer, chair, phone], { compare: (a, b) => (a < b ? -1 : 1), label: (x) => x });
  const p = { query: '', today: '2026-12-30' };
  assert.deepEqual(search(index, { ...p, sort: 'name', filters: { ...NO_FILTERS, missing: ['date'] } }).map((i) => i.name), ['Καρέκλα']);
  assert.equal(facets(index, { ...p, filters: NO_FILTERS }).missing.get('serial'), 2);
});

test('όσα έφυγαν: το έξοδο μένει στη χρονιά του, η πώληση μειώνει το κόστος ανά έτος, ο χρόνος σταματά', () => {
  const sold = item({ ...washer, id: 'sold-000001', gone: { how: 'sold', date: '2024-12-30', amount: 100, currency: 'EUR' } });
  assert.deepEqual(spendByYear([sold], [], 'EUR').years.map((y) => [y.year, y.total, y.sold]), [[2024, 0, 100], [2020, 500, 0]]);
  const o = ownershipOf(sold, [], 'EUR', '2026-12-30');
  assert.deepEqual([o.total, o.sold, o.perYear], [500, 100, 100]);                                          // (500 − 100) / 4 έτη
  assert.equal(ownershipOf(item({ ...sold, gone: { how: 'sold', date: '2024-12-30', amount: 900, currency: 'EUR' } }), [], 'EUR', '2026-12-30').perYear, 0); // πουλήθηκε με κέρδος
  assert.equal(ownershipOf(item({ ...sold, gone: { how: 'sold', date: '2024-12-30', amount: 100, currency: 'USD' } }), [], 'EUR', '2026-12-30').sold, 0);
});
