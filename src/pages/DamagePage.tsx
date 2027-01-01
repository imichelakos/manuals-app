/** Μια ζημιά: αιτία, πότε, τι έπαθε ζημιά, φωτογραφίες → PDF και κατάλογος για την ασφαλιστική. Αποθηκεύεται μόνη της. */
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { newId, displayName, type Attachment, type Item } from '@/domain/model';
import { damageKinds, damageTotal, type Damage, type DamageKind, type DamageLine } from '@/domain/damage';
import { amountInput, DEFAULT_CURRENCY, parseAmount } from '@/domain/currency';
import { today } from '@/domain/dates';
import { dialable } from '@/domain/policy';
import { deleteDamage, updateDamage, useDamages } from '@/data/damages';
import { blobStore } from '@/data/blobs';
import { usePolicies } from '@/data/policies';
import { useItems } from '@/data/library';
import { compareText, fmtDate, fmtMoney, t, tn } from '@/i18n';
import { saveFile } from '@/services/platform';
import { buildPdf, pdfName } from '@/services/pdf/build';
import { AutoField, ConfirmDelete, DOC_TYPES, FilePick, IMAGE_TYPES, Segmented } from '@/components/controls';
import { FileRow, storeFiles } from '@/components/FileRow';
import { useFileViewer } from '@/components/FileViewer';
import { PdfReady, type ReadyPdf } from '@/components/PdfReady';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { toastDeleted } from '@/components/undoDelete';
import { useCoverage } from '@/components/insurance/CoverageCard';
import { noticeText } from '@/components/insurance/DamageList';
import { damageAppendix, damageCsv, damageKindLabel, damageSpec, type DamageInput } from '@/components/insurance/insuranceDoc';
import { IconBack, IconCamera, IconCheck, IconPhone, IconPlus, IconUpload } from '@/components/icons';

export default function DamagePage() {
  const { id } = useParams();
  const d = useDamages().find((x) => x.id === id);
  const nav = useNavigate();
  const back = () => void nav('/insurance');
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        <button type="button" className="icon-btn -ml-2" onClick={back} aria-label={t('Πίσω στην ασφάλεια σπιτιού')}><IconBack className="text-2xl" /></button>
        {d && <ConfirmDelete label={t('Διαγραφή ζημιάς')} onConfirm={() => void deleteDamage(d.id).then(() => { toastDeleted(t('Η ζημιά διαγράφηκε'), d.id); back(); })} />}
      </div>
      <h1 className="pb-4 pt-1 text-[28px] font-extrabold leading-tight">{t('Δήλωση ζημιάς')}</h1>
      {d ? <DamageForm d={d} /> : <p className="text-ink-2">{t('Η καταγραφή δεν υπάρχει πια.')}</p>}
    </div>
  );
}

