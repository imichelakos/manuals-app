import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchItem, readableName, receiptItems } from '@/domain/receiptItems';
import { receiptFields } from '@/domain/receiptFields';
import { addedTaxRate } from '@/domain/receiptTax';
import { serialCandidates } from '@/domain/serialLabel';

const short = (text: string) => receiptItems(text).map((i) => [i.name, i.kind, i.sku, i.quantity, i.price, i.of]);
const SHELLY = [['SHELLY PLUG M GEN3 WHITE', 'product', 'S3PL-30110EU', 1, 10.4, undefined], ['Protection Plus', 'protection', 'PP-1', 1, 2, 0], ['Shelly H&T Gen3 humidity and temperature sensor', 'product', 'S3SN-0U12A', 1, 25.9, undefined], ['Protection Plus', 'protection', 'PP-2', 1, 3.5, 2]];

test('είδη: κάθε κελί σε δική του γραμμή (ηλεκτρονικό τιμολόγιο)', () => {
  assert.deepEqual(short(`Shelly Shop Ltd
Order #10233 12/12/2026
Product
SKU
Qty
Price
Subtotal
SHELLY PLUG M GEN3 WHITE
SKU: S3PL-30110EU
1
€10.40
€10.40
Protection Plus
SKU: PP-1
1
€2.00
€2.00
Shelly H&T Gen3 humidity and
temperature sensor
SKU: S3SN-0U12A
1
€25.90
€25.90
Protection Plus
SKU: PP-2
1
€3.50
€3.50
Subtotal
€41.80
Shipping
€5.00
Total €46.80`), SHELLY);
});

test('είδη: όλο το είδος σε μία γραμμή, με κωδικό από κάτω', () => {
  assert.deepEqual(short(`Product Qty Price Subtotal
SHELLY PLUG M GEN3 WHITE 1 10,40 € 10,40 €
SKU: S3PL-30110EU
Protection Plus 1 2,00 € 2,00 €
SKU: PP-1
Shelly H&T Gen3 humidity and temperature sensor 1 25,90 € 25,90 €
SKU: S3SN-0U12A
Protection Plus 1 3,50 € 3,50 €
SKU: PP-2
Μερικό σύνολο 41,80 €`), SHELLY);
});

test('είδη: ελληνικό τιμολόγιο με barcode, ποσότητα, μεταφορικά και επέκταση εγγύησης', () => {
  assert.deepEqual(short(`Κωδικός Περιγραφή Ποσότητα Τιμή Αξία
Βραστήρας Philips HD9350 8710103818175 2 24,95 49,90
Επέκταση εγγύησης 2 έτη 1 9,90 9,90
Μεταφορικά 1 3,50 3,50
ΣΥΝΟΛΟ 63,30`), [['Βραστήρας Philips HD9350', 'product', '8710103818175', 2, 24.95, undefined], ['Επέκταση εγγύησης 2 έτη', 'protection', undefined, 1, 9.9, 0], ['Μεταφορικά', 'service', undefined, 1, 3.5, undefined]]);
});

test('είδη: ταμειακή απόδειξη χωρίς τίτλους στηλών, και κείμενο χωρίς ποσά', () => {
  assert.deepEqual(short('ΗΛΕΚΤΡΙΚΑ ΑΕ\nΑΦΜ 094123456\nΠΛΥΝΤΗΡΙΟ ΡΟΥΧΩΝ BOSCH\nWAU28PH9BY 499,00\nΜΕΤΑΦΟΡΑ 25,00\nΣΥΝΟΛΟ 524,00').map((x) => x[4]), [499, 25]);
  assert.deepEqual(receiptItems('Οδηγίες χρήσης\nΣελίδα 4'), []);
  assert.deepEqual(receiptItems(''), []);
});

test('ποιο είδος είναι η καρτέλα: το πιο κοντινό, ή κανένα', () => {
  const items = receiptItems('Product Qty Price\nSHELLY PLUG M GEN3 WHITE 1 10,40\nShelly H&T Gen3 1 25,90\nProtection Plus 1 2,00');
  assert.equal(matchItem(items, { name: '', brand: 'Shelly', model: 'Plug M Gen3' }), 0);
  assert.equal(matchItem(items, { name: '', brand: 'Shelly', model: 'H&T Gen3' }), 1);
  assert.equal(matchItem(items, { name: 'Πλυντήριο', brand: 'Bosch', model: 'WAU28' }), -1);
  assert.equal(matchItem(items, { name: '', brand: '', model: '' }), -1);
  assert.deepEqual(['SHELLY PLUG M GEN3 WHITE', 'Shelly H&T', 'BOSCH WAU28PH9BY'].map(readableName), ['Shelly Plug M Gen3 White', 'Shelly H&T', 'Bosch WAU28PH9BY']);
});

