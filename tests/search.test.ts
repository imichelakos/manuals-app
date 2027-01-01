import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, facets, search, NO_FILTERS, activeFilterCount, type Filters, type SearchLanguage } from '@/domain/search';
import { emptyItem, newId, type Item } from '@/domain/model';

const file = (kind: 'manual' | 'receipt') => ({ id: newId(), kind, name: `${kind}.pdf`, mime: 'application/pdf', size: 10, blobId: newId(), addedAt: 1, origin: 'import' as const });
const mk = (p: Partial<Item>, t: number): Item => ({ ...emptyItem(t), ...p });
const fridge = mk({ name: 'Ψυγειοκαταψύκτης', brand: 'Samsung', model: 'RB34T632ESA', category: 'kitchen', room: 'Κουζίνα', tags: ['εντοιχιζόμενο'], purchase: { date: '2025-01-10', store: 'Κωτσόβολος' }, warranty: { months: 24 }, attachments: [file('manual'), file('receipt')], paper: 'recycled' }, 3000);
const washer = mk({ name: 'Πλυντήριο ρούχων', brand: 'Bosch', model: 'WAU-28 PH9', category: 'laundry', room: 'Μπάνιο', purchase: { date: '2024-12-01' }, warranty: { months: 24 }, notes: 'Φίλτρο αντλίας κάθε 3 μήνες' }, 2000);
const drill = mk({ name: '', brand: 'Makita', model: 'DHP485', category: 'tools', room: 'Αποθήκη', purchase: { date: '2020-05-05' }, warranty: { months: 36 }, attachments: [file('manual')], ocrText: 'Cordless Hammer Driver Drill instruction manual' }, 1000);
const lamp = mk({ name: 'Φωτιστικό γραφείου', category: 'furniture', deleted: true }, 4000);
const greek: SearchLanguage = { compare: new Intl.Collator('el-GR').compare, label: (x) => x };
const idx = buildIndex([fridge, washer, drill, lamp], greek);
const TODAY = '2026-11-22';
const run = (query: string, filters: Filters = NO_FILTERS, sort: 'relevance' | 'recent' | 'name' | 'warranty' = 'relevance') =>
  search(idx, { query, filters, sort, today: TODAY }).map((i) => i.brand || i.name);

test('search: τόνοι, κεφαλαία, αρχή λέξης, λατινικά', () => {
  assert.deepEqual(run('ψυγειο'), ['Samsung']);
  assert.deepEqual(run('ΨΥΓ'), ['Samsung']);
  assert.deepEqual(run('psyg'), ['Samsung']);          // λατινικό πληκτρολόγιο
  assert.deepEqual(run('πλυντηριο bosch'), ['Bosch']); // όλες οι λέξεις (ΚΑΙ)
  assert.deepEqual(run('πλυντηριο samsung'), []);
  assert.deepEqual(run('κωτσοβολος'), ['Samsung']);    // κατάστημα
  assert.deepEqual(run('φιλτρο'), ['Bosch']);          // σημειώσεις
  assert.deepEqual(run('hammer'), ['Makita']);         // κείμενο εξωφύλλου (OCR)
  assert.deepEqual(run('εργαλεια'), ['Makita']);       // ετικέτα κατηγορίας
});

test('search: κωδικοί μοντέλου και λάθη πληκτρολόγησης', () => {
  assert.deepEqual(run('rb34t'), ['Samsung']);
  assert.deepEqual(run('wau28'), ['Bosch']);     // «WAU-28 PH9» χωρίς παύλα
  assert.deepEqual(run('wau 28ph9'), ['Bosch']);
  assert.deepEqual(run('632'), ['Samsung']);     // μέσα στον κωδικό
  assert.deepEqual(run('samsnug'), ['Samsung']); // αντιμετάθεση
  assert.deepEqual(run('makitta'), ['Makita']);
  assert.deepEqual(run('xyz'), []);
});

test('search: τα διαγραμμένα δεν εμφανίζονται, προεπιλογή τα πιο πρόσφατα', () => {
  assert.deepEqual(run(''), ['Samsung', 'Bosch', 'Makita']);
  assert.deepEqual(run('φωτιστικο'), []);
  assert.deepEqual(run('', NO_FILTERS, 'name'), ['Bosch', 'Samsung', 'Makita']); // ελληνική ταξινόμηση: Πλυντήριο, Ψυγειο…, μετά τα λατινικά (Makita DHP485)
});

test('search: φίλτρα και ταξινόμηση εγγύησης', () => {
  // σήμερα 22/11/2026: Bosch λήγει 1/12/2026 (σύντομα), Samsung 10/1/2027 (σύντομα), Makita έληξε 5/5/2023
  assert.deepEqual(run('', { ...NO_FILTERS, warranty: ['expiring'] }, 'warranty'), ['Bosch', 'Samsung']);
  assert.deepEqual(run('', { ...NO_FILTERS, warranty: ['expired'] }), ['Makita']);
  assert.deepEqual(run('', NO_FILTERS, 'warranty'), ['Bosch', 'Samsung', 'Makita']);
  assert.deepEqual(run('', { ...NO_FILTERS, manual: 'no' }), ['Bosch']);
  assert.deepEqual(run('', { ...NO_FILTERS, receipt: 'yes' }), ['Samsung']);
  assert.deepEqual(run('', { ...NO_FILTERS, paper: 'recycled' }), ['Samsung']);
  assert.deepEqual(run('', { ...NO_FILTERS, categories: ['kitchen', 'tools'] }), ['Samsung', 'Makita']); // Ή μέσα στην ομάδα
  assert.deepEqual(run('', { ...NO_FILTERS, categories: ['kitchen', 'tools'], manual: 'yes', rooms: ['Αποθήκη'] }), ['Makita']); // ΚΑΙ μεταξύ ομάδων
  assert.deepEqual(run('', { ...NO_FILTERS, tags: ['εντοιχιζόμενο'] }), ['Samsung']);
  assert.equal(activeFilterCount({ ...NO_FILTERS, categories: ['kitchen', 'tools'], manual: 'yes' }), 3);
});

