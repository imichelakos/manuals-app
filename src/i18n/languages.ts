/**
 * Κατάλογος γλωσσών της εφαρμογής — η μόνη θέση που τις απαριθμεί. Τα ελληνικά (el) είναι η γλώσσα-πηγή (τα κείμενα του
 * κώδικα)· κάθε άλλη έχει ένα λεξικό `<code>.ts` στον ίδιο φάκελο, που φορτώνεται μόνο όταν είναι επιλεγμένη.
 */
export const LANGS = ['el', 'en', 'fr', 'es', 'it', 'de'] as const;
export type Lang = (typeof LANGS)[number];
/**
 * Οι γλώσσες που βλέπουν οι χρήστες. Οι υπόλοιπες του καταλόγου είναι κρυφές ως τον έλεγχο από ομιλητή (απόφαση
 * 25/12/2026) και ανοίγουν μόνο από το «Για δοκιμές». Ίδιες με το CFBundleLocalizations του Info.plist (tests/i18n.test.ts).
 */
export const RELEASED: readonly Lang[] = ['el', 'en'];
export const HIDDEN: readonly Lang[] = LANGS.filter((l) => !RELEASED.includes(l));
/** Όταν η γλώσσα της συσκευής δεν υποστηρίζεται. */
export const FALLBACK_LANG: Lang = 'en';

/** Όνομα στη δική της γλώσσα (για την επιλογή γλώσσας) και locale για ημερομηνίες, αριθμούς, ενικό/πληθυντικό. */
export const LANG_INFO: Record<Lang, { name: string; locale: string }> = {
  el: { name: 'Ελληνικά', locale: 'el-GR' },
  en: { name: 'English', locale: 'en-GB' },
  fr: { name: 'Français', locale: 'fr-FR' },
  es: { name: 'Español', locale: 'es-ES' },
  it: { name: 'Italiano', locale: 'it-IT' },
  de: { name: 'Deutsch', locale: 'de-DE' },
};

const isLang = (v: unknown): v is Lang => (LANGS as readonly unknown[]).includes(v);
const isReleased = (v: unknown): v is Lang => isLang(v) && RELEASED.includes(v);

/** Πρώτη διαθέσιμη στους χρήστες από τις γλώσσες της συσκευής ('en-US' → 'en'), αλλιώς τα αγγλικά. */
export function pickLang(preferred: readonly string[]): Lang {
  for (const p of preferred) {
    const code = p.toLowerCase().split('-')[0];
    if (isReleased(code)) return code;
  }
  return FALLBACK_LANG;
}

/**
 * Γλώσσα εκκίνησης: η κρυφή που άνοιξε κάποιος για έλεγχο, αλλιώς η αποθηκευμένη επιλογή, αλλιώς της συσκευής.
 * Αποθηκευμένη επιλογή που σήμερα είναι κρυφή αγνοείται.
 */
export function startLang(p: { preview: unknown; saved: unknown; device: readonly string[] }): Lang {
  if (isLang(p.preview)) return p.preview;
  return isReleased(p.saved) ? p.saved : pickLang(p.device);
}
