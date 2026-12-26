/** Βιβλιοθήκη → το σπίτι: μία κάρτα με την ασφάλεια και τον χάρτη, μία γραμμή το καθένα. */
import { Link } from 'react-router';
import { useFloors } from '@/data/floors';
import { t, tn } from '@/i18n';
import { InsuranceLink } from '@/components/insurance/InsuranceLink';
import { IconMap } from '@/components/icons';

export function HomeCard() {
  const floors = useFloors();
  const rooms = floors.reduce((n, f) => n + f.rooms.length, 0), points = floors.reduce((n, f) => n + f.points.length, 0);
  const text = floors.length ? [tn(rooms, '{n} χώρος', '{n} χώροι'), points > 0 && tn(points, '{n} σημείο', '{n} σημεία')].filter(Boolean).join(' · ') : t('Κάτοψη, και πού κλείνει το νερό');
  return (
    <div className="card mb-3 divide-y divide-line">
      <InsuranceLink />
      <Link to="/home" className="flex items-center gap-3 px-4 py-3">
        <IconMap className="shrink-0 text-2xl text-accent" />
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{t('Το σπίτι μου')}</span><span className="block text-[13px] leading-snug text-ink-2">{text}</span></span>
        <span className="text-ink-3" aria-hidden="true">›</span>
      </Link>
    </div>
  );
}
