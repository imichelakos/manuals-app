/** Χώρα και γλώσσα μέσα σε διεύθυνση («/de-de/», «/uk/en/», «/gr-el/»), για να προτιμώνται οι σελίδες του χρήστη. */
export interface Locale { countries: readonly string[]; languages: readonly string[] }

/** Γλώσσες που γράφονται στις διευθύνσεις, για να ξεχωρίσει το «γλώσσα-χώρα» (el-gr) από το «χώρα-γλώσσα» (gr-el). */
export const LANGUAGES: ReadonlySet<string> = new Set('ar bg cs da de el en es et fi fr ga he hr hu id it ja ko lt lv mt nl no pl pt ro ru sk sl sr sv th tr uk vi zh'.split(' '));
const country = (c: string) => (c === 'uk' ? 'gb' : c);
const GENERIC_TLD = new Set(['eu', 'io', 'co', 'me', 'tv', 'ai', 'id']);

const EUROPE = new Set('ad al at ba be bg by ch cy cz de dk ee es fi fr gb gr hr hu ie is it li lt lu lv mc md me mk mt nl no pl pt ro rs se si sk sm tr ua va xk'.split(' '));

/** Χώρες όπου οι εταιρικοί ιστότοποι γράφονται με δεύτερο επίπεδο (bosch.co.jp, samsung.com.br), όχι σκέτο «.xx». */
const SECOND_LEVEL: Record<string, string> = Object.fromEntries([
  ...'gb jp kr nz za in id il th ke'.split(' ').map((c) => [c, 'co']),
  ...'au br mx ar tr cn tw hk sg my ph co pe ua sa eg vn ng pk'.split(' ').map((c) => [c, 'com']),
]);
/** κατάληξη ιστότοπου για μια χώρα: gr → «gr», gb → «co.uk», jp → «co.jp», us → «com» */
export function domainEnding(land: string): string {
  const c = country(land.toLowerCase());
  if (c === 'us') return 'com';
  const tld = c === 'gb' ? 'uk' : c;
  return SECOND_LEVEL[c] ? `${SECOND_LEVEL[c]}.${tld}` : tld;
}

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
  const labels = u.hostname.split('.');
  const tld = labels.pop()!;
  // «.id», «.co» χρησιμοποιούνται και ως γενικές καταλήξεις· «.co.id», «.com.co» είναι πάντα χώρα
  if (!out.countries.length && tld.length === 2 && (!GENERIC_TLD.has(tld) || /^(co|com)$/.test(labels.pop() ?? ''))) out.countries.push(country(tld));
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
 * μεγάλες αγορές όπου συχνά υπάρχει σελίδα που λείπει από μια μικρότερη χώρα: στην Ευρώπη co.uk και de (ίδια μοντέλα),
 * αλλού ΗΠΑ και co.uk.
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
  const nearby = !countries.length || EUROPE.has(countries[0]!) ? ['gb', 'de'] : ['us', 'gb'];
  return { countries: [...new Set([...countries.slice(0, 2), ...nearby])], languages: [...new Set([...languages, 'en'])] };
}
