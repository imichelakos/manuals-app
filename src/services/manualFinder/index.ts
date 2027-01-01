/**
 * Αυτόματη εύρεση του ψηφιακού εγχειριδίου στον ιστότοπο του κατασκευαστή, χωρίς server και χωρίς μηχανή αναζήτησης:
 * επίσημος ιστότοπος → robots.txt → sitemaps → σελίδα με τον κωδικό μοντέλου → (σελίδα υποστήριξης) → PDF.
 * Δεν κατεβάζει το εγχειρίδιο: επιστρέφει προτάσεις, αφού ελέγξει ότι η διεύθυνση δίνει πράγματι PDF.
 */
import { modelMatcher, modelVariants, type ModelMatch } from '@/domain/manualFinder/modelMatch';
import { parseSitemap, sitemapScore } from '@/domain/manualFinder/sitemap';
import { localeScore, type Locale } from '@/domain/manualFinder/locale';
import { siblingUrl, type Sibling } from '@/domain/manualFinder/siblingUrl';
import { readPage, type ManualCandidate } from '@/domain/manualFinder/pageManuals';
import { isForeign } from '@/domain/manualFinder/docLanguage';
import { Client, type Fetcher, type Limits } from './client';
import { applianceMakers, linkedSites, startingSites, type Site } from './sites';

/** πού σταμάτησε η αναζήτηση, για τη μέτρηση και για το μήνυμα στον χρήστη */
export type FinderStop = 'no-site' | 'no-page' | 'no-manual' | 'not-pdf' | 'by-hand';
export type FinderResult = { requests: number; /** τελείωσαν τα όρια πριν ελεγχθούν όλα */ cut: boolean; log: string[] } & (
  /** manuals: ελεγμένα PDF στις γλώσσες του χρήστη ή στα αγγλικά (κενό: μόνο σε άλλες)· others: σε άλλες γλώσσες, χωρίς έλεγχο */
  | { ok: true; manuals: ManualCandidate[]; others: ManualCandidate[]; page: string; site: Site }
  /** page: η σελίδα του μοντέλου· συχνά έχει το εγχειρίδιο, αλλά το εμφανίζει μόνο με JavaScript */
  /** manuals (μόνο με «by-hand»): βρέθηκαν, αλλά ο ιστότοπος δεν επιτρέπει αυτόματη πρόσβαση — τα ανοίγει ο χρήστης, χωρίς έλεγχο */
  | { ok: false; stop: FinderStop; manuals?: ManualCandidate[]; page?: string; site?: Site });

export interface FinderInput { brand: string; model: string; /** διευθύνσεις από το ίδιο το έντυπο (QR) */ printed?: readonly string[]; locale: Locale }

const DEFAULT_LIMITS: Limits = { requests: 60, ms: 60_000 };
const MAX_SITES = 7;
/** τόσοι ιστότοποι της μάρκας χωρίς το μοντέλο, πριν αναζητηθεί άλλος κατασκευαστής των συσκευών της */
const BEFORE_MAKERS = 2;
const MAX_SITEMAPS_PER_SITE = 15;
/** από αυτά, σε χώρες που δεν είναι του χρήστη: μεγάλοι ιστότοποι έχουν ένα sitemap ανά χώρα και θα εξαντλούσαν τα αιτήματα */
const MAX_FOREIGN_SITEMAPS = 4;
/** sitemaps του ίδιου ιστότοπου που διαβάζονται μαζί */
const BATCH = 3;
const SITEMAP_BYTES = 30_000_000;
const MAX_PAGES = 3;
/** διευθύνσεις από συγγενικά μοντέλα που δοκιμάζονται σε κάθε ιστότοπο */
const MAX_GUESSES = 2;
const MAX_SUPPORT = 2;
const MAX_RESULTS = 3;
const MAX_OTHERS = 40;
const STOPS: FinderStop[] = ['no-site', 'no-page', 'no-manual', 'not-pdf', 'by-hand'];

type Match = (s: string) => ModelMatch;
interface Page { url: string; score: number }

interface FinderOptions { limits?: Limits; signal?: AbortSignal; /** ο ιστότοπος που ψάχνεται τώρα */ onSite?: (site: Site) => void }

export async function findManual(input: FinderInput, fetcher: Fetcher, o: FinderOptions = {}): Promise<FinderResult> {
  const client = new Client(fetcher, o.limits ?? DEFAULT_LIMITS, o.signal);
  try { return await search(client, input, o.onSite); } finally { client.close(); }
}

