/**
 * Ποιοι είναι οι επίσημοι ιστότοποι μιας μάρκας, χωρίς λίστα μαρκών. Με σειρά εμπιστοσύνης:
 * 1. print: ο ιστότοπος που γράφει το ίδιο το έντυπο (QR ή τυπωμένη διεύθυνση)
 * 2. wikidata: «επίσημος ιστότοπος» (P856) — συχνά ο εταιρικός, όχι των προϊόντων (bosch.com, όχι bosch-home.com)
 * 3. linked: ιστότοποι με το όνομα της μάρκας, στους οποίους παραπέμπουν οι παραπάνω
 * 4. guess: μάρκα + κατάληξη χώρας. Δεν αποδεικνύει ότι ανήκει στη μάρκα: πάντα το λέμε στον χρήστη.
 */
import { describesBrand, sameWord } from '@/domain/brandLookup';
import { attr } from '@/domain/linkPreview';
import { localeScore, type Locale } from '@/domain/manualFinder/locale';
import type { Client } from './client';

export type SiteSource = 'print' | 'wikidata' | 'linked' | 'guess';
export interface Site { url: string; source: SiteSource }

const API = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
/** το όνομα της μάρκας μέσα στον ιστότοπο, στην αρχή ενός κομματιού του: «bosch-home.com», «www.siemens-home.bsh-group.com» */
export const hostHasBrand = (host: string, brand: string) => plain(brand).length >= 2 && host.split('.').some((label) => plain(label).startsWith(plain(brand)));

interface Claims { entities?: Record<string, { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }> }

async function wikidataSites(client: Client, brand: string): Promise<string[]> {
  const found = await client.api(`${API}action=wbsearchentities&type=item&language=en&uselang=en&limit=10&search=${encodeURIComponent(brand)}`) as { search?: { id: string; label?: string; description?: string }[] } | null;
  const first = new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
  const ids = (found?.search ?? []).filter((h) => describesBrand(h.description ?? '') && (sameWord(h.label ?? '', brand) || first.test(h.label ?? ''))).map((h) => h.id);
  if (!ids.length) return [];
  const entities = (await client.api(`${API}action=wbgetentities&props=claims&ids=${ids.join('|')}`) as Claims | null)?.entities ?? {};
  return ids.flatMap((id) => (entities[id]?.claims?.P856 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter((v): v is string => typeof v === 'string'));
}

/** προτίμηση ανάμεσα σε ιστοτόπους της ίδιας μάρκας */
function siteScore(url: string, brand: string, locale: Locale): number {
  const s = url.toLowerCase();
  let n = localeScore(url, locale) + (hostHasBrand(hostOf(url), brand) ? 4 : 0);
  if (/home|applian|haushalt|electronics|consumer|support|service|shop|store/.test(s)) n += 3;
  if (/corp|group|global|career|jobs|press|news|media|invest|foundation|stiftung|blog|community/.test(s)) n -= 3;
  return n;
}

const MAX_SITES = 6;

export async function officialSites(client: Client, p: { brand: string; printed: readonly string[]; locale: Locale }): Promise<Site[]> {
  const out = new Map<string, Site>();
  const add = (url: string, source: SiteSource) => {
    try {
      const u = new URL(url);
      const secure = `https://${u.hostname}${u.pathname}`;
      const key = u.hostname.replace(/^www\./, '');
      if (!out.has(key)) out.set(key, { url: secure, source });
    } catch { /* άκυρη διεύθυνση */ }
  };
  for (const url of p.printed) if (hostHasBrand(hostOf(url), p.brand)) add(url, 'print');
  const wiki = (await wikidataSites(client, p.brand)).sort((a, b) => siteScore(b, p.brand, p.locale) - siteScore(a, p.brand, p.locale));
  for (const url of wiki.slice(0, 3)) add(url, 'wikidata');

  const linked: string[] = [];
  for (const site of [...out.values()].slice(0, 2)) {
    const home = await client.text(`https://${hostOf(site.url)}/`, 3_000_000);
    if (!home) continue;
    if (hostOf(home.url) !== hostOf(site.url)) linked.push(home.url);
    for (const m of home.text.matchAll(/<a\b[^>]*>/gi)) {
      const href = attr(m[0], 'href');
      if (href && /^https?:\/\//.test(href) && hostHasBrand(hostOf(href), p.brand)) linked.push(href);
    }
  }
  for (const url of linked.sort((a, b) => siteScore(b, p.brand, p.locale) - siteScore(a, p.brand, p.locale))) if (out.size < MAX_SITES) add(url, 'linked');

  const name = plain(p.brand);
  const tld = (c: string) => ({ gb: 'co.uk', uk: 'co.uk' })[c.toLowerCase()] ?? c.toLowerCase();
  for (const end of ['com', ...p.locale.countries.slice(0, 3).map(tld)]) if (name.length >= 3) add(`https://www.${name}.${end}/`, 'guess');

  const tier = { print: 0, wikidata: 1, linked: 1, guess: 2 };
  return [...out.values()].sort((a, b) => tier[a.source] - tier[b.source] || siteScore(b.url, p.brand, p.locale) - siteScore(a.url, p.brand, p.locale)).slice(0, MAX_SITES + 2);
}
