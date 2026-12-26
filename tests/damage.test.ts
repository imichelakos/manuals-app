import test from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from '@/domain/csv';
import { damageTotal, emptyDamage, noticeLeft } from '@/domain/damage';
import { rulesFor } from '@/domain/insuranceRules';
import { newId } from '@/domain/model';
import { isDamage, parseRecord } from '@/domain/records';

test('ζημιά: προθεσμία ειδοποίησης μόνο όπου ξέρουμε τον νόμο, σταματά με την ειδοποίηση', () => {
  const gr = rulesFor(['el-GR']), us = rulesFor(['en-US']);
  const d = { date: '2026-12-20' };
  assert.deepEqual(['2026-12-20', '2026-12-25', '2026-12-28', '2026-12-29'].map((t) => noticeLeft(d, gr, t)), [8, 3, 0, -1]);
  assert.equal(noticeLeft(d, us, '2026-12-25'), null);
  assert.equal(noticeLeft({ ...d, notified: '2026-12-21' }, gr, '2026-12-25'), null);
});

test('ζημιά: σχήμα, άθροισμα σε λεπτά', () => {
  const d = { ...emptyDamage(1), lines: [{ id: newId(), name: 'α', amount: 0.1 }, { id: newId(), name: 'β', amount: 0.2 }, { id: newId(), name: 'γ' }] };
  assert.ok(isDamage(parseRecord(d)!));
  assert.equal(damageTotal(d), 0.3);
  assert.equal(parseRecord({ ...d, kind: 'x' }), null);
});

test('csv: διαχωριστικό ανά γλώσσα, εισαγωγικά, καμία εκτέλεση τύπου', () => {
  assert.equal(toCsv([['α', 1.5, undefined], ['β;γ', 'είπε "ναι"', 'α\nβ']], true), '\uFEFFα;1,5;\r\n"β;γ";"είπε ""ναι""";"α\nβ"\r\n');
  assert.equal(toCsv([['a,b', 1299.9]], false), '\uFEFF"a,b",1299.9\r\n');
  for (const evil of ['=1+1', '+30210', '-x', '@SUM(A1)']) assert.equal(toCsv([[evil]], false), `\uFEFF'${evil}\r\n`);
  assert.equal(toCsv([[-5]], false), '\uFEFF-5\r\n'); // αριθμός μένει αριθμός
});
