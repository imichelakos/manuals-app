/** Σπίτι → «Παλιά προϊόντα»: όσα ο χρήστης δεν έχει πια, με το ιστορικό και τα παραστατικά τους. */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useGoneItems } from '@/data/library';
import { today } from '@/domain/dates';
import { byGoneDate } from '@/domain/gone';
import { displayName } from '@/domain/model';
import { buildIndex, NO_FILTERS, search } from '@/domain/search';
import { sumCosts } from '@/domain/task';
import { compareText, fmtMoney, t } from '@/i18n';
import { goneText } from '@/components/item/goneText';
import { PageBack } from '@/components/PageBack';
import { SearchField } from '@/components/SearchField';

const SEARCH_FROM = 6;

export default function GonePage() {
  const items = useGoneItems(), nav = useNavigate();
  const [q, setQ] = useState('');
  const index = useMemo(() => buildIndex(items, { compare: compareText, label: t }), [items]);
  const list = q.trim() ? search(index, { query: q, filters: NO_FILTERS, sort: 'relevance', today: today() }) : [...items].sort(byGoneDate);
  const sales = sumCosts(items.map((i) => ({ cost: i.gone!.amount, currency: i.gone!.currency }))).map(([c, n]) => fmtMoney(n, c)).join(' + ');
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <PageBack label={t('Πίσω στο σπίτι')} onBack={() => void nav('/home')} />
      <h1 className="pb-1 pt-1 text-[28px] font-extrabold leading-tight">{t('Παλιά προϊόντα')}</h1>
      <p className="pb-4 text-[15px] leading-relaxed text-ink-2">{sales ? t('Από πωλήσεις: {x}', { x: sales }) : t('Όσα δεν έχεις πια, με το ιστορικό και τα παραστατικά τους.')}</p>
      {items.length >= SEARCH_FROM && <div className="pb-3"><SearchField value={q} placeholder={t('Αναζήτηση')} onChange={setQ} /></div>}
      {list.length === 0 ? <p className="card p-6 text-center text-ink-2">{q.trim() ? t('Δεν βρέθηκε κάτι') : t('Δεν υπάρχει τίποτα εδώ.')}</p> : (
        <ul className="card divide-y divide-line px-5 py-1">
          {list.map((i) => (
            <li key={i.id}><Link to={`/item/${i.id}`} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0"><span className="block break-words text-[16px] font-semibold">{displayName(i) || t('Χωρίς όνομα')}</span><span className="block break-words text-[13px] leading-snug text-ink-2">{goneText(i)}</span></span>
              <span className="text-ink-3" aria-hidden="true">›</span>
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}