test('facets: πλήθη ανά επιλογή, αγνοώντας τη δική της ομάδα', () => {
  const f = facets(idx, { query: '', filters: { ...NO_FILTERS, categories: ['kitchen'] }, today: TODAY });
  assert.equal(f.total, 1);
  assert.equal(f.categories.get('laundry'), 1); // η ομάδα «κατηγορία» δείχνει και τις άλλες επιλογές
  assert.deepEqual(f.manual, { yes: 1, no: 0 }); // οι άλλες ομάδες μετρούν μέσα στην Κουζίνα
  assert.equal(f.rooms.get('Κουζίνα'), 1);

  assert.equal(f.rooms.get('Μπάνιο'), undefined);
  const q = facets(idx, { query: 'bosch', filters: NO_FILTERS, today: TODAY });
  assert.equal(q.total, 1);
  assert.equal(q.warranty.get('expiring'), 1);
});

test('search: φίλτρο μάρκας χωρίς διάκριση κεφαλαίων, με την πιο συχνή γραφή', () => {
  const extra = mk({ name: 'Πλυντήριο πιάτων', brand: 'BOSCH ', model: 'SMS4', category: 'kitchen' }, 500);
  const extra2 = mk({ name: 'Φούρνος', brand: 'Bosch', model: 'HBA5', category: 'kitchen' }, 400);
  const i2 = buildIndex([fridge, washer, drill, extra, extra2], greek);
  const f = facets(i2, { query: '', filters: NO_FILTERS, today: TODAY });
  assert.deepEqual(f.brands.get('bosch'), { label: 'Bosch', n: 3 });
  const r = search(i2, { query: '', filters: { ...NO_FILTERS, brands: ['bosch', 'makita'] }, sort: 'name', today: TODAY }).map((i) => i.model);
  assert.deepEqual(r.sort(), ['DHP485', 'HBA5', 'SMS4', 'WAU-28 PH9']);
  assert.equal(activeFilterCount({ ...NO_FILTERS, brands: ['bosch'] }), 1);
});

const names = (list: string[], locale: string, query = '') => search(
  buildIndex(list.map((name, i) => mk({ name }, i)), { compare: new Intl.Collator(locale).compare, label: (x) => x }),
  { query, filters: NO_FILTERS, sort: 'name', today: TODAY },
).map((i) => i.name);

test('ταξινόμηση κατά όνομα: με τη σειρά της γλώσσας του χρήστη', () => {
  assert.deepEqual(names(['Żelazko', 'Łopata', 'Zegar', 'Lustro', 'Lampa'], 'pl-PL'), ['Lampa', 'Lustro', 'Łopata', 'Zegar', 'Żelazko']);
  assert.deepEqual(names(['Drill', 'Ψυγείο', 'Άμαξα', 'Βραστήρας'], 'el-GR'), ['Άμαξα', 'Βραστήρας', 'Ψυγείο', 'Drill']);
  assert.deepEqual(names(['Ψυγείο', 'Drill'], 'en-GB'), ['Drill', 'Ψυγείο']);
});

test('search: γράμματα χωρίς απλή μορφή (ł, ß, ø, œ) βρίσκονται και με απλά λατινικά, και αντίστροφα', () => {
  const list = ['Suszarka do włosów', 'Gießkanne', 'Køleskab', 'Machine à œufs', 'Микроволновка'];
  assert.deepEqual(names(list, 'pl-PL', 'wlosow'), ['Suszarka do włosów']);
  assert.deepEqual(names(list, 'pl-PL', 'WŁOSÓW'), ['Suszarka do włosów']);
  assert.deepEqual(names(list, 'de-DE', 'giesskanne'), ['Gießkanne']);
  assert.deepEqual(names(list, 'de-DE', 'gieß'), ['Gießkanne']);
  assert.deepEqual(names(list, 'en-GB', 'koleskab'), ['Køleskab']);
  assert.deepEqual(names(list, 'fr-FR', 'oeufs'), ['Machine à œufs']);
  assert.deepEqual(names(list, 'ru-RU', 'МИКРО'), ['Микроволновка']);
});

test('search: η κατηγορία βρίσκεται με τη λέξη που βλέπει ο χρήστης', () => {
  const english = buildIndex([fridge, washer], { compare: new Intl.Collator('en-GB').compare, label: (x) => (x === 'Κουζίνα' ? 'Kitchen' : x) });
  assert.deepEqual(search(english, { query: 'kitchen', filters: NO_FILTERS, sort: 'relevance', today: TODAY }).map((i) => i.brand), ['Samsung']);
});

test('ταξινόμηση κατά μάρκα και ημερομηνία αγοράς: όσα δεν έχουν στοιχείο μένουν στο τέλος', () => {
  const list = [mk({ name: 'Α', brand: '' }, 1), mk({ name: 'Β', brand: 'Miele', purchase: { date: '2024-01-01' } }, 2), mk({ name: 'Γ', brand: 'Bosch', purchase: { date: '2026-01-01' } }, 3), mk({ name: 'Δ', brand: 'Bosch' }, 4)];
  const by = (sort: 'brand' | 'bought') => search(buildIndex(list, { compare: new Intl.Collator('el-GR').compare, label: (x) => x }), { query: '', filters: NO_FILTERS, sort, today: TODAY }).map((i) => i.name).join('');
  assert.deepEqual([by('brand'), by('bought').slice(0, 2)], ['ΓΔΒΑ', 'ΓΒ']);
});
