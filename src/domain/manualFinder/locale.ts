/** Χώρα και γλώσσα μέσα σε διεύθυνση («/de-de/», «/uk/en/», «el_GR»), για να προτιμώνται οι σελίδες του χρήστη. */
export interface Locale { countries: readonly string[]; languages: readonly string[] }

/** κωδικοί χωρών/γλωσσών που γράφονται αλλιώς στις διευθύνσεις */
const ALIAS: Record<string, string> = { uk: 'gb' };
const norm = (c: string) => ALIAS[c] ?? c;

/** Τα κομμάτια «xx» ή «xx-yy» στα πρώτα επίπεδα της διαδρομής και στο όνομα αρχείου· η κατάληξη .xx του ιστότοπου. */
function codes(url: string): string[] {
  let u: URL;
  try { u = new URL(url); } catch { return []; }
  const out: string[] = [];
  const tld = u.hostname.split('.').pop()!;
  if (tld.length === 2 && !['eu', 'io', 'co'].includes(tld)) out.push(tld);
  for (const seg of u.pathname.toLowerCase().split('/').slice(0, 5)) {
    const m = seg.match(/^([a-z]{2})(?:[-_]([a-z]{2}))?$/) ?? seg.match(/(?:^|[-_.])([a-z]{2})[-_]([a-z]{2})(?:[-_.]|$)/);
    if (m) out.push(m[1]!, ...(m[2] ? [m[2]] : []));
  }
  return out.map(norm);
}

/** 0: ουδέτερη διεύθυνση· θετικό: χώρα ή γλώσσα του χρήστη (όσο πιο πάνω στη σειρά, τόσο περισσότερο)· αρνητικό: άλλη. */
export function localeScore(url: string, p: Locale): number {
  const found = codes(url);
  if (!found.length) return 0;
  const rank = (list: readonly string[]) => Math.max(0, ...found.map((c) => { const i = list.findIndex((x) => norm(x.toLowerCase()) === c); return i < 0 ? 0 : list.length - i; }));
  const best = rank(p.countries) + rank(p.languages);
  return best || -2;
}
