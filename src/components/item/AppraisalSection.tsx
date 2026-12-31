/** Καρτέλα προϊόντος → «Εκτιμήσεις αξίας»: πόσο άξιζε, πότε, κατά ποιον, και το έγγραφο της εκτίμησης (domain/appraisal). */
import { useState } from 'react';
import { updateItem } from '@/data/library';
import { getSettings, lastCurrency, setSettings } from '@/data/settings';
import { appraisalsOf, growthOf, withAppraisal, withoutAppraisal } from '@/domain/appraisal';
import { amountInput, COMMON_CURRENCIES, currencyOf, parseAmount, purchaseCurrency } from '@/domain/currency';
import { today } from '@/domain/dates';
import { newId, type Appraisal, type Item } from '@/domain/model';
import { fmtDate, fmtMoney, t } from '@/i18n';
import { CameraPick } from '@/components/CameraPick';
import { ConfirmDelete, DOC_TYPES, FilePick } from '@/components/controls';
import { storeFiles } from '@/components/FileRow';
import { useFileViewer } from '@/components/FileViewer';
import { IconBell, IconCamera, IconFile, IconPlus, IconUpload } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { ValueChart, type ChartPoint } from '@/components/charts/ValueChart';
import { growthText } from './growthText';

const REMIND_MONTHS = 36;
export function AppraisalSection({ item }: { item: Item }) {
  const [sheet, setSheet] = useState<'new' | 'remind' | null>(null);
  const { open, viewer } = useFileViewer();
  const list = appraisalsOf(item), g = growthOf(item), { price, date } = item.purchase;
  // ένα νόμισμα κάθε φορά, της νεότερης εκτίμησης
  const points: ChartPoint[] = [
    ...(price !== undefined && date && currencyOf(item.purchase) === list[0]?.currency ? [{ key: 'bought', date, amount: price, label: t('Αγορά') }] : []),
    ...list.filter((a) => a.currency === list[0]!.currency).reverse().map((a) => ({ key: a.id, date: a.date, amount: a.amount, label: a.by || t('Εκτίμηση') })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="card p-5" aria-label={t('Εκτιμήσεις αξίας')}>
      <h2 className="section-title">{t('Εκτιμήσεις αξίας')}</h2>
      {!list.length && <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Για αντικείμενα που μπορεί να ανεβαίνουν σε αξία. Κράτα κάθε εκτίμηση με ημερομηνία και έγγραφο: χρειάζεται στην ασφάλεια και στην πώληση.')}</p>}
      {list[0] && (
        <>
          <p className="mt-2 text-[30px] font-extrabold leading-tight">{fmtMoney(list[0].amount, list[0].currency)}</p>
          {g && <p className={`text-[15px] font-semibold ${g.amount > 0 ? 'text-ok' : 'text-ink-2'}`}>{growthText(g.amount, g.ratio, g.currency)} <span className="font-normal text-ink-2">{g.fromPurchase ? t('από την αγορά') : t('από την πρώτη εκτίμηση')}</span></p>}
          {points.length > 1 && <ValueChart points={points} currency={list[0].currency} label={t('Πορεία αξίας')} />}
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {list.map((a) => {
              const file = item.attachments.find((x) => x.id === a.fileId);
              return (
                <li key={a.id} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold tabular-nums">{fmtMoney(a.amount, a.currency)}</p>
                    <p className="break-words text-[13px] leading-snug text-ink-2">{[fmtDate(a.date), a.by, a.note].filter(Boolean).join(' · ')}</p>
                  </div>
                  {file && <button type="button" className="icon-btn text-accent" aria-label={t('Άνοιγμα {name}', { name: file.name })} onClick={() => void open(file, { title: t('Εκτίμηση') })}><IconFile className="text-xl" /></button>}
                  <ConfirmDelete label={t('Διαγραφή εκτίμησης {name}', { name: fmtDate(a.date) })} onConfirm={() => void updateItem(item.id, (c) => withoutAppraisal(c, a.id))} />
                </li>
              );
            })}
            {price !== undefined && <li className="flex items-baseline justify-between gap-3 py-2.5 text-[14px] text-ink-2"><span>{t('Αγορά')}{date && ` · ${fmtDate(date)}`}</span><span className="tabular-nums">{fmtMoney(price, currencyOf(item.purchase))}</span></li>}
          </ul>
        </>
      )}
      <div className="mt-3 flex flex-col gap-2.5">
        <button type="button" className="btn btn-soft w-full" onClick={() => setSheet('new')}><IconPlus className="text-xl" />{t('Νέα εκτίμηση')}</button>
        {list.length > 0 && !item.gone && <button type="button" className="btn btn-ghost w-full" onClick={() => setSheet('remind')}><IconBell className="text-xl" />{t('Υπενθύμιση για νέα εκτίμηση')}</button>}
      </div>
      {sheet === 'new' && <AppraisalSheet item={item} onClose={() => setSheet(null)} />}
      {sheet === 'remind' && <TaskSheet preset={{ itemId: item.id, kind: 'maintenance', title: t('Νέα εκτίμηση αξίας'), repeatMonths: REMIND_MONTHS }} onClose={() => setSheet(null)} />}
      {viewer}
    </section>
  );
}

function AppraisalSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(() => appraisalsOf(item)[0]?.currency ?? purchaseCurrency(item.purchase, lastCurrency(getSettings())));
  const [date, setDate] = useState(() => today());
  const [by, setBy] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<{ file: File; origin: 'scan' | 'import' } | null>(null);
  const [busy, setBusy] = useState(false);
  const value = parseAmount(amount);
  const save = async () => {
    if (!value || !date) return;
    setBusy(true);
    const added = file ? await storeFiles([new File([file.file], `${t('Εκτίμηση')} ${date}.${file.file.type === 'application/pdf' ? 'pdf' : 'jpg'}`, { type: file.file.type })], { kind: 'other', origin: file.origin, fallbackName: t('Εκτίμηση') }) : [];
    if (file && !added.length) { setBusy(false); return; } // το μήνυμα του σφάλματος έχει ήδη εμφανιστεί
    const a: Appraisal = { id: newId(), date, amount: value, currency, by: by.trim() || undefined, note: note.trim() || undefined, fileId: added[0]?.id };
    setSettings({ currency });
    await updateItem(item.id, (c) => withAppraisal({ ...c, attachments: [...c.attachments, ...added] }, a));
    onClose();
  };
  return (
    <Sheet title={t('Νέα εκτίμηση')} onClose={onClose} footer={<button type="button" className="btn btn-primary w-full" disabled={busy || !value || !date} onClick={() => void save()}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      <div className="space-y-3.5">
        <div>
          <label className="label" htmlFor="a-amount">{t('Αξία')}</label>
          <div className="flex gap-1.5">
            <input id="a-amount" className="input min-w-0" inputMode="decimal" autoComplete="off" value={amount} placeholder={amountInput(appraisalsOf(item)[0]?.amount)} onChange={(e) => setAmount(e.target.value)} />
            <select aria-label={t('Νόμισμα')} className="input w-24 shrink-0 px-2" value={currency} onChange={(e) => setCurrency(e.target.value)}>{[...new Set([currency, ...COMMON_CURRENCIES])].map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </div>
        </div>
        <div><label className="label" htmlFor="a-date">{t('Πότε')}</label><input id="a-date" type="date" className="input" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><label className="label" htmlFor="a-by">{t('Ποιος την έκανε (προαιρετικά)')}</label><input id="a-by" className="input" maxLength={300} value={by} placeholder={t('π.χ. εκτιμητής, οίκος δημοπρασιών')} onChange={(e) => setBy(e.target.value)} /></div>
        <div><label className="label" htmlFor="a-note">{t('Σημείωση (προαιρετικά)')}</label><input id="a-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <div>
          <p className="label">{t('Έγγραφο (προαιρετικά)')}</p>
          {file && <p className="mb-2 rounded-2xl bg-ok-soft p-3 text-[14px] font-semibold text-ok">{t('Θα μπει στα «Άλλα έγγραφα».')}</p>}
          <div className="grid grid-cols-2 gap-2.5">
            <CameraPick mode="document" disabled={busy} onCapture={(c) => setFile({ file: c.files[0]!, origin: 'scan' })} className="btn btn-plain"><IconCamera className="text-xl" />{t('Σάρωση')}</CameraPick>
            <FilePick accept={DOC_TYPES} disabled={busy} onFiles={(f) => setFile({ file: f[0]!, origin: 'import' })} className="btn btn-plain"><IconUpload className="text-xl" />{t('Αρχείο')}</FilePick>
          </div>
        </div>
        <p className="text-[13px] leading-relaxed text-ink-2">{t('Ρώτα την ασφαλιστική σου αν καλύπτει τέτοια αντικείμενα και με ποιο όριο.')}</p>
      </div>
    </Sheet>
  );
}
