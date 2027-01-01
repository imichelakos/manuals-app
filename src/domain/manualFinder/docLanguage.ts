/**
 * Σε ποια γλώσσα είναι ένα έγγραφο, χωρίς να ανοιχτεί: κωδικός στο όνομα («EN_User guide.pdf», «x7-manual-de.pdf»), όνομα
 * γλώσσας δίπλα του («Ελληνικά», «English»), αλφάβητο, ή οι λέξεις του τίτλου. Σελίδες με ένα PDF ανά γλώσσα είναι συνηθισμένες,
 * και χωρίς αυτό ο χρήστης έβλεπε όποια έτυχε πρώτη.
 */
import { LANGUAGES, type Locale } from './locale';
import { wordsLanguage } from './manualWords';

/** 'multi': πολλές γλώσσες στο ίδιο αρχείο· null: δεν ξέρουμε */
export type DocLanguage = string | 'multi' | null;

/** κωδικοί χώρας που γράφονται στη θέση της γλώσσας */
const COUNTRY_AS_LANGUAGE: Record<string, string> = { cz: 'cs', gr: 'el', dk: 'da', se: 'sv', si: 'sl', gb: 'en', jp: 'ja', cn: 'zh', kr: 'ko', ua: 'uk', ee: 'et', rs: 'sr', ie: 'ga', mt: 'mt' };
const code = (c: string | undefined): string | null => { const x = c?.toLowerCase() ?? ''; return COUNTRY_AS_LANGUAGE[x] ?? (LANGUAGES.has(x) ? x : null); };

const NAMES: [string, RegExp][] = Object.entries({
  en: 'english', el: 'ελληνικ|greek', de: 'deutsch|german', fr: 'fran[cç]ais|french', it: 'italiano|italian', es: 'espa[nñ]ol|spanish', pt: 'portugu[eê]s|portuguese', nl: 'nederlands|dutch',
  pl: 'polski|polish', cs: '[cč]e[sš]tina|czech', sk: 'sloven[cč]ina|slovak', sv: 'svenska|swedish', da: 'dansk|danish', fi: 'suomi|finnish', no: 'norsk|norwegian', et: 'eesti|estonian', lv: 'latvie[sš]u|latvian',
  lt: 'lietuvi[uų]|lithuanian', hu: 'magyar|hungarian', ro: 'rom[aâ]n[aă]|romanian', hr: 'hrvatski|croatian', sl: 'sloven[sš][cč]ina|slovenian', bg: 'български|bulgarian', tr: 't[uü]rk[cç]e|turkish', ru: 'русский|russian',
  uk: 'українськ|ukrainian', sr: 'srpski|српски|serbian', ja: '日本語|japanese', zh: '中文|chinese', ko: '한국어|korean', ar: 'العربية|arabic', he: 'עברית|hebrew',
}).map(([lang, names]) => [lang, new RegExp(`(?<!\\p{L})(?:${names})`, 'iu')]);
const SCRIPTS: [string, RegExp][] = [['el', /\p{Script=Greek}{3}/u], ['uk', /[іїєґ]/iu], ['ja', /[\p{Script=Hiragana}\p{Script=Katakana}]/u], ['ko', /\p{Script=Hangul}/u], ['he', /\p{Script=Hebrew}/u], ['th', /\p{Script=Thai}/u]];

function inName(name: string): string | null {
  const s = name.trim().replace(/\.pdf$/i, '');
  // στην αρχή: «EN_…», «en-gb_…»· με κενό μόνο κεφαλαία, αλλιώς «no …» ή «it …» θα ήταν λέξεις
  const first = s.match(/^([a-z]{2})(?:-[a-z]{2})?_/i) ?? s.match(/^([A-Z]{2})[\s-](?=\S)/);
  const end = s.match(/[_\-.]([a-z]{2})$/i) ?? s.match(/[\s(]([A-Z]{2})\)?$/) ?? s.match(/\(([a-z]{2})\)$/i);
  return code(first?.[1]) ?? code(end?.[1]);
}

export function docLanguage(title: string, fileName: string): DocLanguage {
  const t = title.normalize('NFC'), f = fileName.normalize('NFC');
  const byName = inName(t) ?? inName(f);
  if (byName) return byName;
  if (/multi[\s_-]*(?:ling|lang)|πολ[υύ]γλωσσ|mehrsprachig/iu.test(`${t} ${f}`)) return 'multi';
  for (const s of [t, f]) {
    const named = NAMES.filter(([, re]) => re.test(s));
    if (named.length > 1) return 'multi';
    if (named[0]) return named[0][0];
  }
  for (const s of [t, f]) { const hit = SCRIPTS.find(([, re]) => re.test(s)) ?? null; if (hit) return hit[0]; const w = wordsLanguage(s); if (w) return w; }
  return null;
}

/** Σειρά για τον χρήστη: οι γλώσσες του, μετά αγγλικά (τελευταία στο Locale), μετά πολύγλωσσα ή άγνωστα, τελευταίες οι άλλες. */
export function languageRank(lang: DocLanguage, { languages }: Locale): number {
  const i = lang === null ? -1 : languages.indexOf(lang);
  return i >= 0 ? i : lang === null || lang === 'multi' ? languages.length : languages.length + 1;
}
/** Γλώσσα που ο χρήστης δεν ζήτησε. */
export const isForeign = (lang: DocLanguage, l: Locale): boolean => languageRank(lang, l) > l.languages.length;
