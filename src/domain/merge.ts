/**
 * Συγχώνευση δύο συνόλων εγγραφών (αυτή η συσκευή + ένα εισερχόμενο: αντίγραφο ασφαλείας ή άλλη συσκευή).
 * Κανόνας: ανά εγγραφή κερδίζει η πιο πρόσφατη αλλαγή (updatedAt). Σε ισοπαλία χρόνου με διαφορετικό περιεχόμενο κερδίζει
 * πάντα η ίδια εκδοχή σε κάθε συσκευή (σύγκριση του περιεχομένου), ώστε δύο συσκευές να καταλήγουν στο ίδιο αποτέλεσμα
 * με όποια σειρά κι αν συγχωνεύσουν. Οι διαγραφές ταξιδεύουν ως «ταφόπλακες» (deleted), άρα μια διαγραφή δεν
 * «ανασταίνεται» από παλιότερο αντίγραφο. Τον ίδιο κανόνα χρησιμοποιεί ο αυτόματος συγχρονισμός (data/syncEngine).
 */
import { blobIdsOf } from './model';
import type { LibraryRecord } from './records';

/** added / updated / kept: πόσες από τις εισερχόμενες που μετρά ο καλών (π.χ. μόνο προϊόντα, για το μήνυμα στον χρήστη) */
export interface MergeResult<T extends LibraryRecord> { records: T[]; added: number; updated: number; kept: number }

/** Σταθερή μορφή μιας εγγραφής για σύγκριση: JSON με τα κλειδιά ταξινομημένα, ανεξάρτητα από τη σειρά που γράφτηκαν. */
const canonical = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
    : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(',')}}`
    : JSON.stringify(v);
const fingerprint = (i: LibraryRecord) => canonical(i);
export const sameRecord = (a: LibraryRecord, b: LibraryRecord): boolean => a.updatedAt === b.updatedAt && fingerprint(a) === fingerprint(b);

/** Κερδίζει το `a` απέναντι στο `b`; Νεότερη αλλαγή, και σε ισοπαλία χρόνου το «μεγαλύτερο» περιεχόμενο. */
export const wins = (a: LibraryRecord, b: LibraryRecord): boolean =>
  a.updatedAt !== b.updatedAt ? a.updatedAt > b.updatedAt : fingerprint(a) > fingerprint(b);

export function mergeRecords<T extends LibraryRecord>(local: T[], incoming: T[], counted: (r: T) => boolean = () => true): MergeResult<T> {
  const byId = new Map(local.map((r) => [r.id, r]));
  let added = 0, updated = 0, kept = 0;
  for (const inc of incoming) {
    const cur = byId.get(inc.id);
    const n = counted(inc) ? 1 : 0;
    if (!cur) { byId.set(inc.id, inc); if (!inc.deleted) added += n; }
    else if (wins(inc, cur)) { byId.set(inc.id, inc); updated += n; }
    else kept += n;
  }
  return { records: [...byId.values()], added, updated, kept };
}

/** Εισερχόμενες ζωντανές εγγραφές που δεν θα εμφανιστούν, επειδή εδώ έχουν διαγραφεί αργότερα από την εκδοχή που έρχεται. */
export function buriedIn<T extends LibraryRecord>(local: T[], incoming: T[]): T[] {
  const graves = new Map(local.filter((r) => r.deleted).map((r) => [r.id, r]));
  return incoming.filter((r) => { const g = graves.get(r.id); return !r.deleted && !!g && !wins(r, g); });
}
/** Η εγγραφή ως νέα αλλαγή, νεότερη από τη διαγραφή της ακόμη κι αν εκείνη έγινε σε συσκευή με ρολόι μπροστά. */
export const revive = <T extends LibraryRecord>(record: T, grave: LibraryRecord | undefined, now: number): T =>
  ({ ...record, deleted: undefined, updatedAt: Math.max(now, (grave?.updatedAt ?? 0) + 1) });

/** Τύπος (MIME) κάθε αρχείου που αναφέρουν οι εγγραφές — τα bytes ταξιδεύουν χωρίς τύπο, ο τύπος είναι στα στοιχεία. */
export function blobMimes(records: LibraryRecord[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of records) for (const a of r.attachments ?? []) { m.set(a.blobId, a.mime); if (a.thumbId) m.set(a.thumbId, 'image/jpeg'); if (a.original) m.set(a.original.blobId, 'image/jpeg'); }
  return m;
}

/** Αναγνωριστικά αρχείων (blobs) που χρησιμοποιούν οι ζωντανές εγγραφές — ό,τι άλλο υπάρχει στην αποθήκη είναι ορφανό. */
export function referencedBlobs(records: LibraryRecord[]): Set<string> {
  const ids = new Set<string>();
  for (const r of records) if (!r.deleted) for (const a of r.attachments ?? []) for (const id of blobIdsOf(a)) ids.add(id);
  return ids;
}
