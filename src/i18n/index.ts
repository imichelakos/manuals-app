/**
 * Γλώσσα εφαρμογής (κατάλογος: languages.ts).
 * Σύμβαση: το ελληνικό κείμενο μένει στον κώδικα ως κλειδί — `t('Βιβλιοθήκη')`, `t('{n} προϊόντα', { n })`. Κάθε άλλη
 * γλώσσα έχει λεξικό `<code>.ts` με τα ΙΔΙΑ ελληνικά κλειδιά· φορτώνεται μόνο το λεξικό της επιλεγμένης γλώσσας, με
 * `loadLanguage()` πριν από την πρώτη οθόνη. Αν λείπει μετάφραση εμφανίζεται το ελληνικό (ποτέ κενό)· το CI ελέγχει ότι
 * δεν λείπει καμία (`npm run test:i18n`). Η αλλαγή γλώσσας ξαναφορτώνει την εφαρμογή.
 */
import { deviceLanguages } from '@/services/region';
import { LANG_INFO, RELEASED, startLang, type Lang } from './languages';

export { HIDDEN, LANG_INFO, RELEASED, type Lang } from './languages';
type Dict = Record<string, string>;
const KEY = 'manuals-lang-v1';
/** κρυφή γλώσσα ανοιχτή για έλεγχο: χωριστά από την επιλογή του χρήστη, ώστε να κλείνει χωρίς να τη χαλά */
const PREVIEW_KEY = 'manuals-lang-preview-v1';

/** Τα λεξικά ως ξεχωριστά κομμάτια του build: φορτώνεται μόνο εκείνο της επιλεγμένης γλώσσας. */
const LOADERS: Record<Exclude<Lang, 'el'>, () => Promise<{ default: Dict }>> = {
  en: () => import('./en'),
  fr: () => import('./fr'),
  es: () => import('./es'),
  it: () => import('./it'),
  de: () => import('./de'),
};

function detect(): Lang {
  let saved: string | null = null, preview: string | null = null;
  try { saved = localStorage.getItem(KEY); preview = localStorage.getItem(PREVIEW_KEY); } catch { /* χωρίς αποθήκευση */ }
  const device = typeof navigator !== 'undefined' ? [...(navigator.languages ?? []), navigator.language].filter(Boolean) : [];
  return startLang({ preview, saved, device });
}

const lang: Lang = detect();
if (typeof document !== 'undefined') document.documentElement.lang = lang;
export const getLang = (): Lang => lang;
let dict: Dict = {};

/** Φορτώνει το λεξικό της τρέχουσας γλώσσας· μία φορά, πριν από την πρώτη οθόνη. Σε αποτυχία μένουν τα ελληνικά. */
export async function loadLanguage(): Promise<void> {
  if (lang === 'el') return; // η γλώσσα-πηγή δεν έχει λεξικό
  dict = (await LOADERS[lang]().catch(() => ({ default: {} }))).default;
}

export function setLang(l: Lang): void {
  try { localStorage.setItem(KEY, l); localStorage.removeItem(PREVIEW_KEY); } catch { /* χωρίς αποθήκευση */ }
  if (l !== lang) location.reload();
}

/** Η κρυφή γλώσσα που είναι ανοιχτή για έλεγχο, αν υπάρχει. */
export const previewLang = (): Lang | null => (RELEASED.includes(lang) ? null : lang);
/** Ανοίγει μια κρυφή γλώσσα για έλεγχο· null: επιστροφή στη γλώσσα του χρήστη. */
export function setPreviewLang(l: Lang | null): void {
  try { if (l) localStorage.setItem(PREVIEW_KEY, l); else localStorage.removeItem(PREVIEW_KEY); } catch { /* χωρίς αποθήκευση */ }
  if (l !== previewLang()) location.reload();
}

const fill = (s: string, vars?: Record<string, string | number>) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;

/** Μετάφραση: ελληνικό κείμενο → τρέχουσα γλώσσα, με {μεταβλητές}. */
export function t(el: string, vars?: Record<string, string | number>): string {
  return fill(dict[el] ?? el, vars);
}

export const locale = () => LANG_INFO[lang].locale;
/** Αλφαβητική σειρά στη γλώσσα της εφαρμογής (π.χ. στα πολωνικά το «Ł» μετά το «L»). */
export const compareText = new Intl.Collator(LANG_INFO[lang].locale).compare;
const plural = new Intl.PluralRules(LANG_INFO[lang].locale);
/** Ενικός/πληθυντικός με τους κανόνες της γλώσσας (στα γαλλικά και το 0 παίρνει ενικό): tn(n, '{n} προϊόν', '{n} προϊόντα'). */
export const tn = (n: number, one: string, many: string) => t(plural.select(n) === 'one' ? one : many, { n });

/** «ΕΕΕΕ-ΜΜ-ΗΗ» → «14 Μαρ 2025». */
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}
/** Μήνας 'ΕΕΕΕ-ΜΜ' → «Νοέ 2026». */
export const fmtMonth = (month: string): string =>
  new Intl.DateTimeFormat(locale(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
export const fmtMoney = (n: number, currency: string) => new Intl.NumberFormat(locale(), { style: 'currency', currency, trailingZeroDisplay: 'stripIfInteger' } as Intl.NumberFormatOptions).format(n);
/** 4,23 → «4,2 έτη» */
export const yearsText = (n: number): string => new Intl.NumberFormat(locale(), { style: 'unit', unit: 'year', unitDisplay: 'long', maximumFractionDigits: 1 }).format(n);
export const fmtPercent = (v: number) => new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 }).format(v);

/** Οι γλώσσες του χρήστη κατά σειρά προτίμησης: της συσκευής, και στο τέλος της εφαρμογής. */
export function userLanguages(): string[] {
  const nav = typeof navigator !== 'undefined' ? [...(navigator.languages ?? []), navigator.language].filter(Boolean) : [];
  return [...(deviceLanguages() ?? nav), lang];
}
/** Όνομα χώρας στη γλώσσα της εφαρμογής: 'GR' → «Ελλάδα». */
export function regionName(code: string): string {
  try { return new Intl.DisplayNames([locale()], { type: 'region' }).of(code) ?? code; } catch { return code; }
}
/** Όνομα γλώσσας στη γλώσσα της εφαρμογής: 'de' → «Γερμανικά» / «German». */
export function languageName(code: string): string {
  try { return new Intl.DisplayNames([locale()], { type: 'language' }).of(code) ?? code; } catch { return code; }
}
