/** Καρτέλα «Σπίτι»: μία κάρτα με την ασφάλεια, τα στατιστικά και τον χάρτη, μία γραμμή το καθένα. */
import { Link } from 'react-router';
import { useGoneItems } from '@/data/library';
import { useFloors } from '@/data/floors';
import { t, tn } from '@/i18n';
import { InsuranceLink } from '@/components/insurance/InsuranceLink';
import { StatsLink } from './StatsLink';
import { IconBox, IconFile, IconMap } from '@/components/icons';

export function HomeCard() {
  const floors = useFloors(), gone = useGoneItems().length;
  const rooms = floors.reduce((n, f) => n + f.rooms.length, 0), points = floors.reduce((n, f) => n + f.points.length, 0);
  const text = floors.length ? [tn(rooms, '{n} χώρος', '{n} χώροι'), points > 0 && tn(points, '{n} σημείο', '{n} σημεία')].filter(Boolean).join(' · ') : t('Κάτοψη, και πού κλείνει το νερό');
  return (
    <div className="card mb-3 divide-y divide-line">
      <InsuranceLink />
      <StatsLink />
      <Link to="/home/reports" className="flex items-center gap-3 px-4 py-3">
        <IconFile className="shrink-0 text-2xl text-accent" />
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{t('Αναφορές')}</span><span className="block text-[13px] leading-snug text-ink-2">{t('Έτος, πωλήσεις και δικές σου, σε PDF ή Excel')}</span></span>
        <span className="text-ink-3" aria-hidden="true">›</span>
      </Link>
      <Link to="/home/map" className="flex items-center gap-3 px-4 py-3">
        <IconMap className="shrink-0 text-2xl text-accent" />
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{t('Χάρτης')}</span><span className="block text-[13px] leading-snug text-ink-2">{text}</span></span>
        <span className="text-ink-3" aria-hidden="true">›</span>
      </Link>
      {gone > 0 && (
        <Link to="/home/old" className="flex items-center gap-3 px-4 py-3">
          <IconBox className="shrink-0 text-2xl text-accent" />
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{t('Παλιά προϊόντα')}</span><span className="block text-[13px] leading-snug text-ink-2">{tn(gone, '{n} προϊόν', '{n} προϊόντα')}</span></span>
          <span className="text-ink-3" aria-hidden="true">›</span>
        </Link>
      )}
    </div>
  );
}
