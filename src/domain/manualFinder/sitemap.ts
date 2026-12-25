/** Sitemaps (sitemaps.org): διευθύνσεις και υπο-sitemaps, και με ποια σειρά αξίζει να διαβαστούν. */
import { cleanText } from '../linkPreview';
import { localeScore, type Locale } from './locale';

export interface Sitemap { index: string[]; urls: string[] }

export function parseSitemap(xml: string): Sitemap {
  const isIndex = /<(?:\w+:)?sitemapindex\b/i.test(xml.slice(0, 5000));
  const locs: string[] = [];
  // μόνο <loc>, όχι <image:loc> / <video:…>
  for (const m of xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)) locs.push(cleanText(m[1]!));
  return isIndex ? { index: locs, urls: [] } : { index: [], urls: locs };
}

/** Μεγαλύτερο = νωρίτερα. Προϊόντα και υποστήριξη πρώτα· εικόνες, νέα και καταστήματα τελευταία. */
export function sitemapScore(url: string, locale: Locale): number {
  const s = url.toLowerCase();
  let n = localeScore(url, locale) * 2;
  if (/product|prod(?=[-_.])|pdp|pam|catalog|sherpa/.test(s)) n += 5;
  if (/support|manual|service|(?<![a-z])cs(?![a-z])/.test(s)) n += 4;
  if (/image|video|news|blog|press|career|store-?locator|dealer|article|recipe|rezept|categor|review/.test(s)) n -= 6;
  return n;
}
