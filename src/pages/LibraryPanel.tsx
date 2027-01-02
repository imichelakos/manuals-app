/**
 * Η βιβλιοθήκη: αναζήτηση, γρήγορα φίλτρα, λίστα προϊόντων. Σε κινητό είναι η αρχική οθόνη· σε πλατιά οθόνη μένει
 * μόνιμα στα αριστερά και η καρτέλα του προϊόντος ανοίγει δίπλα.
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useMatch } from 'react-router';
import { deleteItem, useItems } from '@/data/library';
import { setViewState, useViewState } from '@/data/viewState';
import { buildIndex, facets, search, activeFilterCount, NO_FILTERS, type Filters, type Sort } from '@/domain/search';
import { hasDigitalManual } from '@/domain/model';
import { warrantyInfo } from '@/domain/warranty';
import { today } from '@/domain/dates';
import { compareText, t, tn } from '@/i18n';
import { ItemCard } from '@/components/ItemCard';
import { SwipeRow } from '@/components/SwipeRow';
import { toastDeleted } from '@/components/undoDelete';
import { FilterSheet, type FilterSection } from '@/components/FilterSheet';
import { SearchField } from '@/components/SearchField';
import { SortSelect } from '@/components/SortSelect';
import { InboxSheet } from '@/components/InboxSheet';
import { useRooms } from '@/data/rooms';
import { categoryById } from '@/domain/categories';
import { useInbox } from '@/data/inbox';
import { SharedInboxBanner } from '@/components/SharedInboxSheet';
import { IconBell, IconFilter, IconPlus, IconRecycle, IconScan, IconShield, IconFile, IconUpload } from '@/components/icons';

/** Η συνάφεια έχει νόημα μόνο όσο υπάρχει αναζήτηση. */
const sortOptions = (searching: boolean): [Sort, string][] => [
  ...(searching ? [['relevance', t('Συνάφεια')] as [Sort, string]] : []),
  ['recent', t('Τελευταία αλλαγή')], ['name', t('Όνομα')], ['brand', t('Μάρκα')], ['bought', t('Ημερομηνία αγοράς')], ['warranty', t('Λήξη εγγύησης')],
];

