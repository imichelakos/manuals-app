/**
 * «Ασφάλεια σπιτιού»: τα ασφαλιστήρια του χρήστη. Κάθε ένα δείχνει τα στοιχεία του και ανοίγει σε φόρμα με «Επεξεργασία»
 * (όπως τα «Στοιχεία» του προϊόντος)· κάθε αλλαγή αποθηκεύεται μόνη της.
 */
import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Attachment } from '@/domain/model';
import { dialable, policyState, type Policy } from '@/domain/policy';
import { today } from '@/domain/dates';
import { amountInput, COMMON_CURRENCIES, DEFAULT_CURRENCY, parseAmount } from '@/domain/currency';
import { addPolicy, deletePolicy, updatePolicy, usePolicies } from '@/data/policies';
import { blobStore } from '@/data/blobs';
import { remindersSupported } from '@/data/reminderRuntime';
import { lastCurrency, setSettings, useSettings } from '@/data/settings';
import { useWide } from '@/hooks/useWide';
import { fmtDate, fmtMoney, t, tn } from '@/i18n';
import { AutoField, ConfirmDelete, DOC_TYPES, FilePick, Segmented } from '@/components/controls';
import { CoverageCard } from '@/components/insurance/CoverageCard';
import { DamageList } from '@/components/insurance/DamageList';
import { CameraPick } from '@/components/CameraPick';
import { FileRow, storeFiles } from '@/components/FileRow';
import { useFileViewer } from '@/components/FileViewer';
import { toastDeleted } from '@/components/undoDelete';
import { IconBack, IconCamera, IconPhone, IconPlus, IconShield, IconUpload } from '@/components/icons';

export default function InsurancePage() {
  const policies = usePolicies();
  const nav = useNavigate();
  const wide = useWide();
  const [editing, setEditing] = useState<string | null>(null);
  const add = async () => setEditing((await addPolicy()).id);
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      {!wide && <button type="button" className="icon-btn -ml-2" onClick={() => void nav('/')} aria-label={t('Πίσω στη βιβλιοθήκη')}><IconBack className="text-2xl" /></button>}
      <h1 className="pb-4 pt-1 text-[28px] font-extrabold leading-tight">{t('Ασφάλεια σπιτιού')}</h1>
      <div className="flex flex-col gap-4">
        {policies.length === 0 && (
          <div className="card p-6 text-center">
            <IconShield className="mx-auto text-5xl text-accent" />
            <p className="mt-3 text-[17px] font-bold">{t('Το ασφαλιστήριο, εκεί που θα το βρεις')}</p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{t('Αριθμός συμβολαίου, τηλέφωνο ζημιών και υπενθύμιση πριν λήξει. Μένουν κρυπτογραφημένα στη συσκευή σου.')}</p>
          </div>
        )}
        {policies.map((p) => (
          <section key={p.id} className="card p-5" aria-label={p.company || t('Ασφαλιστήριο')}>
            {editing === p.id ? <PolicyForm p={p} onDone={() => setEditing(null)} /> : <PolicySummary p={p} onEdit={() => setEditing(p.id)} />}
          </section>
        ))}
        {policies.length > 0 && !editing && <CoverageCard />}
        {policies.length > 0 && !editing && <DamageList />}
        <button type="button" className={`btn w-full ${policies.length ? 'btn-plain' : 'btn-primary'}`} onClick={() => void add()}>
          <IconPlus className="text-xl" />{policies.length ? t('Άλλο ασφαλιστήριο') : t('Προσθήκη ασφαλιστηρίου')}
        </button>
      </div>
    </div>
  );
}

