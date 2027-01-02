/**
 * Μηχανή συγχρονισμού: φέρνει τη βιβλιοθήκη αυτής της συσκευής και τον πάροχο στην ίδια κατάσταση. Δεν ξέρει τίποτα για
 * iCloud, IndexedDB ή οθόνη — όλα της δίνονται (πάροχος, βιβλιοθήκη, αρχεία, μνήμη), ώστε να δοκιμάζεται με ψεύτικα.
 *
 * Ένας κύκλος:
 *  1. ΚΑΤΕΒΑΣΜΑ αλλαγών από το τελευταίο σημάδι → συγχώνευση με τον κανόνα του domain/merge.
 *  2. ΑΡΧΕΙΑ που αναφέρουν οι εγγραφές και λείπουν από τη συσκευή → κατέβασμα.
 *  3. ΑΝΕΒΑΣΜΑ όσων εγγραφών διαφέρουν από ό,τι ξέρουμε ότι έχει ο πάροχος — πρώτα τα αρχεία τους, μετά τα στοιχεία,
 *     ώστε καμία συσκευή να μη δει εγγραφή που δείχνει σε αρχείο που δεν έχει ανέβει.
 *  4. ΚΑΘΑΡΙΣΜΑ αρχείων στον πάροχο που δεν ανήκουν πια σε καμία εγγραφή.
 *
 * Σύγκλιση: όταν μια εισερχόμενη εκδοχή ΧΑΝΕΙ από την τοπική, η εγγραφή μένει «προς ανέβασμα» και η τοπική εκδοχή
 * ξαναστέλνεται — έτσι ο πάροχος καταλήγει πάντα στη νικήτρια, όποια συσκευή κι αν έγραψε τελευταία.
 */
import { parseRecord, type LibraryRecord } from '@/domain/records';
import { blobMimes, referencedBlobs, sameRecord } from '@/domain/merge';
import { SyncError, type SyncMemo, type SyncProvider } from './sync';

export interface LocalLibrary {
  /** όλες οι εγγραφές, μαζί με ταφόπλακες */
  records(): LibraryRecord[];
  /** συγχώνευση εισερχόμενων με τον κανόνα του domain/merge (και καθάρισμα τοπικών αρχείων που δεν χρειάζονται πια) */
  merge(incoming: LibraryRecord[]): Promise<unknown>;
}
export interface LocalBlobs {
  put(id: string, blob: Blob): Promise<void>;
  get(id: string): Promise<Blob | null>;
  keys(): Promise<string[]>;
}
export interface MemoStore { load(): Promise<SyncMemo>; save(m: SyncMemo): Promise<void> }

export interface SyncDeps {
  provider: SyncProvider; library: LocalLibrary; blobs: LocalBlobs; memo: MemoStore; now?: () => number;
  /** αρχεία μεγαλύτερα από αυτό δεν ανεβαίνουν (μένουν μόνο στη συσκευή που τα έχει)· χωρίς τιμή, κανένα όριο */
  maxBlobBytes?: number;
}

/** Πόσες εγγραφές ανά αίτημα ανεβάσματος και πόσα bytes στοιχείων (τα όρια του παρόχου είναι μεγαλύτερα — βλ. services/icloud). */
const PUSH_MAX_RECORDS = 50;
const PUSH_MAX_BYTES = 500_000;

export function pushBatches(items: LibraryRecord[]): LibraryRecord[][] {
  const out: LibraryRecord[][] = [];
  let cur: LibraryRecord[] = [], size = 0;
  for (const i of items) {
    const bytes = JSON.stringify(i).length;
    if (cur.length && (cur.length >= PUSH_MAX_RECORDS || size + bytes > PUSH_MAX_BYTES)) { out.push(cur); cur = []; size = 0; }
    cur.push(i);
    size += bytes;
  }
  if (cur.length) out.push(cur);
  return out;
}

export interface SyncReport { pulled: number; pushed: number; blobsDown: number; blobsUp: number; blobsRemoved: number; blobsTooBig: number }

