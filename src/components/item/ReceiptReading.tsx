/**
 * Ό,τι διαβάστηκε από το παραστατικό (domain/receiptFields), για όσο είναι ανοιχτή η καρτέλα — δεν αποθηκεύεται:
 * - FieldSuggestions: προτάσεις κάτω από ένα πεδίο· μπαίνουν ΜΟΝΟ με πάτημα (απόφαση 25/12/2026)
 * - ReceiptLines: οι γραμμές του παραστατικού· πάτημα → «Βάλε σε…» για όποιο πεδίο λείπει
 */
import { useId, useState } from 'react';
import type { Item } from '@/domain/model';
import { today } from '@/domain/dates';
import { purchaseCurrency } from '@/domain/currency';
import { extractDates } from '@/domain/receiptHints';
import { amountsOf, type ReceiptFields } from '@/domain/receiptFields';
import { updateItem } from '@/data/library';
import { useSettings } from '@/data/settings';
import { fmtDate, t } from '@/i18n';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { IconPlus } from '@/components/icons';

/** itemId: η ανάγνωση ανήκει σε ένα προϊόν (σε πλατιά οθόνη η ίδια σελίδα αλλάζει προϊόν) */
export interface ReceiptReading { itemId: string; fields: ReceiptFields }

/** Ποσό όπως γράφεται στο πεδίο της τιμής: «499,00». */
export const amountText = (n: number) => n.toFixed(2).replace('.', ',');

export function FieldSuggestions<T extends string | number>({ field, values, current, text = String, onPick }: {
  field: string; values: readonly T[] | undefined; current: T | undefined; text?: (v: T) => string; onPick: (v: T) => void;
}) {
  const list = values?.filter((v) => v !== current) ?? [];
  if (!list.length) return null;
  return (
    <div role="group" aria-label={t('Από το παραστατικό: {field}', { field })} className="mt-1.5 flex flex-wrap gap-1.5">
      {list.map((v) => (
        <button key={v} type="button" className="chip max-w-full shrink gap-1 rounded-2xl border-transparent bg-accent-soft px-2 py-1 text-left text-[13px] text-accent" onClick={() => onPick(v)}>
          <IconPlus className="shrink-0 text-xs" /><span className="min-w-0 break-words">{text(v)}</span>
        </button>
      ))}
    </div>
  );
}

const SHOWN = 8;

export function ReceiptLines({ item, fields, onSeeFields, onClose }: { item: Item; fields: ReceiptFields; onSeeFields: () => void; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const suggested = fields.dates.length + fields.stores.length + fields.prices.length + fields.serials.length > 0;
  const lines = all ? fields.lines : fields.lines.slice(0, SHOWN);
  const rest = fields.lines.length - SHOWN;
  return (
    <div className="mt-3 rounded-2xl bg-surface-2 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold">{t('Διαβάστηκε από το παραστατικό')}</h3>
        <button type="button" className="btn btn-ghost -my-1.5 -mr-2 min-h-9 px-2 text-[13px]" onClick={onClose}>{t('Απόκρυψη')}</button>
      </div>
      {suggested && (
        <p className="mt-0.5 text-[13px] leading-snug text-ink-2">{t('Οι προτάσεις εμφανίζονται κάτω από τα πεδία.')}{' '}
          <button type="button" className="font-semibold text-accent" onClick={onSeeFields}>{t('Δες τις')}</button>
        </p>
      )}
      {fields.lines.length > 0 && (
        <>
          <p className="mt-2 text-[13px] leading-snug text-ink-2">{t('Λείπει κάτι; Πάτησε μια γραμμή για να τη βάλεις σε πεδίο.')}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {lines.map((l) => (
              <li key={l} className="max-w-full">
                <button type="button" className="chip max-w-full shrink rounded-2xl px-3 py-1 text-left text-[13px] text-ink" onClick={() => setPicked(l)}><span className="min-w-0 break-words">{l}</span></button>
              </li>
            ))}
            {rest > 0 && <li><button type="button" aria-expanded={all} className="chip border-transparent bg-transparent px-2 text-[13px]" onClick={() => setAll((a) => !a)}>{all ? t('Λιγότερες') : t('+{n} ακόμη', { n: rest })}</button></li>}
          </ul>
        </>
      )}
      {picked !== null && <PutInField item={item} line={picked} onClose={() => setPicked(null)} />}
    </div>
  );
}

/** «Βάλε σε…»: το κείμενο διορθώνεται πρώτα, και κάθε πεδίο δείχνει τι έχει τώρα. Ημερομηνία και τιμή μόνο αν υπάρχουν στη γραμμή. */
function PutInField({ item, line, onClose }: { item: Item; line: string; onClose: () => void }) {
  const id = useId();
  const { currency: lastCurrency } = useSettings();
  const [draft, setDraft] = useState(line);
  const text = draft.trim().slice(0, 200);
  const date = extractDates(draft, today())[0];
  const price = amountsOf(draft).at(-1);
  const targets: { label: string; now: string; next?: string; put: (c: Item) => Item }[] = [
    ...(date ? [{ label: t('Ημερομηνία αγοράς'), now: item.purchase.date ? fmtDate(item.purchase.date) : '', next: fmtDate(date), put: (c: Item) => ({ ...c, purchase: { ...c.purchase, date } }) }] : []),
    ...(price !== undefined ? [{ label: t('Τιμή'), now: item.purchase.price !== undefined ? amountText(item.purchase.price) : '', next: amountText(price), put: (c: Item) => ({ ...c, purchase: { ...c.purchase, price, currency: purchaseCurrency(c.purchase, lastCurrency) } }) }] : []),
    { label: t('Κατάστημα'), now: item.purchase.store ?? '', put: (c) => ({ ...c, purchase: { ...c.purchase, store: text } }) },
    { label: t('Μοντέλο'), now: item.model, put: (c) => ({ ...c, model: text }) },
    { label: t('Σειριακός αριθμός'), now: item.serial, put: (c) => ({ ...c, serial: text }) },
    { label: t('Όνομα'), now: item.name, put: (c) => ({ ...c, name: text }) },
    { label: t('Σημείωση εγγύησης'), now: item.warranty.note ?? '', put: (c) => ({ ...c, warranty: { ...c.warranty, note: text } }) },
  ];
  return (
    <Sheet title={t('Βάλε σε…')} onClose={onClose}>
      <label className="label" htmlFor={id}>{t('Κείμενο (διόρθωσέ το αν χρειάζεται)')}</label>
      <input id={id} className="input" value={draft} autoComplete="off" spellCheck={false} onChange={(e) => setDraft(e.target.value)} />
      <ul className="mt-3 divide-y divide-line">
        {targets.map((x) => (
          <li key={x.label}>
            <button type="button" disabled={!text} className="flex min-h-13 w-full items-center justify-between gap-3 py-2 text-left disabled:opacity-40"
              onClick={() => { void updateItem(item.id, x.put); toast(t('Μπήκε στο πεδίο «{field}»', { field: x.label })); onClose(); }}>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{x.label}</span>
                {x.now && <span className="block truncate text-[13px] text-ink-2">{t('Τώρα: {value}', { value: x.now })}</span>}
              </span>
              {x.next && <span className="shrink-0 text-[14px] font-semibold text-accent">{x.next}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
