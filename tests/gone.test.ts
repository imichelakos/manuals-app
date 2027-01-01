import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byGoneDate, changesHands, isLoss } from '@/domain/gone';
import { emptyItem, itemSchema, type Item } from '@/domain/model';
import { emptyTask } from '@/domain/task';
import { NO_TASK_FILTERS, searchTasks } from '@/domain/taskSearch';

const item = (p: Partial<Item>): Item => ({ ...emptyItem(1), ...p });

test('δεν το έχω πια: σχήμα, παλιές εγγραφές χωρίς το πεδίο, σειρά', () => {
  assert.equal(itemSchema.parse(item({})).gone, undefined);
  const lost = item({ gone: { how: 'lost', date: '2026-01-02' } }), sold = item({ gone: { how: 'sold', date: '2026-05-02', amount: 10, currency: 'EUR' } });
  assert.deepEqual(itemSchema.parse(sold).gone, sold.gone);
  assert.equal(itemSchema.safeParse({ ...sold, gone: { how: 'eaten', date: '2026-05-02' } }).success, false);
  assert.deepEqual([isLoss(lost), isLoss(sold), isLoss(item({}))], [true, false, false]);
  assert.deepEqual([lost, sold].sort(byGoneDate).map((i) => i.gone!.how), ['sold', 'lost']);
  assert.deepEqual([changesHands('sold'), changesHands('broken')], [true, false]);
});

test('εργασίες: προϊόν που έφυγε δεν έχει εκκρεμείς, κρατά όσα έγιναν', () => {
  const mine = item({ name: 'Ψυγείο' }), old = item({ name: 'Laptop', gone: { how: 'given', date: '2026-01-02' } });
  const task = (i: Item) => ({ ...emptyTask(1), title: 'Έλεγχος', itemId: i.id, repeatMonths: 6, due: '2026-02-01', done: [{ id: 'done-0001', date: '2025-08-01', note: '', files: [] }] });
  const r = searchTasks([task(mine), task(old)], [mine, old], { query: '', filters: NO_TASK_FILTERS, sort: 'date', today: '2026-12-30', compare: (a, b) => (a < b ? -1 : 1), place: () => '', technicians: [] });
  assert.deepEqual([r.open.map((t) => t.itemId), r.history.length], [[mine.id], 2]);
});