async function search(client: Client, input: FinderInput, onSite?: (site: Site) => void): Promise<FinderResult> {
  const done = () => ({ requests: client.requests, cut: client.spent, log: client.log });
  const matchers = modelVariants(input.model).map(modelMatcher);
  if (!matchers.length) return { ok: false, stop: 'no-page', ...done() };
  const match: Match = (s) => {
    for (const m of matchers) { const r = m(s); if (r !== 'none') return r; }
    return 'none';
  };
  const { locale } = input;
  const queue = await startingSites(client, { brand: input.brand, printed: input.printed ?? [], locale });
  let stop: FinderStop = 'no-site';
  let best: (Page & { site: Site }) | null = null;
  /** το εγχειρίδιο υπάρχει, αλλά μόνο σε γλώσσες που δεν ζήτησε ο χρήστης: συνεχίζει σε άλλες σελίδες πριν αρκεστεί σε αυτό */
  let foreignOnly: { others: ManualCandidate[]; page: string; site: Site } | null = null;
  let byHand: { manuals: ManualCandidate[]; page: string; site: Site } | null = null;
  const reach = (s: FinderStop) => { if (STOPS.indexOf(s) > STOPS.indexOf(stop)) stop = s; };

  for (let n = 0; n < MAX_SITES && !client.spent;) {
    const site = queue.next();
    if (!site) break;
    if (!(await client.reachable(site.url))) continue;
    n++;
    onSite?.(site);
    const pages = await productPages(client, site, { model: input.model.trim(), match, whole: matchers[0]! }, locale, () => reach('no-page'));
    for (const page of pages) {
      if (client.spent) break;
      const r = await manualsOf(client, page.url, match, locale);
      if (!r) continue;
      reach('no-manual');
      if (page.score >= GOOD_PAGE && (!best || page.score > best.score)) best = { ...page, site };
      const closed: ManualCandidate[] = [];
      const checked: ManualCandidate[] = [];
      const wanted = r.filter((c) => !isForeign(c.lang, locale)), others = r.filter((c) => isForeign(c.lang, locale)).slice(0, MAX_OTHERS);
      for (const c of (wanted.length ? wanted : others).slice(0, MAX_RESULTS + 1)) {
        if (!(await client.allowed(c.url))) closed.push(c);
        else if (await isPdfUrl(client, c.url)) checked.push(c);
        if (checked.length >= MAX_RESULTS) break;
      }
      if (checked.length && wanted.length) return { ok: true, manuals: checked, others, page: page.url, site, ...done() };
      if (checked.length) { foreignOnly ??= { others, page: page.url, site }; continue; }
      if (closed.length) { reach('by-hand'); byHand = { manuals: closed.slice(0, MAX_RESULTS), page: page.url, site }; break; }
      if (r.length) reach('not-pdf');
    }
    if (byHand) break;   // το εγχειρίδιο βρέθηκε· άλλος ιστότοπος δεν θα έδινε κάτι καλύτερο
    if (!pages.length && !client.spent) await linkedSites(client, site, input.brand, queue);
    if (n === BEFORE_MAKERS && !best && !client.spent) for (const maker of await applianceMakers(client, input.brand)) await linkedSites(client, maker, input.brand, queue);
  }
  if (foreignOnly) return { ok: true, manuals: [], ...foreignOnly, ...done() };
  if (byHand) return { ok: false, stop, ...byHand, ...done() };
  return { ok: false, stop, ...(best ? { page: best.url, site: best.site } : {}), ...done() };
}

/** σελίδα με ολόκληρο τον κωδικό, που δεν είναι άρθρο ή αξεσουάρ */
const GOOD_PAGE = 3;

