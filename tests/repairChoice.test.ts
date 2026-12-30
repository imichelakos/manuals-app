import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyItem, type Item } from '@/domain/model';
import { emptyTask, type Task } from '@/domain/task';
import { repairCurrency, repairFacts } from '@/domain/repairChoice';

const TODAY = '2026-12-30';
const item = (p: Partial<Item>): Item => ({ ...emptyItem(1), purchase: { date: '2020-12-30', price: 500, currency: 'EUR' }, insurance: { value: 520, currency: 'EUR' }, ...p });
const repair = (i: Item, cost: number, currency = 'EUR'): Task => ({ ...emptyTask(1), kind: 'repair', itemId: i.id, done: [{ id: 'done-0001', date: '2024-01-01', cost, currency, note: '', files: [] }] });

test('επισκευή ή αλλαγή: ποσοστό της τιμής καινούργιου, και μαζί με τις παλιές επισκευές', () => {
  const i = item({}), f = repairFacts(i, [repair(i, 80), repair(item({}), 999)], 130, 'EUR', TODAY);
  assert.deepEqual([f.share, f.repairCount, f.own.repairs, f.newPrice], [0.25, 1, 80, 520]);
  assert.equal(f.shareWithPast!.toFixed(3), '0.404');
  assert.equal(repairFacts(i, [], 130, 'EUR', TODAY).shareWithPast, null);
});

test('επισκευή ή αλλαγή: χωρίς προσφορά, χωρίς τιμή ή σε άλλο νόμισμα δεν υπάρχει σύγκριση', () => {
  assert.equal(repairFacts(item({}), [], null, 'EUR', TODAY).share, null);
  assert.equal(repairFacts(item({ insurance: undefined }), [], 130, 'EUR', TODAY).share, null);
  assert.equal(repairFacts(item({ insurance: { value: 520, currency: 'USD' } }), [], 130, 'EUR', TODAY).share, null);
  assert.deepEqual([repairCurrency(item({ insurance: { value: 1, currency: 'USD' } }), 'GBP'), repairCurrency(item({ insurance: undefined }), 'GBP'), repairCurrency(item({ insurance: undefined, purchase: {} }), 'GBP')], ['USD', 'EUR', 'GBP']);
});

test('επισκευή ή αλλαγή: πρώτα η εγγύηση, και ανά μέρος', () => {
  assert.equal(repairFacts(item({ warranty: { until: '2027-01-15' } }), [], null, 'EUR', TODAY).warrantyUntil, '2027-01-15');
  assert.equal(repairFacts(item({ warranty: { months: 24 } }), [], null, 'EUR', TODAY).warrantyUntil, null);
  assert.deepEqual(repairFacts(item({ warranty: { parts: [{ id: 'part-0001', name: 'Συμπιεστής', months: 120 }, { id: 'part-0002', name: 'Αντλία', months: 12 }] } }), [], null, 'EUR', TODAY).parts.map((p) => p.name), ['Συμπιεστής']);
});
