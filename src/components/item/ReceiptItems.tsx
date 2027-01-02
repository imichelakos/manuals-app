/** Τα είδη που διαβάστηκαν στο παραστατικό: ο χρήστης επιβεβαιώνει ποιο είναι αυτή η καρτέλα και ποια γίνονται νέες (domain/receiptPlan). */
import { useState } from 'react';
import { addItems, getItem, removeItems, updateItem, useItems } from '@/data/library';
import { blobStore } from '@/data/blobs';
import { lastCurrency, useSettings } from '@/data/settings';
import { purchaseCurrency } from '@/domain/currency';
import type { Item } from '@/domain/model';
import type { ReceiptFields } from '@/domain/receiptFields';
import { readableName } from '@/domain/receiptItems';
import { alreadyIn, defaultChoices, fillFrom, newCount, newItemsFrom, type Choice, type ReceiptFacts } from '@/domain/receiptPlan';
import { storeFile } from '@/services/files';
import { fmtDate, fmtMoney, t, tn } from '@/i18n';
import { Switch } from '@/components/controls';
import { shareManual } from '@/components/shareManual';
import { toast } from '@/components/Toast';

/** πάνω από τόσα (βίδες, λάμπες) δεν είναι συσκευές με δική τους καρτέλα */
const MAX_SPLIT = 10;

