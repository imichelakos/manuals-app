/**
 * Ποιοι είναι οι επίσημοι ιστότοποι μιας μάρκας, χωρίς λίστα μαρκών:
 * - print: ο ιστότοπος που γράφει το ίδιο το έντυπο (QR)
 * - wikidata: «επίσημος ιστότοπος» (P856) — συχνά ο εταιρικός (bosch.com), όχι των προϊόντων (bosch-home.com)
 * - linked: ιστότοποι με το όνομα της μάρκας, στους οποίους παραπέμπει η αρχική σελίδα των παραπάνω
 * - guess: μάρκα + κατάληξη χώρας. Δεν αποδεικνύει ότι ανήκει στη μάρκα: ο χρήστης βλέπει πάντα τον ιστότοπο.
 */
import { describesBrand } from '@/domain/brandLookup';
import { attr } from '@/domain/linkPreview';
import { localeScore, type Locale } from '@/domain/manualFinder/locale';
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

interface Claims { entities?: Record<string, { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }> }

async function wikidataSites(client: Client, brand: string): Promise<string[]> {
  const found = await client.api(`${API}action=wbsearchentities&type=item&language=en&uselang=en&limit=10&search=${encodeURIComponent(brand)}`) as { search?: { id: string; label?: string; description?: string }[] } | null;
  // «Robert Bosch GmbH», «Whirlpool Corporation»: η μάρκα ως ολόκληρη λέξη οπουδήποτε στο όνομα
  const word = new RegExp(`(?<!\\p{L})${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'iu');
  const ids = (found?.search ?? []).filter((h) => describesBrand(h.description ?? '') && word.test(h.label ?? '')).map((h) => h.id);
  if (!ids.length) return [];
  const entities = (await client.api(`${API}action=wbgetentities&props=claims&ids=${ids.join('|')}`) as Claims | null)?.entities ?? {};
  return ids.flatMap((id) => (entities[id]?.claims?.P856 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter((v): v is string => typeof v === 'string'));
}

/** Οι ιστότοποι που μένουν να ψαχτούν, καλύτεροι πρώτα. Ένας υποψήφιος ανά ιστότοπο (host). */
export class SiteQueue {
  private readonly all = new Map<string, Site & { score: number; done: boolean }>();
  constructor(private readonly brand: string, private readonly locale: Locale) {}

  add(raw: string, source: SiteSource): void {
    let u: URL;
    try { u = new URL(raw); } catch { return; }
    const key = u.hostname.toLowerCase().replace(/^www\./, '');
    if (this.all.has(key)) return;
    this.all.set(key, { url: `https://${u.hostname}${u.pathname}`, source, score: this.score(u, source), done: false });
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
    const s = `${host}${u.pathname}`.toLowerCase();
    let n = localeScore(u.href, this.locale);
    if (plain(main.split('.')[0]!) === plain(this.brand)) n += 3;          // το ίδιο το όνομα: samsung.com, όχι samsungshi.com
    else if (hostHasBrand(host, this.brand)) n += 1;
    if (host.replace(/^www\./, '') !== main) n -= 3;                        // υποτομέας: apps., ir., news.
    if (/home|applian|haushalt|electronics|consumer|support|service|manual|shop|store/.test(s)) n += 2;
    if (/corp|group|career|jobs|(?<![a-z])press|news|media|invest|foundation|stiftung|blog|communit|challenge|financ|(?<![a-z])(?:ir|csr)(?![a-z])/.test(host)) n -= 4;
    return n;
  }
}

export async function startingSites(client: Client, p: { brand: string; printed: readonly string[]; locale: Locale }): Promise<SiteQueue> {
  const queue = new SiteQueue(p.brand, p.locale);
  for (const url of p.printed) if (hostHasBrand(hostOf(url), p.brand)) queue.add(url, 'print');
  for (const url of await wikidataSites(client, p.brand)) queue.add(url, 'wikidata');
  // «TP-Link» → tp-link.com και tplink.com
  const base = p.brand.normalize('NFKD').replace(/[\p{M}'’]/gu, '').toLowerCase().trim();
  const names = [...new Set([base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), plain(p.brand)])].filter((n) => n.length >= 3);
  const ends = ['com', ...p.locale.countries.slice(0, 3).map((c) => ({ gb: 'co.uk', uk: 'co.uk' })[c.toLowerCase()] ?? c.toLowerCase())];
  for (const n of names) for (const end of ends) queue.add(`https://www.${n}.${end}/`, 'guess');
  return queue;
}

/** Από την αρχική σελίδα ενός ιστότοπου της μάρκας, οι άλλοι ιστότοποί της (bosch.gr → bosch-home.gr). */
export async function linkedSites(client: Client, site: Site, brand: string, queue: SiteQueue): Promise<void> {
  const home = await client.text(`https://${hostOf(site.url)}/`, 3_000_000);
  if (!home) return;
  const here = mainDomain(hostOf(site.url));
  const hrefs = [home.url, ...[...home.text.matchAll(/<a\b[^>]*>/gi)].map((m) => attr(m[0], 'href') ?? '')];
  for (const href of hrefs) {
    const host = /^https?:\/\//.test(href) ? hostOf(href) : '';
    if (host && mainDomain(host) !== here && hostHasBrand(host, brand)) queue.add(href, 'linked');
  }
}
