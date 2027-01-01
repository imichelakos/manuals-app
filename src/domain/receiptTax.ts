/**
 * Τιμές χωρίς ΦΠΑ: πολλά ηλεκτρονικά τιμολόγια γράφουν καθαρές τιμές στα είδη και προσθέτουν τον φόρο στο τέλος. Ο καταναλωτής
 * πλήρωσε και τον φόρο, και αυτό μετρά στην αξία και στην ασφάλεια. Δεν γίνεται υπόθεση: πρέπει τα ποσά του ίδιου του
 * παραστατικού να το αποδεικνύουν (είδη + έξοδα = καθαρή αξία, καθαρή αξία + φόρος = σύνολο).
 */
import { amountsOf, isTax, isTotal, linesOf } from './receiptText';

const near = (a: number, b: number) => Math.abs(a - b) < 0.035;

/** Ο συντελεστής που πρέπει να προστεθεί στις τιμές των ειδών (0,24), ή null όταν τον περιέχουν ήδη ή δεν αποδεικνύεται. */
export function addedTaxRate(text: string, itemsSum: number): number | null {
  const rows = linesOf(text), all = rows.flatMap(amountsOf);
  const taxes = rows.filter(isTax).flatMap(amountsOf), totals = rows.filter((r) => isTotal(r)).flatMap(amountsOf);
  const printed = rows.filter(isTax).flatMap((r) => [...r.matchAll(/(\d{1,2}(?:[.,]\d)?)\s?%/g)].map((m) => Number(m[1]!.replace(',', '.')) / 100));
  for (const total of [...new Set(totals)].sort((a, b) => b - a)) {
    for (const tax of new Set(taxes)) {
      const net = total - tax, rate = tax / net, extra = net - itemsSum;
      if (net <= 0 || rate < 0.02 || rate > 0.3) continue;
      // ό,τι λείπει από τα είδη πρέπει να είναι γραμμένο (μεταφορικά)
      if (near(extra, 0) || (extra > 0 && all.some((a) => near(a, extra)))) return printed.find((p) => Math.abs(p - rate) < 0.003) ?? Math.round(rate * 1000) / 1000;
    }
  }
  return null;
}
