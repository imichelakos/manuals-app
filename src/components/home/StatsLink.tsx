import { Link } from 'react-router';
import { fmtMoney, t, tn } from '@/i18n';
import { useCoverage } from '@/components/insurance/CoverageCard';
import { IconChart } from '@/components/icons';

export function StatsLink() {
  const c = useCoverage();
  return (
    <Link to="/home/stats" className="flex items-center gap-3 px-4 py-3">
      <IconChart className="shrink-0 text-2xl text-accent" />
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{t('Στατιστικά')}</span>
        <span className="block text-[13px] leading-snug text-ink-2">{c.lines.length ? [tn(c.lines.length, '{n} προϊόν', '{n} προϊόντα'), c.total > 0 && fmtMoney(c.total, c.currency)].filter(Boolean).join(' · ') : t('Αξία, έξοδα, εγγυήσεις')}</span></span>
      <span className="text-ink-3" aria-hidden="true">›</span>
    </Link>
  );
}
