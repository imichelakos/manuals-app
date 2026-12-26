/** Βιβλιοθήκη → «Ασφάλεια σπιτιού»: μία γραμμή με ό,τι ενδιαφέρει τώρα (λήξη ή πρόσκληση για προσθήκη). */
import { Link } from 'react-router';
import { usePolicies } from '@/data/policies';
import { policyState } from '@/domain/policy';
import { today } from '@/domain/dates';
import { useDamages } from '@/data/damages';
import { fmtDate, t } from '@/i18n';
import { noticeText } from './DamageList';
import { IconHome } from '@/components/icons';

export function InsuranceLink() {
  const policies = usePolicies();
  const now = today();
  // ζημιά που περιμένει ειδοποίηση: πιο επείγον από τη λήξη
  const urgent = useDamages().map(noticeText).find(Boolean);
  // το ασφαλιστήριο με την πιο κοντινή (ή παλιότερη) λήξη
  const next = policies.filter((p) => p.until).sort((a, b) => (a.until! < b.until! ? -1 : 1))[0];
  const state = next ? policyState(next, now).state : 'none';
  const text = next ? (state === 'expired' ? t('Το ασφαλιστήριο έληξε {d}', { d: fmtDate(next.until!) }) : t('Το ασφαλιστήριο λήγει {d}', { d: fmtDate(next.until!) }))
    : policies.length ? t('Συμπλήρωσε τη λήξη για υπενθύμιση') : t('Κράτα εδώ το ασφαλιστήριό σου');
  return (
    <Link to="/insurance" className="card mb-3 flex items-center gap-3 px-4 py-3">
      <IconHome className="shrink-0 text-2xl text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">{t('Ασφάλεια σπιτιού')}</span>
        <span className={`block text-[13px] leading-snug ${urgent ? 'text-warn' : state === 'expired' ? 'text-bad' : state === 'expiring' ? 'text-warn' : 'text-ink-2'}`}>{urgent ?? text}</span>
      </span>
      <span className="text-ink-3" aria-hidden="true">›</span>
    </Link>
  );
}
