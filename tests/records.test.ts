import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyItem, newId } from '@/domain/model';
import { isItem, parseRecord, type LibraryRecord } from '@/domain/records';
import { mergeRecords } from '@/domain/merge';

const foreign = (o: object = {}) => ({ id: newId(), type: 'policy-v9', updatedAt: 5, ...o });

test('records: προϊόν χωρίς «type» όπως πριν, άγνωστο είδος ακέραιο, άκυρα έξω', () => {
  const item = emptyItem(1);
  assert.deepEqual(parseRecord(item), item);
  assert.ok(isItem(parseRecord(item)!));
  const f = foreign({ anything: { deep: ['ναι'] } });
  assert.deepEqual(parseRecord(f), f);
  assert.equal(isItem(parseRecord(f)!), false);
  for (const bad of [null, undefined, 'x', 7, [], {}, foreign({ id: '../../etc' }), foreign({ type: '' }), foreign({ type: 3 }), foreign({ updatedAt: 'x' }), foreign({ attachments: [{ blobId: '../x', mime: 'a' }] }), { ...item, category: 'x' }]) assert.equal(parseRecord(bad), null);
});

test('records: η συγχώνευση κρατά όλα τα είδη και μετρά μόνο όσα ζητά ο καλών', () => {
  const a = parseRecord(foreign())!, item: LibraryRecord = emptyItem(1);
  const r = mergeRecords([a], [item, parseRecord(foreign())!, { ...a, updatedAt: 9, note: 'νέο' } as LibraryRecord], isItem);
  assert.deepEqual([r.records.length, r.added, r.updated, r.kept], [3, 1, 0, 0]);
  assert.equal(r.records.find((x) => x.id === a.id)!.updatedAt, 9);
});
