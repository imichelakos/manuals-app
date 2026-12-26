import test from 'node:test';
import assert from 'node:assert/strict';
import { claimFor } from '@/domain/claim';
import { emptyItem, type Attachment, type Item } from '@/domain/model';
import { fitInside, wrapText } from '@/services/pdf/layout';

const receipt: Attachment = { id: 'r1', kind: 'receipt', name: 'r.jpg', mime: 'image/jpeg', size: 1, blobId: 'b1', addedAt: 1, origin: 'scan' };
const present = (i: Item, k: Parameters<typeof claimFor>[1]) => Object.fromEntries(claimFor(i, k, '2026-12-25').checks.map((c) => [c.field, c.present]));

test('claim: τι λείπει ανά περίπτωση', () => {
  const empty = emptyItem();
  assert.deepEqual(present(empty, 'warranty'), { warranty: false, receipt: false, serial: false });
  assert.deepEqual(present(empty, 'return'), { date: false, receipt: false, serial: false });
  const full: Item = { ...empty, serial: 'FD9912', purchase: { date: '2025-03-14', price: 0 }, warranty: { months: 24 }, attachments: [receipt, { ...receipt, id: 'm', kind: 'manual' }] };
  assert.deepEqual(present(full, 'insurance'), { receipt: true, price: true, serial: true }); // τιμή 0 (δώρο) είναι τιμή
  assert.deepEqual(claimFor(full, 'warranty', '2026-12-25').receipts.map((a) => a.id), ['r1']); // όχι το εγχειρίδιο
  assert.equal(claimFor(full, 'warranty', '2027-03-15').warranty.state, 'expired');
  assert.equal(present({ ...full, serial: '  ' }, 'warranty').serial, false);
});

test('pdf: αναδίπλωση κειμένου και μέγεθος εικόνας', () => {
  const w = (s: string) => [...s].length;
  assert.deepEqual(wrapText('ένα δύο τρία', 7, w), ['ένα δύο', 'τρία']);
  assert.deepEqual(wrapText('α\n\nβ', 5, w), ['α', '', 'β']);
  assert.deepEqual(wrapText('αβγδεζη θ', 3, w), ['αβγ', 'δεζ', 'η θ']); // λέξη πιο πλατιά από τη στήλη
  assert.deepEqual(wrapText('😀😀😀', 2, w), ['😀😀', '😀']);          // δεν κόβει χαρακτήρα στη μέση
  assert.deepEqual(fitInside(2000, 1000, 500, 700), { width: 500, height: 250 });
  assert.deepEqual(fitInside(100, 100, 500, 700), { width: 100, height: 100 });
});
