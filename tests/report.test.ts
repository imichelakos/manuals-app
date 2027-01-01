import { test } from 'node:test';
import assert from 'node:assert/strict';
import { niceMax } from '@/domain/chartScale';
import { emptyItem, type Item } from '@/domain/model';
import { isReport, parseRecord } from '@/domain/records';
import { annualReport, emptyReport, reportItems, reportYears, salesOf } from '@/domain/report';
import { NO_FILTERS } from '@/domain/search';
import { emptyTask, type Task } from '@/domain/task';
import { annualTotals, customSpec, salesSpec } from '@/components/reports/reportDoc';

const item = (p: Partial<Item>): Item => ({ ...emptyItem(1), ...p });
const language = { compare: (a: string, b: string) => a.localeCompare(b), label: (x: string) => x };
const fridge = item({ name: 'Ψυγείο', brand: 'Bosch', category: 'kitchen', purchase: { date: '2026-02-01', price: 700, currency: 'EUR' }, warranty: { months: 24 } });
const phone = item({ name: 'Κινητό', category: 'computing', serial: 'S1', purchase: { date: '2020-01-10', price: 500, currency: 'EUR' }, gone: { how: 'sold', date: '2026-07-10', amount: 120, currency: 'EUR' } });
const abroad = item({ name: 'Lamp', purchase: { date: '2025-01-10', price: 50, currency: 'USD' }, gone: { how: 'sold', date: '2026-08-10', amount: 30, currency: 'EUR' } });
const given = item({ name: 'Καρέκλα', gone: { how: 'given', date: '2026-03-01' } });
const repair: Task = { ...emptyTask(1), kind: 'repair', title: 'Λάστιχο', itemId: fridge.id, done: [{ id: 'done-0001', date: '2026-05-01', cost: 60, currency: 'EUR', note: '', files: [] }, { id: 'done-0002', date: '2027-05-01', cost: 99, currency: 'EUR', note: '', files: [] }] };
const all = [fridge, phone, abroad, given];

test('ετήσια αναφορά: μόνο ό,τι έγινε μέσα στο έτος, και τα σύνολά του', () => {
  const r = annualReport(all, [repair], 2026);
  assert.deepEqual([r.bought.map((i) => i.name), r.work.length, r.left.map((i) => i.name)], [['Ψυγείο'], 1, ['Καρέκλα', 'Κινητό', 'Lamp']]);
  assert.deepEqual(annualReport(all, [repair], 2028).warranties.map((w) => w.item.name), ['Ψυγείο']);
  const sum = annualTotals(r);
  for (const [text, n] of [[sum.bought, 700], [sum.repairs, 60], [sum.total, 760], [sum.sold, 150]] as const) assert.match(text, new RegExp(String(n)));
  assert.equal(sum.maintenance, '');
  assert.deepEqual(reportYears(all, [repair]), [2027, 2026, 2025, 2020]);
});

test('πωλήσεις: χρόνια κατοχής, διαφορά μόνο στο ίδιο νόμισμα, χωρίς όσα χαρίστηκαν', () => {
  const s = salesOf(all, 2026);
  assert.deepEqual(s.map((x) => [x.item.name, x.difference, Math.round(x.held! * 10) / 10]), [['Κινητό', -380, 6.5], ['Lamp', null, 1.6]]);
  assert.deepEqual(salesOf(all, 2025), []);
  assert.ok(JSON.stringify(salesSpec(s, 2026, '2026-12-30', [])).includes('S/N S1'));
});

test('αναφορά του χρήστη: φίλτρα, όσα έφυγαν μόνο αν ζητηθούν, στήλες, οριζόντια σελίδα', () => {
  const r = { ...emptyReport(1), name: 'Δοκιμή' };
  assert.ok(isReport(parseRecord(JSON.parse(JSON.stringify(r)))!));
  assert.equal(parseRecord({ ...r, columns: ['password'] }), null);
  assert.deepEqual(reportItems(r, all, '2026-12-30', language).map((i) => i.name), ['Ψυγείο']);
  assert.equal(reportItems({ ...r, withGone: true }, all, '2026-12-30', language).length, 4);
  assert.deepEqual(reportItems({ ...r, withGone: true, filters: { ...NO_FILTERS, categories: ['computing'] } }, all, '2026-12-30', language).map((i) => i.name), ['Κινητό']);
  const spec = customSpec({ ...r, columns: ['name', 'price', 'value', 'cost', 'receipt', 'bought'] }, [fridge, phone], [repair], '2026-12-30');
  assert.equal(spec.landscape, true);
  const table = spec.blocks.find((b) => b.type === 'table')!;
  assert.ok(table.type === 'table' && Math.abs(table.columns.reduce((n, c) => n + c.width, 0) - 1) < 1e-9);
  assert.match(table.total![1]!, /1.?200/);           // 700 + 500
  assert.match(table.total![2]!, /700/);              // ό,τι πουλήθηκε δεν έχει αξία σήμερα
  assert.match(table.rows[0]![3]!, /859/);            // 700 + 60 + 99
  assert.equal(customSpec(r, [fridge], [], '2026-12-30').landscape, false);
});

test('άξονας διαγράμματος: στρογγυλό όριο που χωρά το μεγαλύτερο', () => {
  assert.deepEqual([150, 5400, 1000, 0.3, 0, 9.5].map(niceMax).map((n) => Math.round(n * 100) / 100), [200, 6000, 1000, 0.4, 1, 10]);
});
