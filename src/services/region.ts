/**
 * Περιοχή και γλώσσες της συσκευής (Ρυθμίσεις iOS → Γλώσσα και περιοχή), από το ios/App/App/RegionPlugin.swift.
 * - νόμισμα: για την πρώτη τιμή που θα γράψει ο χρήστης. Στο web ο browser δεν το δίνει: μένει το ευρώ.
 * - γλώσσες: για την εύρεση εγχειριδίου. Η εφαρμογή δηλώνει στο iOS μόνο όσες γλώσσες έχει, και η σελίδα μπορεί να μη
 *   μάθει ποτέ ότι ο χρήστης μιλά π.χ. γαλλικά. Στο web: null, αρκεί ο browser.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { CURRENCY_CODE, DEFAULT_CURRENCY } from '@/domain/currency';

const Region = registerPlugin<{ info(): Promise<{ currency?: string; languages?: string[] }> }>('Region');
let currency = DEFAULT_CURRENCY;
let languages: string[] | null = null;

export const regionCurrency = (): string => currency;
export const deviceLanguages = (): string[] | null => languages;
/** Μία φορά στην εκκίνηση. */
export async function loadRegion(): Promise<void> {
  if (Capacitor.getPlatform() !== 'ios' || !Capacitor.isPluginAvailable('Region')) return;
  try {
    const r = await Region.info();
    const code = r.currency?.toUpperCase() ?? '';
    if (CURRENCY_CODE.test(code)) currency = code;
    if (r.languages?.length) languages = r.languages;
  } catch { /* μένουν το ευρώ και οι γλώσσες του browser */ }
}
