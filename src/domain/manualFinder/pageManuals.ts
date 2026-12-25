/**
 * Το εγχειρίδιο μέσα στο HTML μιας σελίδας προϊόντος ή υποστήριξης, ΧΩΡΙΣ εκτέλεση JavaScript. Στη μέτρηση 27 προϊόντων
 * (25/11/2026) το PDF βρισκόταν: σε κανονικό σύνδεσμο (Miele, Samsung), μόνο σε ενσωματωμένο JSON (Bosch, Siemens), σε
 * data-attribute κουμπιού (Canon), ή σε σύνδεσμο που δεν τελειώνει σε .pdf (LG, De'Longhi).
 * Κάθε σύνδεσμος κρίνεται από τις λέξεις του: τίτλος, όνομα αρχείου και το πλησιέστερο κείμενο γύρω του.
 */
import { attr, cleanText } from '../linkPreview';
import { fileNameOf } from '../pdfLinks';
import { localeScore, type Locale } from './locale';
import type { ModelMatch } from './modelMatch';

/** «Εγχειρίδιο χρήσης» όπως γράφεται σε τίτλους και σε ονόματα αρχείων. */
const MANUAL = new RegExp([
  'user[\\s_-]*manuals?', 'owner.?s?[\\s_-]*manual', 'operat(?:ing|ion|or.?s)[\\s_-]*(?:manual|instructions?)', 'instruction[\\s_-]*(?:manual|book|for use)',
  'instructions?', 'user[\\s_-]*guide', '(?:advanced|reference|help)[\\s_-]*(?:user[\\s_-]*)?guide', '(?:care|setup|installation|start(?:ing)?)[\\s_-]*guide', 'manuals?(?![a-z])', '(?<![a-z])(?:ifu|dfu|om|ug)(?![a-z])',
  'bedienungsanleitung', 'gebrauchsanweisung', 'betriebsanleitung', 'gebrauchsanleitung', 'referenzanleitung', 'handbuch',
  'mode[\\s_-]*d.?emploi', 'notice[\\s_-]*(?:d|technique)', 'manuel', 'manuale', 'istruzioni', 'manual de', 'instrucciones', 'instru[cç][oõ]es',
  'handleiding', 'gebruiksaanwijzing', 'instrukcja', 'n[aá]vod', 'bruksanvisning', 'brugsanvisning', 'k[aä]ytt[oö]ohje', 'kullan[iı]m',
  'utilizare', '[uú]tmutat[oó]', 'εγχειρ[ιί]δι', 'οδηγι', 'οδηγ[ιί]ες',
].join('|'), 'giu');
/** Πιο σύντομο έντυπο: δεκτό, αλλά μετά από το πλήρες εγχειρίδιο. */
const SHORT = /quick|(?<![a-z])qsg(?![a-z])|kurzanleitung|rapide|r[aá]pida|rapida|snelstart|install|montage|einbau|setup|set-up|εγκατάστασ|γρήγορ/iu;
/** Άλλα έγγραφα που συνοδεύουν το προϊόν. */
const OTHER = new RegExp([
  'energy', 'energie', 'fiche', 'label', 'declaration', 'conformity', 'konformit', 'conformit', '(?<![a-z])(?:doc|dop|gpl|msds|sds)(?![a-z])', 'data[\\s_-]*(?:sheet|notice)',
  'datenblatt', 'datasheet', 'product[\\s_-]*information', 'spec(?:ification)?s?(?![a-z])', 'privacy', 'datenschutz', 'licen[cs]e', 'lizenz', 'warranty', 'garantie', 'guarantee', 'gew[aä]hrleistung', 'εγγ[υύ]ηση', 'brochure', 'prospekt',
  'leaflet', 'catalog', 'katalog', 'battery', 'batterie', 'spare[\\s_-]*parts?', 'ersatzteil', 'terms', 'agb', 'safety[\\s_-]*(?:sheet|information)', 'recycl', 'sustainab', 'ενεργειακ',
].join('|'), 'giu');

export interface ManualCandidate { url: string; title: string; score: number }
export interface PageLinks { manuals: ManualCandidate[]; /** έγγραφα που δεν κρίθηκαν εγχειρίδια (για διάγνωση) */ rejected: ManualCandidate[]; /** σελίδες υποστήριξης για να συνεχιστεί η αναζήτηση */ support: string[] }

/** από εδώ και πάνω ο σύνδεσμος θεωρείται εγχειρίδιο */
export const MANUAL_SCORE = 5;
const CONTEXT_BEFORE = 400;
const CONTEXT_AFTER = 150;

/** διεύθυνση γραμμένη μέσα σε JSON ή attribute → κανονική */
const unescape = (s: string) => s.replace(/\\u002[fF]/g, '/').replace(/\\u0026/g, '&').replace(/\\\//g, '/').replace(/&quot;/g, '"').replace(/&#x2[fF];/g, '/');
const words = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const spaced = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_+]/g, ' ');

/** απόσταση του πλησιέστερου ταιριάσματος από τη θέση του συνδέσμου· Infinity αν δεν υπάρχει */
function nearest(re: RegExp, before: string, after: string): number {
  let d = Infinity;
  for (const m of before.matchAll(re)) d = Math.min(d, before.length - (m.index + m[0].length));
  for (const m of after.matchAll(re)) { d = Math.min(d, m.index + 60); break; } // ό,τι ακολουθεί ανήκει συχνότερα στον επόμενο
  return d;
}