export function ReceiptItems({ item, fields, receiptId, onDone }: { item: Item; fields: ReceiptFields; receiptId: string; onDone: () => void }) {
  const library = useItems(), settings = useSettings(), rows = fields.items;
  const products = rows.filter((r) => r.kind === 'product').length;
  const facts: ReceiptFacts = {
    date: fields.dates[0], store: fields.stores[0], currency: fields.currencies.length === 1 ? fields.currencies[0]! : purchaseCurrency(item.purchase, lastCurrency(settings)),
    serial: products === 1 && fields.serials.length === 1 ? fields.serials[0] : undefined,
  };
  const [choices, setChoices] = useState<Choice[]>(() => defaultChoices(rows, item, library, facts.date));
  // κάθε τεμάχιο έχει δικό του σειριακό, χώρο και εγγύηση· ο χρήστης μπορεί να τα κρατήσει μαζί
  const [split, setSplit] = useState<boolean[]>(() => rows.map((r) => r.quantity > 1 && r.quantity <= MAX_SPLIT));
  const [busy, setBusy] = useState(false);
  if (!products) return null;

  const set = (n: number, v: Choice) => setChoices((all) => all.map((c, i) => (i === n ? v : v === 'this' && c === 'this' ? 'new' : v === 'skip' && c === `of-${n}` ? 'skip' : c)));
  const fresh = rows.reduce((n, r, i) => n + newCount(r, choices[i]!, split[i]!), 0), mine = choices.includes('this');
  const apply = async () => {
    setBusy(true);
    try {
      const receipt = getItem(item.id)?.attachments.find((a) => a.id === receiptId);
      const added = newItemsFrom(rows, choices, split, facts, t('Ποσότητα'), library);
      // κάθε καρτέλα κρατά δικό της αντίγραφο: αν σβηστεί το ένα, το άλλο μένει
      const file = receipt && added.length ? await blobStore.get(receipt.blobId) : null;
      for (const i of added) if (receipt && file) i.attachments = [await storeFile(new Blob([file], { type: receipt.mime }), { kind: 'receipt', name: receipt.name, origin: receipt.origin })];
      if (mine) await updateItem(item.id, (c) => fillFrom(c, rows, choices, split, facts));
      if (added.length) await addItems(added);
      if (added.length) toast(tn(added.length, '{n} νέα καρτέλα από το παραστατικό', '{n} νέες καρτέλες από το παραστατικό'), 'ok', { label: t('Αναίρεση'), run: () => void removeItems(added.map((i) => i.id)) });
      else toast(t('Τα στοιχεία συμπληρώθηκαν'));
      await shareManual([item.id, ...added.map((i) => i.id)]);
      onDone();
    } catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); setBusy(false); }
  };
  return (
    <section className="mt-3 rounded-2xl bg-surface p-3.5" aria-label={t('Προϊόντα στο παραστατικό')}>
      <h3 className="text-[15px] font-bold">{tn(products, 'Βρήκα {n} προϊόν στο παραστατικό', 'Βρήκα {n} προϊόντα στο παραστατικό')}</h3>
      {(facts.date || facts.store) && <p className="text-[13px] text-ink-2">{[facts.date && fmtDate(facts.date), facts.store].filter(Boolean).join(' · ')}</p>}
      <ul className="mt-1 divide-y divide-line">
        {rows.map((r, n) => (r.kind === 'service' ? null : (
          <li key={n} className={`py-3 ${r.kind === 'protection' ? 'pl-4' : ''}`}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 break-words text-[15px] font-semibold leading-snug">{readableName(r.name)}{r.quantity > 1 && ` × ${r.quantity}`}</p>
              {r.price !== undefined && <span className="shrink-0 text-[15px] tabular-nums">{fmtMoney(r.price, facts.currency)}</span>}
            </div>
            <p className="break-words text-[13px] text-ink-2">{[r.sku && `SKU ${r.sku}`, r.net !== undefined && t('{x} χωρίς ΦΠΑ', { x: fmtMoney(r.net, facts.currency) })].filter(Boolean).join(' · ')}</p>
            {r.kind === 'product' && choices[n] !== 'this' && alreadyIn(r, library, item.id, facts.date) && <p className="text-[13px] text-ink-2">{t('Υπάρχει ήδη στη βιβλιοθήκη.')}</p>}
            <select aria-label={t('Τι να γίνει: {name}', { name: readableName(r.name) })} className="input mt-2 min-h-10 py-1.5 text-base" value={choices[n]} onChange={(e) => set(n, e.target.value as Choice)}>
              <option value="this">{t('Είναι αυτή η καρτέλα')}</option>
              <option value="new">{t('Νέα καρτέλα')}</option>
              {rows.map((p, k) => (p.kind === 'product' && k !== n && (choices[k] === 'this' || choices[k] === 'new') ? <option key={k} value={`of-${k}`}>{t('Εγγύηση για: {name}', { name: readableName(p.name) })}</option> : null))}
              <option value="skip">{t('Να μη μπει')}</option>
            </select>
            {r.kind === 'product' && r.quantity > 1 && (choices[n] === 'this' || choices[n] === 'new') && (
              <div className="mt-2 flex items-center justify-between gap-3"><p className="text-[14px] font-semibold">{t('Μία καρτέλα για κάθε τεμάχιο')}</p><Switch label={t('Μία καρτέλα για κάθε τεμάχιο: {name}', { name: readableName(r.name) })} on={split[n]!} onChange={(v) => setSplit((x) => x.map((y, i) => (i === n ? v : y)))} /></div>
            )}
          </li>
        )))}
      </ul>
      {choices.some((c) => c.startsWith('of-')) && <p className="mb-3 text-[13px] leading-relaxed text-ink-2">{t('Η προστασία μπαίνει στην εγγύηση του προϊόντος. Εκεί θα βρεις τι είναι και πού γράφονται οι όροι της.')}</p>}
      <button type="button" className="btn btn-primary w-full" disabled={busy || (!mine && !fresh)} onClick={() => void apply()}>
        {busy ? t('Αποθήκευση…') : mine && fresh ? tn(fresh, 'Συμπλήρωση και {n} νέα καρτέλα', 'Συμπλήρωση και {n} νέες καρτέλες') : fresh ? tn(fresh, '{n} νέα καρτέλα', '{n} νέες καρτέλες') : t('Συμπλήρωση της καρτέλας')}
      </button>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{t('Συμπληρώνονται μόνο όσα είναι κενά.')}</p>
    </section>
  );
}
