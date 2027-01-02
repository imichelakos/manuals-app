/**
 * Αρχεία του προϊόντος: το ψηφιακό εγχειρίδιο και τα παραστατικά αγοράς (σάρωση με την κάμερα ή εισαγωγή αρχείου).
 * Κοινή γραμμή αρχείου (AttachmentRow, πάνω στο components/FileRow) και κοινή προσθήκη (addFiles) για όλα τα είδη.
 */
import { useEffect, useRef, useState } from 'react';
import type { Attachment, AttachmentKind, Item } from '@/domain/model';
import { blobIdsOf, hasDigitalManual } from '@/domain/model';
import { manualSharing } from '@/domain/twins';
import { checkReceipt } from '@/domain/receiptHints';
import { receiptFields, type ReceiptFields, type ReceiptSource } from '@/domain/receiptFields';
import { today } from '@/domain/dates';
import { updateItem, useItems } from '@/data/library';
import { clearHandoff, doneShared, peekHandoff } from '@/data/sharedInbox';
import { blobStore } from '@/data/blobs';
import { dropFiles } from '@/data/records';
import { readReceipt } from '@/services/receiptReader';
import { useFileViewer } from '@/components/FileViewer';
import { t } from '@/i18n';
import { AutoField, ConfirmDelete, DOC_TYPES, FilePick } from '@/components/controls';
import { Sheet } from '@/components/Sheet';
import { shareManual } from '@/components/shareManual';
import { toast } from '@/components/Toast';
import { IconCamera, IconCheck, IconPencil, IconRecycle, IconSearch, IconUpload } from '@/components/icons';
import { FileRow, storeFiles } from '@/components/FileRow';
import { CameraPick } from '@/components/CameraPick';
import { ReceiptItems } from './ReceiptItems';
import { ReceiptLines, type ReceiptReading } from './ReceiptReading';
import { getSettings, lastCurrency } from '@/data/settings';

/** Αποθηκεύει αρχεία ως συνημμένα του προϊόντος· επιστρέφει όσα μπήκαν. Τα σφάλματα εμφανίζονται ως μήνυμα. */
export async function addFiles(itemId: string, files: File[], kind: AttachmentKind, origin: Attachment['origin'], sourceUrl?: string): Promise<Attachment[]> {
  const added = await storeFiles(files, { kind, origin, sourceUrl, fallbackName: kind === 'receipt' ? t('Παραστατικό') : t('Εγχειρίδιο') });
  if (added.length) await updateItem(itemId, (c) => ({ ...c, attachments: [...c.attachments, ...added] }));
  if (added.length && kind === 'manual') await shareManual([itemId]);
  return added;
}

async function removeAttachment(itemId: string, a: Attachment) {
  await updateItem(itemId, (c) => ({ ...c, attachments: c.attachments.filter((x) => x.id !== a.id) }));
  await dropFiles(blobIdsOf(a));
}

/** τίτλοι που προτείνονται για συμπληρωματικά έγγραφα (μέχρι να γράψει ο χρήστης δικό του) */
const otherTitles = () => [t('Δήλωση συμμόρφωσης'), t('Οδηγίες εγκατάστασης'), t('Φύλλο σέρβις'), t('Πιστοποιητικό εγγύησης')];
const EXT = /\.(pdf|jpg)$/i;
/** τίτλος χωρίς κατάληξη (η κατάληξη μένει στο όνομα: χρειάζεται όταν το αρχείο ανοίγει ή μοιράζεται) */
const titleOf = (name: string) => name.replace(EXT, '');
const genericName = (name: string) => titleOf(name) === t('Έγγραφο') || /^scan-\d{8}-\d{6}$/.test(titleOf(name));
/** νέος τίτλος → όνομα αρχείου με την ίδια κατάληξη, χωρίς χαρακτήρες που δεν επιτρέπονται σε ονόματα αρχείων */
const renamed = (name: string, title: string) => `${[...title].map((ch) => (ch.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(ch) ? ' ' : ch)).join('').trim().slice(0, 120) || t('Έγγραφο')}${name.match(EXT)?.[0] ?? ''}`;

/**
 * Το αντίγραφο με τις σημειώσεις (QuickLook) μπαίνει ως νέο έγγραφο στα «Άλλα έγγραφα», με τον τίτλο του αρχικού (ή το
 * είδος του, αν το όνομα είναι αυτόματο) και «(με σημειώσεις)»· το αρχικό μένει όπως ήταν.
 */
