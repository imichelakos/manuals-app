import test from 'node:test';
import assert from 'node:assert/strict';
import { newId } from '@/domain/model';
import { isTask, parseRecord } from '@/domain/records';
import { dueReminders, planReminders } from '@/domain/reminders';
import { dueIn, emptyTask, historyOf, isOpen, openTasks, remindable, sumCosts, withDone, withoutDone, type Task, type TaskDone } from '@/domain/task';

const mk = (p: Partial<Task>): Task => ({ ...emptyTask(1), title: 'Φίλτρο', ...p });
const on = (date: string, p: Partial<TaskDone> = {}): TaskDone => ({ id: newId(), date, note: '', files: [], ...p });
const TODAY = '2026-12-26';

test('εργασία: επανάληψη από την ημέρα που έγινε, παλιά καταχώριση δεν τη φέρνει πίσω', () => {
  const t = mk({ repeatMonths: 3, due: '2026-12-21' });
  assert.equal(dueIn(t, TODAY), -5);
  const done = withDone(t, on(TODAY));
  assert.equal(done.due, '2027-03-26');
  assert.ok(isOpen(done));
  assert.equal(withDone(done, on('2026-06-01')).due, '2027-03-26');
  // διόρθωση κόστους: η επόμενη φορά μένει όπως την άλλαξε ο χρήστης
  assert.equal(withDone({ ...done, due: '2027-05-01' }, { ...done.done[0]!, cost: 5 }).due, '2027-05-01');
});

test('εργασία: αναίρεση καταχώρισης, μαζί με τα αρχεία της', () => {
  const a = { id: newId(), blobId: newId(), name: 'α.pdf', mime: 'application/pdf', size: 1, kind: 'receipt', origin: 'import', addedAt: 1 } as unknown as Task['attachments'][number];
  const first = on('2026-09-01'), second = on('2026-12-01', { files: [a.id] });
  const t = withDone(withDone(mk({ repeatMonths: 3, attachments: [a] }), first), second);
  assert.equal(t.due, '2027-03-01');
  const back = withoutDone(t, second.id);
  assert.deepEqual([back.due, back.attachments.length, back.done.length], ['2026-12-01', 0, 1]);
  assert.equal(withoutDone(back, first.id).due, '2026-09-01');
  const once = withDone(mk({ due: '2026-12-01' }), first);
  assert.equal(isOpen(once), false);
  assert.ok(isOpen(withoutDone(once, first.id)));
});

test('εργασία: σειρά, ιστορικό, κόστη ανά νόμισμα', () => {
  const tasks = [mk({ title: 'χωρίς' }), mk({ title: 'μετά', due: '2027-01-12' }), mk({ title: 'πριν', due: '2026-12-21' }), mk({ title: 'έγινε', done: [on('2026-01-01'), on('2026-05-01')] })];
  assert.deepEqual(openTasks(tasks).map((t) => t.title), ['πριν', 'μετά', 'χωρίς']);
  assert.deepEqual(historyOf(tasks).map((h) => h.entry.date), ['2026-05-01', '2026-01-01']);
  assert.deepEqual(sumCosts([{ cost: 0.1 }, { cost: 0.2 }, { cost: 5, currency: 'USD' }, {}]), [['EUR', 0.3], ['USD', 5]]);
});

test('εργασία: μία υπενθύμιση την ημέρα της, καμία όταν έγινε ή όταν το προϊόν διαγράφηκε', () => {
  const o = { today: TODAY, daysBefore: [30, 7], limit: 50 };
  const next = mk({ due: '2027-02-10' });
  assert.deepEqual(planReminders([next], o).map((r) => [r.about, r.kind, r.date, r.name]), [['task', 'day', '2027-02-10', 'Φίλτρο']]);
  assert.deepEqual(planReminders([{ ...next, done: [on(TODAY)] }], o), []);
  assert.deepEqual(dueReminders([mk({ due: '2026-12-21' }), mk({ due: '2027-01-02' })], { ...o, lookbackDays: 365 }).map((r) => r.date), ['2026-12-21']);
  assert.deepEqual(remindable([mk({ itemId: 'gone0000' }), next], []), [next]);
  const parsed = parseRecord(next);
  assert.ok(parsed && isTask(parsed));
  assert.equal(parseRecord({ ...next, repeatMonths: 0 }), null);
});
