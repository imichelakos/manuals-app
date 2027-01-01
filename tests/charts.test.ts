import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyItem, type Item } from '@/domain/model';
import { annualReport } from '@/domain/report';
import { spendByYear, yearSeries } from '@/domain/stats';
import { expiryMonths } from '@/domain/warranty';
import { annualSpec } from '@/components/reports/reportDoc';

const item = (date: string, price: number, months?: number): Item => ({ ...emptyItem(1), purchase: { date, price, currency: 'EUR' }, warranty: months ? { months } : {} });

test('έτη διαγράμματος: συνεχόμενα, με κενά για όσα δεν έχουν έξοδα, έως ένα όριο', () => {
  const years = spendByYear([item('2015-01-01', 5), item('2021-01-01', 100), item('2024-01-01', 40)], [], 'EUR').years;
  assert.deepEqual(yearSeries(years, 5).map((y) => [y.year, y.total]), [[2020, 0], [2021, 100], [2022, 0], [2023, 0], [2024, 40]]);
  assert.deepEqual(yearSeries(years, 5, 2022).map((y) => y.year), [2018, 2019, 2020, 2021, 2022]);
  assert.deepEqual(yearSeries(years.filter((y) => y.year === 2024), 5).map((y) => y.year), [2024]);
  assert.deepEqual(yearSeries([], 5, 2024), []);
});

test('εγγυήσεις ανά μήνα: από σήμερα και μετά, σε 24 μήνες', () => {
  const soon = item('2025-01-31', 1, 24), passed = item('2024-12-05', 1, 24), far = item('2026-12-01', 1, 60), later = item('2026-11-15', 1, 24);
  const months = expiryMonths([soon, passed, far, later], '2026-12-30', 24);
  assert.deepEqual([months.length, months[0]!.month, months.at(-1)!.month], [24, '2026-12', '2028-11']);
  assert.deepEqual(months.filter((m) => m.items.length).map((m) => [m.month, m.items.length]), [['2027-01', 1], ['2028-11', 1]]);
});

test('PDF έτους: σύγκριση με τα προηγούμενα, όχι με τα επόμενα· χωρίς διάγραμμα όταν υπάρχει ένα μόνο έτος', () => {
  const all = [item('2024-01-01', 40), item('2025-03-01', 60), item('2026-03-01', 90)];
  const chart = (year: number) => annualSpec(annualReport(all, [], year), all, [], 'EUR', '2026-12-30').blocks.find((b) => b.type === 'columns');
  const c = chart(2025)!;
  assert.deepEqual(c.type === 'columns' && c.groups.map((g) => [g.label, g.parts[0]]), [['2024', 40], ['2025', 60]]);
  assert.equal(chart(2024), undefined);
});
