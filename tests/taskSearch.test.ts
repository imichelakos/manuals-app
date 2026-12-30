import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyItem, type Item } from '@/domain/model';
import { emptyTask, type Task } from '@/domain/task';
import { NO_TASK_FILTERS, searchTasks, type TaskFilters, type TaskSort } from '@/domain/taskSearch';

const TODAY = '2026-12-30';
const item: Item = { ...emptyItem(1), name: 'Κλιματιστικό', brand: 'Daikin', room: 'Σαλόνι' };
const task = (p: Partial<Task>): Task => ({ ...emptyTask(1), ...p });
const done = (id: string, date: string, cost?: number, note = '') => ({ id: id.padEnd(16, '0'), date, cost, note, files: [] });
const tasks = [
  task({ title: 'Καθάρισμα φίλτρου', itemId: item.id, due: '2026-12-01', repeatMonths: 3, done: [done('a', '2026-09-01', 20)] }),
  task({ title: 'Βάψιμο', room: 'Κουζίνα', due: '2027-02-01' }),
  task({ title: 'Αλλαγή αντλίας', kind: 'repair', technician: 'Νίκος', phone: '2101234567', done: [done('b', '2026-05-05', 90, 'ανταλλακτικό Grundfos')] }),
];
const place = (t: Task) => (t.itemId ? 'Κλιματιστικό' : t.room);
const run = (query = '', filters: Partial<TaskFilters> = {}, sort: TaskSort = 'date') => {
  const r = searchTasks(tasks, [item], { query, filters: { ...NO_TASK_FILTERS, ...filters }, sort, today: TODAY, compare: (a, b) => a.localeCompare(b, 'el'), place, technicians: [] });
  return [r.open.map((t) => t.title), r.history.map((h) => h.task.title)];
};

test('εργασίες: αναζήτηση σε τίτλο, προϊόν, χώρο, τεχνικό και σημειώσεις ιστορικού', () => {
  assert.deepEqual(run('καθαρ'), [['Καθάρισμα φίλτρου'], ['Καθάρισμα φίλτρου']]);
  for (const q of ['daikin', 'σαλονι', 'klimatistiko']) assert.deepEqual(run(q)[0], ['Καθάρισμα φίλτρου'], q);
  for (const q of ['νικος', '2101234567', 'grundfos']) assert.deepEqual(run(q), [[], ['Αλλαγή αντλίας']], q);
  assert.deepEqual(run('νίκος βάψιμο'), [[], []]); // όλες οι λέξεις στην ίδια εργασία
});

test('εργασίες: φίλτρα είδους, εκπρόθεσμων, προϊόντος και χώρου', () => {
  assert.deepEqual(run('', { kind: 'repair' }), [[], ['Αλλαγή αντλίας']]);
  assert.deepEqual(run('', { late: true }), [['Καθάρισμα φίλτρου'], []]);
  assert.deepEqual(run('', { itemId: item.id })[0], ['Καθάρισμα φίλτρου']);
  assert.deepEqual([run('', { room: 'Σαλόνι' })[0], run('', { room: 'Κουζίνα' })[0]], [['Καθάρισμα φίλτρου'], ['Βάψιμο']]); // και μέσω του προϊόντος
});

test('εργασίες: ταξινόμηση', () => {
  assert.deepEqual(run('', {}, 'date'), [['Καθάρισμα φίλτρου', 'Βάψιμο'], ['Καθάρισμα φίλτρου', 'Αλλαγή αντλίας']]);
  assert.deepEqual(run('', {}, 'name'), [['Βάψιμο', 'Καθάρισμα φίλτρου'], ['Αλλαγή αντλίας', 'Καθάρισμα φίλτρου']]);
  assert.deepEqual(run('', {}, 'cost')[1], ['Αλλαγή αντλίας', 'Καθάρισμα φίλτρου']);
  assert.deepEqual(run('', {}, 'place')[1], ['Καθάρισμα φίλτρου', 'Αλλαγή αντλίας']); // χωρίς τόπο: στο τέλος
});
