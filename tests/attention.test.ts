import test from 'node:test';
import assert from 'node:assert/strict';
import { needsAttention } from '@/domain/attention';
import { emptyItem, type Item } from '@/domain/model';
import { emptyPolicy } from '@/domain/policy';
import { emptyTask, type Task } from '@/domain/task';

const TODAY = '2026-11-22';
const item = (p: Partial<Item>): Item => ({ ...emptyItem(1), ...p });
const task = (p: Partial<Task>): Task => ({ ...emptyTask(1), ...p });
const names = (list: Parameters<typeof needsAttention>[0]) => needsAttention(list, TODAY).map((a) => [a.name, a.daysLeft]);

test('προσοχή: εγγύηση που λήγει έως 60 ημέρες, όχι όποια έληξε ή αργεί', () => {
  assert.deepEqual(names([
    item({ name: 'όριο', warranty: { until: '2027-01-21' } }), item({ name: 'αργεί', warranty: { until: '2027-01-22' } }),
    item({ name: 'σήμερα', warranty: { until: TODAY } }), item({ name: 'έληξε', warranty: { until: '2026-11-21' } }),
    item({ name: 'σβησμένο', deleted: true, warranty: { until: TODAY } }), item({ name: 'χωρίς' }),
  ]), [['σήμερα', 0], ['όριο', 60]]);
});

test('προσοχή: μέρη, ασφαλιστήρια και εργασίες, με όσα άργησαν πρώτα', () => {
  assert.deepEqual(names([
    item({ name: 'Ψυγείο', warranty: { parts: [{ id: 'p', name: 'Συμπιεστής', until: '2026-12-02' }] } }),
    { ...emptyPolicy(1), company: 'Ασφαλιστική', until: '2026-11-12' },
    task({ title: 'Φίλτρο', due: '2026-11-02' }), task({ title: 'Λέβητας', due: '2026-11-29' }), task({ title: 'Αργότερα', due: '2026-11-30' }),
    task({ title: 'Έγινε', due: '2026-11-02', done: [{ id: 'd', date: '2026-11-02', note: '', files: [] }] }),
  ]), [['Φίλτρο', -20], ['Ασφαλιστική', -10], ['Λέβητας', 7], ['Συμπιεστής — Ψυγείο', 10]]);
});
