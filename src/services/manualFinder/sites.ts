/**
 * Ποιοι είναι οι επίσημοι ιστότοποι μιας μάρκας, χωρίς λίστα μαρκών:
 * - print: ο ιστότοπος που γράφει το ίδιο το έντυπο (QR)
 * - wikidata: «επίσημος ιστότοπος» (P856) — συχνά ο εταιρικός (bosch.com), όχι των προϊόντων (bosch-home.com)
 * - linked: ιστότοποι με το όνομα της μάρκας, στους οποίους παραπέμπουν οι παραπάνω ή ο κατασκευαστής των συσκευών της
 * - guess: μάρκα + κατάληξη χώρας. Δεν αποδεικνύει ότι ανήκει στη μάρκα: ο χρήστης βλέπει πάντα τον ιστότοπο.
 */
import { describesBrand } from '@/domain/brandLookup';
import { attr, decodeEntities } from '@/domain/linkPreview';
import { domainEnding, localeScore, type Locale } from '@/domain/manualFinder/locale';
import type { Client } from './client';

export type SiteSource = 'print' | 'wikidata' | 'linked' | 'guess';
export interface Site { url: string; source: SiteSource }

const API = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
/** «www.bosch-home.co.uk» → «bosch-home.co.uk» */
export function mainDomain(host: string): string {
  const p = host.split('.');
  return p.slice(/^(co|com|net|org|gov)$/.test(p[p.length - 2] ?? '') && p[p.length - 1]!.length === 2 ? -3 : -2).join('.');
}
/** το όνομα της μάρκας μέσα στον ιστότοπο, στην αρχή ενός κομματιού του: «bosch-home.com», «www.siemens-home.bsh-group.com» */
export const hostHasBrand = (host: string, brand: string) => plain(brand).length >= 2 && host.split('.').some((label) => plain(label).startsWith(plain(brand)));

interface Claims { entities?: Record<string, { descriptions?: { en?: { value?: string } }; claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }> }