async function addMarkedCopy(itemId: string, a: Attachment, marked: Blob) {
  // αυτόματο όνομα («scan-…», «Έγγραφο») → το είδος του εγγράφου, ώστε ο τίτλος να διαβάζεται και να χωρά
  const base = !genericName(a.name) ? titleOf(a.name) : a.kind === 'receipt' ? t('Παραστατικό') : a.kind === 'manual' ? t('Εγχειρίδιο') : t('Έγγραφο');
  const name = renamed(a.name, t('{title} (με σημειώσεις)', { title: base }));
  const added = await addFiles(itemId, [new File([marked], name, { type: marked.type })], 'other', a.origin);
  if (added.length) toast(t('Το αντίγραφο με τις σημειώσεις μπήκε στα «Άλλα έγγραφα».'));
}

/**
 * Γραμμή αρχείου: πάτημα οπουδήποτε → άνοιγμα (ίδιο σε όλη την καρτέλα, όπως και στους συνδέσμους)· κάτω από τον τίτλο,
 * η σημείωση ως κείμενο. Με `editable`, το μολύβι ανοίγει τα «Στοιχεία εγγράφου» (τίτλος, προτάσεις, σημείωση)·
 * `askDetails`: ανοίγουν μόνα τους μόλις μπει το έγγραφο, για να δοθεί τίτλος (απόφαση 24/11/2026).
 */
function AttachmentRow({ itemId, a, editable = false, askDetails = false, onAsked }: {
  itemId: string; a: Attachment; editable?: boolean; askDetails?: boolean; onAsked?: () => void;
}) {
  const { open: view, viewer } = useFileViewer();
  const [details, setDetails] = useState(false);
  const showDetails = editable && (details || askDetails);
  const closeDetails = () => { setDetails(false); onAsked?.(); };
  // άλλα έγγραφα: τίτλος χωρίς κατάληξη (κενός όσο είναι γενικός)· εγχειρίδιο / παραστατικό: το όνομα του αρχείου όπως πριν
  const title = editable ? (genericName(a.name) ? '' : titleOf(a.name)) : a.name;
  const open = async () => {
    const marked = await view(a, { title: titleOf(a.name), editable: true });
    if (marked) await addMarkedCopy(itemId, a, marked);
  };
  return (
    <FileRow a={a} title={title} onOpen={() => void open()}>
      {editable && (
        <button type="button" className="icon-btn" onClick={() => setDetails(true)} aria-label={t('Στοιχεία εγγράφου {name}', { name: title || t('Έγγραφο') })}>
          <IconPencil className="text-xl" />
        </button>
      )}
      <ConfirmDelete label={t('Διαγραφή αρχείου {name}', { name: a.name })} onConfirm={() => void removeAttachment(itemId, a)} />
      {showDetails && <DocDetails itemId={itemId} a={a} onClose={closeDetails} />}
      {viewer}
    </FileRow>
  );
}

