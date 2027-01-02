/** «Αγορά και εγγύηση» για ανάγνωση, όπως τα «Στοιχεία»· οι προτάσεις του παραστατικού μένουν δίπλα στο πεδίο τους. */
import type { ReactNode } from 'react';
import { today } from '@/domain/dates';
import type { Item, WarrantyPart } from '@/domain/model';
import type { ReceiptFields } from '@/domain/receiptFields';
import { currencyOf } from '@/domain/currency';
import { partInfo } from '@/domain/warranty';
import { warrantyText } from '@/components/WarrantyBadge';
import { fmtDate, fmtMoney, t } from '@/i18n';
import { ProtectionNote } from './BoughtProtection';
import { PurchaseSuggestions, type PurchaseField } from './PurchaseSuggestions';
import { lengthLabel } from './warrantyLength';

export function WarrantySummary({ item, receipt }: { item: Item; receipt?: ReceiptFields }) {
  const { purchase: p, warranty: w, insurance } = item;
  const from = (field: PurchaseField): ReactNode => <PurchaseSuggestions item={item} receipt={receipt} field={field} />;
  const rows: [string, string, ReactNode?][] = [
    [t('Ημερομηνία αγοράς'), p.date ? fmtDate(p.date) : '', from('date')],
    ...(w.until ? [[t('Λήγει στις'), fmtDate(w.until)] as [string, string]] : w.months ? [[t('Διάρκεια εγγύησης'), lengthLabel(w.months)] as [string, string]] : []),
    [t('Κατάστημα'), p.store ?? '', from('store')],
    [t('Τιμή'), p.price !== undefined ? fmtMoney(p.price, currencyOf(p)) : '', from('price')],
    ...(insurance?.value !== undefined && !item.appraisals?.length ? [[t('Αξία σήμερα'), fmtMoney(insurance.value, currencyOf(insurance))] as [string, string]] : []),
    ...(w.note ? [[t('Σημείωση'), w.note] as [string, string]] : []),
  ];
  return (
    <>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
        {rows.map(([k, v, extra]) => (
          <div key={k} className="contents">
            <dt className="text-ink-2">{k}</dt>
            <dd className={`min-w-0 break-words ${v ? 'font-semibold' : 'text-ink-3'}`}>{v || '—'}{extra}</dd>
          </div>
        ))}
      </dl>
      {!!w.parts?.length && <ul className="mt-3 space-y-2">{w.parts.map((x) => <PartLine key={x.id} item={item} part={x} />)}</ul>}
    </>
  );
}

function PartLine({ item, part }: { item: Item; part: WarrantyPart }) {
  const info = partInfo(item, part, today());
  const tone = info.state === 'active' ? 'text-ok' : info.state === 'expiring' ? 'text-warn' : info.state === 'expired' ? 'text-bad' : 'text-ink-2';
  return (
    <li className="rounded-2xl bg-surface-2 p-3.5">
      {part.kind === 'protection' && <ProtectionNote item={item} part={part} />}
      <p className="break-words text-[15px] font-semibold">{part.name || t('Μέρος')}</p>
      {part.note && <p className="break-words text-[14px] text-ink-2">{part.note}</p>}
      <p className={`text-[13px] font-semibold ${tone}`}>{info.state === 'none' ? t('Δεν έχεις γράψει πόσο διαρκεί.') : warrantyText(info)}</p>
    </li>
  );
}