/** Ένας πλήρης κύκλος. Πετά SyncError· ό,τι ολοκληρώθηκε πριν από το σφάλμα έχει ήδη αποθηκευτεί στη μνήμη. */
export async function syncOnce({ provider, library, blobs, memo: store, now = Date.now, maxBlobBytes = Infinity }: SyncDeps): Promise<SyncReport> {
  const memo = await store.load();
  const report: SyncReport = { pulled: 0, pushed: 0, blobsDown: 0, blobsUp: 0, blobsRemoved: 0, blobsTooBig: 0 };
  const account = await provider.account();
  if (account === null) throw new SyncError('no-account');
  // άλλος λογαριασμός: η βιβλιοθήκη δεν ανεβαίνει σιωπηλά στον χώρο κάποιου άλλου — χρειάζεται νέα απόφαση του χρήστη
  if (memo.account !== undefined && memo.account !== account) throw new SyncError('account-changed');
  memo.account = account;
  const uploaded = new Set(memo.uploaded);
  /** Ό,τι θυμόμαστε για τον πάροχο δεν ισχύει πια (κενός χώρος, ληγμένο σημάδι): ελέγχεται από την αρχή. */
  const distrust = async () => {
    memo.cursor = null;
    memo.pushed = {};
    const there = new Set(uploaded.size ? await provider.existingBlobs([...uploaded]) : []);
    for (const id of uploaded) if (!there.has(id)) uploaded.delete(id);
  };
  const save = () => store.save({ ...memo, uploaded: [...uploaded] });

  // 1. κατέβασμα
  let expiredOnce = false;
  for (;;) {
    let page;
    try { page = await provider.pull(memo.cursor); }
    catch (e) {
      // ληγμένο σημάδι: μία φορά από την αρχή (η συγχώνευση αντέχει να ξαναδεί τα ίδια)
      if (e instanceof SyncError && e.code === 'cursor-expired' && !expiredOnce) { expiredOnce = true; await distrust(); continue; }
      throw e;
    }
    // είχαμε ανεβάσει και τώρα δεν υπάρχει τίποτα (νέο περιβάλλον CloudKit, επαναφορά iCloud Keychain): ξανανεβαίνουν όλα
    if (page.cursor === '' && (memo.cursor || Object.keys(memo.pushed).length)) await distrust();
    // ό,τι έρχεται από τον πάροχο είναι ανέλεγκτο: περνά από το σχήμα, τα άκυρα αγνοούνται
    const incoming = page.records.flatMap((raw) => parseRecord(raw) ?? []);
    if (incoming.length) {
      const ids = new Set(incoming.map((i) => i.id));
      const before = referencedBlobs(library.records().filter((r) => ids.has(r.id)));
      await library.merge(incoming);
      // αρχείο που άφησε μια εγγραφή αλλά κρατά άλλη (κοινό εγχειρίδιο): η άλλη συσκευή ίσως το έσβησε από τον πάροχο
      const after = referencedBlobs(library.records().filter((r) => ids.has(r.id))), used = referencedBlobs(library.records());
      for (const id of before) if (!after.has(id) && used.has(id)) uploaded.delete(id);
      const local = new Map(library.records().map((i) => [i.id, i]));
      for (const inc of incoming) {
        const cur = local.get(inc.id);
        // ίδια εκδοχή εδώ και στον πάροχο → τίποτα να σταλεί· αλλιώς (κέρδισε η τοπική) μένει προς ανέβασμα
        if (cur && sameRecord(cur, inc)) { memo.pushed[inc.id] = inc.updatedAt; continue; }
        delete memo.pushed[inc.id];
        // η άλλη συσκευή μπορεί να έχει ήδη σβήσει από τον πάροχο αρχεία που η νικήτρια εκδοχή κρατά: ξανανεβαίνουν
        if (cur) for (const id of referencedBlobs([cur])) uploaded.delete(id);
      }
      report.pulled += incoming.length;
    }
    memo.cursor = page.cursor || null;
    await save();
    if (!page.more) break;
  }

  // 2. αρχεία που λείπουν από τη συσκευή
  const have = new Set(await blobs.keys());
  const mimes = blobMimes(library.records());
  for (const id of referencedBlobs(library.records())) {
    if (have.has(id)) continue;
    const b = await provider.getBlob(id);
    if (!b) continue; // δεν έχει ανέβει ακόμη από την άλλη συσκευή: στον επόμενο κύκλο
    await blobs.put(id, new Blob([b], { type: mimes.get(id) ?? '' }));
    have.add(id);
    uploaded.add(id);
    report.blobsDown++;
  }
  await save();

  // 3. ανέβασμα
  const tooBig = new Set<string>();
  const upload = async (records: LibraryRecord[]) => {
    for (const id of referencedBlobs(records)) {
      if (uploaded.has(id) || tooBig.has(id)) continue;
      const b = await blobs.get(id);
      if (!b) continue;
      if (b.size > maxBlobBytes) { tooBig.add(id); continue; }
      await provider.putBlob(id, b);
      uploaded.add(id);
      report.blobsUp++;
      await save();
    }
  };
  const dirty = library.records().filter((i) => memo.pushed[i.id] !== i.updatedAt);
  for (const batch of pushBatches(dirty)) {
    await upload(batch);
    await provider.push(batch);
    for (const i of batch) memo.pushed[i.id] = i.updatedAt;
    report.pushed += batch.length;
    await save();
  }

  // αρχεία που λείπουν από τον πάροχο ενώ η εγγραφή τους είναι ήδη εκεί (π.χ. τα έσβησε άλλη συσκευή)
  await upload(library.records());
  report.blobsTooBig = tooBig.size;

  // 4. αρχεία του παρόχου που δεν ανήκουν πια σε καμία εγγραφή
  const used = referencedBlobs(library.records());
  const orphans = [...uploaded].filter((id) => !used.has(id));
  if (orphans.length) {
    await provider.removeBlobs(orphans);
    for (const id of orphans) uploaded.delete(id);
    report.blobsRemoved = orphans.length;
  }

  memo.lastSync = now();
  await save();
  return report;
}