/** «Στοιχεία εγγράφου»: τίτλος (προτάσεις ή ελεύθερος) και σημείωση· αποθηκεύονται μόλις αλλάξουν. */
function DocDetails({ itemId, a, onClose }: { itemId: string; a: Attachment; onClose: () => void }) {
  const patch = (p: Partial<Attachment>) => void updateItem(itemId, (c) => ({ ...c, attachments: c.attachments.map((x) => (x.id === a.id ? { ...x, ...p } : x)) }));
  return (
    <Sheet title={t('Στοιχεία εγγράφου')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" onClick={onClose}>{t('Τέλος')}</button>}>
      <label className="block text-[13px] font-semibold text-ink-2" htmlFor="doc-title">{t('Τίτλος εγγράφου')}</label>
      <AutoField id="doc-title" value={genericName(a.name) ? '' : titleOf(a.name)} placeholder={t('Τίτλος εγγράφου')}
        className="input mt-1.5" onCommit={(v) => patch({ name: renamed(a.name, v) })} />
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {otherTitles().map((x) => <button key={x} type="button" className="chip min-h-8 px-3 text-[13px]" onClick={() => patch({ name: renamed(a.name, x) })}>{x}</button>)}
      </div>
      <label className="mt-4 block text-[13px] font-semibold text-ink-2" htmlFor="doc-note">{t('Σημείωση (προαιρετική)')}</label>
      <AutoField id="doc-note" value={a.note ?? ''} placeholder={t('Π.χ. σέρβις από το κατάστημα')}
        className="input mt-1.5" onCommit={(v) => patch({ note: v.trim() || undefined })} />
    </Sheet>
  );
}

export function ManualSection({ item, onFind }: { item: Item; onFind: () => void }) {
  const manuals = item.attachments.filter((a) => a.kind === 'manual');
  const has = hasDigitalManual(item), items = useItems();
  // υπάρχει ήδη σε ίδιο προϊόν (π.χ. μπήκε πριν από αυτό, ή ο χρήστης το αναίρεσε): δεν χρειάζεται νέα εύρεση
  const inTwin = !has && manualSharing(item, items).length > 0;
  const recycled = item.paper === 'recycled';
  const setPaper = (paper: Item['paper']) => void updateItem(item.id, (c) => ({ ...c, paper }));
  return (
    <section className="card p-5">
      <h2 className="section-title">{t('Ψηφιακό εγχειρίδιο')}</h2>
      {has ? (
        <ul className="mt-3 space-y-2.5">{manuals.map((a) => <AttachmentRow key={a.id} itemId={item.id} a={a} />)}</ul>
      ) : (
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Δεν έχεις ακόμη το ψηφιακό. Βρες το και κράτα το εδώ, για να μη χρειάζεσαι το χαρτί.')}</p>
      )}
      {inTwin && (
        <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => void shareManual([item.id])}>
          <IconCheck className="text-xl" />{t('Υπάρχει σε ίδιο προϊόν: βάλ’ το κι εδώ')}
        </button>
      )}
      <button type="button" className={`btn mt-3 w-full ${has || inTwin ? 'btn-plain' : 'btn-primary'}`} onClick={onFind}>
        <IconSearch className="text-xl" />{has ? t('Προσθήκη ή αναζήτηση άλλου') : t('Βρες το ψηφιακό εγχειρίδιο')}
      </button>

      <div className={`mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-2xl p-3.5 ${recycled ? 'bg-ok-soft text-ok' : 'bg-surface-2'}`}>
        <span className="text-3xl"><IconRecycle /></span>
        <div className="min-w-40 flex-1">
          <p className="text-[15px] font-bold">{recycled ? t('Το έντυπο ανακυκλώθηκε') : has ? t('Έτοιμο για ανακύκλωση') : t('Κράτα το έντυπο προς το παρόν')}</p>
          <p className={`text-[13px] leading-snug ${recycled ? '' : 'text-ink-2'}`}>
            {recycled ? t('Μπράβο — ένα χαρτί λιγότερο στο συρτάρι.') : has ? t('Έχεις το ψηφιακό. Το χαρτί μπορεί να πάει στην ανακύκλωση.') : t('Μέχρι να αποθηκεύσεις το ψηφιακό.')}
          </p>
        </div>
        {recycled
          ? <button type="button" className="btn min-h-10 grow bg-surface px-4 py-1 text-sm text-ink xs:grow-0" onClick={() => setPaper('kept')}>{t('Αναίρεση')}</button>
          : <button type="button" className="btn btn-primary min-h-10 grow px-4 py-1 text-sm xs:grow-0" disabled={!has} onClick={() => { setPaper('recycled'); toast(t('Σημειώθηκε ως ανακυκλωμένο')); }}><IconCheck className="text-base" />{t('Το ανακύκλωσα')}</button>}
      </div>
    </section>
  );
}

