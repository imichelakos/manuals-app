/**
 * «Αξία και κεφάλαιο»: όσα έχει καταγράψει ο χρήστης απέναντι στο ασφαλισμένο κεφάλαιο (domain/coverage). Δείχνει
 * αριθμούς και τι λείπει για να είναι σωστοί· για το πόσο να ασφαλιστεί, τον παραπέμπει στον ασφαλιστή του.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { lastCurrency, useSettings } from '@/data/settings';
import { coverageOf, type Coverage } from '@/domain/coverage';
import { rulesFor } from '@/domain/insuranceRules';
import { today } from '@/domain/dates';
import { useItems } from '@/data/library';
import { useEstimates } from '@/data/estimates';
import { usePolicies } from '@/data/policies';
import { fmtMoney, t, tn, userLanguages } from '@/i18n';
import { DossierSheet } from './DossierSheet';

export function useCoverage(): Coverage {
  const items = useItems(), estimates = useEstimates(), policies = usePolicies();
  const day = today();
  const own = lastCurrency(useSettings());
  return useMemo(() => coverageOf(items, estimates, policies, day, own), [items, estimates, policies, day, own]);
}

const ROOMS = 5;
const EXAMPLE = 1000;

export function CoverageCard() {
  const c = useCoverage();
  const [dossier, setDossier] = useState(false);
  const money = (n: number) => fmtMoney(n, c.currency);
  // η μπάρα δείχνει την αξία· το χρωματισμένο μέρος είναι όσο χωρά στο κεφάλαιο
  const covered = c.capital === null || c.total === 0 ? 0 : Math.min(1, c.capital / c.total);
  const gaps = [
    c.noValue > 0 && tn(c.noValue, '{n} προϊόν χωρίς αξία', '{n} προϊόντα χωρίς αξία'),
    c.fromPurchase > 0 && tn(c.fromPurchase, '{n} μετρά με την τιμή αγοράς', '{n} μετρούν με την τιμή αγοράς'),
    c.noReceipt > 0 && tn(c.noReceipt, '{n} χωρίς παραστατικό', '{n} χωρίς παραστατικό'),
    c.otherCurrency > 0 && tn(c.otherCurrency, '{n} σε άλλο νόμισμα, δεν προστέθηκε', '{n} σε άλλο νόμισμα, δεν προστέθηκαν'),
  ].filter((x): x is string => !!x);
  return (
    <section className="card p-5" aria-label={t('Αξία και κεφάλαιο')}>
      <h2 className="section-title">{t('Αξία και κεφάλαιο')}</h2>
      <p className="mt-3 text-[13px] text-ink-2">{t('Τα πράγματά σου, όπως τα έχεις καταγράψει')}</p>
      <p className="text-[30px] font-extrabold leading-tight tabular-nums">{money(c.total)}</p>
      {c.capital === null ? (
        <p className="mt-2 rounded-2xl bg-surface-2 p-3.5 text-[14px] text-ink-2">{c.expired ? t('Το ασφαλιστήριο έχει λήξει. Βάλε τη νέα λήξη για να δεις τη σύγκριση.') : t('Συμπλήρωσε το κεφάλαιο περιεχομένου στο ασφαλιστήριο για να δεις τη σύγκριση.')}</p>
      ) : (
        <>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-warn-soft" aria-hidden="true"><div className={`h-full ${c.over > 0 ? 'bg-accent' : 'bg-ok'}`} style={{ width: `${covered * 100}%` }} /></div>
          <p className="mt-2 flex justify-between gap-3 text-[15px]"><span className="text-ink-2">{t('Κεφάλαιο περιεχομένου')}</span><span className="font-semibold">{money(c.capital)}</span></p>
          {c.total > 0 && <Verdict c={c} money={money} />}
        </>
      )}
      {c.rooms.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {c.rooms.slice(0, ROOMS).map((r) => <Line key={r.room} name={r.room || t('Χωρίς χώρο')} sub={tn(r.count, '{n} προϊόν', '{n} προϊόντα')} value={money(r.amount)} />)}
          {c.rooms.length > ROOMS && <Line name={t('Υπόλοιποι χώροι')} value={money(c.rooms.slice(ROOMS).reduce((n, r) => n + r.amount, 0))} />}
          {c.estimates > 0 && <Line name={t('Εκτιμήσεις για όσα δεν έχεις καταγράψει')} value={money(c.estimates)} />}
        </ul>
      )}
      {gaps.length > 0 && <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{gaps.join(' · ')}</p>}
      <Link to="/insurance/contents" className="btn btn-plain mt-4 w-full">{t('Αξίες και τι μετράει')}</Link>
      <button type="button" className="btn btn-soft mt-2.5 w-full" onClick={() => setDossier(true)}>{t('Φάκελος για τον ασφαλιστή')}</button>
      {dossier && <DossierSheet onClose={() => setDossier(false)} />}
    </section>
  );
}

const Line = ({ name, sub, value }: { name: string; sub?: string; value: string }) => (
  <li className="flex items-center justify-between gap-3 py-2.5 text-[15px]">
    <span className="min-w-0"><span className="block break-words font-semibold">{name}</span>{sub && <span className="block text-[13px] text-ink-2">{sub}</span>}</span>
    <span className="shrink-0 font-semibold tabular-nums">{value}</span>
  </li>
);

function Verdict({ c, money }: { c: Coverage; money: (n: number) => string }) {
  if (c.over === 0) {
    return <p className="mt-3 rounded-2xl bg-ok-soft p-3.5 text-[14px] leading-relaxed text-ok">{t('Όσα έχεις καταγράψει χωρούν στο κεφάλαιο. Μέτρησε και όσα λείπουν.')}</p>;
  }
  const proportional = rulesFor(userLanguages()).proportional;
  return (
    <div className="mt-3 rounded-2xl bg-warn-soft p-3.5 text-[14px] leading-relaxed text-warn">
      <p className="font-bold">{t('{x} πάνω από το κεφάλαιο', { x: money(c.over) })}</p>
      <p className="mt-1">
        {c.firstLoss === true ? t('Το συμβόλαιο είναι σε πρώτο κίνδυνο: σε κάθε ζημιά, το ανώτατο ποσό είναι το κεφάλαιο.')
          : proportional
            ? t('Η αποζημίωση μπορεί να μειωθεί αναλογικά: σε ζημιά {a}, περίπου {b} πριν από την απαλλαγή.', { a: money(EXAMPLE), b: money(Math.round(EXAMPLE * c.ratio)) })
            : t('Σε ζημιά, η αποζημίωση μπορεί να μην καλύψει ολόκληρη την αξία.')}
        {proportional && c.firstLoss === undefined && <> {t('Δεν ισχύει αν το συμβόλαιο είναι σε πρώτο κίνδυνο.')}</>}
      </p>
      <p className="mt-1">{t('Ο υπολογισμός γίνεται με αξία καινούργιου· το συμβόλαιό σου μπορεί να μετρά αλλιώς. Μίλησε με τον ασφαλιστή σου.')}</p>
    </div>
  );
}
