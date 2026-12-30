import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyItem } from '@/domain/model';
import { emptyTask } from '@/domain/task';
import { buriedIn, mergeRecords, revive } from '@/domain/merge';
import { daysLeft, isExpired, KEEP_DAYS, parseTrash } from '@/domain/trash';

const DAY = 86_400_000, NOW = 1_800_000_000_000;

test('διαγραμμένα: ημέρες που απομένουν και λήξη', () => {
  const e = (days: number) => ({ deletedAt: NOW - days * DAY, record: emptyItem(1) });
  assert.deepEqual([0, 0.5, 1, 29, 29.9].map((d) => daysLeft(e(d), NOW)), [KEEP_DAYS, 30, 29, 1, 1]);
  assert.deepEqual([29.99, 30, 31].map((d) => isExpired(e(d), NOW)), [false, true, true]);
  assert.deepEqual([daysLeft(e(-5), NOW), isExpired(e(-5), NOW)], [KEEP_DAYS, false]); // το ρολόι γύρισε πίσω
});

test('διαγραμμένα: από τον δίσκο περνά μόνο έγκυρη, ζωντανή εγγραφή κάθε είδους', () => {
  const item = { ...emptyItem(1), name: 'Τοστιέρα' }, task = { ...emptyTask(1), title: 'Φίλτρο' };
  for (const record of [item, task]) assert.deepEqual(parseTrash({ deletedAt: 5, record })?.record.id, record.id);
  for (const bad of [null, 'x', {}, { deletedAt: 'χθες', record: item }, { deletedAt: 5, record: {} }, { deletedAt: 5, record: { ...item, deleted: true } }]) assert.equal(parseTrash(bad), null);
});

test('επαναφορά: κερδίζει τη διαγραφή, και σε συσκευή με ρολόι μπροστά· τα θαμμένα του αντιγράφου βρίσκονται', () => {
  const old = { ...emptyItem(1000), name: 'Τοστιέρα' };
  const grave = { ...emptyItem(1000), id: old.id, deleted: true, updatedAt: 9000 };
  const other = { ...emptyItem(1000), name: 'Άλλο' }, newer = { ...old, updatedAt: 9500 };
  assert.deepEqual(buriedIn([grave], [old, other]).map((r) => r.id), [old.id]);
  assert.deepEqual([buriedIn([grave], [newer]), buriedIn([grave], [grave]), buriedIn([old], [old])], [[], [], []]);
  assert.equal(mergeRecords([grave], [old]).records[0]!.deleted, true); // χωρίς επιλογή του χρήστη μένει σβησμένο
  for (const now of [10_000, 2000]) {
    const back = revive(old, grave, now);
    const r = mergeRecords([grave], [back]).records[0]!;
    assert.deepEqual([r.deleted, r.updatedAt > grave.updatedAt], [undefined, true]);
    assert.equal(mergeRecords([back], [grave]).records[0]!.deleted, undefined); // ίδιο αποτέλεσμα και στην άλλη συσκευή
  }
});
