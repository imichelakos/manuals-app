/**
 * «Αξίες περιεχομένου»: όλα τα προϊόντα ανά χώρο, με την αξία αντικατάστασής τους και αν μετρούν στην ασφάλεια, και οι
 * εκτιμήσεις για όσα δεν καταγράφονται ένα ένα. Κάθε αλλαγή αποθηκεύεται μόνη της.
 */
import { Link, useNavigate } from 'react-router';
import { roomNames, sameRoom } from '@/domain/rooms';
import { displayName } from '@/domain/model';
import type { ValueLine } from '@/domain/coverage';
import { amountInput, parseAmount } from '@/domain/currency';
import { updateItem } from '@/data/library';
import { addEstimate, deleteEstimate, updateEstimate, useEstimates } from '@/data/estimates';
import { useCoverage } from '@/components/insurance/CoverageCard';
import { AutoField, ConfirmDelete, Switch } from '@/components/controls';
import { PageBack } from '@/components/PageBack';
import { IconPlus } from '@/components/icons';
import { toastDeleted } from '@/components/undoDelete';
import { compareText, fmtMoney, t } from '@/i18n';
import { ReplacementHint } from '@/components/item/ReplacementHint';

const suggestions = () => [t('Ρούχα και παπούτσια'), t('Έπιπλα'), t('Σκεύη κουζίνας'), t('Βιβλία'), t('Λευκά είδη')];

export default function ContentsPage() {
  const nav = useNavigate();
  const c = useCoverage();
  const estimates = useEstimates();
  const money = (n: number) => fmtMoney(n, c.currency);
  const rooms = [...roomNames(c.lines.map((l) => l.item.room)).sort(compareText), ''];
  const unused = suggestions().filter((s) => !estimates.some((e) => e.name === s));
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <PageBack label={t('Πίσω στην ασφάλεια σπιτιού')} onBack={() => void nav('/insurance')} />
      <h1 className="pb-1 pt-1 text-[28px] font-extrabold leading-tight">{t('Αξίες περιεχομένου')}</h1>
      <p className="text-[15px] text-ink-2">{t('Σύνολο: {x}', { x: money(c.total) })}</p>
      <p className="pb-4 pt-2 text-[14px] leading-relaxed text-ink-2">{t('Γράψε πόσο κοστίζει σήμερα ένα αντίστοιχο καινούργιο. Αν το αφήσεις κενό, μετρά η τιμή αγοράς. Κλείσε όσα δεν ανήκουν στο περιεχόμενο του σπιτιού.')}</p>
      <div className="flex flex-col gap-4">
        <section className="card p-5" aria-label={t('Όσα δεν έχεις καταγράψει')}>
          <h2 className="section-title">{t('Όσα δεν έχεις καταγράψει')}</h2>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{t('Μια δική σου εκτίμηση για ομάδες πραγμάτων.')}</p>
          {estimates.length > 0 && (
            <ul className="mt-3 space-y-2.5">
              {estimates.map((e) => (
                <li key={e.id} className="rounded-2xl bg-surface-2 p-2.5">
                  <div className="flex items-center gap-1">
                    <AutoField aria-label={t('Περιγραφή')} value={e.name} maxLength={300} onCommit={(v) => void updateEstimate(e.id, (x) => ({ ...x, name: v.trim() }))} />
                    <ConfirmDelete label={t('Διαγραφή εκτίμησης {name}', { name: e.name })} onConfirm={() => void deleteEstimate(e.id).then(() => toastDeleted(t('Η εκτίμηση διαγράφηκε'), e.id))} />
                  </div>
                  <div className="mt-2 flex items-center gap-2 pr-1.5">
                    <AutoField aria-label={t('Αξία: {name}', { name: e.name || t('Εκτίμηση') })} inputMode="decimal" placeholder={t('Αξία σήμερα')}
                      value={amountInput((e.currency ?? c.currency) === c.currency ? e.amount : undefined)}
                      onCommit={(v) => { const amount = parseAmount(v) ?? undefined; void updateEstimate(e.id, (x) => ({ ...x, amount, currency: c.currency })); }} />
                    <span className="text-[14px] font-semibold text-ink-2">{c.currency}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {unused.map((s) => <button key={s} type="button" className="chip" onClick={() => void addEstimate(s)}><IconPlus />{s}</button>)}
            <button type="button" className="chip" onClick={() => void addEstimate('')}><IconPlus />{t('Άλλο')}</button>
          </div>
        </section>
        {rooms.filter((room) => c.lines.some((l) => sameRoom(l.item.room, room))).map((room) => (
          <section key={room} className="card p-5" aria-label={room || t('Χωρίς χώρο')}>
            <h2 className="section-title">{room || t('Χωρίς χώρο')}</h2>
            <ul className="mt-1 divide-y divide-line">
              {c.lines.filter((l) => sameRoom(l.item.room, room)).map((l) => <ItemValue key={l.item.id} l={l} currency={c.currency} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function ItemValue({ l, currency }: { l: ValueLine; currency: string }) {
  const { item } = l;
  const name = displayName(item) || t('Χωρίς όνομα');
  const set = (patch: Partial<NonNullable<typeof item.insurance>>) => void updateItem(item.id, (c) => ({ ...c, insurance: { ...c.insurance, ...patch } }));
  const note = !l.included ? t('Δεν μετράει')
    : l.source === 'none' ? t('Χωρίς αξία')
      : l.source === 'purchase' ? t('Μετρά η τιμή αγοράς: {x}', { x: fmtMoney(l.amount, currency) })
        : l.source === 'other-currency' ? t('Σε άλλο νόμισμα: δεν προστέθηκε') : '';
  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-3">
        <Link to={`/item/${item.id}`} className="min-w-0 break-words text-[15px] font-semibold">{name}</Link>
        <Switch label={t('Μετράει: {name}', { name })} on={l.included} onChange={(included) => set({ included })} />
      </div>
      {l.included && item.appraisals?.length ? <p className="mt-1 text-[14px] text-ink-2">{t('Τελευταία εκτίμηση: {x}', { x: fmtMoney(item.insurance?.value ?? 0, item.insurance?.currency ?? currency) })}</p> : l.included && (
        <div className="mt-2 flex items-center gap-2">
          {/* αξία σε άλλο νόμισμα δεν εμφανίζεται ως αριθμός αυτού του νομίσματος */}
          <AutoField aria-label={t('Αξία: {name}', { name })} inputMode="decimal" placeholder={t('Αξία σήμερα')} className="input"
            value={amountInput((item.insurance?.currency ?? currency) === currency ? item.insurance?.value : undefined)}
            onCommit={(v) => { const value = parseAmount(v) ?? undefined; set({ value, currency: value === undefined ? undefined : currency }); }} />
          <span className="text-[14px] font-semibold text-ink-2">{currency}</span>
        </div>
      )}
      {l.included && (l.source === 'purchase' || l.source === 'none') && <ReplacementHint item={item} onPick={(e) => set({ value: e.amount, currency: e.currency })} />}
      {note && <p className={`mt-1 text-[13px] ${l.included && l.source !== 'purchase' ? 'text-warn' : 'text-ink-2'}`}>{note}</p>}
    </li>
  );
}
