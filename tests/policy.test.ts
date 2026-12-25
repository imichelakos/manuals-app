import test from 'node:test';
import assert from 'node:assert/strict';
import { amountInput, parseAmount } from '@/domain/currency';
import { dueReminders, planReminders } from '@/domain/reminders';
import { dialable, emptyPolicy, policyState, type Policy } from '@/domain/policy';
import { isItem, isPolicy, parseRecord } from '@/domain/records';
import { emptyItem } from '@/domain/model';

const TODAY = '2026-12-25';
const mk = (p: Partial<Policy>): Policy => ({ ...emptyPolicy(1), ...p });

test('ποσά: τελεία και κόμμα όπως γράφονται σε κάθε χώρα', () => {
  const cases: [string, number | null][] = [
    ['499', 499], ['499,5', 499.5], ['499.90', 499.9], ['1.299', 1299], ['20,000', 20000], ['1.299,00 €', 1299], ['1,299.50', 1299.5],
    ['1.234.567', 1234567], ['1 299,00', 1299], ['12,345,678.9', 12345678.9], ['0', 0], ['0,99', 0.99], ['', null], ['δωρεάν', null], [',5', 0.5], ['5,', 5],
  ];
  for (const [text, n] of cases) assert.equal(parseAmount(text), n, text);
  for (const n of [0, 499, 499.9, 1299, 20000.5]) assert.equal(parseAmount(amountInput(n)), n);
});

test('ασφαλιστήριο: σχήμα, είδος εγγραφής, κατάσταση, τηλέφωνο', () => {
  const p = mk({ company: 'ΑΒΓ', until: '2027-06-02', contents: 20000 });
  const r = parseRecord(p)!;
  assert.deepEqual(r, p);
  assert.ok(isPolicy(r) && !isItem(r));
  assert.equal(parseRecord({ ...p, contents: -1 }), null);
  assert.equal(parseRecord({ ...p, until: '2/6/2027' }), null);
  const state = (until?: string) => policyState({ until }, TODAY).state;
  assert.deepEqual([state(), state('2026-12-24'), state(TODAY), state('2027-01-24'), state('2027-01-25')], ['none', 'expired', 'expiring', 'expiring', 'active']);
  assert.deepEqual([dialable('+30 210-000 0000'), dialable('210 00+00'), dialable('—')], ['+302100000000', '2100000', '']);
});

test('υπενθυμίσεις: το ασφαλιστήριο μαζί με τις εγγυήσεις', () => {
  const p = mk({ id: 'policy00', company: 'ΑΒΓ', until: '2027-06-02' });
  const item = { ...emptyItem(1), id: 'item0000', name: 'Ψυγείο', warranty: { until: '2027-05-20' } };
  const o = { today: TODAY, daysBefore: [30], limit: 50 };
  assert.deepEqual(planReminders([p, item], o).map((r) => [r.about, r.recordId, r.kind, r.date, r.name]), [
    ['warranty', 'item0000', 'before', '2027-04-20', 'Ψυγείο'], ['policy', 'policy00', 'before', '2027-05-03', 'ΑΒΓ'],
    ['warranty', 'item0000', 'day', '2027-05-20', 'Ψυγείο'], ['policy', 'policy00', 'day', '2027-06-02', 'ΑΒΓ'],
  ]);
  assert.deepEqual(planReminders([mk({}), { ...p, deleted: true }], o), []);
  assert.deepEqual(dueReminders([{ ...p, until: '2027-01-10' }], { today: TODAY, daysBefore: [30], lookbackDays: 365 }).map((r) => r.about), ['policy']);
});
