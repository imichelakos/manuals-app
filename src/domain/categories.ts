/**
 * Κατηγορίες προϊόντων: σταθερή λίστα (το id αποθηκεύεται, η ετικέτα μεταφράζεται στην οθόνη).
 * Οι λέξεις που δείχνουν κάθε κατηγορία είναι ανά γλώσσα στο lexicon/.
 */
export const CATEGORY_IDS = [
  'kitchen', 'laundry', 'av', 'computing', 'climate', 'tools', 'care', 'kids', 'smart', 'vehicle', 'furniture', 'collectible', 'other',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface Category { id: CategoryId; label: string }

export const CATEGORIES: Category[] = [
  { id: 'kitchen', label: 'Κουζίνα' },
  { id: 'laundry', label: 'Πλύσιμο & καθαριότητα' },
  { id: 'av', label: 'Εικόνα & ήχος' },
  { id: 'computing', label: 'Υπολογιστές & κινητά' },
  { id: 'climate', label: 'Κλιματισμός & θέρμανση' },
  { id: 'tools', label: 'Εργαλεία & κήπος' },
  { id: 'care', label: 'Προσωπική φροντίδα' },
  { id: 'kids', label: 'Παιδικά & παιχνίδια' },
  { id: 'smart', label: 'Έξυπνο σπίτι' },
  { id: 'vehicle', label: 'Όχημα & ποδήλατο' },
  { id: 'furniture', label: 'Έπιπλα' },
  { id: 'collectible', label: 'Συλλεκτικά & τέχνη' },
  { id: 'other', label: 'Άλλο' },
];

export const categoryById = (id: CategoryId): Category => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1]!;