/** reading: ό,τι διαβάστηκε από το τελευταίο παραστατικό· ζει στην καρτέλα, γιατί οι προτάσεις φαίνονται σε άλλες ενότητες */
export function ReceiptSection({ item, reading, onReading, onSeeFields }: {
  item: Item; reading?: Omit<ReceiptReading, 'itemId'>; onReading: (r: Omit<ReceiptReading, 'itemId'> | null) => void; onSeeFields: () => void;
}) {
  const items = useItems();
  const receipts = item.attachments.filter((a) => a.kind === 'receipt');
  // παραστατικό που ήρθε από την Κοινοποίηση για αυτό το προϊόν: ίδιος έλεγχος και ίδιες προτάσεις, μόλις ανοίξει η καρτέλα
  const [incoming] = useState(() => peekHandoff('receipt', item.id));
  const [busy, setBusy] = useState(incoming !== null);
  // αρχεία που δεν μοιάζουν με παραστατικό: περιμένουν απάντηση του χρήστη πριν αποθηκευτούν
  const [doubt, setDoubt] = useState<{ files: File[]; origin: Attachment['origin']; found: ReceiptFields | null; sharedId?: string } | null>(null);
  const [phase, setPhase] = useState<'check' | 'save'>(incoming ? 'check' : 'save');

  const store = async (files: File[], origin: Attachment['origin'], found: ReceiptFields | null, sharedId?: string) => {
    setPhase('save');
    const added = await addFiles(item.id, files, 'receipt', origin);
    if (!added.length) return;
    onReading(found && { fields: found, receiptId: added[0]!.id }); // μόνο προτάσεις· ο χρήστης αποφασίζει
    if (sharedId) await doneShared(sharedId);
  };

  // firstPage: η εικόνα της 1ης σελίδας όταν το αρχείο είναι PDF του σαρωτή· sharedId: ήρθε από την Κοινοποίηση
  const add = (files: File[], origin: Attachment['origin'], firstPage?: Blob | null) => {
    setBusy(true);
    setDoubt(null);
    setPhase('check');
    return check(files, origin, firstPage);
  };
  const fieldsOf = (r: ReceiptSource) => receiptFields(r, {
    today: today(), name: item.name, brand: item.brand, model: item.model,
    knownStores: items.flatMap((i) => i.purchase.store ?? []), currency: lastCurrency(getSettings()),
  });
  /** αποθηκευμένο παραστατικό, για όσα δεν συμπληρώθηκαν την πρώτη φορά */
  const readAgain = async (a: Attachment) => {
    setBusy(true);
    setPhase('check');
    try {
      const blob = await blobStore.get(a.blobId), r = blob && await readReceipt([new File([blob], a.name, { type: a.mime })]);
      if (r) onReading({ fields: fieldsOf(r), receiptId: a.id }); else toast(t('Το παραστατικό δεν μπόρεσε να διαβαστεί εδώ.'), 'error');
    } finally { setBusy(false); }
  };
  const check = async (files: File[], origin: Attachment['origin'], firstPage?: Blob | null, sharedId?: string) => {
    try {
      const r = await readReceipt(files, firstPage);
      const found = r && fieldsOf(r);
      // δεν μοιάζει με παραστατικό → ερώτηση πριν από την αποθήκευση· χωρίς κείμενο (π.χ. PDF στο web) δεν ρωτάμε
      if (r && !checkReceipt(`${r.main}\n${r.digits}`, today()).likely) { setDoubt({ files, origin, found, sharedId }); return; }
      await store(files, origin, found, sharedId);
    } finally { setBusy(false); }
  };
  const confirmDoubt = async () => {
    if (!doubt) return;
    const d = doubt;
    setDoubt(null);
    setBusy(true);
    try { await store(d.files, d.origin, d.found, d.sharedId); } finally { setBusy(false); }
  };

  const section = useRef<HTMLElement>(null);
  const started = useRef(false);
  useEffect(() => {
    if (!incoming || started.current) return;
    started.current = true;
    clearHandoff();
    section.current?.scrollIntoView({ block: 'center' });
    void check([incoming.file], 'import', null, incoming.entryId);
  });

  return (
    <section ref={section} className="card p-5">
      <h2 className="section-title">{t('Παραστατικό αγοράς')}</h2>
      {receipts.length === 0
        ? <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Κράτα την απόδειξη ή το τιμολόγιο: χρειάζεται για την εγγύηση.')}</p>
        : <ul className="mt-3 space-y-2.5">{receipts.map((a) => <AttachmentRow key={a.id} itemId={item.id} a={a} />)}</ul>}
      {doubt && (
        <div className="mt-3 rounded-2xl bg-warn-soft p-3.5 text-warn" role="alert">
          <p className="text-[14px] font-semibold">{t('Δεν μοιάζει με παραστατικό αγοράς')}</p>
          <p className="mt-0.5 text-[13px] leading-snug">{t('Δεν βρέθηκε ημερομηνία μαζί με ποσό ή στοιχεία απόδειξης. Να αποθηκευτεί παρ’ όλα αυτά;')}</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" className="btn btn-plain min-h-10 flex-1 bg-surface text-ink" onClick={() => setDoubt(null)}>{t('Άκυρο')}</button>
            <button type="button" className="btn btn-primary min-h-10 flex-1" onClick={() => void confirmDoubt()}>{t('Αποθήκευση')}</button>
          </div>
        </div>
      )}
      {!reading && !doubt && receipts.length > 0 && (
        <div className="mt-2 flex flex-col items-start">
          {receipts.map((a) => <button key={a.id} type="button" disabled={busy} className="btn btn-ghost min-h-9 max-w-full px-1 text-left text-sm" onClick={() => void readAgain(a)}><IconSearch className="shrink-0 text-base" /><span className="min-w-0 truncate">{receipts.length > 1 ? t('Διάβασε ξανά: {name}', { name: a.name }) : t('Διάβασε ξανά τα στοιχεία')}</span></button>)}
        </div>
      )}
      {reading && <ReceiptItems key={`i-${reading.receiptId}`} item={item} fields={reading.fields} receiptId={reading.receiptId} onDone={() => onReading(null)} />}
      {reading && <ReceiptLines item={item} fields={reading.fields} onSeeFields={onSeeFields} onClose={() => onReading(null)} />}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <CameraPick mode="document" disabled={busy || !!doubt} onCapture={(c) => void add(c.files, 'scan', c.firstPage)} className="btn btn-plain"><IconCamera className="text-xl" />{t('Σάρωση')}</CameraPick>
        <FilePick accept={DOC_TYPES} multiple disabled={busy || !!doubt} onFiles={(f) => void add(f, 'import')} className="btn btn-plain"><IconUpload className="text-xl" />{t('Αρχείο')}</FilePick>
      </div>
      {busy && <p className="mt-2 text-center text-[13px] text-ink-3" role="status">{phase === 'check' ? t('Έλεγχος του παραστατικού…') : t('Αποθήκευση…')}</p>}
    </section>
  );
}

