/**
 * Αυτόματη εύρεση του ψηφιακού εγχειριδίου στον ιστότοπο του κατασκευαστή, χωρίς server και χωρίς μηχανή αναζήτησης:
 * επίσημος ιστότοπος → robots.txt → sitemaps → σελίδα με τον κωδικό μοντέλου → (σελίδα υποστήριξης) → PDF.
 * Δεν κατεβάζει το εγχειρίδιο: επιστρέφει προτάσεις, αφού ελέγξει ότι η διεύθυνση δίνει πράγματι PDF.
 */
import { modelMatcher, modelVariants, type ModelMatch } from '@/domain/manualFinder/modelMatch';
import { parseSitemap, sitemapScore } from '@/domain/manualFinder/sitemap';
import { localeScore, type Locale } from '@/domain/manualFinder/locale';
import { readPage, type ManualCandidate } from '@/domain/manualFinder/pageManuals';
import { Client, type Fetcher, type Limits } from './client';
import { officialSites, type Site } from './sites';

/** πού σταμάτησε η αναζήτηση, για τη μέτρηση και για το μήνυμα στον χρήστη */
export type FinderStop = 'no-site' | 'no-page' | 'no-manual' | 'not-pdf' | 'limit';
export type FinderResult =
  | { ok: true; manuals: ManualCandidate[]; page: string; site: Site; requests: number; log: string[] }
  | { ok: false; stop: FinderStop; page?: string; requests: number; log: string[] };

export interface FinderInput { brand: string; model: string; /** διευθύνσεις από το ίδιο το έντυπο (QR) */ printed?: readonly string[]; locale: Locale }

const DEFAULT_LIMITS: Limits = { requests: 45, ms: 60_000 };
const MAX_SITEMAPS_PER_SITE = 10;
const SITEMAP_BYTES = 30_000_000;
const MAX_PAGES = 4;
const MAX_SUPPORT = 2;
const MAX_RESULTS = 3;

export async function findManual(input: FinderInput, fetcher: Fetcher, o: { limits?: Limits; signal?: AbortSignal } = {}): Promise<FinderResult> {
  const client = new Client(fetcher, o.limits ?? DEFAULT_LIMITS, o.signal);
  const done = () => ({ requests: client.requests, log: client.log });
  const matchers = modelVariants(input.model).map(modelMatcher);
  const match = (s: string): ModelMatch => {
    for (const m of matchers) { const r = m(s); if (r !== 'none') return r; }
    return 'none';
  };
  const sites = matchers.length ? await officialSites(client, { brand: input.brand, printed: input.printed ?? [], locale: input.locale }) : [];
  let stop: FinderStop = 'no-site';
  let seenPage: string | undefined;
  const reach = (s: FinderStop) => { const order: FinderStop[] = ['no-site', 'no-page', 'no-manual', 'not-pdf']; if (order.indexOf(s) > order.indexOf(stop)) stop = s; };

  for (const site of sites) {
    if (client.spent) break;
    const pages = await productPages(client, site, match, input.locale, () => reach('no-page'));
    for (const page of pages) {
      if (client.spent) break;
      const r = await manualsOf(client, page, match, input.locale);
      if (r.opened) { reach('no-manual'); seenPage ??= page; }
      if (!r.manuals.length) continue;
      const checked: ManualCandidate[] = [];
      for (const c of r.manuals.slice(0, MAX_RESULTS + 1)) {
        const real = await pdfUrl(client, c.url);
        if (real) checked.push(c);
        if (checked.length >= MAX_RESULTS) break;
      }
      if (checked.length) return { ok: true, manuals: checked, page, site, ...done() };
      reach('not-pdf');
    }
  }
  return { ok: false, stop: client.spent ? 'limit' : stop, page: seenPage, ...done() };
}

/** Οι σελίδες του ιστότοπου με τον κωδικό μοντέλου στη διεύθυνσή τους, καλύτερες πρώτα. */
async function productPages(client: Client, site: Site, match: (s: string) => ModelMatch, locale: Locale, onSite: () => void): Promise<string[]> {
  const { origin } = new URL(site.url);
  // ο σύνδεσμος του εντύπου μπορεί να είναι ήδη η σελίδα του προϊόντος
  const pages = new Map<string, number>();
  const add = (url: string) => {
    const m = match(url);
    if (m === 'none' || !url.startsWith('https://')) return;
    const about = /support|manual|(?<![a-z])cs[-/]/i.test(url) ? 1 : 0;
    const extra = /accessor|zubeh|spare|review|\/parts?\//i.test(url) ? -4 : 0;
    pages.set(url, (m === 'exact' ? 4 : 2) + about + extra + localeScore(url, locale));
  };
  add(site.url);
  const robots = await client.robotsOf(origin);
  const queue = new Map<string, number>();
  const push = (url: string) => { try { const u = new URL(url, origin).href.replace(/^http:/, 'https:'); if (!queue.has(u)) queue.set(u, sitemapScore(u, locale)); } catch { /* άκυρη */ } };
  (robots.sitemaps.length ? robots.sitemaps : [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`]).forEach(push);
  const read = new Set<string>();
  while (read.size < MAX_SITEMAPS_PER_SITE && !client.spent) {
    const next = [...queue].filter(([u]) => !read.has(u)).sort((a, b) => b[1] - a[1])[0];
    if (!next) break;
    // έχουμε ήδη σελίδα και μένουν μόνο νέα, εικόνες ή άλλες χώρες
    if (next[1] < 0 && [...pages.values()].some((n) => n >= 4)) break;
    read.add(next[0]);
    const xml = await client.text(next[0], SITEMAP_BYTES);
    if (!xml) continue;
    const map = parseSitemap(xml.text);
    if (map.index.length || map.urls.length) onSite();
    map.index.forEach(push);
    map.urls.forEach(add);
    // αρκετές καλές σελίδες: δεν χρειάζονται άλλα sitemaps
    if ([...pages.values()].filter((n) => n >= 4).length >= 2) break;
  }
  return [...pages].sort((a, b) => b[1] - a[1]).slice(0, MAX_PAGES).map(([u]) => u);
}

/** Τα εγχειρίδια της σελίδας· αν δεν έχει, των σελίδων υποστήριξης στις οποίες παραπέμπει. */
async function manualsOf(client: Client, url: string, match: (s: string) => ModelMatch, locale: Locale): Promise<{ opened: boolean; manuals: ManualCandidate[] }> {
  const page = await client.text(url);
  if (!page) return { opened: false, manuals: [] };
  const read = readPage(page.text, page.url, match, locale);
  if (read.manuals.length) return { opened: true, manuals: read.manuals };
  for (const s of read.support.slice(0, MAX_SUPPORT)) {
    const next = await client.text(s);
    // η σελίδα υποστήριξης πρέπει να αφορά αυτό το μοντέλο, όχι να είναι γενική
    if (!next || (match(next.url) === 'none' && match(next.text.slice(0, 200_000)) === 'none')) continue;
    const deeper = readPage(next.text, next.url, match, locale);
    if (deeper.manuals.length) return { opened: true, manuals: deeper.manuals };
  }
  return { opened: true, manuals: [] };
}

/** Η διεύθυνση δίνει πράγματι PDF; (μόνο η αρχή του αρχείου) */
async function pdfUrl(client: Client, url: string): Promise<boolean> {
  const r = await client.get(url, 1024);
  return !!r && new TextDecoder('latin1').decode(r.body.subarray(0, 1024)).includes('%PDF-');
}
