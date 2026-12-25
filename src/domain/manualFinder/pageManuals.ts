/**
 * Το εγχειρίδιο μέσα στο HTML μιας σελίδας προϊόντος ή υποστήριξης, ΧΩΡΙΣ εκτέλεση JavaScript. Στη μέτρηση 27 προϊόντων
 * (25/11/2026) το PDF βρισκόταν: σε κανονικό σύνδεσμο (Miele, Samsung), μόνο σε ενσωματωμένο JSON (Bosch, Siemens), σε
 * data-attribute κουμπιού (Canon), ή σε σύνδεσμο που δεν τελειώνει σε .pdf (LG, De'Longhi).
 * Κάθε σύνδεσμος κρίνεται από τις λέξεις του: τίτλος, όνομα αρχείου και, αν αυτά δεν λένε τίποτα, η ετικέτα πριν από αυτόν.
 */
import { attr, cleanText, decodeEntities } from '../linkPreview';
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
  'utilizare', '[uú]tmutat[oó]', 'εγχειρ[ιί]δι', 'οδηγ[ιί]',
  'uputstv', 'upute', 'priru[cč]nik', 'navodil', 'kasutusjuhend', 'instrukcij', 'vadov', 'rokasgr[aā]mat', 'panduan', 'h[uư][oớ]ng d[aẫ]n',
  'руководств', 'инструкци', 'інструкці', 'посібник', 'ръководств', 'упътван', 'упутств',
  '説明書', 'マニュアル', 'ユーザーガイド', '说明书', '說明書', '手册', '手冊', '설명서', '매뉴얼', 'دليل', 'تعليمات', 'מדריך', 'הוראות', 'คู่มือ',
].join('|'), 'giu');
/** Πιο σύντομο έντυπο: δεκτό, αλλά μετά από το πλήρες εγχειρίδιο. */
const SHORT = /quick|(?<![a-z])qsg(?![a-z])|kurzanleitung|rapide|r[aá]pida|rapida|snelstart|краткое|быстр|クイック|かんたん|快速|빠른|간단|install|montage|einbau|setup|set-up|εγκατάστασ|γρήγορ/iu;
/** Άλλα έγγραφα που συνοδεύουν το προϊόν. */
const OTHER = new RegExp([
  'energy', 'energie', 'fiche', 'label', 'declaration', 'conformity', 'konformit', 'conformit', '(?<![a-z])(?:doc|dop|gpl|msds|sds)(?![a-z])', 'data[\\s_-]*(?:sheet|notice)',
  'datenblatt', 'datasheet', 'product[\\s_-]*information', 'spec(?:ification)?s?(?![a-z])', 'privacy', 'datenschutz', 'licen[cs]e', 'lizenz', 'warranty', 'garantie', 'guarantee', 'gew[aä]hrleistung', 'εγγ[υύ]ηση', 'φυλλ[αά]διο', 'δ[ηή]λωση', 'συμμ[οό]ρφωσ', 'ετικ[εέ]τα', 'software', 'firmware', 'driver', 'acrobat', '[oö]kodesign', 'ecodesign', 'brochure', 'prospekt',
  'leaflet', 'catalog', 'katalog', 'battery', 'batterie', 'spare[\\s_-]*parts?', 'ersatzteil', 'terms', 'agb', 'safety[\\s_-]*(?:sheet|information|instruction)', '(?:de|di) s[eé]curit[eéà]', 'di sicurezza', 'sicherheitshinweis', 'important[\\s_-]*info', 'ασφαλε[ιί]ας', 'recycl', 'sustainab', 'ενεργειακ',
  'гаранти', 'гарантій', 'декларац', 'каталог', '保証', '保修', '保固', 'カタログ', '仕様', '规格', '規格', '보증', '카탈로그', 'ضمان', 'אחריות', 'รับประกัน',
].join('|'), 'giu');

export interface ManualCandidate { url: string; title: string; score: number; /** σύντομος οδηγός, όχι το πλήρες εγχειρίδιο */ short: boolean }
export interface PageLinks { manuals: ManualCandidate[]; /** έγγραφα που δεν κρίθηκαν εγχειρίδια (για διάγνωση) */ rejected: ManualCandidate[]; /** σελίδες υποστήριξης για να συνεχιστεί η αναζήτηση */ support: string[] }

/** από εδώ και πάνω ο σύνδεσμος θεωρείται εγχειρίδιο */
export const MANUAL_SCORE = 5;
const CONTEXT = 400;

/** διεύθυνση γραμμένη μέσα σε JSON ή attribute → κανονική */
const unescape = (s: string) => s.replace(/\\u002[fF]/g, '/').replace(/\\u0026/g, '&').replace(/\\\//g, '/').replace(/&quot;/g, '"').replace(/&#x2[fF];/g, '/');
const words = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
/** ελληνικές λέξεις γραμμένες με λατινικό πρώτο γράμμα («Oδηγίες» στο miele.gr) */
const LOOKALIKE: Record<string, string> = { A: 'Α', B: 'Β', E: 'Ε', Z: 'Ζ', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', Y: 'Υ', X: 'Χ', o: 'ο', v: 'ν' };
const spaced = (s: string) => s.replace(/[A-Za-z](?=[\u0370-\u03ff])/g, (c) => LOOKALIKE[c] ?? c).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_+]/g, ' ');

