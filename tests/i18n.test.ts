import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HIDDEN, LANGS, LANG_INFO, RELEASED, pickLang, startLang } from '@/i18n/languages';
import { sourceUrl } from '@/domain/recyclingTips';

test('pickLang: πρώτη διαθέσιμη γλώσσα της συσκευής, αλλιώς αγγλικά· οι κρυφές δεν επιλέγονται μόνες τους', () => {
  assert.equal(pickLang(['en-US', 'el-GR']), 'en');
  assert.equal(pickLang(['ja-JP', 'el-GR']), 'el');
  for (const l of HIDDEN) assert.equal(pickLang([l]), 'en', l);
  assert.equal(pickLang(['el']), 'el');
  assert.equal(pickLang(['ja-JP']), 'en');
  assert.equal(pickLang([]), 'en');
});

test('startLang: γλώσσα υπό έλεγχο, μετά η επιλογή του χρήστη, μετά της συσκευής', () => {
  assert.equal(startLang({ preview: 'fr', saved: 'el', device: ['en-GB'] }), 'fr');
  assert.equal(startLang({ preview: null, saved: 'el', device: ['en-GB'] }), 'el');
  assert.equal(startLang({ preview: 'xx', saved: null, device: ['el-GR'] }), 'el');
  // παλιά επιλογή γλώσσας που τώρα είναι κρυφή
  for (const l of HIDDEN) assert.equal(startLang({ preview: null, saved: l, device: ['el-GR'] }), 'el', l);
});

test('iOS: το Info.plist και το Xcode δηλώνουν ακριβώς τις διαθέσιμες γλώσσες', () => {
  const plist = readFileSync('ios/App/App/Info.plist', 'utf8');
  const declared = [...plist.match(/CFBundleLocalizations<\/key>\s*<array>([\s\S]*?)<\/array>/)![1]!.matchAll(/<string>(.+?)<\/string>/g)].map((m) => m[1]);
  assert.deepEqual(declared.sort(), [...RELEASED].sort());
  const project = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
  const strings = [...project.matchAll(/path = (\w+)\.lproj\/\w+\.strings/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(strings)].sort(), [...RELEASED].sort());
});

test('κάθε γλώσσα έχει όνομα και locale που δέχεται το Intl', () => {
  for (const l of LANGS) {
    assert.ok(LANG_INFO[l].name);
    assert.equal(Intl.DateTimeFormat.supportedLocalesOf([LANG_INFO[l].locale]).length, 1, l);
  }
});

test('ενικός/πληθυντικός: στα γαλλικά το 0 παίρνει ενικό, στις άλλες πληθυντικό', () => {
  const one = (l: (typeof LANGS)[number], n: number) => new Intl.PluralRules(LANG_INFO[l].locale).select(n) === 'one';
  assert.equal(one('fr', 0), true);
  assert.equal(one('fr', 1), true);
  assert.equal(one('fr', 2), false);
  for (const l of ['el', 'en', 'es', 'it', 'de'] as const) { assert.equal(one(l, 0), false, l); assert.equal(one(l, 1), true, l); }
});

test('EUR-Lex: η Οδηγία ΑΗΗΕ στη γλώσσα της εφαρμογής', () => {
  assert.equal(sourceUrl('annex7', 'fr'), 'https://eur-lex.europa.eu/legal-content/FR/TXT/HTML/?uri=CELEX:32012L0019');
  assert.equal(sourceUrl('annex7', 'el'), 'https://eur-lex.europa.eu/legal-content/EL/TXT/HTML/?uri=CELEX:32012L0019');
});
