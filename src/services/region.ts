/**
 * Το νόμισμα της περιοχής της συσκευής (Ρυθμίσεις iOS → Γλώσσα και περιοχή), για την πρώτη τιμή που θα γράψει ο χρήστης.
 * Γέφυρα προς το ios/App/App/RegionPlugin.swift. Στο web ο browser δεν δίνει νόμισμα: μένει το ευρώ.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { CURRENCY_CODE, DEFAULT_CURRENCY } from '@/domain/currency';

const Region = registerPlugin<{ info(): Promise<{ currency: string | null }> }>('Region');
let currency = DEFAULT_CURRENCY;

export const regionCurrency = (): string => currency;
/** Μία φορά στην εκκίνηση. */
export async function loadRegion(): Promise<void> {
  if (Capacitor.getPlatform() !== 'ios' || !Capacitor.isPluginAvailable('Region')) return;
  try {
    const code = (await Region.info()).currency?.toUpperCase() ?? '';
    if (CURRENCY_CODE.test(code)) currency = code;
  } catch { /* μένει το ευρώ */ }
}
