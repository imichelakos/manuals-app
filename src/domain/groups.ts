/**
 * Ομάδες προϊόντων: απλή, ανώτερη διάκριση πάνω από τις κατηγορίες, για φίλτρα και (αργότερα) συμβουλές ανακύκλωσης.
 * Δεν αντιστοιχούν ένα-προς-ένα με τις κατηγορίες (η «Κουζίνα» έχει ψυγείο και βραστήρα), γι' αυτό η ομάδα προτείνεται
 * ανά προϊόν από το όνομα και την κατηγορία· ο χρήστης μπορεί να την αλλάξει (item.group).
 */
import type { CategoryId } from './categories';
import { groupWords } from './lexicon';

export const GROUP_IDS = ['large', 'small', 'electronics', 'unpowered'] as const;
export type GroupId = (typeof GROUP_IDS)[number];

export const GROUP_LABELS: Record<GroupId, string> = {
  large: 'Μεγάλες συσκευές',
  small: 'Μικρές συσκευές',
  electronics: 'Ηλεκτρονικά',
  unpowered: 'Χωρίς ρεύμα',
};

/** ομάδα όταν το όνομα δεν λέει κάτι — από την κατηγορία· null: δεν ξέρουμε (όχημα, «άλλο») */
const BY_CATEGORY: Record<CategoryId, GroupId | null> = {
  kitchen: 'small', laundry: 'small', climate: 'small', tools: 'small', care: 'small',
  av: 'electronics', computing: 'electronics', smart: 'electronics',
  furniture: 'unpowered', collectible: 'unpowered', kids: null, vehicle: null, other: null,
};

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ');

const startsWord = (words: string[]) => new RegExp(`[^\\p{L}](?:${words.map(norm).join('|')})`, 'u');
const STARTS = { large: startsWord(groupWords('large')), electronics: startsWord(groupWords('electronics')), unpowered: startsWord(groupWords('unpowered')) };

export function suggestGroup(p: { name: string; category: CategoryId; ocrText?: string }): GroupId | null {
  if (p.category === 'collectible') return 'unpowered'; // «ρολόι» ή «πίνακας»: το όνομα θα παραπλανούσε
  const name = ` ${norm(p.name)} `;
  // σειρά: μεγάλες συσκευές πρώτα («πλυντήριο πιάτων» ≠ μικρή συσκευή), μετά ηλεκτρονικά, μετά χωρίς ρεύμα
  for (const g of ['large', 'electronics', 'unpowered'] as const) {
    if (STARTS[g].test(name)) return g;
  }
  return BY_CATEGORY[p.category];
}

/** Η ομάδα που ισχύει: του χρήστη, αλλιώς η πρόταση. */
export const groupOf = (i: { group?: GroupId; name: string; category: CategoryId }): GroupId | null => i.group ?? suggestGroup(i);
