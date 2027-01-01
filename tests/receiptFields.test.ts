/** Προτάσεις πεδίων από παραστατικό (domain/receiptFields): κείμενα όπως τα δίνει το OCR, με τα λάθη του. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receiptFields } from '@/domain/receiptFields';
import { amountsOf, linesOf } from '@/domain/receiptText';

const ctx = { today: '2026-12-25', name: 'Πλυντήριο ρούχων', brand: 'Bosch', model: 'WAU28PH9BY', knownStores: [] as string[], currency: 'EUR' };
const both = (main: string) => ({ main, digits: main });

// πραγματική έξοδος του «ell+eng» και του «eng» σε συνθετική θερμική απόδειξη (25/12/2026)
const THERMAL = {
  main: 'ΗΛΕΚΤΡΙΚΑ ΠΑΠΑΔΟΠΟΥΛΟΣ Α.Ε.\nΛΕΩΦΟΡΟΣ ΚΗΦΙΣΙΑΣ 118 ΜΑΡΟΥΣΙ\nΑΦΜ 094123456 ΔΟΥ ΑΜΑΡΟΥΣΙΟΥ\nΑΠΟΔΕΙΞΗ ΛΙΑΝΙΚΗΣ ΠΩΛΗΣΗΣ\nΗΜΕΡΟΜΗΝΙΑ 14/03/2025 ΩΡΑ 18:42\nΠΛΥΝΤΗΡΙΟ ΡΟΥΧΩΝ BOSCH\nWAU28PHIBY 499,00\n\nΜΕΤΑΦΟΡΑ ΚΑΙ ΕΓΚΑΤΑΣΤΑΣΗ 25,00\nΣΥΝΟΛΟ ΕΥΡΩ 524,00\n\nΚΑΡΤΑ 524,00\nΕΓΓΥΗΣΗ ΔΥΟ ΕΤΗ',
  digits: 'HAEKTPIKA MAMAAOMNOYAOZ A.E.\nHMEPOMHNIA 14/63/2025 OPA 18:42\nNAYNTHPIO POYXQN BOSCH\nWAU28PHIBY 499,600\nZYNOAO EYPQ 524,00\nKAPTA 524,00',
};

test('απόδειξη: ημερομηνία, κατάστημα, τιμή προϊόντος πριν από το σύνολο', () => {
  const r = receiptFields(THERMAL, ctx);
  assert.deepEqual(r.dates, ['2025-03-14']);
  assert.equal(r.stores[0], 'ΗΛΕΚΤΡΙΚΑ ΠΑΠΑΔΟΠΟΥΛΟΣ Α.Ε.');
  assert.equal(r.stores.length, 1);                          // ούτε διεύθυνση, ούτε γραμμές κάτω από τα ποσά
  assert.deepEqual(r.prices, [499, 524]);                    // όχι η μεταφορά (25,00)
  assert.ok(r.lines.includes('WAU28PHIBY 499,00') && r.lines.includes('ΕΓΓΥΗΣΗ ΔΥΟ ΕΤΗ'));
});

test('τιμολόγιο: σύνολο χωρίς ΦΠΑ/καθαρή αξία, χιλιάδες, σειριακός αριθμός', () => {
  const r = receiptFields(both('Τιμολόγιο Πώλησης\nΚατάστημα Ηλεκτρονικών Αθήνα\nΗμερομηνία έκδοσης 02/11/2026\nΨυγείο Samsung\nΣειριακός αριθμός: 0B2X4PAT500123\nΚαθαρή αξία 1.047,58 €\nΦΠΑ 24% 251,42 €\nΣυνολικό ποσό 1.299,00 €'),
    { ...ctx, name: '', brand: '', model: '' });
  assert.deepEqual(r.prices, [1299]);
  assert.deepEqual(r.serials, ['0B2X4PAT500123']);
  assert.equal(r.stores[0], 'Κατάστημα Ηλεκτρονικών Αθήνα');
  assert.deepEqual(r.dates, ['2026-11-02']);
});

test('ποσά: δεκαδικά με κενό, χιλιάδες· όχι ημερομηνίες, ποσοστά, κωδικοί', () => {
  assert.deepEqual(amountsOf('ΣΥΝΟΛΟ 499, 00'), [499]);
  assert.deepEqual(amountsOf('1 299.00 EUR'), [1299]);
  assert.deepEqual(amountsOf('14.03.2025 13,00% 5201502750039'), []);
});

test('σύνολο με λάθη OCR («2YNOAD», «ZYNOΛO»)· το ΜΕΡΙΚΟ ΣΥΝΟΛΟ δεν μετρά', () => {
  assert.deepEqual(receiptFields(both('ΜΕΡΙΚΟ ΣΥΝΟΛΟ 60,00\n2YNOAD 74,30 EYPQ'), ctx).prices, [74.3]);
  assert.deepEqual(receiptFields(both('ZYNOΛO 74,30'), ctx).prices, [74.3]);
});

test('τα δύο περάσματα διαφωνούν στο σύνολο → φαίνονται και τα δύο', () => {
  assert.deepEqual(receiptFields({ main: 'ΣΥΝΟΛΟ 74,30', digits: 'ZYNOAO 14,30' }, ctx).prices, [74.3, 14.3]);
});

test('κατάστημα που έχει ήδη γράψει ο χρήστης προηγείται, με τη δική του γραφή και παρά το λάθος OCR', () => {
  const r = receiptFields(both('ΕΛΛΗΝΙΚΑ ΚΑΤΑΣΤΗΜΑΤΑ\nΚΩΤΣΟΒΟΛΟΖ\nΑΦΜ 094123456'), { ...ctx, knownStores: ['Κωτσόβολος', 'Πλαίσιο'] });
  assert.equal(r.stores[0], 'Κωτσόβολος');
  assert.ok(!r.stores.includes('Πλαίσιο'));
  // πραγματική απόδειξη (03/10/2026): το όνομα χαλασμένο ΚΑΙ σπασμένο
  assert.equal(receiptFields(both('ΕΛΛΗΝΙΚΕΣ ΨΠΕΡΑΓΟΡΕΣ\nΤΚΛΑΒΕΝΊ ΤΗΣ'), { ...ctx, knownStores: ['Σκλαβενίτης'] }).stores[0], 'Σκλαβενίτης');
});

test('περιγραφή προϊόντος σε μία γραμμή και τιμή στην επόμενη· χωρίς κείμενο → καμία πρόταση', () => {
  assert.deepEqual(receiptFields(both('ΠΛΥΝΤΗΡΙΟ BOSCH ΣΕΙΡΑ 6\n4242005 1 ΤΕΜ 499,00\nΣΥΝΟΛΟ 524,00'), ctx).prices, [499, 524]);
  assert.deepEqual(receiptFields(both(''), ctx), { dates: [], stores: [], prices: [], currencies: [], serials: [], items: [], lines: [] });
});

test('γραμμές: θόρυβος στις άκρες φεύγει, τα «σκουπίδια» δεν εμφανίζονται', () => {
  assert.deepEqual(linesOf('~ ΣΕΡΒΙΣ ΔΩΡΕΑΝ |\n\'" .\nΞ po\nS/N 4411'), ['ΣΕΡΒΙΣ ΔΩΡΕΑΝ', 'S/N 4411']);
});

// πραγματική έξοδος του «ell+eng» σε συνθετική γαλλική απόδειξη (25/12/2026): τόνοι που λείπουν, όπως στη συσκευή
const FRENCH = 'Maison Electro Dubois SARL\n12 rue de la République, 69002 Lyon\nSIRET 123 456 789 00012\nFACTURE N° F-2026-0412\nDate : 05/11/2026 14:32\nDésignation Qté Montant\nLave-linge Nordane WAU28PH9BY 1 1 299,50 €\nDont éco-participation 10,00 €\nTotal HT 1 082,92 €\nTVA 20 % 216,58 €\nTOTAL TTC 1 299,50 €\nN° de série : NRD4482913X';

test('γαλλική απόδειξη: επωνυμία χωρίς τη διεύθυνση, ποσό με ΦΠΑ και όχι «HT», σειριακός αριθμός', () => {
  const r = receiptFields(both(FRENCH), { ...ctx, name: '', brand: '', model: '' });
  assert.deepEqual(r, { ...r, dates: ['2026-11-05'], stores: ['Maison Electro Dubois SARL'], prices: [1299.5], serials: ['NRD4482913X'] });
  assert.deepEqual(receiptFields(both('Sous-total 60,00\nMontant HT 50,00\nTotal TTC 74,30'), ctx).prices, [74.3]);
  assert.deepEqual(receiptFields(both('Numéro de série NRD4482913X'), ctx).serials, ['NRD4482913X']);
  assert.deepEqual(receiptFields(both('Série 6 avec 1400 tours'), ctx).serials, []);
  assert.deepEqual(receiptFields(both('Boutique Lumière\n8 avenue Foch, 75016 Paris\n14/03/2025'), ctx).stores[0], 'Boutique Lumière'); // χωρίς νομική μορφή
});
