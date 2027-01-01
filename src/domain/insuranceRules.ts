/**
 * Κανόνες του νόμου για την ασφάλιση, ανά χώρα: ΜΟΝΟ όσοι έχουν διαβαστεί στην πηγή. Για χώρα που λείπει, η εφαρμογή δεν
 * αναφέρει ούτε προθεσμία ούτε μείωση.
 *  - Ελλάδα: Ν. 2496/1997 — άρθρο 7 παρ. 1 (ειδοποίηση του ασφαλιστή μέσα σε 8 ημέρες από τότε που έγινε γνωστή η ζημιά),
 *    άρθρο 17 παρ. 1 (αναλογική αποζημίωση σε υπασφάλιση). Το συμβόλαιο μπορεί να ορίζει κάτι άλλο.
 */
import { regionOf } from './region';

export interface InsuranceRules { proportional: boolean; noticeDays?: number }
const RULES: Record<string, InsuranceRules> = { GR: { proportional: true, noticeDays: 8 } };

/** Οι κανόνες της χώρας του χρήστη. */
export function rulesFor(languages: readonly string[]): InsuranceRules {
  const region = regionOf(languages);
  return (region && RULES[region]) || { proportional: false };
}
