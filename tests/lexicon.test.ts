/** Λέξεις ανά γλώσσα (domain/lexicon): πληρότητα και ότι μια γλώσσα δεν χαλά την άλλη. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORY_IDS } from '@/domain/categories';
import { findCategory } from '@/domain/identify';
import { suggestGroup } from '@/domain/groups';
import { recyclingTips } from '@/domain/recyclingTips';
import { LEXICONS } from '@/domain/lexicon';
import type { Lexicon } from '@/domain/lexicon/types';
import { RELEASED } from '@/i18n/languages';

const lexicons: Record<string, Lexicon | undefined> = LEXICONS;

test('κάθε γλώσσα που βλέπουν οι χρήστες (και τα γαλλικά) έχει πλήρεις λέξεις', () => {
  for (const code of [...RELEASED, 'fr']) {
    const l = lexicons[code];
    assert.ok(l, code);
    for (const id of CATEGORY_IDS) if (id !== 'other') assert.ok(l.categories?.[id]?.length, `${code} ${id}`);
    for (const g of ['large', 'electronics', 'unpowered'] as const) assert.ok(l.groups?.[g]?.length, `${code} ${g}`);
    for (const k of ['document', 'total', 'tax', 'company', 'serial'] as const) assert.ok(l.receipt[k]?.length, `${code} ${k}`);
    assert.ok(l.cooling?.length && l.lamps?.length, code);
  }
});

test('γαλλικά ονόματα: κατηγορία, ομάδα, συμβουλές', () => {
  const cases = { 'Réfrigérateur combiné': 'kitchen', 'Lave-linge': 'laundry', 'Sèche-cheveux': 'care', 'Aspirateur balai': 'laundry', 'Four à micro-ondes': 'kitchen', 'Téléviseur OLED': 'av', 'Climatiseur mobile': 'climate', 'Perceuse sans fil': 'tools', 'Poussette': 'kids', 'Vélo électrique': 'vehicle', 'Étagère murale': 'furniture' };
  for (const [name, category] of Object.entries(cases)) assert.equal(findCategory(name).category, category, name);
  assert.equal(suggestGroup({ name: 'Sèche-linge', category: 'laundry' }), 'large');
  assert.equal(suggestGroup({ name: 'Bouilloire', category: 'kitchen' }), 'small');
  assert.equal(suggestGroup({ name: 'Canapé', category: 'other' }), 'unpowered');
  assert.ok(recyclingTips({ name: 'Congélateur', group: 'large' }).some((t) => t.id === 'cooling'));
  assert.ok(recyclingTips({ name: 'Ampoule', group: 'small' }).some((t) => t.id === 'lamps'));
});

test('λέξεις με άλλη σημασία σε άλλη γλώσσα δεν ξεγελούν την πρόταση κατηγορίας', () => {
  for (const text of ['Read all four pages. The LED is lit.', 'Better Business Bureau', 'Moto G85 5G', 'Telephone support: 210 1234567']) assert.equal(findCategory(text).category, 'other', text);
});