/** θέση του τελευταίου ταιριάσματος· -1 αν δεν υπάρχει */
const last = (re: RegExp, s: string) => { let at = -1; for (const m of s.matchAll(re)) at = m.index; return at; };
/** τι λέει ένα κείμενο που προηγείται του συνδέσμου: 1 εγχειρίδιο, -1 άλλο έγγραφο, 0 τίποτα· κερδίζει η τελευταία λέξη */
const says = (s: string) => Math.sign(last(MANUAL, s) - last(OTHER, s));

/** label: από τον προηγούμενο σύνδεσμο ως αυτόν (η ετικέτα του)· earlier: ό,τι προηγείται, πολύ πιο αδύναμη ένδειξη */
function score(own: string, label: string, earlier: string, url: string, match: (s: string) => ModelMatch, locale: Locale): number {
  const text = spaced(own);
  let n = 0;
  const manual = text.search(MANUAL) >= 0, other = text.search(OTHER) >= 0;
  if (manual) n += 8;
  if (other) n -= manual ? 4 : 10;
  // ο ίδιος ο σύνδεσμος δεν λέει τίποτα («Λήψη», «9001899509_C.pdf»): η ετικέτα πριν από αυτόν
  if (!manual && !other) n += says(label) * 6 || says(earlier) * 2;
  if (SHORT.test(text)) n -= 2;
  if (match(own) !== 'none' || match(url) !== 'none') n += 2;
  return n + Math.max(-1, Math.min(2, localeScore(url, locale) / 2));
}

const GENERIC = /download|herunterladen|t[eé]l[eé]charger|scarica|descarg|λ[ηή]ψ|κατ[εέ]β|^pdf$/iu;
/**
 * Τίτλος για τον χρήστη. Όταν ο σύνδεσμος λέει μόνο «Λήψεις» ή «English», η ετικέτα πριν από αυτόν («Οδηγίες χρήσης»),
 * με τη γλώσσα αν υπάρχει. raw: το HTML ανάμεσα στον προηγούμενο σύνδεσμο και σε αυτόν.
 */
function titleOf(own: string, raw: string): string {
  if (spaced(own).search(MANUAL) >= 0) return own;
  const label = raw.split(/<[^>]*>/).map(cleanText).reverse().find((s) => s.length <= 80 && !/[{}"]/.test(s) && says(spaced(s)) > 0);
  if (!label) return own;
  return own && !GENERIC.test(own) ? `${label} · ${own}` : label;
}

export function readPage(html: string, pageUrl: string, match: (s: string) => ModelMatch, locale: Locale): PageLinks {
  const page = unescape(html.slice(0, 8_000_000));
  const found = new Map<string, ManualCandidate>();
  const support = new Map<string, number>();
  const add = (url: string, own: string, n: number, raw: string) => {
    const old = found.get(url);
    if (old && n <= old.score) return;
    const title = titleOf(own, raw) || old?.title || fileNameOf(url);
    found.set(url, { url, title, score: n, short: SHORT.test(spaced(`${title} ${words(fileNameOf(url))}`)) });
  };
  const resolve = (href: string): URL | null => {
    try { const u = new URL(decodeEntities(href).trim(), pageUrl); u.hash = ''; return u.protocol === 'https:' ? u : null; } catch { return null; }
  };
  /** το κείμενο πριν από τη θέση, χωρισμένο στον προηγούμενο σύνδεσμο ή αρχείο */
  const context = (at: number, url: string) => {
    // το ίδιο το όνομα του αρχείου δίπλα στη διεύθυνση («filename»:«900.pdf»,«url»:…) δεν είναι προηγούμενο αρχείο
    const own = url.split('?')[0]!.split('/').pop()!;
    const before = page.slice(Math.max(0, at - CONTEXT), at).replaceAll(own || '\0', ' '.repeat(own.length));
    const cut = Math.max(before.lastIndexOf('</a>'), before.lastIndexOf('</button>'), before.toLowerCase().lastIndexOf('.pdf'));
    return [plain(before.slice(cut + 1)), plain(before.slice(0, cut + 1)), before.slice(cut + 1)] as const;
  };

  // 1. σύνδεσμοι και κουμπιά, με τον τίτλο τους
  for (const m of page.matchAll(/<(a|button)\b([^>]*)>([\s\S]{0,3000}?)<\/\1>/gi)) {
    const tag = `<x ${m[2]}>`;
    const href = attr(tag, 'data-download-url') ?? attr(tag, 'data-href') ?? attr(tag, 'data-url') ?? attr(tag, 'href');
    const u = href ? resolve(href) : null;
    if (!u) continue;
    const title = cleanText(m[3]!.replace(/<[^>]*>/g, ' ')) || cleanText(attr(tag, 'title') ?? attr(tag, 'aria-label') ?? '');
    const isPdf = /\.pdf$/i.test(u.pathname);
    // χωρίς .pdf: μόνο αν μοιάζει με κατέβασμα (αν είναι πράγματι PDF ελέγχεται πριν προταθεί)
    const isDownload = !isPdf && (/download|asset|contentsfile|fileid|document/i.test(u.href) || attr(tag, 'data-download-url') !== undefined || /\bdownload\b/i.test(m[2]!));
    if (isPdf || isDownload) {
      const [label, earlier, raw] = context(m.index, u.href);
      add(u.href, title, score(`${title} ${words(fileNameOf(u.href))}`, label, earlier, u.href, match, locale), raw);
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
    const [label, earlier, raw] = context(m.index, u.href);
    add(u.href, '', score(words(fileNameOf(u.href)), label, earlier, u.href, match, locale), raw);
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
