/** «Ζημιές» στην ασφάλεια σπιτιού: όσες έχουν καταγραφεί, με την προθεσμία ειδοποίησης, και νέα καταγραφή. */
import { Link, useNavigate } from 'react-router';
import { damageTotal, noticeLeft, type Damage } from '@/domain/damage';
import { DEFAULT_CURRENCY } from '@/domain/currency';
import { today } from '@/domain/dates';
import { rulesFor } from '@/domain/insuranceRules';
import { policyState } from '@/domain/policy';
import { addDamage, useDamages } from '@/data/damages';
import { usePolicies } from '@/data/policies';
import { getSettings, lastCurrency } from '@/data/settings';
import { fmtDate, fmtMoney, t, tn, userLanguages } from '@/i18n';
import { IconPlus } from '@/components/icons';
import { damageKindLabel } from './insuranceDoc';

/** Η προθεσμία με λόγια, ή null όταν δεν υπάρχει τίποτα να ειπωθεί. */
export function noticeText(d: Damage): string | null {
  const left = noticeLeft(d, rulesFor(userLanguages()), today());
  if (left === null) return null;
  return left < 0 ? t('Πέρασε η προθεσμία ειδοποίησης: επικοινώνησε αμέσως με την ασφαλιστική.')
    : left === 0 ? t('Σήμερα είναι η τελευταία ημέρα για να ειδοποιήσεις την ασφαλιστική.')
      : tn(left, 'Απομένει {n} ημέρα για να ειδοποιήσεις την ασφαλιστική.', 'Απομένουν {n} ημέρες για να ειδοποιήσεις την ασφαλιστική.');
}

export function DamageList() {
  const damages = useDamages(), policies = usePolicies();
  const nav = useNavigate();
  const add = async () => {
    const day = today();
    const policy = policies.find((p) => policyState(p, day).state !== 'expired') ?? policies[0];
    void nav(`/insurance/damage/${(await addDamage({ policyId: policy?.id, currency: policy?.currency ?? lastCurrency(getSettings()) })).id}`);
  };
  return (
    <section className="card p-5" aria-label={t('Ζημιές')}>
      <h2 className="section-title">{t('Ζημιές')}</h2>
      {damages.length === 0
        ? <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Φωτιά, νερό ή κλοπή; Διάλεξε τι έπαθε ζημιά και φτιάξε τη δήλωση για την ασφαλιστική.')}</p>
        : (
          <ul className="mt-2 divide-y divide-line">
            {[...damages].sort((a, b) => (a.date < b.date ? 1 : -1)).map((d) => {
              const notice = noticeText(d);
              return (
                <li key={d.id}>
                  <Link to={`/insurance/damage/${d.id}`} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold">{damageKindLabel(d.kind)} · {fmtDate(d.date)}</span>
                      {notice && <span className="block text-[13px] leading-snug text-warn">{notice}</span>}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{fmtMoney(damageTotal(d), d.currency ?? DEFAULT_CURRENCY)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      <button type="button" className="btn btn-plain mt-3 w-full" onClick={() => void add()}><IconPlus className="text-xl" />{t('Καταγραφή ζημιάς')}</button>
    </section>
  );
}
