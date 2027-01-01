/**
 * Αντίγραφο ασφαλείας: ΕΝΑ αρχείο .zip με τα στοιχεία (manifest.json) και όλα τα αρχεία (files/<blobId>).
 * Χρησιμεύει και για μεταφορά σε άλλη συσκευή: η εισαγωγή ΣΥΓΧΩΝΕΥΕΙ (δεν αντικαθιστά), με τον κανόνα του domain/merge.
 *
 * Το αρχείο που εισάγεται είναι άγνωστης προέλευσης: ελέγχονται μέγεθος, μορφή, κάθε εγγραφή (domain/records), και
 * περνούν μόνο τα αρχεία που αναφέρει κάποια εγγραφή του αντιγράφου.
 *
 * Η εξαγωγή είναι πάντα κρυπτογραφημένη με κωδικό του χρήστη (data/backupCrypto): το .zip μπαίνει ολόκληρο μέσα σε ένα
 * αρχείο .mbackup. Η εισαγωγή δέχεται και τα παλιά, μη κρυπτογραφημένα .zip.
 */
import type { Zippable } from 'fflate';
import { z } from 'zod';
import { isItem, parseRecord, type LibraryRecord } from '@/domain/records';
import { blobMimes, buriedIn, referencedBlobs, revive, type MergeResult } from '@/domain/merge';
import { allRecords, mergeRecords } from './records';
import { blobStore } from './blobs';
import { BackupCryptoError, decryptBackup, encryptBackup, isEncryptedBackup } from './backupCrypto';

export const BACKUP_FORMAT = 'manuals-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_EXTENSION = 'mbackup';
const MAX_BYTES = 2 * 1024 ** 3; // 2 GB: πάνω από αυτό δεν χωρά αξιόπιστα στη μνήμη ενός κινητού
const MAX_ITEMS = 20_000;

const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.number().int(),
  items: z.array(z.unknown()).max(MAX_ITEMS),
});

export class BackupError extends Error {
  constructor(public code: 'too-big' | 'not-backup' | 'newer-version' | 'needs-password' | 'bad-password') { super(code); }
}

/** Κρυπτογραφημένο αντίγραφο (ο κωδικός ελέγχεται για ισχύ στην οθόνη — domain/password). */
export async function exportBackup(password: string): Promise<Blob> {
  return new Blob([await encryptBackup(await zipLibrary(), password)], { type: 'application/octet-stream' });
}

async function zipLibrary(): Promise<Uint8Array<ArrayBuffer>> {
  const { strToU8, zipSync } = await import('fflate'); // μόνο όταν χρειαστεί: όχι στο αρχείο εκκίνησης
  const items = allRecords(); // όλα τα είδη· το όνομα «items» στο manifest μένει για τα παλιά αντίγραφα
  const tree: Zippable = {
    'manifest.json': strToU8(JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: Date.now(), items })),
  };
  for (const id of referencedBlobs(items)) {
    const b = await blobStore.get(id);
    // level 0: PDF και JPEG είναι ήδη συμπιεσμένα — η επανασυμπίεση μόνο καθυστερεί
    if (b) tree[`files/${id}`] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
  }
  return zipSync(tree) as Uint8Array<ArrayBuffer>;
}

/** Θέλει κωδικό αυτό το αρχείο; (κρυπτογραφημένο αντίγραφο) */
export async function backupNeedsPassword(file: Blob): Promise<boolean> {
  return isEncryptedBackup(new Uint8Array(await file.slice(0, 64).arrayBuffer()));
}

/** Μόνο τα συνημμένα που ήρθαν μαζί με τα bytes τους· μικρογραφία που λείπει απλώς αφαιρείται. */
const withBytes = <A extends { blobId: string; thumbId?: string; original?: { blobId: string } }>(list: A[], entries: Record<string, Uint8Array>): A[] =>
  list.filter((a) => entries[`files/${a.blobId}`]).map((a) => (a.thumbId && !entries[`files/${a.thumbId}`] ? { ...a, thumbId: undefined } : a))
    .map((a) => (a.original && !entries[`files/${a.original.blobId}`] ? { ...a, original: undefined } : a));

export interface ImportResult extends MergeResult<LibraryRecord> { skipped: number }

/**
 * Εισαγωγή. `choose`: το αντίγραφο έχει εγγραφές που ο χρήστης έχει σβήσει εδώ αργότερα· επιστρέφει τα id όσων θέλει πίσω.
 * Οι υπόλοιπες μένουν σβησμένες.
 */
export async function importBackup(file: Blob, choose: (deleted: LibraryRecord[]) => Promise<ReadonlySet<string>>, password?: string): Promise<ImportResult> {
  if (file.size > MAX_BYTES) throw new BackupError('too-big');
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (isEncryptedBackup(bytes)) {
    if (!password) throw new BackupError('needs-password');
    try { bytes = await decryptBackup(bytes, password); } catch (e) {
      throw new BackupError(e instanceof BackupCryptoError && e.code === 'unsupported' ? 'newer-version' : 'bad-password');
    }
  }
  const { strFromU8, unzipSync } = await import('fflate');
  let entries: Record<string, Uint8Array>;
  try { entries = unzipSync(bytes); } catch { throw new BackupError('not-backup'); }
  const raw = entries['manifest.json'];
  if (!raw) throw new BackupError('not-backup');
  let json: unknown;
  try { json = JSON.parse(strFromU8(raw)); } catch { throw new BackupError('not-backup'); }
  const head = z.object({ format: z.literal(BACKUP_FORMAT), version: z.number().int() }).safeParse(json);
  if (!head.success) throw new BackupError('not-backup');
  if (head.data.version > BACKUP_VERSION) throw new BackupError('newer-version');
  const manifest = manifestSchema.safeParse(json);
  if (!manifest.success) throw new BackupError('not-backup');

  // εγγραφή που δεν περνά το σχήμα παραλείπεται (οι υπόλοιπες εισάγονται)· συνημμένο χωρίς τα bytes του αφαιρείται
  const found: LibraryRecord[] = [];
  let skipped = 0;
  for (const r of manifest.data.items) {
    const rec = parseRecord(r);
    if (!rec) { skipped++; continue; }
    // ανά είδος, ώστε ο τύπος των συνημμένων να μένει του είδους
    found.push(isItem(rec) ? { ...rec, attachments: withBytes(rec.attachments, entries) } : rec.attachments ? { ...rec, attachments: withBytes(rec.attachments, entries) } : rec);
  }
  const buried = new Set(buriedIn(allRecords(), found).map((r) => r.id));
  const back = buried.size ? await choose(found.filter((r) => buried.has(r.id))) : buried;
  const graves = new Map(allRecords().map((r) => [r.id, r]));
  const records = found.filter((r) => !buried.has(r.id) || back.has(r.id)).map((r) => (buried.has(r.id) ? revive(r, graves.get(r.id), Date.now()) : r));
  // πρώτα τα αρχεία, μετά τα στοιχεία: μια εγγραφή δεν δείχνει ποτέ σε αρχείο που δεν έχει γραφτεί
  const mimes = blobMimes(records);
  for (const id of referencedBlobs(records)) {
    const bytes = entries[`files/${id}`];
    if (bytes) await blobStore.put(id, new Blob([bytes.slice().buffer], { type: mimes.get(id) ?? 'application/octet-stream' }));
  }
  return { ...(await mergeRecords(records)), skipped };
}
