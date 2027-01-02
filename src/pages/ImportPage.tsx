/**
 * Ρυθμίσεις → «Εισαγωγή από άλλη εφαρμογή»: αρχείο CSV → τι θα μπει και πού πάει κάθε στήλη → προϊόντα, με αναίρεση.
 * Το αρχείο διαβάζεται στη συσκευή. Τίποτα δεν γράφεται πριν πατηθεί το κουμπί στο τέλος.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { addItems, removeItems, useAllItems } from '@/data/library';
import { lastCurrency, useSettings } from '@/data/settings';
import { decodeCsv, isSpreadsheetFile, MAX_CSV_BYTES, parseCsv } from '@/domain/csvParse';
import { displayName } from '@/domain/model';
import { dateOrder, headerRow, importFields, planImport, suggestTargets, tableOf, type ColumnTarget, type DateOrder, type ImportField } from '@/domain/productImport';
import { categoryById } from '@/domain/categories';
import { fmtDate, fmtMoney, getLang, t, tn, userLanguages } from '@/i18n';
import { shareManual } from '@/components/shareManual';
import { FilePick, Segmented, Switch } from '@/components/controls';
import { PageBack } from '@/components/PageBack';
import { IconCheck, IconUpload } from '@/components/icons';

const SHOWN = 5;
const fieldLabel = (f: ImportField): string => ({
  name: t('Όνομα'), brand: t('Μάρκα'), model: t('Μοντέλο'), serial: t('Σειριακός αριθμός'), category: t('Κατηγορία'), room: t('Χώρος'), tags: t('Ετικέτες'),
  date: t('Ημερομηνία αγοράς'), store: t('Κατάστημα'), price: t('Τιμή'), value: t('Αξία αντικατάστασης'), currency: t('Νόμισμα'), warrantyUntil: t('Λήξη εγγύησης'),
  warrantyMonths: t('Εγγύηση σε μήνες'), quantity: t('Ποσότητα'), ean: 'Barcode', notes: t('Σημειώσεις'),
})[f];

interface Source { name: string; rows: string[][]; header: number }

export default function ImportPage() {
  const nav = useNavigate();
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<string[] | null>(null);
  const read = async (file: File) => {
    setError('');
    if (file.size > MAX_CSV_BYTES) { setError(t('Το αρχείο είναι πολύ μεγάλο.')); return; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isSpreadsheetFile(bytes)) { setError(t('Αυτό είναι αρχείο Excel ή Numbers. Αποθήκευσέ το πρώτα ως CSV και δοκίμασε ξανά.')); return; }
    const rows = parseCsv(decodeCsv(bytes, getLang() === 'el' ? 'windows-1253' : 'windows-1252'));
    if (rows.length < 2 || rows[0]!.length < 2) { setError(t('Δεν βρήκα πίνακα σε αυτό το αρχείο. Χρειάζεται CSV με μία γραμμή για κάθε προϊόν.')); return; }
    setSource({ name: file.name, rows, header: headerRow(rows) });
  };
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <PageBack label={source ? t('Πίσω') : t('Πίσω στις ρυθμίσεις')} onBack={() => { if (source && !added) setSource(null); else void nav('/settings'); }} />
      <h1 className="pb-3 pt-1 text-[28px] font-extrabold leading-tight">{t('Εισαγωγή από άλλη εφαρμογή')}</h1>
      {added ? <Done ids={added} onUndone={() => { setAdded(null); setSource(null); }} />
        : source ? <Review key={source.name + source.header} source={source} onHeader={(header) => setSource({ ...source, header })} onAdded={setAdded} />
          : <Choose error={error} onFile={(f) => void read(f)} />}
    </div>
  );
}

function Choose({ error, onFile }: { error: string; onFile: (f: File) => void }) {
  const guide: [string, string][] = [
    ['Under My Roof', 'Options → Export → Export Items to CSV'],
    ['Sortly', 'Reports → Inventory Summary → Export → Spreadsheet → CSV'],
    ['Excel, Numbers, Google Sheets', t('Αποθήκευση ή εξαγωγή ως CSV.')],
    [t('Άλλη εφαρμογή'), t('Ψάξε στις ρυθμίσεις της για εξαγωγή σε CSV.')],
  ];
  return (
    <>
      <p className="pb-4 text-[15px] leading-relaxed text-ink-2">{t('Φέρε τα προϊόντα σου από άλλη εφαρμογή ή από λογιστικό φύλλο, με αρχείο CSV. Θα δεις τι θα μπει πριν προστεθεί οτιδήποτε.')}</p>
      <FilePick accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" onFiles={(f) => onFile(f[0]!)} className="btn btn-primary w-full"><IconUpload className="text-xl" />{t('Διάλεξε αρχείο CSV')}</FilePick>
      {error && <p role="alert" className="mt-3 rounded-2xl bg-warn-soft p-3.5 text-[15px] text-warn">{error}</p>}
      <section className="card mt-4 p-5" aria-label={t('Πού θα το βρεις')}>
        <h2 className="section-title">{t('Πού θα το βρεις')}</h2>
        <dl className="mt-2 space-y-3">{guide.map(([app, how]) => <div key={app}><dt className="text-[15px] font-semibold">{app}</dt><dd className="text-[14px] leading-snug text-ink-2">{how}</dd></div>)}</dl>
        <p className="mt-4 border-t border-line pt-3 text-[13px] leading-relaxed text-ink-2">{t('Οι φωτογραφίες και τα έγγραφα δεν περιλαμβάνονται σε αρχείο CSV: τα προσθέτεις μετά. Το αρχείο διαβάζεται στη συσκευή σου.')}</p>
      </section>
    </>
  );
}

function Review({ source, onHeader, onAdded }: { source: Source; onHeader: (row: number) => void; onAdded: (ids: string[]) => void }) {
  const library = useAllItems(), currency = lastCurrency(useSettings());
  const table = useMemo(() => tableOf(source.rows, source.header), [source]);
  const [targets, setTargets] = useState<ColumnTarget[]>(() => suggestTargets(table));
  const [chosenOrder, setOrder] = useState<DateOrder>(userLanguages()[0] === 'en-US' ? 'mdy' : 'dmy');
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const dates = targets.flatMap((x, i) => (x === 'date' || x === 'warrantyUntil' ? table.rows.map((r) => r[i]!) : []));
  const found = dateOrder(dates), order = found ?? chosenOrder;
  const plan = planImport(table, library, { targets, order, currency, now, quantityLabel: t('Ποσότητα') });
  const items = again ? [...plan.items, ...plan.existing] : plan.items;
  const save = async () => { setBusy(true); await addItems(items); await shareManual(items.map((i) => i.id)); onAdded(items.map((i) => i.id)); };
  const example = dates.find((d) => /^\d{1,2}\D\d{1,2}\D\d/.test(d));
  return (
    <div className="flex flex-col gap-4">
      <section className="card p-5" aria-label={t('Τι θα μπει')}>
        <h2 className="text-[20px] font-bold leading-tight">{tn(items.length, '{n} προϊόν θα προστεθεί', '{n} προϊόντα θα προστεθούν')}</h2>
        <p className="mt-0.5 break-words text-[13px] text-ink-2">{source.name}</p>
        {plan.existing.length > 0 && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line p-3.5">
            <p className="text-[14px] leading-snug">{tn(plan.existing.length, '{n} υπάρχει ήδη στη βιβλιοθήκη σου.', '{n} υπάρχουν ήδη στη βιβλιοθήκη σου.')} <span className="font-semibold">{again ? t('Με διπλή εισαγωγή.') : t('Χωρίς διπλή εισαγωγή.')}</span></p>
            <Switch label={t('Πρόσθεσε και όσα υπάρχουν ήδη')} on={again} onChange={setAgain} />
          </div>
        )}
        {plan.ignored > 0 && <p className="mt-2 text-[13px] text-ink-2">{tn(plan.ignored, '{n} γραμμή χωρίς προϊόν αγνοείται.', '{n} γραμμές χωρίς προϊόν αγνοούνται.')}</p>}
        <ul className="mt-2 divide-y divide-line">
          {items.slice(0, SHOWN).map((i) => (
            <li key={i.id} className="py-2.5">
              <p className="break-words text-[15px] font-semibold">{displayName(i) || t('Χωρίς όνομα')}</p>
              <p className="break-words text-[13px] leading-snug text-ink-2">
                {[i.name && [i.brand, i.model].filter(Boolean).join(' '), i.room, i.category !== 'other' && t(categoryById(i.category).label), i.purchase.date && fmtDate(i.purchase.date), i.purchase.price !== undefined && fmtMoney(i.purchase.price, i.purchase.currency!)].filter(Boolean).join(' · ')}
              </p>
            </li>
          ))}
        </ul>
        {items.length > SHOWN && <p className="border-t border-line pt-2.5 text-[13px] text-ink-2">{t('και άλλα {n}', { n: items.length - SHOWN })}</p>}
      </section>

      {found === null && (
        <section className="card p-5" aria-label={t('Ημερομηνίες')}>
          <h2 className="section-title">{t('Ημερομηνίες')}</h2>
          <p className="mb-3 mt-1 text-[15px] leading-relaxed">{t('Το «{date}» διαβάζεται με δύο τρόπους. Τι γράφει πρώτα το αρχείο;', { date: example ?? '' })}</p>
          <Segmented<DateOrder> label={t('Ημερομηνίες')} value={order} onChange={setOrder} options={[['dmy', t('Την ημέρα')], ['mdy', t('Τον μήνα')]]} />
        </section>
      )}

      <section className="card p-5" aria-label={t('Πού πάει κάθε στήλη')}>
        <h2 className="section-title">{t('Πού πάει κάθε στήλη')}</h2>
        <ul className="mt-1 divide-y divide-line">
          {table.headers.map((h, i) => {
            const label = h || t('Στήλη {n}', { n: i + 1 }), sample = table.rows.find((r) => r[i])?.[i];
            return sample && (
              <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold">{label}</p><p className="truncate text-[13px] text-ink-2">{sample}</p></div>
                <select aria-label={t('Στήλη: {name}', { name: label })} className={`input w-44 shrink-0 px-2.5 text-[14px] ${targets[i] === 'skip' ? 'text-ink-3' : ''}`} value={targets[i]}
                  onChange={(e) => { const v = e.target.value as ColumnTarget; setTargets(targets.map((x, k) => (k === i ? v : x === v && v !== 'note' && v !== 'skip' && v !== 'notes' && v !== 'tags' ? 'note' : x))); }}>
                  {importFields.map((f) => <option key={f} value={f}>{fieldLabel(f)}</option>)}
                  <option value="note">{t('Στις σημειώσεις, με τον τίτλο')}</option>
                  <option value="skip">{t('Να μην εισαχθεί')}</option>
                </select>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
          <p className="text-[15px] font-semibold">{t('Το αρχείο έχει τίτλους στηλών')}</p>
          <Switch label={t('Το αρχείο έχει τίτλους στηλών')} on={source.header >= 0} onChange={(on) => onHeader(on ? 0 : -1)} />
        </div>
      </section>
      {!items.length && !targets.some((x) => x === 'name' || x === 'brand' || x === 'model') && <p role="alert" className="rounded-2xl bg-warn-soft p-3.5 text-[15px] text-warn">{t('Διάλεξε ποια στήλη έχει το όνομα του προϊόντος.')}</p>}
      <button type="button" className="btn btn-primary w-full" disabled={busy || !items.length} onClick={() => void save()}>{busy ? t('Αποθήκευση…') : tn(items.length, 'Εισαγωγή {n} προϊόντος', 'Εισαγωγή {n} προϊόντων')}</button>
    </div>
  );
}

function Done({ ids, onUndone }: { ids: string[]; onUndone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="card p-6 text-center">
      <IconCheck className="mx-auto text-5xl text-ok" />
      <p className="mt-3 text-[20px] font-bold">{tn(ids.length, '{n} προϊόν προστέθηκε', '{n} προϊόντα προστέθηκαν')}</p>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{t('Δεν είναι αυτό που περίμενες; Η αναίρεση αφαιρεί μόνο όσα μπήκαν τώρα, και είναι διαθέσιμη μέχρι να φύγεις από αυτή την οθόνη.')}</p>
      <Link to="/" className="btn btn-primary mt-5 w-full">{t('Στη Βιβλιοθήκη')}</Link>
      <button type="button" className="btn btn-ghost mt-1 w-full" disabled={busy} onClick={() => { setBusy(true); void removeItems(ids).then(onUndone); }}>{t('Αναίρεση εισαγωγής')}</button>
    </div>
  );
}
