/**
 * Αυτόματη εύρεση του εγχειριδίου ενός προϊόντος στον ιστότοπο του κατασκευαστή (μόνο στην εφαρμογή iOS). Στέλνονται η
 * μάρκα στο Wikidata και απλά αιτήματα σελίδων στους ιστοτόπους — ποτέ φωτογραφίες ή άλλα στοιχεία του προϊόντος.
 */
import type { Item } from '@/domain/model';
import { localeOf } from '@/domain/manualFinder/locale';
import { userLanguages } from '@/i18n';
import { findManual, type FinderInput, type FinderResult } from './manualFinder';
import { hostOf } from './manualFinder/sites';
import { nativeFetcher, webFetchAvailable } from './webFetch';

export const makerSearchSupported = webFetchAvailable;
export const siteName = (url: string): string => hostOf(url).replace(/^www\./, '');

/** null: λείπει η μάρκα ή το μοντέλο. printed: διευθύνσεις από τα QR του εντύπου. */
export function makerQuery(item: Item, printed: readonly string[]): FinderInput | null {
  const brand = item.brand.trim(), model = item.model.trim();
  return brand && model ? { brand, model, printed, locale: localeOf(userLanguages()) } : null;
}

/** ό,τι βρέθηκε σε αυτή τη συνεδρία: δεν ξαναζητούνται οι ίδιες σελίδες όταν ξανανοίγει το φύλλο */
const known = new Map<string, FinderResult>();

export async function searchMaker(q: FinderInput, o: { signal: AbortSignal; onSite: (host: string) => void }): Promise<FinderResult> {
  const key = JSON.stringify(q);
  const old = known.get(key);
  if (old) return old;
  const r = await findManual(q, nativeFetcher, { signal: o.signal, onSite: (s) => o.onSite(siteName(s.url)) });
  if (!o.signal.aborted && (r.ok || r.page)) known.set(key, r);
  return r;
}
