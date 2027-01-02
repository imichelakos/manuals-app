/** Καρτέλα «Σπίτι»: ό,τι αφορά ολόκληρο το σπίτι και όχι ένα προϊόν — ασφάλεια, χάρτης, ανακύκλωση. */
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useItems } from '@/data/library';
import { setViewState } from '@/data/viewState';
import { recyclingStats } from '@/domain/recycling';
import { NO_FILTERS, type Filters } from '@/domain/search';
import { t } from '@/i18n';
import { AttentionCard } from '@/components/home/AttentionCard';
import { HomeCard } from '@/components/home/HomeCard';
import { RecyclingCard, type RecyclingFilter } from '@/components/RecyclingCard';

/** κάθε πλήθος της κάρτας είναι ένας συνδυασμός φίλτρων της Βιβλιοθήκης (εγχειρίδιο × έντυπο) */
const FILTERS: Record<RecyclingFilter, Partial<Filters>> = {
  recycled: { paper: 'recycled' }, ready: { manual: 'yes', paper: 'kept' }, waiting: { manual: 'no', paper: 'kept' },
};

export default function HomePage() {
  const items = useItems();
  const nav = useNavigate();
  const stats = useMemo(() => recyclingStats(items), [items]);
  const show = (k: RecyclingFilter) => { setViewState({ query: '', filters: { ...NO_FILTERS, ...FILTERS[k] } }); void nav('/'); };
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(1rem+env(safe-area-inset-top))]">
      <h1 className="pb-4 pt-2 text-[32px] font-extrabold leading-tight">{t('Σπίτι')}</h1>
      <AttentionCard />
      <HomeCard />
      <RecyclingCard stats={stats} onPick={show} />
    </div>
  );
}