async function wikidataSites(client: Client, brand: string): Promise<string[]> {
  const found = await client.api(`${API}action=wbsearchentities&type=item&language=en&uselang=en&limit=10&search=${encodeURIComponent(brand)}`) as { search?: { id: string; label?: string; description?: string }[] } | null;
  // «Robert Bosch GmbH», «Whirlpool Corporation»: η μάρκα ως ολόκληρη λέξη οπουδήποτε στο όνομα
  const word = new RegExp(`(?<!\\p{L})${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'iu');
  const ids = (found?.search ?? []).filter((h) => describesBrand(h.description ?? '') && word.test(h.label ?? '')).map((h) => h.id);
  return officialSites(client, ids);
}

/** «Επίσημος ιστότοπος» (P856) για καταχωρίσεις του Wikidata. described: κρατά όσες η περιγραφή τους το δικαιολογεί. */
async function officialSites(client: Client, ids: string[], described?: (description: string) => boolean): Promise<string[]> {
  if (!ids.length) return [];
  const entities = (await client.api(`${API}action=wbgetentities&props=claims${described ? '|descriptions&languages=en' : ''}&ids=${ids.join('|')}`) as Claims | null)?.entities ?? {};
  return ids.filter((id) => !described || described(entities[id]?.descriptions?.en?.value ?? '')).flatMap((id) => (entities[id]?.claims?.P856 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter((v): v is string => typeof v === 'string'));
}

/** Οι ιστότοποι που μένουν να ψαχτούν, καλύτεροι πρώτα. Ένας υποψήφιος ανά ιστότοπο (host). */
export class SiteQueue {
  private readonly all = new Map<string, Site & { score: number; done: boolean }>();
  private readonly explored = new Set<string>();
  constructor(private readonly brand: string, private readonly locale: Locale) {}

  /** true: νέος ιστότοπος που αξίζει να ψαχτεί */
  add(raw: string, source: SiteSource): boolean {
    let u: URL;
    try { u = new URL(raw); } catch { return false; }
    const key = u.hostname.toLowerCase().replace(/^www\./, '');
    const score = this.score(u, source);
    const old = this.all.get(key);
    if (old && (old.done || old.score >= score)) return false;   // ίδιος ιστότοπος: μένει η διεύθυνση που ταιριάζει στον χρήστη (/de, όχι /ae)
    this.all.set(key, { url: `https://${u.hostname}${u.pathname}`, source, score, done: false });
    return score >= 0;
  }
  /** false: η αρχική αυτού του ιστότοπου έχει ήδη διαβαστεί */
  explore(host: string): boolean {
    if (this.explored.has(host)) return false;
    this.explored.add(host);
    return true;
  }
  next(): Site | null {
    const s = [...this.all.values()].filter((x) => !x.done && x.score > -3).sort((a, b) => b.score - a.score)[0];
    if (s) s.done = true;
    return s ?? null;
  }
  private score(u: URL, source: SiteSource): number {
    if (source === 'print') return 100;
    const host = u.hostname.toLowerCase();
    const main = mainDomain(host);
    // «siemens-home.bsh-group.com»: η μάρκα σε υποτομέα άλλης εταιρείας — μετρά μόνο το δικό της κομμάτι
    const hosted = !hostHasBrand(main, this.brand) && hostHasBrand(host, this.brand);
    const own = hosted ? host.slice(0, -main.length - 1) : host;
    const s = `${own}${u.pathname}`.toLowerCase();
    const land = localeScore(u.href, this.locale);
    let n = land;
    if (plain(main.split('.')[0]!) === plain(this.brand)) n += 3;          // το ίδιο το όνομα: samsung.com, όχι samsungshi.com
    else if (hostHasBrand(host, this.brand)) n += 1;
    const sub = hosted ? !hostHasBrand(own.replace(/^www\./, '').split('.')[0]!, this.brand) : host.replace(/^www\./, '') !== main;
    if (source === 'linked' && land >= 0 && !sub) n += 2;                                       // απόδειξη: τον γράφει ο ιστότοπος της μάρκας ή του κατασκευαστή
    // υποτομέας: apps., ir., news.· για τη φιλοξενούμενη μάρκα, ό,τι προηγείται του ονόματός της (press.siemens-home.…)
    if (sub) n -= 3;
    if (/(?<![a-z])(?:api|assets?|cdn|static|media|images?|login|accounts?|auth|search|caas|purchasing)(?![a-z])/.test(own)) n -= 4;
    if (/home|applian|haushalt|electronics|consumer|support|service|manual|shop|store/.test(s)) n += 2;
    if (/corp|group|career|jobs|(?<![a-z])press|news|media|invest|foundation|stiftung|blog|communit|challenge|financ|(?<![a-z])(?:ir|csr)(?![a-z])/.test(own)) n -= 4;
    return n;
  }
}

