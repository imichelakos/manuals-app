import { isMissing } from '@/domain/missing';
import { termsSearchUrl } from '@/domain/manualSearch';
import { boughtProtections } from '@/domain/warranty';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyItem, itemSchema, type Item } from '@/domain/model';
import { receiptItems } from '@/domain/receiptItems';
import { alreadyIn, defaultChoices, fillFrom, newItemsFrom } from '@/domain/receiptPlan';

const rows = receiptItems('Product Qty Price\nSHELLY PLUG M GEN3 WHITE 1 10,40\nSKU: S3PL\nProtection Plus 1 2,00\nSHELLY H&T GEN3 1 25,90\nProtection Plus 1 3,50\nShipping 1 5,00\nTotal 46,80');
const plug: Item = { ...emptyItem(1), brand: 'Shelly', model: 'Plug M Gen3' };
const facts = { date: '2026-12-12', store: 'Shelly Shop', currency: 'EUR' };

test('σχέδιο: αυτή η καρτέλα, νέα, προστασίες στο προϊόν τους, μεταφορικά έξω', () => {
  const choices = defaultChoices(rows, plug, [plug], facts.date);
  assert.deepEqual(choices, ['this', 'of-0', 'new', 'of-2', 'skip']);
  const filled = fillFrom(plug, rows, choices, [], facts);
  assert.deepEqual([filled.sku, filled.serial, filled.purchase, filled.warranty.parts?.map((p) => p.name)], ['S3PL', '', { date: '2026-12-12', store: 'Shelly Shop', price: 10.4, currency: 'EUR' }, ['Protection Plus']]);
  const [fresh, ...none] = newItemsFrom(rows, choices, [], facts, 'Ποσότητα', [plug]);
  assert.equal(none.length, 0);
  assert.deepEqual([fresh!.name, fresh!.brand, fresh!.model, fresh!.purchase.price, fresh!.warranty.parts?.length], ['Shelly H&T Gen3', 'Shelly', 'H&T Gen3', 25.9, 1]);
  assert.ok(itemSchema.safeParse(filled).success && itemSchema.safeParse(fresh).success);
});

test('σχέδιο: όσα έγραψε ο χρήστης δεν αλλάζουν, και δεύτερη ανάγνωση δεν διπλασιάζει τίποτα', () => {
  const mine = { ...plug, serial: 'X1', purchase: { date: '2026-01-01', price: 9, currency: 'USD' } };
  const once = fillFrom(mine, rows, ['this', 'of-0', 'skip', 'skip', 'skip'], [], { ...facts, serial: 'Y2' });
  assert.deepEqual([once.serial, once.purchase], ['X1', { date: '2026-01-01', price: 9, currency: 'USD', store: 'Shelly Shop' }]);
  assert.equal(fillFrom(once, rows, ['this', 'of-0', 'skip', 'skip', 'skip'], [], facts).warranty.parts!.length, 1);
  const other: Item = { ...emptyItem(1), name: 'Shelly H&T Gen3', purchase: { date: facts.date } };
  assert.ok(alreadyIn(rows[2]!, [plug, other], plug.id, facts.date));
  assert.deepEqual(defaultChoices(rows, plug, [plug, other], facts.date).slice(0, 4), ['this', 'of-0', 'skip', 'skip']);
});

test('σχέδιο: ένα μόνο προϊόν είναι αυτή η καρτέλα· πολλά άγνωστα, αποφασίζει ο χρήστης', () => {
  const one = receiptItems('Product Qty Price\nKettle 1 20,00\nTotal 20,00');
  assert.deepEqual(defaultChoices(one, { ...emptyItem(1), name: 'Βραστήρας' }, [], undefined), ['this']);
  assert.deepEqual(defaultChoices(rows, { ...emptyItem(1), name: 'Ψυγείο' }, [], undefined), ['skip', 'skip', 'skip', 'skip', 'skip']);
});

test('σχέδιο: τεμάχια — χωριστές καρτέλες με αριθμό, ή μία με την τιμή όλων', () => {
  const two = receiptItems('Product Qty Price Subtotal\nIR Controller 4 € 20.00 € 80.00\nCare Protection 4 € 1.00 € 4.00\nTotal 84.00');
  const own: Item = { ...emptyItem(1), name: 'IR Controller' };
  const apart = newItemsFrom(two, ['new', 'of-0'], [true], facts, 'Ποσότητα', []);
  assert.deepEqual(apart.map((i) => [i.name, i.purchase.price, i.notes, i.warranty.parts?.length]), [1, 2, 3, 4].map((n) => [`IR Controller (${n})`, 20, '', 1]));
  assert.equal(new Set(apart.map((i) => i.id)).size, 4);
  assert.deepEqual(newItemsFrom(two, ['new', 'of-0'], [false], facts, 'Ποσότητα', []).map((i) => [i.name, i.purchase.price, i.notes]), [['IR Controller', 80, 'Ποσότητα: 4']]);
  assert.deepEqual(newItemsFrom(two, ['this', 'of-0'], [true], facts, 'Ποσότητα', [own]).map((i) => i.name), ['IR Controller (2)', 'IR Controller (3)', 'IR Controller (4)']);
  assert.deepEqual([fillFrom(own, two, ['this', 'of-0'], [true], facts).purchase.price, fillFrom(own, two, ['this', 'of-0'], [false], facts).purchase.price], [20, 80]);
});

test('αγορασμένη προστασία: κρατά τι πληρώθηκε, λείπει μέχρι να μπει διάρκεια, και ψάχνει τους όρους', () => {
  const rows2 = receiptItems('Product Qty Price Subtotal\nIR Controller 2 € 20.00 € 40.00\nProtectionPlus 2 € 1.50 € 3.00\nTotal 43.00');
  const [one] = newItemsFrom(rows2, ['new', 'of-0'], [true], facts, 'Ποσότητα', []), part = one!.warranty.parts![0]!;
  assert.deepEqual([part.name, part.kind, part.price, part.currency], ['ProtectionPlus', 'protection', 1.5, facts.currency]);
  assert.equal(newItemsFrom(rows2, ['new', 'of-0'], [false], facts, 'Ποσότητα', [])[0]!.warranty.parts![0]!.price, 3);
  const with_ = (p: object): Item => ({ ...one!, purchase: { date: '2026-12-19' }, warranty: { parts: [{ ...part, ...p }] } });
  assert.deepEqual([isMissing(with_({}), 'protection'), isMissing(with_({ months: 24 }), 'protection')], [true, false]);
  assert.deepEqual([with_({}), with_({ months: 24 }), with_({ until: '2026-12-31' }), with_({ kind: undefined })].map((i) => boughtProtections(i, '2027-01-01').length), [1, 1, 0, 0]);
  const q = (p: { brand: string; store: string }, lang: string) => decodeURIComponent(termsSearchUrl({ ...p, name: 'ProtectionPlus' }, 'google', lang)!.split('q=')[1]!);
  assert.deepEqual([q({ brand: 'Shelly', store: 'X' }, 'el'), q({ brand: '', store: 'Acme Store' }, 'pt')], ['Shelly Protection Plus όροι κάλυψη', 'Acme Store Protection Plus warranty terms']);
});
