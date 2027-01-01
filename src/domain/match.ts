/**
 * Ταίριασμα λέξεων αναζήτησης με τα πεδία μιας εγγραφής· κοινό για προϊόντα (domain/search) και εργασίες (domain/taskSearch).
 * Κάθε λέξη πρέπει να ταιριάζει κάπου (ΚΑΙ). Από το ισχυρότερο: ίδια λέξη → αρχή λέξης → μέσα σε λέξη → ένα λάθος.
 */
import { fold, hasGreek, latin, within1, words } from './text';

export interface Field { tokens: string[]; weight: number }

export const field = (text: string, weight: number): Field => {
  const base = words(fold(text)), out = new Set(base);
  for (const w of base) if (hasGreek(w)) out.add(latin(w));
  return { tokens: [...out], weight };
};
export const queryWords = (query: string): string[] => words(fold(query));

function tokenMatch(q: string, token: string): number {
  if (token === q) return 1;
  if (token.startsWith(q)) return 0.7;
  if (q.length >= 3 && token.includes(q)) return 0.4;
  // ένα λάθος: απέναντι σε ολόκληρη τη λέξη ή στην αρχή της (ο χρήστης γράφει ακόμη)
  if (q.length >= 5 && (within1(q, token) || within1(q, token.slice(0, q.length)))) return 0.3;
  return 0;
}

/** Βαθμός συνάφειας· 0 = κάποια λέξη δεν ταιριάζει πουθενά. */
export function matchFields(fields: Field[], query: string[]): number {
  let total = 0;
  for (const q of query) {
    let best = 0;
    for (const f of fields) for (const t of f.tokens) best = Math.max(best, tokenMatch(q, t) * f.weight);
    if (best === 0) return 0;
    total += best;
  }
  return total;
}