export async function startingSites(client: Client, p: { brand: string; printed: readonly string[]; locale: Locale }): Promise<SiteQueue> {
  const queue = new SiteQueue(p.brand, p.locale);
  for (const url of p.printed) if (hostHasBrand(hostOf(url), p.brand)) queue.add(url, 'print');
  for (const url of await wikidataSites(client, p.brand)) queue.add(url, 'wikidata');
  // «TP-Link» → tp-link.com και tplink.com
  const base = p.brand.normalize('NFKD').replace(/[\p{M}'’]/gu, '').toLowerCase().trim();
  const names = [...new Set([base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), plain(p.brand)])].filter((n) => n.length >= 2);
  const ends = [...new Set(['com', ...p.locale.countries.slice(0, 3).map(domainEnding)])];
  for (const n of names) for (const end of ends) queue.add(`https://www.${n}.${end}/`, 'guess');
  return queue;
}

/** σελίδες ενός εταιρικού ιστότοπου που συνήθως παραπέμπουν στους ιστοτόπους των προϊόντων, καλύτερες πρώτα */
const TOWARDS_PRODUCTS = [/at-?home|house-?hold|appliance|hausger|elektromenager|electrodom|zuhause/i, /brand|marke|marque|marca/i, /consumer|products?(?:-and|\/|$)|produkt|produit|prodott|product[eo]s|προ[ιϊ][οό]ντ/i];
const MAX_DEEPER = 2;

/** Οι διευθύνσεις της σελίδας όπου κι αν είναι γραμμένες: σύνδεσμοι, κουμπιά (data-url), ενσωματωμένο JSON. */
const urlsIn = (html: string) => [...html.replace(/\\u002[fF]/g, '/').replace(/\\\//g, '/').matchAll(/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s"'<>\\()&]*)?/gi)].map((m) => m[0]);

/**
 * Από έναν ιστότοπο της μάρκας ή του κατασκευαστή, οι ιστότοποι των προϊόντων της: bosch.com → «At home» → bosch-home.gr,
 * bsh-group.com → «Appliance brands» → siemens-home.bsh-group.com. Διαβάζει την αρχική και έως δύο σελίδες της.
 */
export async function linkedSites(client: Client, site: Site, brand: string, queue: SiteQueue): Promise<void> {
  const home = await client.text(`https://${hostOf(site.url)}/`, 3_000_000);
  if (!home) return;
  const here = hostOf(home.url);
  if (!queue.explore(here)) return;   // siemens.gr, siemens.de → siemens.com: ίδια σελίδα
  const ownBrand = hostHasBrand(mainDomain(here), brand);
  const collect = (page: { url: string; text: string }) => {
    let found = false;
    for (const url of [page.url, ...urlsIn(page.text)]) {
      const host = hostOf(url);
      // στον δικό της ιστότοπο οι υποτομείς είναι εταιρικοί (jobs.bosch.com)· στου κατασκευαστή, η ίδια η μάρκα
      if (!host || host === here || !hostHasBrand(host, brand) || (ownBrand && mainDomain(host) === mainDomain(here))) continue;
      // ο ίδιος ιστότοπος σε άλλη χώρα (bosch.gr → bosch.com) δεν είναι ο ιστότοπος των προϊόντων: συνεχίζεται η αναζήτηση
      const same = plain(mainDomain(host).split('.')[0]!) === plain(mainDomain(here).split('.')[0]!);
      found = (queue.add(url, 'linked') && !same) || found;
    }
    return found;
  };
  if (collect(home)) return;
  const deeper = new Map<string, number>();
  for (const m of home.text.matchAll(/<a\b[^>]*>/gi)) {
    let u: URL;
    try { u = new URL(decodeEntities(attr(m[0], 'href') ?? ''), home.url); } catch { continue; }
    const rank = TOWARDS_PRODUCTS.findIndex((re) => re.test(u.pathname));
    if (u.protocol !== 'https:' || hostOf(u.href) !== here || rank < 0) continue;
    u.hash = '';
    // πιο σύντομη διεύθυνση = πιο γενική σελίδα
    deeper.set(u.href, rank * 100 + u.pathname.length / 10);
  }
  for (const [url] of [...deeper].sort((a, b) => a[1] - b[1]).slice(0, MAX_DEEPER)) {
    const page = await client.text(url, 3_000_000);
    if (page && collect(page)) return;
  }
}

/**
 * Ποιος κατασκευάζει οικιακές συσκευές με αυτή τη μάρκα, όταν δεν είναι η ίδια η εταιρεία (Siemens → BSH Hausgeräte).
 * Ο ιστότοπός του χρησιμεύει μόνο για να βρεθούν οι σύνδεσμοι προς τη μάρκα.
 */
export async function applianceMakers(client: Client, brand: string): Promise<Site[]> {
  const q = encodeURIComponent(`haswbstatement:P856 "${brand.replace(/"/g, '')}" home appliances`);
  const found = await client.api(`${API}action=query&list=search&srlimit=3&srprop=&srsearch=${q}`) as { query?: { search?: { title: string }[] } } | null;
  const ids = (found?.query?.search ?? []).map((h) => h.title).filter((t) => /^Q\d+$/.test(t));
  return (await officialSites(client, ids, describesBrand)).slice(0, 2).map((url) => ({ url, source: 'wikidata' as const }));
}