test('σειριακός από ετικέτα: το ρητό S/N πρώτο, ποτέ το μοντέλο ή το SKU', () => {
  const text = 'Shelly Plug M Gen3\nModel: S3PL-30110EU\n220-240V~ 50Hz\nS/N: 8CBFEA9A12F4\nFCC 2ALAY12345';
  assert.deepEqual(serialCandidates(text, ['S3PL-30110EU'], ['S3PL-30110EU']).slice(0, 1), ['8CBFEA9A12F4']);
  assert.ok(!serialCandidates(text, ['S3PL-30110EU'], ['s3pl-30110eu']).includes('S3PL-30110EU'));
  assert.deepEqual(serialCandidates('', ['AB12345678'], []), ['AB12345678']);
});

test('είδη: κωδικός που περιέχει «HT» (γαλλικό «χωρίς φόρο») δεν σταματά τη λίστα', () => {
  assert.deepEqual(receiptItems('Product\nACME ONE\n1\n€10.40\nACME H&T SENSOR\nSKU: AC-HT-9\n1\n€25.90\nMontant HT 30,00').map((i) => [i.name, i.sku]), [['ACME ONE', undefined], ['ACME H&T SENSOR', 'AC-HT-9']]);
});

// μορφή πραγματικού τιμολογίου (Global-e, 12/2026), με άλλα στοιχεία: καθαρές τιμές, φόρος στο τέλος, ίδιο SKU σε κάθε προστασία
const NET = `INVOICE
Company Details
Address: Example-e NL B.V
Some Street 1
Help Centre: https://example.com/#support
VAT Reg. No. EL 000000000
Date/Tax Point: 2026-12-19
Customer Details
Name: John Doe
Country Greece
Product SKU Quantity Price/Unit SubTotal
Acme Plug M Gen3 White 62542761263453 1 € 10.40 € 10.40
ProtectionPlus 55208702607709 1 € 1.04 € 1.04
Acme IR Controller Gen4 66362111656285 4 € 20.08 € 80.32
Acme Power Strip 4 Gen4 Black 58535577190749 2 € 48.31 € 96.62
ProtectionPlus 55208702607709 2 € 4.83 € 9.66
Items Total € 198.04
Delivery € 6.61
Order Total € 204.65
Total subject to 24% VAT € 204.65
Total VAT € 49.12
Total Invoice Amount € 253.77`;
test('τιμολόγιο με καθαρές τιμές: μπαίνει ό,τι πληρώθηκε, με τον φόρο', () => {
  const items = receiptItems(NET);
  assert.deepEqual(items.map((i) => [i.name, i.quantity, i.net, i.price, i.of]), [['Acme Plug M Gen3 White', 1, 10.4, 12.9, undefined], ['ProtectionPlus', 1, 1.04, 1.29, 0], ['Acme IR Controller Gen4', 4, 20.08, 24.9, undefined], ['Acme Power Strip 4 Gen4 Black', 2, 48.31, 59.9, undefined], ['ProtectionPlus', 2, 4.83, 5.99, 3]]);
  const f = receiptFields({ main: NET, digits: NET }, { today: '2027-01-01', name: '', brand: 'Acme', model: 'Plug M Gen3', knownStores: [], currency: 'EUR' });
  assert.deepEqual([f.dates, f.stores, f.prices, f.serials], [['2026-12-19'], ['Example-e NL B.V'], [12.9, 10.4], []]);
});
test('φόρος: τιμές που τον περιέχουν ήδη δεν αλλάζουν, ούτε όταν δεν αποδεικνύεται', () => {
  const gross = 'Product Qty Price\nKettle 1 124,00\nShipping 1 12,40\nTotal 136,40\nVAT 24% 26,40';
  assert.deepEqual(receiptItems(gross).map((i) => [i.price, i.net]), [[124, undefined], [12.4, undefined]]);
  assert.equal(addedTaxRate('Total 136,40\nVAT 24% 26,40', 50), null);
  assert.equal(addedTaxRate('Subtotal 100,00\nVAT 24% 24,00\nTotal 124,00', 100), 0.24);
  assert.equal(addedTaxRate('Total 124,00', 100), null);
});
test('ποσότητα δίπλα σε ποσό: «1 124,00» είναι ένα τεμάχιο· «1 1 299,50» έχει χιλιάδες', () => {
  const of = (row: string) => receiptItems(`Produit Qté Montant\n${row}\nTotal 9 999,00`).map((i) => [i.quantity, i.price]);
  assert.deepEqual([of('Kettle 1 124,00'), of('Lave-linge WAU28PH9BY 1 1 299,50'), of('Four 2 1 299,50 2 599,00'), of('Kettle 2 124,00 248,00')], [[[1, 124]], [[1, 1299.5]], [[2, 1299.5]], [[2, 124]]]);
  assert.deepEqual(receiptItems('ACME TV 1 124,00\nTOTAL 1 124,00').map((i) => i.price), [1124]); // χωρίς στήλη ποσότητας
});