export default function LibraryPanel() {
  const items = useItems();
  const { query, filters, sort } = useViewState();
  const [sheet, setSheet] = useState<FilterSection | 'all' | null>(null);
  const rooms = useRooms();
  const [inbox, setInbox] = useState(false);
  const notices = useInbox().length;
  const selected = useMatch('/item/:id')?.params.id;
  const now = today();

  const index = useMemo(() => buildIndex(items, { compare: compareText, label: t }), [items]);
  // η λίστα ακολουθεί την πληκτρολόγηση χωρίς να την καθυστερεί
  const q = useDeferredValue(query);
  const results = useMemo(() => search(index, { query: q, filters, sort, today: now }), [index, q, filters, sort, now]);
  const counts = useMemo(() => facets(index, { query: q, filters, today: now }), [index, q, filters, now]);

  const stats = useMemo(() => ({
    missing: items.filter((i) => !hasDigitalManual(i)).length,
    expiring: items.filter((i) => warrantyInfo(i, now).state === 'expiring').length,
  }), [items, now]);

  const setFilters = (f: Filters) => setViewState({ filters: f });
  const same = (a: Filters, b: Partial<Filters>) => (Object.keys(b) as (keyof Filters)[]).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  // γρήγορα φίλτρα: ένα πάτημα εφαρμόζει τον συνδυασμό, δεύτερο τον αφαιρεί
  const quick: { key: string; label: string; n: number; icon: React.ReactNode; set: Partial<Filters>; unset: Partial<Filters> }[] = [
    { key: 'missing', label: t('Χωρίς ψηφιακό'), n: stats.missing, icon: <IconFile />, set: { manual: 'no' }, unset: { manual: 'any' } },
    { key: 'expiring', label: t('Η εγγύηση λήγει σύντομα'), n: stats.expiring, icon: <IconShield />, set: { warranty: ['expiring'] }, unset: { warranty: [] } },
  ];
  const active = activeFilterCount(filters);
  const filtered = q.trim() !== '' || active > 0;

  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col px-4 pb-6 pt-[calc(1rem+env(safe-area-inset-top))] wide:max-w-none wide:px-4">
      <header className="flex items-end justify-between gap-3 pb-3 pt-2">
        <div>
          <h1 className="text-[32px] font-extrabold leading-tight">{t('Βιβλιοθήκη')}</h1>
          <p className="mt-0.5 text-sm text-ink-2">
            {items.length === 0 ? t('Όλα τα εγχειρίδιά σου, χωρίς χαρτί')
              : tn(items.length, '{n} προϊόν', '{n} προϊόντα')}
          </p>
        </div>
        <button type="button" className="icon-btn relative mb-1 bg-surface shadow-card" onClick={() => setInbox(true)}
          aria-label={notices ? t('Ειδοποιήσεις: {n}', { n: notices }) : t('Ειδοποιήσεις')}>
          <IconBell className="text-xl" />
          {notices > 0 && <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-bad px-1 text-[11px] font-bold text-white" aria-hidden="true">{notices}</span>}
        </button>
      </header>

      <SharedInboxBanner />
      {items.length === 0 ? <Empty /> : (
        <>
          <div className="sticky top-0 z-10 -mx-4 bg-bg/90 px-4 pb-2 pt-1 backdrop-blur-md">
            <SearchField value={query} placeholder={t('Όνομα, μάρκα, μοντέλο…')} onChange={(v) => setViewState({ query: v })} />
            <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1">
              <button type="button" className={`chip ${active ? 'chip-on' : ''}`} onClick={() => setSheet('all')}>
                <IconFilter className="text-base" />{t('Φίλτρα')}{active > 0 && <span className="rounded-full bg-bg px-1.5 text-xs font-bold text-ink">{active}</span>}
              </button>
              {counts.rooms.size + filters.rooms.length > 0 && <Pick label={t('Χώρος')} chosen={filters.rooms} onClick={() => setSheet('rooms')} />}
              {counts.categories.size + filters.categories.length > 0 && <Pick label={t('Κατηγορία')} chosen={filters.categories.map((c) => t(categoryById(c).label))} onClick={() => setSheet('categories')} />}
              {quick.filter((c) => c.n > 0 || same(filters, c.set)).map((c) => {
                const on = same(filters, c.set);
                return (
                  <button key={c.key} type="button" aria-pressed={on} className={`chip ${on ? 'chip-on' : ''}`}
                    onClick={() => setFilters({ ...filters, ...(on ? c.unset : c.set) })}>
                    <span className="text-base">{c.icon}</span>{c.label}<span className={on ? 'opacity-70' : 'text-ink-3'}>{c.n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pb-2 pt-1 text-sm text-ink-2" aria-live="polite">
            <span>{filtered ? tn(results.length, '{n} αποτέλεσμα', '{n} αποτελέσματα') : t('Όλα τα προϊόντα')}</span>
            <span className="flex items-center gap-4">
              {filtered && <button type="button" className="font-semibold text-accent" onClick={() => setViewState({ query: '', filters: NO_FILTERS })}>{t('Καθαρισμός')}</button>}
              <SortSelect value={sort === 'relevance' && !query.trim() ? 'recent' : sort} options={sortOptions(!!query.trim())} onChange={(v) => setViewState({ sort: v })} />
            </span>
          </div>

          {results.length === 0 ? (
            <div className="card mt-2 p-6 text-center">
              <p className="font-bold">{t('Δεν βρέθηκε κάτι')}</p>
              <p className="mt-1 text-sm text-ink-2">{t('Δοκίμασε λιγότερες λέξεις ή αφαίρεσε κάποιο φίλτρο.')}</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {results.map((i) => (
                <li key={i.id}>
                  {/* σύρσιμο αριστερά → κουμπί «Διαγραφή» (πρέπει να πατηθεί) */}
                  <SwipeRow mode="reveal" actionLabel={t('Διαγραφή')} className="rounded-3xl" onAction={() => void deleteItem(i.id).then(() => toastDeleted(t('Το προϊόν διαγράφηκε'), i.id))}>
                    <ItemCard item={i} room={rooms.label(i.room)} selected={i.id === selected} />
                  </SwipeRow>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {inbox && <InboxSheet onClose={() => setInbox(false)} />}
      {sheet && <FilterSheet only={sheet === 'all' ? undefined : sheet} filters={filters} counts={counts} onChange={setFilters} onClose={() => setSheet(null)} />}
    </div>
  );
}

/** Κουμπί ενός φίλτρου: ανοίγει μόνο τις δικές του επιλογές και γράφει τι έχει επιλεγεί. */
function Pick({ label, chosen, onClick }: { label: string; chosen: string[]; onClick: () => void }) {
  const text = chosen.length === 0 ? label : chosen.length === 1 ? chosen[0] : `${chosen[0]} +${chosen.length - 1}`;
  return (
    <button type="button" aria-haspopup="dialog" aria-label={chosen.length ? `${label}: ${chosen.join(', ')}` : label} className={`chip ${chosen.length ? 'chip-on' : ''}`} onClick={onClick}>
      <span className="max-w-40 truncate">{text}</span><span aria-hidden="true" className="text-xs">▾</span>
    </button>
  );
}

function Empty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
      <div className="relative mb-6 flex size-28 items-center justify-center rounded-[2rem] bg-accent-soft text-5xl text-accent">
        <IconScan />
        <span className="absolute -bottom-2 -right-2 flex size-11 items-center justify-center rounded-full bg-ok-soft text-2xl text-ok ring-4 ring-bg"><IconRecycle /></span>
      </div>
      <h2 className="text-2xl font-extrabold">{t('Ξεκίνα με το πρώτο σου έντυπο')}</h2>
      <p className="mt-2 max-w-xs text-[15px] leading-relaxed text-ink-2">
        {t('Φωτογράφισε το εξώφυλλο ενός εγχειριδίου. Βρίσκουμε μάρκα, μοντέλο και QR, σε βοηθάμε να κρατήσεις το ψηφιακό, και το χαρτί πάει ανακύκλωση.')}
      </p>
      <Link to="/scan" className="btn btn-primary mt-6 w-full max-w-xs text-base"><IconScan className="text-xl" />{t('Σάρωση εντύπου')}</Link>
      <Link to="/scan?manual=1" className="btn btn-ghost mt-1 w-full max-w-xs"><IconPlus className="text-lg" />{t('Προσθήκη χωρίς σάρωση')}</Link>
      <Link to="/import" className="btn btn-ghost w-full max-w-xs"><IconUpload className="text-lg" />{t('Εισαγωγή από άλλη εφαρμογή')}</Link>
    </div>
  );
}
