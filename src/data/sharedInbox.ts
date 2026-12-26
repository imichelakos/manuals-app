/**
 * Έγγραφα από την Κοινοποίηση που περιμένουν να μπουν σε προϊόν (services/sharedInbox). Διαβάζονται στην εκκίνηση και
 * κάθε φορά που η εφαρμογή επιστρέφει στο προσκήνιο («appforeground», AppViewController). Όταν έρθει κάτι νέο, ανοίγει
 * η ερώτηση «Νέο έγγραφο»· με «Αργότερα» κλείνει και μένει η υπενθύμιση στη Βιβλιοθήκη.
 * Ένα έγγραφο σβήνεται από τον κοινό χώρο ΜΟΝΟ αφού αποθηκευτεί στο προϊόν (`doneShared`) ή το σβήσει ο χρήστης.
 */
import { useSyncExternalStore } from 'react';
import { listShared, removeShared, sharedInboxAvailable, type SharedEntry } from '@/services/sharedInbox';

interface State { entries: SharedEntry[]; open: boolean }
let state: State = { entries: [], open: false };
const listeners = new Set<() => void>();
function set(patch: Partial<State>) { state = { ...state, ...patch }; listeners.forEach((l) => l()); }
export const useSharedInbox = (): State => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);

async function refresh() {
  const entries = await listShared().catch(() => state.entries);
  const known = new Set(state.entries.map((e) => e.id));
  set({ entries, open: entries.length > 0 && (state.open || entries.some((e) => !known.has(e.id))) });
}
export function startSharedInbox(): void {
  if (!sharedInboxAvailable) return;
  document.addEventListener('appforeground', () => void refresh());
  void refresh();
}
export const openSharedInbox = () => set({ open: true });
export const postponeSharedInbox = () => set({ open: false });

/** Το έγγραφο αποθηκεύτηκε (ή σβήστηκε από τον χρήστη): φεύγει από τον κοινό χώρο. */
export async function doneShared(id: string): Promise<void> {
  const entries = state.entries.filter((e) => e.id !== id);
  set({ entries, open: state.open && entries.length > 0 });
  await removeShared(id).catch(() => {});
}

/**
 * Παράδοση ενός εγγράφου σε άλλη οθόνη, που έχει ήδη τη σωστή ροή γι' αυτό: σάρωση (νέο προϊόν από PDF) ή παραστατικό
 * του προϊόντος (έλεγχος και προτάσεις πεδίων). Η οθόνη τη βλέπει στην πρώτη της
 * απόδοση (`peekHandoff`) και την κλείνει μόλις ξεκινήσει (`clearHandoff`), ώστε να μην ξαναγίνει.
 */
export type Handoff = { to: 'scan'; entryId: string; file: File } | { to: 'receipt'; entryId: string; file: File; itemId: string };
let handoff: Handoff | null = null;
export function handOver(h: Handoff): void { handoff = h; }
export const peekHandoff = (to: Handoff['to'], itemId?: string): Handoff | null =>
  (handoff?.to === to && (handoff.to === 'scan' || handoff.itemId === itemId) ? handoff : null);
export function clearHandoff(): void { handoff = null; }

/** Το προϊόν για το οποίο έγινε η τελευταία αναζήτηση εγχειριδίου: προτείνεται πρώτο. Μένει και μετά το κλείσιμο. */
const LAST = 'manuals-last-search-v1';
export function rememberSearch(itemId: string): void { try { localStorage.setItem(LAST, itemId); } catch { /* χωρίς πρόταση */ } }
export function lastSearchedItem(): string | null { try { return localStorage.getItem(LAST); } catch { return null; } }