function DamageForm({ d }: { d: Damage }) {
  const items = useItems(), policies = usePolicies();
  const policy = policies.find((p) => p.id === d.policyId);
  const set = (patch: Partial<Damage>) => void updateDamage(d.id, (c) => ({ ...c, ...patch }));
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<ReadyPdf | null>(null);
  const input: DamageInput = { damage: d, items, policy, today: today() };
  const fileTitle = `${t('Δήλωση ζημιάς')} ${d.date}`;
  const create = async () => {
    setBusy(true);
    try { setMade({ pdf: await buildPdf((files) => damageSpec(input, files), damageAppendix(input)), name: pdfName(fileTitle), title: t('Δήλωση ζημιάς') }); }
    catch { toast(t('Το PDF δεν δημιουργήθηκε. Δοκίμασε ξανά.'), 'error'); } finally { setBusy(false); }
  };
  const notice = noticeText(d);
  const phone = policy ? dialable(policy.phone) : '';
  return (
    <div className="flex flex-col gap-4">
      <section className="card p-5" aria-label={t('Ειδοποίηση')}>
        {d.notified ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-[15px] font-semibold text-ok"><IconCheck className="mr-1.5 inline text-lg" />{t('Ειδοποιήθηκε η ασφαλιστική {d}', { d: fmtDate(d.notified) })}</p>
            <button type="button" className="btn btn-ghost min-h-9 px-3 text-sm" onClick={() => set({ notified: undefined })}>{t('Αναίρεση')}</button>
          </div>
        ) : (
          <>
            {notice && <p className="mb-3 rounded-2xl bg-warn-soft p-3.5 text-[15px] font-bold leading-snug text-warn">{notice}</p>}
            <p className="mb-3 text-[14px] leading-relaxed text-ink-2">{t('Ειδοποίησε πρώτα την ασφαλιστική και ρώτα τι χρειάζεται. Κράτα ό,τι έπαθε ζημιά και τις πρωτότυπες αποδείξεις.')}</p>
            {phone && <a href={`tel:${phone}`} className="btn btn-soft mb-2.5 w-full"><IconPhone className="text-xl" />{policy!.phone}</a>}
            <button type="button" className="btn btn-plain w-full" onClick={() => set({ notified: today() })}>{t('Την ειδοποίησα σήμερα')}</button>
          </>
        )}
      </section>

      <section className="card space-y-3 p-5" aria-label={t('Η ζημιά')}>
        <h2 className="section-title">{t('Η ζημιά')}</h2>
        <Segmented<DamageKind> label={t('Αιτία')} value={d.kind} onChange={(kind) => set({ kind })} options={damageKinds.map((k) => [k, damageKindLabel(k)])} />
        <div>
          <label className="label" htmlFor="dm-date">{t('Πότε το έμαθες')}</label>
          <input id="dm-date" type="date" className="input" max={today()} value={d.date} onChange={(e) => { if (e.target.value) set({ date: e.target.value }); }} />
        </div>
        {policies.length > 1 && (
          <div>
            <label className="label" htmlFor="dm-policy">{t('Ασφαλιστήριο')}</label>
            <select id="dm-policy" className="input" value={d.policyId ?? ''} onChange={(e) => set({ policyId: e.target.value || undefined })}>
              <option value="">—</option>
              {policies.map((p) => <option key={p.id} value={p.id}>{[p.company, p.number].filter(Boolean).join(' · ') || t('Ασφαλιστήριο')}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="dm-text">{t('Τι συνέβη;')}</label>
          <AutoField id="dm-text" multiline value={d.description} placeholder={t('π.χ. έσπασε σωλήνας στο μπάνιο')} onCommit={(v) => set({ description: v.slice(0, 5000) })} />
        </div>
      </section>

      <Lines d={d} items={items} />
      <Files d={d} />

      <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => void create()}>{busy ? t('Δημιουργία…') : t('Δημιουργία PDF')}</button>
      {d.lines.length > 0 && <button type="button" className="btn btn-plain w-full" onClick={() => void saveFile(damageCsv(input), pdfName(fileTitle).replace(/pdf$/, 'csv'))}>{t('Κατάλογος για Excel (CSV)')}</button>}
      {made && <PdfReady made={made} onClose={() => setMade(null)} />}
    </div>
  );
}

function Lines({ d, items }: { d: Damage; items: Item[] }) {
  const [picking, setPicking] = useState(false);
  const currency = d.currency ?? DEFAULT_CURRENCY;
  const patch = (fn: (lines: DamageLine[]) => DamageLine[]) => void updateDamage(d.id, (c) => ({ ...c, lines: fn(c.lines) }));
  const edit = (id: string, p: Partial<DamageLine>) => patch((all) => all.map((l) => (l.id === id ? { ...l, ...p } : l)));
  return (
    <section className="card p-5" aria-label={t('Τι έπαθε ζημιά')}>
      <h2 className="section-title">{t('Τι έπαθε ζημιά')}</h2>
      {d.lines.length > 0 && (
        <ul className="mt-3 space-y-2.5">
          {d.lines.map((l) => {
            const item = items.find((i) => i.id === l.itemId);
            const receipts = item?.attachments.filter((a) => a.kind === 'receipt').length ?? 0;
            return (
              <li key={l.id} className="rounded-2xl bg-surface-2 p-2.5">
                <div className="flex items-center gap-1">
                  <AutoField aria-label={t('Περιγραφή')} value={l.name} maxLength={300} placeholder={t('π.χ. χαλί σαλονιού')} onCommit={(v) => edit(l.id, { name: v.trim() })} />
                  <ConfirmDelete label={t('Αφαίρεση {name}', { name: l.name })} onConfirm={() => patch((all) => all.filter((x) => x.id !== l.id))} />
                </div>
                <div className="mt-2 flex items-center gap-2 pr-1.5">
                  <AutoField aria-label={t('Αξία: {name}', { name: l.name })} inputMode="decimal" placeholder={t('Αξία')} value={amountInput(l.amount)} onCommit={(v) => edit(l.id, { amount: parseAmount(v) ?? undefined })} />
                  <span className="text-[14px] font-semibold text-ink-2">{currency}</span>
                </div>
                <p className={`mt-1.5 px-1 text-[13px] ${receipts ? 'text-ink-2' : 'text-warn'}`}>{receipts ? tn(receipts, '{n} παραστατικό, μπαίνει στο PDF', '{n} παραστατικά, μπαίνουν στο PDF') : t('Χωρίς παραστατικό')}</p>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button type="button" className="btn btn-plain" onClick={() => setPicking(true)}><IconPlus className="text-xl" />{t('Προϊόντα')}</button>
        <button type="button" className="btn btn-plain" onClick={() => patch((all) => [...all, { id: newId(), name: '' }])}><IconPlus className="text-xl" />{t('Κάτι άλλο')}</button>
      </div>
      {d.lines.length > 0 && <p className="mt-4 flex justify-between border-t border-line pt-3 text-[16px] font-bold"><span>{t('Σύνολο')}</span><span className="tabular-nums">{fmtMoney(damageTotal(d), currency)}</span></p>}
      {picking && <PickItems d={d} items={items} onClose={() => setPicking(false)} />}
    </section>
  );
}

/** Επιλογή προϊόντων ανά χώρο. Το ποσό ξεκινά από την αξία που έχει το προϊόν στη σύγκριση και αλλάζει μετά ελεύθερα. */
function PickItems({ d, items, onClose }: { d: Damage; items: Item[]; onClose: () => void }) {
  const coverage = useCoverage();
  const already = new Set(d.lines.map((l) => l.itemId));
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const rooms = [...new Set(items.map((i) => i.room.trim()))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : compareText(a, b)));
  const add = () => {
    const currency = d.currency ?? DEFAULT_CURRENCY;
    const lines = items.filter((i) => picked.has(i.id)).map((i): DamageLine => {
      const v = coverage.currency === currency ? coverage.lines.find((l) => l.item.id === i.id) : undefined;
      return { id: newId(), itemId: i.id, name: displayName(i) || t('Χωρίς όνομα'), amount: v && (v.source === 'replacement' || v.source === 'purchase') ? v.amount : undefined };
    });
    void updateDamage(d.id, (c) => ({ ...c, lines: [...c.lines, ...lines] }));
    onClose();
  };
  return (
    <Sheet title={t('Ποια προϊόντα;')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={picked.size === 0} onClick={add}>{picked.size ? tn(picked.size, 'Προσθήκη {n} προϊόντος', 'Προσθήκη {n} προϊόντων') : t('Προσθήκη')}</button>}>
      {rooms.map((room) => {
        const list = items.filter((i) => i.room.trim() === room && !already.has(i.id));
        return list.length > 0 && (
          <fieldset key={room} className="mb-4">
            <legend className="section-title mb-1.5">{room || t('Χωρίς χώρο')}</legend>
            {list.map((i) => (
              <label key={i.id} className="flex min-h-12 items-center gap-3 border-b border-line py-2 text-[15px]">
                <input type="checkbox" className="size-5 shrink-0 accent-[var(--accent)]" checked={picked.has(i.id)} onChange={() => toggle(i.id)} />
                <span className="min-w-0 break-words font-semibold">{displayName(i) || t('Χωρίς όνομα')}</span>
              </label>
            ))}
          </fieldset>
        );
      })}
      {items.every((i) => already.has(i.id)) && <p className="py-6 text-center text-ink-2">{t('Δεν υπάρχουν άλλα προϊόντα.')}</p>}
    </Sheet>
  );
}

function Files({ d }: { d: Damage }) {
  const { open, viewer } = useFileViewer();
  const [busy, setBusy] = useState(false);
  const add = async (files: File[], origin: Attachment['origin']) => {
    setBusy(true);
    try {
      const added = await storeFiles(files, { kind: 'other', origin, fallbackName: t('Φωτογραφία') });
      if (added.length) await updateDamage(d.id, (c) => ({ ...c, attachments: [...c.attachments, ...added] }));
    } finally { setBusy(false); }
  };
  const remove = async (a: Attachment) => {
    await updateDamage(d.id, (c) => ({ ...c, attachments: c.attachments.filter((x) => x.id !== a.id) }));
    await blobStore.remove(a.thumbId ? [a.blobId, a.thumbId] : [a.blobId]);
  };
  return (
    <section className="card p-5" aria-label={t('Φωτογραφίες και έγγραφα')}>
      <h2 className="section-title">{t('Φωτογραφίες και έγγραφα')}</h2>
      {d.attachments.length > 0 && (
        <ul className="mt-3 space-y-2.5">
          {d.attachments.map((a) => (
            <FileRow key={a.id} a={a} title={a.name} onOpen={() => void open(a, { title: a.name })}>
              <ConfirmDelete label={t('Διαγραφή αρχείου {name}', { name: a.name })} onConfirm={() => void remove(a)} />
            </FileRow>
          ))}
        </ul>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <FilePick accept={IMAGE_TYPES} capture disabled={busy} className="btn btn-plain" onFiles={(f) => void add(f, 'scan')}><IconCamera className="text-xl" />{t('Κάμερα')}</FilePick>
        <FilePick accept={DOC_TYPES} multiple disabled={busy} className="btn btn-plain" onFiles={(f) => void add(f, 'import')}><IconUpload className="text-xl" />{t('Αρχείο')}</FilePick>
      </div>
      {busy && <p className="mt-2 text-center text-[13px] text-ink-3" role="status">{t('Αποθήκευση…')}</p>}
      {viewer}
    </section>
  );
}
