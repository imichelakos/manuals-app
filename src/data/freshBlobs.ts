/**
 * Αρχεία που γράφτηκαν αλλά δεν ανήκουν ακόμη σε εγγραφή: πρώτα αποθηκεύεται το αρχείο, μετά η καρτέλα. Μια συγχώνευση
 * (iCloud, αντίγραφο) που πέφτει ανάμεσα δεν πρέπει να τα περάσει για ορφανά και να τα σβήσει.
 */
const fresh = new Set<string>();
export const markFresh = (id: string): void => { fresh.add(id); };
/** Ποια από τα αποθηκευμένα αρχεία είναι πραγματικά ορφανά· όσα απέκτησαν εγγραφή παύουν να είναι «καινούργια». */
export function orphansOf(stored: string[], used: Set<string>): string[] {
  for (const id of fresh) if (used.has(id)) fresh.delete(id);
  return stored.filter((id) => !used.has(id) && !fresh.has(id));
}
