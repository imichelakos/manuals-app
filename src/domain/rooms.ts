/**
 * Οι χώροι του σπιτιού: ένας χώρος είναι το όνομά του, γραμμένο από τον χρήστη σε προϊόντα, εργασίες και χάρτη. «κουζινα» και
 * «Κουζίνα» είναι ο ίδιος χώρος: η σύγκριση αγνοεί τόνους, κεφαλαία και περιττά κενά, και στην οθόνη φαίνεται μία γραφή.
 */
import { norm } from './text';

const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');
export const roomKey = (s: string): string => norm(tidy(s));
export const sameRoom = (a: string, b: string): boolean => roomKey(a) === roomKey(b);

const marks = (s: string) => s.normalize('NFD').length - s.normalize('NFC').length;

/**
 * Για κάθε όνομα, η γραφή που φαίνεται παντού. Κερδίζει η γραφή της πιο πάνω πηγής (π.χ. ο χάρτης πριν από τα προϊόντα), μετά η πιο
 * συχνή, μετά αυτή με τόνους και με κεφαλαίο στην αρχή. Όνομα που δεν υπάρχει στις πηγές μένει όπως γράφτηκε.
 */
export function roomLabeler(...sources: readonly (readonly string[])[]): (name: string) => string {
  const best = new Map<string, string>();
  for (const source of sources) {
    const spellings = new Map<string, Map<string, number>>();
    for (const raw of source) {
      const name = tidy(raw), key = roomKey(name);
      if (!key || best.has(key)) continue;
      const all = spellings.get(key) ?? new Map<string, number>();
      spellings.set(key, all.set(name, (all.get(name) ?? 0) + 1));
    }
    const capital = (s: string) => Number(s[0] !== s[0]!.toLowerCase() && s.slice(1) !== s.slice(1).toUpperCase());
    for (const [key, all] of spellings) {
      best.set(key, [...all].sort(([a, x], [b, y]) => y - x || marks(b) - marks(a) || capital(b) - capital(a) || (a < b ? -1 : 1))[0]![0]);
    }
  }
  return (name) => best.get(roomKey(name)) ?? tidy(name);
}

/** Κάθε χώρος μία φορά, με τη γραφή του roomLabeler και τη σειρά που πρωτοεμφανίζεται. */
export function roomNames(...sources: readonly (readonly string[])[]): string[] {
  const label = roomLabeler(...sources);
  return [...new Set(sources.flat().map(label))].filter(Boolean);
}
