import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { emptyItem, type Item } from '@/domain/model';
import { priceSearchUrl } from '@/domain/manualSearch';
import { regionOf } from '@/domain/region';
import { estimateReplacement, priceKind, type PriceIndex } from '@/domain/replacement';

const index = JSON.parse(fs.readFileSync('src/data/priceIndex.json', 'utf-8')) as PriceIndex;
const item = (p: Partial<Item>): Item => ({ ...emptyItem(1), category: 'laundry', name: 'Πλυντήριο ρούχων', purchase: { date: '2020-06-01', price: 500, currency: 'EUR' }, ...p });

test('αξία αντικατάστασης: τιμή αγοράς × μεταβολή του δείκτη', () => {
  const mine: PriceIndex = { latest: '2026-11', first: 2020, countries: { GR: { currency: 'EUR', series: { large: { now: 120, years: [100, null] } } } } };
  assert.deepEqual(estimateReplacement(item({}), mine, 'GR'), { amount: 600, currency: 'EUR', kind: 'large', country: 'GR', year: 2020, latest: '2026-11' });
  assert.equal(estimateReplacement(item({ purchase: { date: '2020-01-01', price: 1234.5 } }), mine, 'GR')!.amount, 1480); // χωρίς νόμισμα: ευρώ
  assert.equal(estimateReplacement(item({ purchase: { date: '2020-01-01', price: 38 } }), mine, 'GR')!.amount, 46);
});

test('αξία αντικατάστασης: όπου δεν υπάρχει βάση, δεν μαντεύουμε', () => {
  const none = (p: Partial<Item>, country: string | undefined = 'GR') => assert.equal(estimateReplacement(item(p), index, country), null);
  none({ purchase: { price: 500 } });
  none({ purchase: { date: '2020-06-01' } });
  none({ purchase: { date: '2020-06-01', price: 500, currency: 'USD' } });
  none({ purchase: { date: '1999-06-01', price: 500 } });
  none({ purchase: { date: `${index.latest.slice(0, 4)}-01-05`, price: 500 } }); // φετινή αγορά
  none({}, 'US'); assert.equal(estimateReplacement(item({}), index, undefined), null);
  none({ category: 'vehicle', name: 'Ποδήλατο' });
  none({ category: 'care', name: 'Ξυριστική μηχανή' });
});

test('είδος δείκτη: μεγάλη ή μικρή συσκευή από το όνομα, ή από ό,τι διάλεξε ο χρήστης', () => {
  assert.deepEqual([item({}), item({ name: 'Σίδερο' }), item({ name: 'Σίδερο', group: 'large' }), item({ category: 'kitchen', name: 'Ψυγείο' }), item({ category: 'smart', name: 'Καμπάνα' }), item({ category: 'other', name: 'Βάζο' })].map(priceKind),
    ['large', 'small', 'large', 'large', 'computing', null]);
});

test('δείκτες: πλήρεις σειρές, λογικές τιμές, ίδια βάση', () => {
  const years = Number(index.latest.slice(0, 4)) - index.first;
  assert.ok(Object.keys(index.countries).length >= 30);
  for (const [code, c] of Object.entries(index.countries)) {
    assert.match(code, /^[A-Z]{2}$/); assert.match(c.currency, /^[A-Z]{3}$/);
    assert.equal(Object.keys(c.series).length, 6, code);
    for (const s of Object.values(c.series)) {
      assert.equal(s.years.length, years, code);
      assert.ok(s.now > 50 && s.now < 250 && s.years.every((v) => v === null || (v > 0 && v < 10_000)), code);
    }
  }
});

test('χώρα από τις γλώσσες της συσκευής· αναζήτηση τιμής', () => {
  assert.deepEqual([regionOf(['en', 'el-GR']), regionOf(['zh-Hans-CN']), regionOf(['el'])], ['GR', 'CN', undefined]);
  assert.equal(decodeURIComponent(priceSearchUrl({ brand: 'Bosch', model: 'WAU28', name: 'Πλυντήριο' }, 'duckduckgo', 'el')!), 'https://duckduckgo.com/?q=Bosch "WAU28" τιμή');
  assert.equal(priceSearchUrl({ brand: 'Bosch', model: '', name: '' }, 'duckduckgo', 'el'), null);
});
