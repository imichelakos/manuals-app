/**
 * Έτοιμες αναζητήσεις για το ψηφιακό εγχειρίδιο ενός προϊόντος. Η εφαρμογή ΔΕΝ ψάχνει μόνη της στο διαδίκτυο:
 * φτιάχνει την ερώτηση και την ανοίγει στη μηχανή αναζήτησης που διάλεξε ο χρήστης.
 *
 * Σειρά: πρώτα στη γλώσσα του χρήστη, αν δεν είναι τα αγγλικά και ξέρουμε πώς λέγεται «εγχειρίδιο χρήσης» σε αυτήν, μετά
 * στα αγγλικά (εκεί βρίσκεται συνήθως το PDF του κατασκευαστή όταν λείπει από τη γλώσσα του).
 */
export const SEARCH_ENGINES = ['duckduckgo', 'qwant', 'startpage', 'brave', 'mojeek', 'ecosia', 'google'] as const;
export type SearchEngine = (typeof SEARCH_ENGINES)[number];

/** Όνομα για την οθόνη και διεύθυνση αναζήτησης (η ερώτηση μπαίνει στο τέλος, κωδικοποιημένη). */
export const ENGINES: Record<SearchEngine, { name: string; url: string }> = {
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  qwant: { name: 'Qwant', url: 'https://www.qwant.com/?q=' },
  startpage: { name: 'Startpage', url: 'https://www.startpage.com/do/search?q=' },
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=' },
  mojeek: { name: 'Mojeek', url: 'https://www.mojeek.com/search?q=' },
  ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=' },
  google: { name: 'Google', url: 'https://www.google.com/search?q=' },
};
export const isSearchEngine = (v: unknown): v is SearchEngine => (SEARCH_ENGINES as readonly unknown[]).includes(v);

/** «Εγχειρίδιο χρήσης» σε όσες γλώσσες το ξέρουμε (κωδικός ISO 639-1). */
const MANUAL_TERMS: Record<string, string> = {
  el: 'εγχειρίδιο χρήσης οδηγίες',
  de: 'Bedienungsanleitung',
  fr: "mode d'emploi notice",
  it: "manuale d'uso istruzioni",
  es: 'manual de instrucciones',
  pt: 'manual de instruções',
  nl: 'handleiding',
  pl: 'instrukcja obsługi',
  cs: 'návod k obsluze',
  sv: 'bruksanvisning',
  nb: 'bruksanvisning',
  no: 'bruksanvisning',
  da: 'brugsanvisning',
  fi: 'käyttöohje',
  tr: 'kullanım kılavuzu',
  ro: 'manual de utilizare',
  hu: 'használati útmutató',
};

/** Η πρώτη από τις γλώσσες του χρήστη (π.χ. navigator.languages) για την οποία έχουμε όρο· τα αγγλικά δεν μετράνε. */
export function localManualLanguage(languages: readonly string[]): string | null {
  for (const l of languages) {
    const code = l.toLowerCase().split(/[-_]/)[0]!;
    if (code !== 'en' && code in MANUAL_TERMS) return code;
  }
  return null;
}

export interface ManualQuery { id: 'pdf' | 'support' | 'local'; query: string; url: string; lang: string }

export function manualQueries(p: { brand: string; model: string; name: string }, engine: SearchEngine, localLang: string | null): ManualQuery[] {
  const brand = p.brand.trim(), model = p.model.trim();
  // ο κωδικός μοντέλου σε εισαγωγικά: ακριβές ταίριασμα· χωρίς μοντέλο, το όνομα του προϊόντος
  const subject = model ? `${brand} "${model}"`.trim() : [brand, p.name.trim()].filter(Boolean).join(' ');
  if (!subject) return [];
  const mk = (id: ManualQuery['id'], query: string, lang: string): ManualQuery => ({ id, query, lang, url: ENGINES[engine].url + encodeURIComponent(query) });
  const term = localLang ? MANUAL_TERMS[localLang] : undefined;
  return [
    ...(term ? [mk('local', `${subject} ${term}`, localLang!)] : []),
    mk('pdf', `${subject} user manual filetype:pdf`, 'en'),
    mk('support', `${subject} support manual download`, 'en'),
  ];
}

/** «Τιμή» και «μεταχειρισμένο» σε όσες γλώσσες έχει η εφαρμογή· αλλιώς αγγλικά. */
const PRICE_TERMS: Record<string, string> = { el: 'τιμή', fr: 'prix', de: 'Preis', it: 'prezzo', es: 'precio', en: 'price' };
const USED_TERMS: Record<string, string> = { el: 'μεταχειρισμένο', fr: 'occasion', de: 'gebraucht', it: 'usato', es: 'segunda mano', en: 'used' };
type Subject = { brand: string; model: string; name: string };
/** null χωρίς μοντέλο ή όνομα */
function productUrl(p: Subject, engine: SearchEngine, term: string): string | null {
  const model = p.model.trim(), subject = model || p.name.trim();
  if (!subject) return null;
  return ENGINES[engine].url + encodeURIComponent([p.brand.trim(), model ? `"${model}"` : subject, term].filter(Boolean).join(' '));
}
/** Αναζήτηση της σημερινής τιμής του προϊόντος. */
export const priceSearchUrl = (p: Subject, engine: SearchEngine, lang: string): string | null => productUrl(p, engine, PRICE_TERMS[lang] ?? PRICE_TERMS.en!);
/** Πόσο πωλείται μεταχειρισμένο. */
export const usedPriceUrl = (p: Subject, engine: SearchEngine, lang: string): string | null => productUrl(p, engine, USED_TERMS[lang] ?? USED_TERMS.en!);
const TERMS_TERMS: Record<string, string> = { el: 'όροι κάλυψη', fr: 'conditions de garantie', de: 'Garantiebedingungen', it: 'condizioni di garanzia', es: 'condiciones de garantía', en: 'warranty terms' };
/** Οι όροι μιας προστασίας που αγοράστηκε («ProtectionPlus» → «Protection Plus»), στη μάρκα ή, χωρίς μάρκα, στο κατάστημα. */
export function termsSearchUrl(p: { brand: string; store: string; name: string }, engine: SearchEngine, lang: string): string | null {
  const name = p.name.trim().replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2'), who = p.brand.trim() || p.store.trim();
  if (!name) return null;
  const subject = who && !name.toLowerCase().startsWith(who.toLowerCase()) ? `${who} ${name}` : name;
  return ENGINES[engine].url + encodeURIComponent(`${subject} ${TERMS_TERMS[lang] ?? TERMS_TERMS.en!}`);
}
