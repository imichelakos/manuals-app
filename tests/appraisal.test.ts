import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appraisalsOf, growthOf, withAppraisal, withoutAppraisal } from '@/domain/appraisal';
import { valueOf } from '@/domain/coverage';
import { findCategory } from '@/domain/identify';
import { emptyItem, itemSchema, type Appraisal, type Item } from '@/domain/model';
import { isMissing } from '@/domain/missing';
import { priceKind } from '@/domain/replacement';
import { listingBody, listingTitle, type ListingOptions } from '@/components/item/listingText';
import { emptyTask } from '@/domain/task';

const watch: Item = { ...emptyItem(1), name: 'Ρολόι χειρός', brand: 'Omega', serial: 'SECRET-99', category: 'collectible', purchase: { date: '2018-05-01', price: 3200, currency: 'EUR', store: 'Κατάστημα Χ' } };
const a = (id: string, date: string, amount: number, currency = 'EUR'): Appraisal => ({ id: `appr-${id}-0000`, date, amount, currency });

test('εκτιμήσεις: η νεότερη είναι η αξία παντού, όποια σειρά κι αν γραφτούν', () => {
  const i = withAppraisal(withAppraisal(watch, a('new', '2026-05-01', 5400)), a('old', '2022-05-01', 4100));
  assert.deepEqual(appraisalsOf(i).map((x) => x.amount), [5400, 4100]);
  assert.deepEqual(valueOf(i, 'EUR'), { source: 'replacement', amount: 5400, currency: 'EUR' });
  assert.ok(itemSchema.safeParse(i).success);
  const g = growthOf(i)!;
  assert.deepEqual([g.amount, g.fromPurchase, g.since, Math.round(g.ratio * 100)], [2200, true, '2018-05-01', 69]);
  const back = withoutAppraisal(i, 'appr-new-0000');
  assert.equal(back.insurance!.value, 4100);
  assert.deepEqual([withoutAppraisal(back, 'appr-old-0000').insurance!.value, withoutAppraisal(back, 'appr-old-0000').appraisals], [undefined, undefined]);
});

test('εκτιμήσεις: χωρίς τιμή αγοράς στο ίδιο νόμισμα, η σύγκριση ξεκινά από την πρώτη εκτίμηση', () => {
  assert.equal(growthOf(watch), null);
  assert.equal(growthOf(withAppraisal(watch, a('usd', '2026-01-01', 6000, 'USD'))), null);
  const g = growthOf(withAppraisal(withAppraisal({ ...watch, purchase: {} }, a('one', '2020-01-01', 1000)), a('two', '2024-01-01', 900)))!;
  assert.deepEqual([g.amount, g.fromPurchase], [-100, false]);
});

test('συλλεκτικά: δική τους κατηγορία, χωρίς δείκτη τιμών και χωρίς εγχειρίδιο', () => {
  assert.deepEqual([findCategory('Πίνακας ζωγραφικής').category, findCategory('wristwatch').category, findCategory('Schmuck').category], ['collectible', 'collectible', 'collectible']);
  assert.notEqual(findCategory('Πίνακας ελέγχου').category, 'collectible');
  assert.equal(priceKind({ ...watch, name: 'Ψυγείο' }), null);
  assert.deepEqual([isMissing(watch, 'manual'), isMissing({ ...watch, category: 'other' }, 'manual')], [false, true]);
});

test('αγγελία: μόνο όσα λέγονται δημόσια', () => {
  const o: ListingOptions = { condition: 'good', price: 5000, currency: 'EUR', receipt: true, repairs: true, appraisal: true, notes: 'Με το κουτί του' };
  const i = withAppraisal(watch, a('new', '2026-05-01', 5400));
  const work = { ...emptyTask(1), kind: 'repair' as const, itemId: i.id, title: 'Service', technician: 'Νίκος', phone: '2100000000', done: [{ id: 'done-0001', date: '2024-02-01', cost: 321, note: 'μυστικό', files: [] }] };
  const text = `${listingTitle(i)}\n${listingBody(i, [work], o, '2026-12-30')}`;
  for (const secret of ['SECRET', '3200', '3.200', '3,200', 'Κατάστημα Χ', 'Νίκος', '2100000000', '321', 'μυστικό']) assert.ok(!text.includes(secret), secret);
  for (const said of ['Ρολόι χειρός · Omega', 'Αγορά: 2018', 'Service (2024)', 'Με το κουτί του']) assert.ok(text.includes(said), said);
  assert.match(text, /5[.,]?000/); assert.match(text, /5[.,]?400/);
  const quiet = listingBody(i, [work], { ...o, receipt: false, repairs: false, appraisal: false, notes: '', price: null }, '2026-12-30');
  assert.ok(!/Service|5[.,]?400|απόδειξη|Τιμή/.test(quiet));
});
