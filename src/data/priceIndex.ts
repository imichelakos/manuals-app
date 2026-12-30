/** Οι δείκτες τιμών που έρχονται μαζί με την εφαρμογή (scripts/update-price-index.mjs)· φορτώνονται όταν χρειαστούν. */
import { useEffect, useState } from 'react';
import type { PriceIndex } from '@/domain/replacement';

let index: PriceIndex | null = null;
export function usePriceIndex(): PriceIndex | null {
  const [value, setValue] = useState(index);
  useEffect(() => {
    if (value) return;
    let live = true;
    void import('./priceIndex.json').then((m) => { index = m.default as PriceIndex; if (live) setValue(index); });
    return () => { live = false; };
  }, [value]);
  return value;
}