/** Συμπληρωματικά έγγραφα (δήλωση συμμόρφωσης, φύλλο σέρβις, οδηγίες εγκατάστασης…): σάρωση ή αρχείο, με τίτλο και σημείωση. */
export function OtherDocsSection({ item }: { item: Item }) {
  const docs = item.attachments.filter((a) => a.kind === 'other');
  const [busy, setBusy] = useState(false);
  /** το έγγραφο που μόλις μπήκε: ανοίγουν τα στοιχεία του, για να δοθεί τίτλος */
  const [fresh, setFresh] = useState<string | null>(null);
  const add = async (files: File[], origin: Attachment['origin']) => {
    setBusy(true);
    try {
      // ο τίτλος αρχίζει γενικός («Έγγραφο»): ο χρήστης διαλέγει από τις προτάσεις ή γράφει δικό του
      const added = await addFiles(item.id, files.map((f) => new File([f], t('Έγγραφο'), { type: f.type })), 'other', origin);
      if (added.length === 1) setFresh(added[0]!.id);
    } finally { setBusy(false); }
  };
  return (
    <section className="card p-5">
      <h2 className="section-title">{t('Άλλα έγγραφα')}</h2>
      {docs.length === 0
        ? <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Δήλωση συμμόρφωσης, φύλλο σέρβις, οδηγίες εγκατάστασης — ό,τι άλλο συνοδεύει το προϊόν.')}</p>
        : <ul className="mt-3 space-y-2.5">{docs.map((a) => <AttachmentRow key={a.id} itemId={item.id} a={a} editable askDetails={a.id === fresh} onAsked={() => setFresh(null)} />)}</ul>}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <CameraPick mode="document" disabled={busy} onCapture={(c) => void add(c.files, 'scan')} className="btn btn-plain"><IconCamera className="text-xl" />{t('Σάρωση')}</CameraPick>
        <FilePick accept={DOC_TYPES} multiple disabled={busy} onFiles={(f) => void add(f, 'import')} className="btn btn-plain"><IconUpload className="text-xl" />{t('Αρχείο')}</FilePick>
      </div>
      {busy && <p className="mt-2 text-center text-[13px] text-ink-3" role="status">{t('Αποθήκευση…')}</p>}
    </section>
  );
}
