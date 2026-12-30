import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCsv, isSpreadsheetFile, parseCsv } from '@/domain/csvParse';
import { toCsv } from '@/domain/csv';
import { emptyItem, itemSchema, type Item } from '@/domain/model';
import { dateOrder, headerRow, planImport, readDate, suggestTargets, tableOf, type ImportOptions } from '@/domain/productImport';

const run = (csv: string, library: Item[] = [], o: Partial<ImportOptions> = {}) => {
  const rows = parseCsv(csv), table = tableOf(rows, headerRow(rows)), targets = suggestTargets(table);
  return { targets, plan: planImport(table, library, { targets, order: 'mdy', currency: 'EUR', now: 5, quantityLabel: 'Ποσότητα', ...o }) };
};

test('csv: διαχωριστικά, εισαγωγικά, αλλαγή γραμμής μέσα σε κελί, άνισες γραμμές', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, ""y""","1\n2"\r\n\r\nz\r\n'), [['a', 'b'], ['x, "y"', '1\n2'], ['z', '']]);
  assert.deepEqual(parseCsv('όνομα;τιμή\nα;1,5\nβ;2,5'), [['όνομα', 'τιμή'], ['α', '1,5'], ['β', '2,5']]);
  assert.deepEqual(parseCsv('sep=;\na;b,c\n'), [['a', 'b,c']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv(toCsv([['=ΣΥΝ', 'κ;λ'], ['α', 3.5]], true)), [['=ΣΥΝ', 'κ;λ'], ['α', '3,5']]); // η δική μας εξαγωγή
});

test('csv: κωδικοποιήσεις και αρχεία Excel', () => {
  assert.equal(decodeCsv(new Uint8Array([0xd8, 0xf5, 0xe3, 0xe5, 0xdf, 0xef]), 'windows-1253').length, 6);
  assert.equal(decodeCsv(new Uint8Array([0xd8, 0xf5, 0xe3, 0xe5, 0xdf, 0xef]), 'windows-1253'), 'Ψυγείο');
  assert.equal(decodeCsv(new TextEncoder().encode('Ψυγείο'), 'windows-1252'), 'Ψυγείο');
  assert.equal(decodeCsv(new Uint8Array([0xff, 0xfe, 0x41, 0]), 'windows-1252').replace(/^\uFEFF/, ''), 'A');
  assert.deepEqual([isSpreadsheetFile(new Uint8Array([0x50, 0x4b, 3, 4])), isSpreadsheetFile(new Uint8Array([0x4e, 0x61]))], [true, false]);
});

test('εισαγωγή: στήλες του Under My Roof', () => {
  const { targets, plan } = run('Name,Serial Number,Make,Model,Price,Value,Quantity,Purchase Date,Purchased From,Condition,Location,Category,Collection,Heir,Tags,Description\n'
    + 'Refrigerator,SN1,Samsung,RB34,"$1,299.00",1500,1,03/14/2025,Best Buy,Good,Kitchen,Appliances,,,"big, cold",Silver\n');
  assert.deepEqual(targets, ['name', 'serial', 'brand', 'model', 'price', 'value', 'quantity', 'date', 'store', 'note', 'room', 'category', 'skip', 'skip', 'tags', 'notes']);
  const i = plan.items[0]!;
  assert.ok(itemSchema.safeParse(i).success);
  assert.deepEqual([i.purchase, i.insurance, i.category, i.room, i.tags], [{ date: '2025-03-14', store: 'Best Buy', price: 1299, currency: 'USD' }, { value: 1500, currency: 'EUR' }, 'kitchen', 'Kitchen', ['big', 'cold', 'Appliances']]);
  assert.equal(i.notes, 'Silver\nCondition: Good');
  assert.deepEqual(i.warranty, {}); // δεν υποθέτουμε εγγύηση
});

test('εισαγωγή: Homebox (HB.*), μηδενικά και κενές ημερομηνίες δεν γίνονται στοιχεία', () => {
  const { plan } = run('HB.location,HB.label,HB.quantity,HB.name,HB.description,HB.serial_number,HB.model_number,HB.manufacturer,HB.notes,HB.purchase_from,HB.purchase_price,HB.purchase_time,HB.warranty_expires\n'
    + 'Home / Office,desk;wood,2,Desk lamp,Lamp,,,Ikea,,,0,0001-01-01,2027-05-01\n');
  const i = plan.items[0]!;
  assert.deepEqual([i.room, i.tags, i.purchase.price, i.purchase.date, i.warranty], ['Home / Office', ['desk', 'wood'], undefined, undefined, { until: '2027-05-01' }]);
  assert.equal(i.notes, 'Lamp\nΠοσότητα: 2');
});

test('εισαγωγή: φάκελοι, σύνδεσμοι φωτογραφιών, κενές γραμμές και τίτλος φύλλου δεν γίνονται προϊόντα', () => {
  const { targets, plan } = run('Το σπίτι μου,,,\nEntry Name,Type,Folder Name,Photo\nGarage,Folder,,\nDrill,Item,Garage,https://x.test/1.jpg\n,Item,Garage,https://x.test/2.jpg\n');
  assert.deepEqual([targets[0], targets[3]], ['name', 'skip']);
  assert.deepEqual([plan.items.map((i) => [i.name, i.room, i.category]), plan.ignored], [[['Drill', 'Garage', 'tools']], 2]);
});

test('εισαγωγή: ό,τι υπάρχει ήδη ξεχωρίζει· δύο ίδια μέσα στο αρχείο είναι δύο', () => {
  const library = [{ ...emptyItem(1), name: 'Πλυντήριο', brand: 'Bosch', model: 'WAU28', serial: 'FD 9912' }, { ...emptyItem(1), name: 'Καρέκλα', brand: 'Ikea' }];
  const { plan } = run('Προϊόν;Μάρκα;Μοντέλο;Σειριακός αριθμός\nWasher;Bosch;X;fd9912\nκαρεκλα;IKEA;;\nΣκαμπό;Ikea;;\nΣκαμπό;Ikea;;\n', library);
  assert.deepEqual([plan.existing.map((i) => i.name), plan.items.map((i) => i.name)], [['Washer', 'καρεκλα'], ['Σκαμπό', 'Σκαμπό']]);
});

test('ημερομηνίες: η σειρά κρίνεται από όλη τη στήλη· αλλιώς ρωτάμε', () => {
  assert.deepEqual([dateOrder(['03/04/2025', '25/04/2025']), dateOrder(['03/04/2025', '04/25/2025']), dateOrder(['03/04/2025']), dateOrder(['2025-04-03', ''])], ['dmy', 'mdy', null, undefined]);
  assert.deepEqual(['14/03/25', '2025-3-14T10:00:00Z', '14 Mar 2025', 'March 14, 2025', '31/02/2025', '0001-01-01', 'χθες'].map((s) => readDate(s, 'dmy')),
    ['2025-03-14', '2025-03-14', '2025-03-14', '2025-03-14', undefined, undefined, undefined]);
  assert.equal(readDate('03/04/2025', 'mdy'), '2025-03-04');
});