function PolicySummary({ p, onEdit }: { p: Policy; onEdit: () => void }) {
  const { reminders } = useSettings();
  const { state, daysLeft } = policyState(p, today());
  const money = (n: number | undefined) => (n === undefined ? '' : fmtMoney(n, p.currency ?? DEFAULT_CURRENCY));
  const rows: [string, string][] = [
    [t('Αριθμός'), p.number], [t('Κεφάλαιο περιεχομένου'), money(p.contents)], [t('Απαλλαγή'), money(p.deductible)],
    [t('Σε πρώτο κίνδυνο'), p.firstLoss === undefined ? '' : p.firstLoss ? t('Ναι') : t('Όχι')],
  ];
  const tone = state === 'active' ? 'bg-ok-soft text-ok' : state === 'expiring' ? 'bg-warn-soft text-warn' : state === 'expired' ? 'bg-bad-soft text-bad' : 'bg-surface-2 text-ink-2';
  const phone = dialable(p.phone);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 break-words text-lg font-bold">{p.company || t('Ασφαλιστήριο')}</h2>
        <button type="button" className="btn btn-ghost -my-2 -mr-3 min-h-9 px-3 text-sm" onClick={onEdit}>{t('Επεξεργασία')}</button>
      </div>
      <p className={`mt-3 rounded-2xl p-3.5 text-[15px] font-bold ${tone}`}>
        {!p.until ? t('Συμπλήρωσε τη λήξη για υπενθύμιση')
          : state === 'expired' ? t('Έληξε {d}', { d: fmtDate(p.until) })
            : <>{t('Λήγει {d}', { d: fmtDate(p.until) })}{state === 'expiring' && ` · ${daysLeft === 0 ? t('σήμερα') : tn(daysLeft!, 'σε {n} ημέρα', 'σε {n} ημέρες')}`}</>}
      </p>
      {p.until && remindersSupported && !reminders && (
        <p className="mt-2 text-[13px] text-ink-2">{t('Οι υπενθυμίσεις είναι κλειστές.')} <Link to="/settings" className="font-semibold text-accent">{t('Άνοιγμα στις Ρυθμίσεις')}</Link></p>
      )}
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-ink-2">{k}</dt><dd className={`min-w-0 break-words ${v ? 'font-semibold' : 'text-ink-3'}`}>{v || '—'}</dd></div>
        ))}
      </dl>
      {phone && <a href={`tel:${phone}`} className="btn btn-soft mt-4 w-full"><IconPhone className="text-xl" />{t('Δήλωση ζημιάς: {phone}', { phone: p.phone })}</a>}
      {p.notes && <p className="mt-3 whitespace-pre-line break-words text-[14px] leading-relaxed text-ink-2">{p.notes}</p>}
      <PolicyFiles p={p} />
    </>
  );
}

