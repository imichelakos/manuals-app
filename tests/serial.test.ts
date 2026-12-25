import test from 'node:test';
import assert from 'node:assert/strict';
import { serial } from '@/data/serial';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('serial: αλλαγές που επικαλύπτονται δεν σβήνουν η μία την άλλη', async () => {
  const inOrder = serial();
  let item: Record<string, string> = {};
  // όπως η updateItem: διάβασε, γράψε με καθυστέρηση, ενημέρωσε — η πρώτη αργεί περισσότερο
  const update = (patch: Record<string, string>, ms: number) => inOrder(async () => { const cur = item; await wait(ms); item = { ...cur, ...patch }; });
  await Promise.all([update({ notes: 'φίλτρο' }, 30), update({ room: 'Μπάνιο' }, 1), update({ tags: 'δώρο' }, 1)]);
  assert.deepEqual(item, { notes: 'φίλτρο', room: 'Μπάνιο', tags: 'δώρο' });
});

test('serial: η αποτυχία φτάνει στον καλούντα και δεν σταματά τις επόμενες', async () => {
  const inOrder = serial();
  const bad = inOrder(async () => { throw new Error('δίσκος'); });
  const good = inOrder(async () => 'ok');
  await assert.rejects(bad, /δίσκος/);
  assert.equal(await good, 'ok');
});
