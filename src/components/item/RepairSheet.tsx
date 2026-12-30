/** «Επισκευή ή αλλαγή;»: η προσφορά απέναντι στην τιμή ενός καινούργιου, και όσα ξέρουμε για τη συσκευή (domain/repairChoice). */
import { useState } from 'react';
import { updateItem } from '@/data/library';
import { lastCurrency, useSettings } from '@/data/settings';
import { useTasks } from '@/data/tasks';
import { amountInput, parseAmount } from '@/domain/currency';
import { today } from '@/domain/dates';
import type { Item } from '@/domain/model';
import { repairCurrency, repairFacts } from '@/domain/repairChoice';
import { fmtDate, fmtMoney, fmtPercent, t, tn, yearsText } from '@/i18n';
import { AutoField } from '@/components/controls';
import { IconShield } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { ReplacementHint } from './ReplacementHint';

export function RepairSheet({ item, onClose, onRepair, onClaim }: { item: Item; onClose: () => void; onRepair: () => void; onClaim: () => void }) {
  const tasks = useTasks(), currency = repairCurrency(item, lastCurrency(useSettings()));
  const [text, setText] = useState('');
  const quote = parseAmount(text), f = repairFacts(item, tasks, quote, currency, today()), { own } = f;
  const money = (n: number) => fmtMoney(n, currency);
  const set = (value: number | undefined, cur = currency) => void updateItem(item.id, (c) => ({ ...c, insurance: { ...c.insurance, value, currency: value === undefined ? undefined : cur } }));
  const covered = f.warrantyUntil ? t('Η εγγύηση ισχύει έως {date}. Δες πρώτα αν καλύπτει τη βλάβη.', { date: fmtDate(f.warrantyUntil) })
    : f.parts.length ? t('Ισχύει ακόμη εγγύηση για: {parts}. Δες πρώτα αν καλύπτει τη βλάβη.', { parts: f.parts.map((p) => p.name).join(', ') }) : null;
  const facts: [string, string][] = [
    ...(own.years !== null ? [[t('Ηλικία'), yearsText(own.years)] as [string, string]] : []),
    ...(own.purchases > 0 ? [[t('Τιμή αγοράς'), money(own.purchases)] as [string, string]] : []),
    ...(f.repairCount > 0 ? [[tn(f.repairCount, '{n} επισκευή ως τώρα', '{n} επισκευές ως τώρα'), own.repairs > 0 ? money(own.repairs) : '—'] as [string, string]] : []),
    ...(own.maintenance > 0 ? [[t('Συντηρήσεις'), money(own.maintenance)] as [string, string]] : []),
    ...(own.perYear !== null ? [[t('Κόστος ανά έτος ως τώρα'), money(own.perYear)] as [string, string]] : []),
  ];
  return (
    <Sheet title={t('Επισκευή ή αλλαγή;')} onClose={onClose} footer={<button type="button" className="btn btn-primary w-full" onClick={onRepair}>{t('Καταγραφή επισκευής')}</button>}>
      <div className="space-y-4">
        {covered && (
          <div className="rounded-2xl bg-ok-soft p-3.5 text-ok">
            <p className="flex gap-2.5 text-[15px] font-semibold leading-snug"><IconShield className="mt-0.5 shrink-0 text-xl" />{covered}</p>
            <button type="button" className="ml-[1.875rem] mt-1.5 text-[14px] font-bold underline" onClick={onClaim}>{t('Αίτημα στο κατάστημα')}</button>
          </div>
        )}
        <div>
          <label className="label" htmlFor="r-quote">{t('Προσφορά τεχνικού ({c})', { c: currency })}</label>
          <input id="r-quote" className="input" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Πόσο ζητά για την επισκευή')} />
        </div>
        <div>
          <label className="label" htmlFor="r-new">{t('Τιμή ενός καινούργιου ({c})', { c: currency })}</label>
          <AutoField id="r-new" inputMode="decimal" value={amountInput(f.newPrice ?? undefined)} placeholder={t('Πόσο κοστίζει σήμερα ένα αντίστοιχο')} onCommit={(v) => set(parseAmount(v) ?? undefined)} />
          <ReplacementHint item={item} onPick={(e) => set(e.amount, e.currency)} />
        </div>
        {f.share !== null && quote !== null && (
          <section className="rounded-2xl bg-surface-2 p-4" aria-label={t('Σύγκριση')}>
            <p className="text-[17px] font-bold leading-snug">{t('Η επισκευή κοστίζει το {p} ενός καινούργιου', { p: fmtPercent(f.share) })}</p>
            <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-r-[4px] bg-accent" style={{ width: `${Math.min(1, f.share) * 100}%` }} /></div>
            <p className="mt-1.5 flex justify-between gap-3 text-[13px] tabular-nums text-ink-2"><span>{money(quote)}</span><span>{money(f.newPrice!)}</span></p>
            {f.shareWithPast !== null && <p className="mt-2 text-[14px] leading-snug">{t('Μαζί με τις προηγούμενες επισκευές: {x}, το {p}.', { x: money(own.repairs + quote), p: fmtPercent(f.shareWithPast) })}</p>}
          </section>
        )}
        {facts.length > 0 && (
          <section aria-label={t('Τι ξέρουμε για αυτή')}>
            <h3 className="section-title">{t('Τι ξέρουμε για αυτή')}</h3>
            <dl className="mt-1 divide-y divide-line text-[15px]">
              {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2.5"><dt className="text-ink-2">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
            </dl>
            {own.otherCurrency > 0 && <p className="text-[13px] text-ink-2">{tn(own.otherCurrency, '{n} σε άλλο νόμισμα, δεν προστέθηκε', '{n} σε άλλο νόμισμα, δεν προστέθηκαν')}</p>}
          </section>
        )}
        <p className="text-[13px] leading-relaxed text-ink-2">{t('Πόσο θα αντέξει μια συσκευή δεν το ξέρει κανείς, γι’ αυτό δεν σου λέμε τι να κάνεις. Ρώτα αν η επισκευή έχει εγγύηση, και υπολόγισε στο καινούργιο τη μεταφορά και την εγκατάσταση.')}</p>
      </div>
    </Sheet>
  );
}
