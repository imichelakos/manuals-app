/** Sitemaps (sitemaps.org): διευθύνσεις και υπο-sitemaps, και με ποια σειρά αξίζει να διαβαστούν. */
import { decodeEntities } from '../linkPreview';
import { localeScore, type Locale } from './locale';

export interface Sitemap { index: string[]; urls: string[] }

export function parseSitemap(xml: string): Sitemap {
  const isIndex = /<(?:\w+:)?sitemapindex\b/i.test(xml.slice(0, 5000));
  const locs: string[] = [];
  // μόνο <loc>, όχι <image:loc> / <video:…>
  for (const m of xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)) locs.push(decodeEntities(m[1]!).trim());
  return isIndex ? { index: locs, urls: [] } : { index: [], urls: locs };
}

/** Μεγαλύτερο = νωρίτερα. Προϊόντα και υποστήριξη πρώτα· εικόνες, νέα και καταστήματα τελευταία. */
export function sitemapScore(url: string, locale: Locale): number {
  let s = url.toLowerCase();
  try { const u = new URL(url); s = (u.pathname + u.search).toLowerCase(); } catch { /* σχετική διεύθυνση */ }   // όχι το όνομα του ιστότοπου («nesPRESSo»)
  let n = localeScore(url, locale) * 2;
  if (/product|prod(?=[-_.])|pdp|pam|catalog|sherpa/.test(s)) n += 5;
  if (/support|manual|service|[-_/]cs\.xml/.test(s)) n += 4;
  if (/image|news|blog|press|career|jobs|store-?locator|locations|dealer|article|recipe|rezept|categor|review|author|business|b2b|help_content|-tag|stor(?:y|ies)|event|lifestyle/.test(s)) n -= 8;
  if (/video/.test(s.split('/').pop()!)) n -= 8;                 // «…/audio-video/sitemap.xml» είναι κατηγορία προϊόντων
  return n;
}