/** Οι σελίδες του ιστότοπου με τον κωδικό μοντέλου στη διεύθυνσή τους, καλύτερες πρώτα. */
async function productPages(client: Client, site: Site, { model, match, whole }: { model: string; match: Match; whole: Match }, locale: Locale, onSite: () => void): Promise<Page[]> {
  const { origin } = new URL(site.url);
  const pages = new Map<string, number>();
  const siblings: Sibling[] = [];
  const add = (raw: string) => {
    const url = raw.replace(/^http:/, 'https:');
    const m = match(url);
    if (m === 'none' || !url.startsWith('https://') || /\.(?:jpe?g|png|webp|gif|xml|mp4)(?:$|\?)/i.test(url)) return;
    const about = /support|manual|[-/_]cs[-/]/i.test(url) ? 1 : 0;
    const other = /accessor|zubeh|spare|review|\/parts?\/|blog|news|article|refurbish|second|\/apps?(?:\/|$)|compare/i.test(url) ? -4 : 0;
    // λιγότερα κομμάτια μετά τον κωδικό = πιο κοντά στη σελίδα του ίδιου του προϊόντος
    // ο κωδικός ακριβώς όπως γράφτηκε («HD9285/90») πριν από τις αδελφές εκδόσεις («HD9285/93»)
    pages.set(url, (m === 'exact' ? 4 : 2) + (whole(url) !== 'none' ? 1 : 0) + about + other + Math.max(-1, Math.min(2, localeScore(url, locale) / 2)) - Math.min(1, url.length / 400));
  };
  add(site.url); // ο σύνδεσμος του εντύπου μπορεί να είναι ήδη η σελίδα του προϊόντος
  const robots = await client.robotsOf(origin);
  const queue = new Map<string, number>();
  const push = (url: string) => { try { const u = new URL(url, origin).href.replace(/^http:/, 'https:'); if (!queue.has(u)) queue.set(u, sitemapScore(u, locale)); } catch { /* άκυρη */ } };
  (robots.sitemaps.length ? robots.sitemaps : [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`]).forEach(push);
  const read = new Set<string>();
  const foreign = (u: string) => localeScore(u, locale) < 0;
  const found = () => [...pages.values()].some((n) => n >= GOOD_PAGE);
  while (read.size < MAX_SITEMAPS_PER_SITE && !client.spent) {
    // νέα, εικόνες και άλλες χώρες: μόνο αν δεν υπάρχει τίποτα καλύτερο, και λίγα
    const next = [...queue].filter(([u, n]) => !read.has(u) && (n >= 0 || (!found() && n > -8 && read.size < 4)))
      .sort((a, b) => b[1] - a[1]).filter(([u], i, all) => !foreign(u) || [...read].filter(foreign).length + all.slice(0, i).filter(([x]) => foreign(x)).length < MAX_FOREIGN_SITEMAPS).slice(0, BATCH);
    if (!next.length) break;
    next.forEach(([u]) => read.add(u));
    for (const xml of await Promise.all(next.map(([u]) => client.text(u, SITEMAP_BYTES)))) {
      if (!xml) continue;
      const map = parseSitemap(xml.text);
      if (map.index.length || map.urls.length) onSite();
      map.index.forEach(push);
      map.urls.forEach(add);
      for (const u of map.urls) { const s = siblingUrl(u, model); if (s) siblings.push(s); }
    }
    if ([...pages.values()].filter((n) => n >= GOOD_PAGE).length >= 2) break;
  }
  if (!pages.size) {
    const guesses = siblings.sort((a, b) => localeScore(b.url, locale) - localeScore(a.url, locale) || b.shared - a.shared).map((s) => s.url);
    for (const url of [...new Set(guesses)].slice(0, MAX_GUESSES)) if (await isPageOf(client, url, whole)) { add(url); break; }
  }
  return [...pages].map(([url, score]) => ({ url, score })).sort((a, b) => b.score - a.score).slice(0, MAX_PAGES);
}

/** Η σελίδα υπάρχει και είναι του μοντέλου: το γράφει ο τίτλος της (πολλοί ιστότοποι απαντούν «δεν βρέθηκε» με κανονική σελίδα). */
async function isPageOf(client: Client, url: string, whole: Match): Promise<boolean> {
  const page = await client.text(url);
  return !!page && whole(page.url) !== 'none' && whole(page.text.match(/<title[^>]*>([^<]*)/i)?.[1] ?? '') !== 'none';
}

/** Τα εγχειρίδια της σελίδας· αν δεν έχει, των σελίδων υποστήριξης στις οποίες παραπέμπει. null: δεν άνοιξε. */
async function manualsOf(client: Client, url: string, match: Match, locale: Locale): Promise<ManualCandidate[] | null> {
  const page = await client.text(url);
  if (!page) return null;
  const note = (r: ManualCandidate[]) => r.slice(0, 8).forEach((c) => client.log.push(`   ? ${c.score} ${c.title.slice(0, 80)} ${c.url}`));
  const read = readPage(page.text, page.url, match, locale);
  if (read.manuals.length) return read.manuals;
  note(read.rejected);
  for (const s of read.support.slice(0, MAX_SUPPORT)) {
    const next = await client.text(s);
    // η σελίδα υποστήριξης πρέπει να αφορά αυτό το μοντέλο, όχι να είναι γενική
    if (!next || (match(next.url) === 'none' && match(next.text.slice(0, 200_000)) === 'none')) continue;
    const deeper = readPage(next.text, next.url, match, locale);
    if (deeper.manuals.length) return deeper.manuals;
    note(deeper.rejected);
  }
  return [];
}

/** Η διεύθυνση δίνει πράγματι PDF; (μόνο η αρχή του αρχείου) */
async function isPdfUrl(client: Client, url: string): Promise<boolean> {
  const r = await client.get(url, 1024);
  return !!r && new TextDecoder('latin1').decode(r.body.subarray(0, 1024)).includes('%PDF-');
}