function score(own: string, before: string, after: string, url: string, match: (s: string) => ModelMatch, locale: Locale): number {
  const text = spaced(own);
  let n = 0;
  const manual = text.search(MANUAL) >= 0, other = text.search(OTHER) >= 0;
  if (manual) n += 8;
  if (other) n -= manual ? 4 : 10;
  if (!manual && !other) {
    // ο ίδιος ο σύνδεσμος δεν λέει τίποτα: το πλησιέστερο κείμενο («user-manuals» στο JSON της Bosch)
    const m = nearest(MANUAL, before, after), o = nearest(OTHER, before, after);
    if (m < o) n += 6; else if (o < m) n -= 6;
  }
  if (SHORT.test(text)) n -= 2;
  if (match(own) !== 'none' || match(url) !== 'none') n += 2;
  return n + Math.max(-1, Math.min(2, localeScore(url, locale) / 2));
}

export function readPage(html: string, pageUrl: string, match: (s: string) => ModelMatch, locale: Locale): PageLinks {
  const page = unescape(html.slice(0, 8_000_000));
  const found = new Map<string, ManualCandidate>();
  const support = new Map<string, number>();
  const add = (url: string, title: string, n: number) => {
    const old = found.get(url);
    if (!old || n > old.score) found.set(url, { url, title: title || old?.title || fileNameOf(url), score: n });
  };
  const resolve = (href: string): URL | null => {
    try { const u = new URL(cleanText(href), pageUrl); u.hash = ''; return u.protocol === 'https:' ? u : null; } catch { return null; }
  };
  const around = (at: number, end: number) => [plain(page.slice(Math.max(0, at - CONTEXT_BEFORE), at)), plain(page.slice(end, end + CONTEXT_AFTER))] as const;

  // 1. σύνδεσμοι και κουμπιά, με τον τίτλο τους
  for (const m of page.matchAll(/<(a|button)\b([^>]*)>([\s\S]{0,3000}?)<\/\1>/gi)) {
    const tag = `<x ${m[2]}>`;
    const href = attr(tag, 'data-download-url') ?? attr(tag, 'data-href') ?? attr(tag, 'data-url') ?? attr(tag, 'href');
    const u = href ? resolve(href) : null;
    if (!u) continue;
    const title = cleanText(m[3]!.replace(/<[^>]*>/g, ' ')) || cleanText(attr(tag, 'title') ?? attr(tag, 'aria-label') ?? '');
    const isPdf = /\.pdf$/i.test(u.pathname);
    // χωρίς .pdf: μόνο αν μοιάζει με κατέβασμα και ο τίτλος του λέει καθαρά «εγχειρίδιο»
    const isDownload = !isPdf && (/download|asset|contentsfile|fileid|document/i.test(u.href) || attr(tag, 'data-download-url') !== undefined || /\bdownload\b/i.test(m[2]!));
    if (isPdf || isDownload) {
      const [before, after] = around(m.index, m.index + m[0].length);
      const named = isPdf || spaced(title).search(MANUAL) >= 0;
      add(u.href, title, named ? score(`${title} ${words(fileNameOf(u.href))}`, before, after, u.href, match, locale) : 0);
      continue;
    }
    if (u.href === pageUrl) continue;
    const inUrl = match(u.href) !== 'none';
    const about = /support|manual|service|download|(?<![a-z])cs[-/]|\/s\//i.test(u.pathname) || title.search(MANUAL) >= 0;
    if (about && (inUrl || match(title) !== 'none' || title.search(MANUAL) >= 0)) support.set(u.href, Math.max(support.get(u.href) ?? 0, (inUrl ? 3 : 0) + (title.search(MANUAL) >= 0 ? 2 : 0) + 1));
  }
  // 2. οπουδήποτε αλλού μέσα στη σελίδα: ενσωματωμένο JSON, attributes
  for (const m of page.matchAll(/https:\/\/[^\s"'<>\\()]+?\.pdf(?:\?[^\s"'<>\\()]*)?(?=["'<>\s\\)]|$)/gi)) {
    const u = resolve(m[0]);
    if (!u || found.has(u.href)) continue;
    const [before, after] = around(m.index, m.index + m[0].length);
    add(u.href, '', score(words(fileNameOf(u.href)), before, after, u.href, match, locale));
  }
  const docs = [...found.values()].sort((a, b) => b.score - a.score);
  return {
    manuals: docs.filter((c) => c.score >= MANUAL_SCORE),
    rejected: docs.filter((c) => c.score < MANUAL_SCORE),
    support: [...support].sort((a, b) => b[1] - a[1]).map(([u]) => u),
  };
}

/** το κείμενο γύρω από έναν σύνδεσμο: χωρίς άλλες διευθύνσεις, ώστε να μη μετρούν λέξεις των γειτόνων */
const plain = (s: string) => spaced(s.replace(/https?:\/\/[^\s"'<>]+/g, ' ').replace(/<[^>]*>?/g, ' '));
