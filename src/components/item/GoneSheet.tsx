/** «Δεν το έχω πια»: τι έγινε, πότε, και για πώληση πόσο. Το προϊόν φεύγει από τη Βιβλιοθήκη και μένει στα «Παλιά προϊόντα». */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { updateItem } from '@/data/library';
import { lastCurrency, setSettings, useSettings } from '@/data/settings';
import { useTasks } from '@/data/tasks';
import { amountInput, COMMON_CURRENCIES, parseAmount, purchaseCurrency } from '@/domain/currency';
import { today } from '@/domain/dates';
import { changesHands, goneKinds, type GoneKind } from '@/domain/gone';
import { groupOf } from '@/domain/groups';
import type { Item } from '@/domain/model';
import { recyclingTips } from '@/domain/recyclingTips';
import { openTasks } from '@/domain/task';
import { t, tn } from '@/i18n';
import { IconWarn } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { goneLabel } from './goneText';

/** soldFor: έρχεται από την αγγελία, με τη τιμή της */
export function GoneSheet({ item, soldFor, onClose }: { item: Item; soldFor?: string; onClose: () => void }) {
  const nav = useNavigate(), last = lastCurrency(useSettings());
  const g = item.gone;
  const [how, setHow] = useState<GoneKind | null>(g?.how ?? (soldFor !== undefined ? 'sold' : null));
  const [date, setDate] = useState(g?.date ?? today());
  const [amount, setAmount] = useState(soldFor ?? amountInput(g?.amount));
  const [currency, setCurrency] = useState(g?.currency ?? purchaseCurrency(item.purchase, last));
  const [to, setTo] = useState(g?.to ?? '');
  const [note, setNote] = useState(g?.note ?? '');
  const waiting = openTasks(useTasks().filter((x) => x.itemId === item.id)).length;
  const wipe = how && changesHands(how) && recyclingTips({ name: item.name, group: groupOf(item) }).some((x) => x.id === 'data');
  const save = async () => {
    if (!how || !date) return;
    const price = how === 'sold' ? parseAmount(amount) ?? undefined : undefined;
    if (price !== undefined) setSettings({ currency });
    const gone = { how, date, amount: price, currency: price === undefined ? undefined : currency, to: how === 'sold' || how === 'given' ? to.trim() || undefined : undefined, note: note.trim() || undefined };
    await updateItem(item.id, (c) => ({ ...c, gone }));
    onClose();
    if (g) return;
    toast(t('Πήγε στα «Παλιά προϊόντα»'), 'ok', { label: t('Αναίρεση'), run: () => void updateItem(item.id, (c) => ({ ...c, gone: undefined })) });
    void nav('/', { replace: true });
  };
  return (
    <Sheet title={t('Δεν το έχω πια')} onClose={onClose} footer={<button type="button" className="btn btn-primary w-full" disabled={!how || !date} onClick={() => void save()}>{t('Αποθήκευση')}</button>}>
      <div className="space-y-4">
        <div role="radiogroup" aria-label={t('Τι έγινε')} className="flex flex-wrap gap-2">
          {goneKinds.map((k) => <button key={k} type="button" role="radio" aria-checked={how === k} className={`chip ${how === k ? 'chip-on' : ''}`} onClick={() => setHow(k)}>{goneLabel(k)}</button>)}
        </div>
        <div>
          <label className="label" htmlFor="g-date">{t('Πότε')}</label>
          <input id="g-date" type="date" className="input" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {how === 'sold' && (
          <div>
            <label className="label" htmlFor="g-amount">{t('Πόσο πουλήθηκε')}</label>
            <div className="flex gap-1.5">
              <input id="g-amount" className="input min-w-0" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <select aria-label={t('Νόμισμα')} className="input w-24 shrink-0 px-2" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {[...new Set([currency, ...COMMON_CURRENCIES])].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
        )}
        {(how === 'sold' || how === 'given') && (
          <div>
            <label className="label" htmlFor="g-to">{t('Σε ποιον (προαιρετικά)')}</label>
            <input id="g-to" className="input" autoComplete="off" maxLength={300} value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        )}
        <div>
          <label className="label" htmlFor="g-note">{t('Σημείωση (προαιρετικά)')}</label>
          <input id="g-note" className="input" autoComplete="off" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {wipe && <p className="flex gap-2.5 rounded-2xl bg-warn-soft p-3.5 text-[14px] leading-snug text-warn"><IconWarn className="mt-0.5 shrink-0 text-lg" />{t('Πριν τη δώσεις, σβήσε όλα τα προσωπικά δεδομένα (π.χ. επαναφορά εργοστασιακών ρυθμίσεων).')}</p>}
        <p className="text-[13px] leading-relaxed text-ink-2">
          {t('Φεύγει από τη Βιβλιοθήκη, την αξία, την ασφάλεια και τις υπενθυμίσεις. Το ιστορικό και τα παραστατικά μένουν στα «Παλιά προϊόντα».')}
          {waiting > 0 && ` ${tn(waiting, '{n} εργασία που εκκρεμεί δεν θα ειδοποιεί πια.', '{n} εργασίες που εκκρεμούν δεν θα ειδοποιούν πια.')}`}
        </p>
      </div>
    </Sheet>
  );
}
