/** Χώρα και γλώσσα μέσα σε διεύθυνση («/de-de/», «/uk/en/», «/gr-el/»), για να προτιμώνται οι σελίδες του χρήστη. */
export interface Locale { countries: readonly string[]; languages: readonly string[] }

/** Γλώσσες που γράφονται στις διευθύνσεις, για να ξεχωρίσει το «γλώσσα-χώρα» (el-gr) από το «χώρα-γλώσσα» (gr-el). */
const LANGUAGES = new Set('ar bg cs da de el en es et fi fr he hr hu id it ja ko lt lv nl no pl pt ro ru sk sl sr sv th tr uk vi zh'.split(' '));
const country = (c: string) => (c === 'uk' ? 'gb' : c);
const GENERIC_TLD = new Set(['eu', 'io', 'co', 'me', 'tv', 'ai', 'id']);

interface Found { countries: string[]; languages: string[] }
function read(url: string): Found {
  const out: Found = { countries: [], languages: [] };
  let u: URL;
  try { u = new URL(url); } catch { return out; }
  const pair = (a: string, b: string) => {
    // «gr-el», «ua-uk»: πρώτα η χώρα· αλλιώς πρώτα η γλώσσα («de-at», «uk-ua», «en-uk»)
    const [lang, land] = LANGUAGES.has(b) && !LANGUAGES.has(a) ? [b, a] : [a, b];
    out.languages.push(lang); out.countries.push(country(land));
  };
  for (const seg of u.pathname.toLowerCase().split('/').slice(0, 6)) {
    const whole = seg.match(/^([a-z]{2})(?:[-_]([a-z]{2}))?$/);
    const inside = seg.match(/(?:^|[-_.])([a-z]{2})[-_]([a-z]{2})(?=[-_.]|$)/);
    if (whole?.[2]) pair(whole[1]!, whole[2]);
    else if (whole) { out.countries.push(country(whole[1]!)); if (LANGUAGES.has(whole[1]!) && whole[1] !== 'uk') out.languages.push(whole[1]!); }
    else if (inside && LANGUAGES.has(inside[1]!) !== LANGUAGES.has(inside[2]!) ) pair(inside[1]!, inside[2]!);
    else if (inside && inside[1] === inside[2]) pair(inside[1]!, inside[2]!);
  }
  const tld = u.hostname.split('.').pop()!;
  if (!out.countries.length && tld.length === 2 && !GENERIC_TLD.has(tld)) out.countries.push(country(tld));
  return out;
}

/**
 * 0: ουδέτερη διεύθυνση· θετικό: χώρα του χρήστη (όσο πιο πάνω στη σειρά, τόσο περισσότερο), συν γλώσσα· αρνητικό: άλλη
 * χώρα (λιγότερο αν τουλάχιστον η γλώσσα είναι του χρήστη).
 */
export function localeScore(url: string, p: Locale): number {
  const f = read(url);
  if (!f.countries.length && !f.languages.length) return 0;
  const rank = (list: readonly string[], found: string[]) => Math.max(0, ...found.map((c) => { const i = list.findIndex((x) => country(x.toLowerCase()) === c); return i < 0 ? 0 : list.length - i; }));
  const lang = Math.max(0, ...f.languages.map((l) => { const i = p.languages.indexOf(l); return i < 0 ? 0 : p.languages.length - i; }));
  const land = rank(p.countries, f.countries);
  return land ? land + lang : lang ? -1 : -2;
}

/**
 * Οι γλώσσες της συσκευής → χώρες και γλώσσες με σειρά προτίμησης. «el» χωρίς χώρα → GR. Μετά τις χώρες του χρήστη, δύο
 * μεγάλοι ευρωπαϊκοί ιστότοποι (co.uk, de), όπου συχνά υπάρχει σελίδα που λείπει από μια μικρότερη χώρα.
 */
export function localeOf(tags: readonly string[]): Locale {
  const countries: string[] = [], languages: string[] = [];
  for (const tag of tags) {
    try {
      const l = new Intl.Locale(tag).maximize();
      languages.push(l.language);
      if (l.region) countries.push(l.region.toLowerCase());
    } catch { /* άκυρη ετικέτα γλώσσας */ }
  }
  return { countries: [...new Set([...countries.slice(0, 2), 'gb', 'de'])], languages: [...new Set([...languages, 'en'])] };
}