function PolicyForm({ p, onDone }: { p: Policy; onDone: () => void }) {
  const id = useId();
  const settings = useSettings();
  const set = (patch: Partial<Policy>) => void updatePolicy(p.id, (c) => ({ ...c, ...patch }));
  const currency = p.currency ?? lastCurrency(settings);
  const text = (key: 'company' | 'number' | 'phone', label: string, extra?: { inputMode?: 'tel'; placeholder?: string }) => (
    <div>
      <label className="label" htmlFor={`${id}-${key}`}>{label}</label>
      <AutoField id={`${id}-${key}`} value={p[key]} {...extra} maxLength={300} onCommit={(v) => set({ [key]: v.trim() })} />
    </div>
  );
  // το νόμισμα γράφεται μαζί με το ποσό: ό,τι έβλεπε ο χρήστης όταν το πληκτρολόγησε
  const money = (key: 'contents' | 'deductible', label: string) => (
    <div>
      <label className="label" htmlFor={`${id}-${key}`}>{label}</label>
      <AutoField id={`${id}-${key}`} inputMode="decimal" value={amountInput(p[key])} onCommit={(v) => set({ [key]: parseAmount(v) ?? undefined, currency })} />
    </div>
  );
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-title">{t('Ασφαλιστήριο')}</h2>
        <button type="button" className="btn btn-ghost -my-2 -mr-3 min-h-9 px-3 text-sm" onClick={onDone}>{t('Τέλος')}</button>
      </div>
      <div className="mt-3 space-y-3">
        {text('company', t('Εταιρεία'))}
        {text('number', t('Αριθμός συμβολαίου'))}
        <div>
          <label className="label" htmlFor={`${id}-until`}>{t('Λήξη')}</label>
          <input id={`${id}-until`} type="date" className="input" value={p.until ?? ''} onChange={(e) => set({ until: e.target.value || undefined })} />
        </div>
        {text('phone', t('Τηλέφωνο ζημιών'), { inputMode: 'tel' })}
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-3">
          {money('contents', t('Κεφάλαιο περιεχομένου'))}
          <select aria-label={t('Νόμισμα')} className="input px-2" value={currency}
            onChange={(e) => { setSettings({ currency: e.target.value }); set({ currency: e.target.value }); }}>
            {[...new Set([currency, ...COMMON_CURRENCIES])].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        {money('deductible', t('Απαλλαγή'))}
        <div>
          <p className="label">{t('Σε πρώτο κίνδυνο')}</p>
          <Segmented label={t('Σε πρώτο κίνδυνο')} value={p.firstLoss === undefined ? 'unknown' : p.firstLoss ? 'yes' : 'no'}
            onChange={(v) => set({ firstLoss: v === 'unknown' ? undefined : v === 'yes' })}
            options={[['yes', t('Ναι')], ['no', t('Όχι')], ['unknown', t('Δεν ξέρω')]]} />
          <p className="mt-1.5 text-[13px] leading-snug text-ink-2">{t('Το γράφει το συμβόλαιο. Αν ναι, η αποζημίωση δεν μειώνεται αναλογικά όταν η αξία των πραγμάτων σου είναι μεγαλύτερη από το κεφάλαιο.')}</p>
        </div>
        <div>
          <label className="label" htmlFor={`${id}-notes`}>{t('Σημειώσεις')}</label>
          <AutoField id={`${id}-notes`} multiline value={p.notes} onCommit={(v) => set({ notes: v.trim().slice(0, 5000) })} />
        </div>
      </div>
      <PolicyFiles p={p} />
      <div className="mt-4 flex justify-end">
        <ConfirmDelete label={t('Διαγραφή ασφαλιστηρίου')} onConfirm={() => void deletePolicy(p.id).then(() => { toastDeleted(t('Το ασφαλιστήριο διαγράφηκε'), p.id); onDone(); })} />
      </div>
    </>
  );
}

function PolicyFiles({ p }: { p: Policy }) {
  const [busy, setBusy] = useState(false);
  const { open, viewer } = useFileViewer();
  const add = async (files: File[], origin: Attachment['origin']) => {
    setBusy(true);
    try {
      const added = await storeFiles(files, { kind: 'other', origin, fallbackName: t('Ασφαλιστήριο') });
      if (added.length) await updatePolicy(p.id, (c) => ({ ...c, attachments: [...c.attachments, ...added] }));
    } finally { setBusy(false); }
  };
  const remove = async (a: Attachment) => {
    await updatePolicy(p.id, (c) => ({ ...c, attachments: c.attachments.filter((x) => x.id !== a.id) }));
    await blobStore.remove(a.thumbId ? [a.blobId, a.thumbId] : [a.blobId]);
  };
  return (
    <div className="mt-4">
      <p className="label">{t('Το συμβόλαιο')}</p>
      {p.attachments.length > 0 && (
        <ul className="mb-3 space-y-2.5">
          {p.attachments.map((a) => (
            <FileRow key={a.id} a={a} title={a.name} onOpen={() => void open(a, { title: a.name })}>
              <ConfirmDelete label={t('Διαγραφή αρχείου {name}', { name: a.name })} onConfirm={() => void remove(a)} />
            </FileRow>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <CameraPick mode="document" disabled={busy} onCapture={(c) => void add(c.files, 'scan')} className="btn btn-plain"><IconCamera className="text-xl" />{t('Σάρωση')}</CameraPick>
        <FilePick accept={DOC_TYPES} multiple disabled={busy} onFiles={(f) => void add(f, 'import')} className="btn btn-plain"><IconUpload className="text-xl" />{t('Αρχείο')}</FilePick>
      </div>
      {busy && <p className="mt-2 text-center text-[13px] text-ink-3" role="status">{t('Αποθήκευση…')}</p>}
      {viewer}
    </div>
  );
}
