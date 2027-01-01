/** Σπίτι → «Στατιστικά»: αξία, έξοδα και κόστος κατοχής, εγγυήσεις, τι λείπει. Κάθε πλήθος ανοίγει τα προϊόντα του στη Βιβλιοθήκη. */
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAllItems, useItems } from '@/data/library';
import { useTasks } from '@/data/tasks';
import { setStatTab, setViewState, useStatTab } from '@/data/viewState';
import { growthOf } from '@/domain/appraisal';
import { categoryById } from '@/domain/categories';
import { today } from '@/domain/dates';
import { isMissing, missingKinds, type Missing } from '@/domain/missing';
import { displayName, type Item } from '@/domain/model';
import { NO_FILTERS, type Filters } from '@/domain/search';
import { ownershipList, spendByYear, yearSeries, type Spend } from '@/domain/stats';
import { expiryMonths, warrantyInfo, type WarrantyState } from '@/domain/warranty';
import { fmtDate, fmtMoney, t, tn, yearsText } from '@/i18n';
import { ExpiryChart } from '@/components/charts/ExpiryChart';
import { SpendChart } from '@/components/charts/SpendChart';
import { Segmented } from '@/components/controls';
import { growthText } from '@/components/item/growthText';
import { BarList, type BarRow } from '@/components/home/BarList';
import { useCoverage } from '@/components/insurance/CoverageCard';
import { missingLabel } from '@/components/missingLabel';
import { PageBack } from '@/components/PageBack';

const SHOWN = 5;
/** όσα χωρούν ευανάγνωστα στο πλάτος ενός κινητού */
const CHART_YEARS = 10, CHART_MONTHS = 24;
const nameOf = (i: Item) => displayName(i) || t('Χωρίς όνομα');

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="card p-5" aria-label={title}><h2 className="section-title">{title}</h2>{children}</section>;
}
const Note = ({ children }: { children: ReactNode }) => <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{children}</p>;
const Nothing = ({ children }: { children: ReactNode }) => <p className="card p-6 text-center text-[15px] leading-relaxed text-ink-2">{children}</p>;

/** Μπάρες με τις πρώτες γραμμές, και κουμπί για τις υπόλοιπες. */
function Bars({ rows, plain }: { rows: BarRow[]; plain?: boolean }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <BarList plain={plain} rows={all ? rows : rows.slice(0, SHOWN)} />
      {!all && rows.length > SHOWN && <button type="button" className="mt-3 text-[14px] font-semibold text-accent" onClick={() => setAll(true)}>{t('και άλλα {n}', { n: rows.length - SHOWN })}</button>}
    </>
  );
}

function useShow() {
  const nav = useNavigate();
  return (filters: Partial<Filters>) => { setViewState({ query: '', filters: { ...NO_FILTERS, ...filters } }); void nav('/'); };
}

export default function StatsPage() {
  const nav = useNavigate();
  const tab = useStatTab(), items = useItems();
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <PageBack label={t('Πίσω στο σπίτι')} onBack={() => void nav('/home')} />
      <h1 className="pb-3 pt-1 text-[28px] font-extrabold leading-tight">{t('Στατιστικά')}</h1>
      <Segmented label={t('Στατιστικά')} value={tab} onChange={setStatTab} options={[['value', t('Αξία')], ['spend', t('Έξοδα')], ['warranty', t('Εγγυήσεις')], ['missing', t('Λείπει')]]} />
      <div className="mt-4 flex flex-col gap-4">
        {!items.length ? <Nothing>{t('Πρόσθεσε προϊόντα για να δεις στατιστικά.')}</Nothing>
          : tab === 'value' ? <ValueTab /> : tab === 'spend' ? <SpendTab /> : tab === 'warranty' ? <WarrantyTab /> : <MissingTab />}
      </div>
    </div>
  );
}

function ValueTab() {
  const c = useCoverage();
  const [by, setBy] = useState<'room' | 'category'>('room');
  const money = (n: number) => fmtMoney(n, c.currency);
  const counted = c.lines.filter((l) => l.included && l.amount > 0);
  const categories = new Map<string, { n: number; amount: number }>();
  for (const l of counted) { const x = categories.get(l.item.category) ?? { n: 0, amount: 0 }; categories.set(l.item.category, { n: x.n + 1, amount: x.amount + l.amount }); }
  const row = (key: string, name: string, amount: number, n?: number): BarRow => ({ key, name, amount, value: money(amount), sub: n !== undefined && tn(n, '{n} προϊόν', '{n} προϊόντα') });
  const rows = by === 'room' ? c.rooms.filter((r) => r.amount > 0).map((r) => row(`r-${r.room}`, r.room || t('Χωρίς χώρο'), r.amount, r.count))
    : [...categories].map(([id, x]) => row(id, t(categoryById(id as Item['category']).label), x.amount, x.n)).sort((a, b) => b.amount - a.amount);
  if (c.estimates > 0) rows.push(row('estimates', t('Εκτιμήσεις για όσα δεν έχεις καταγράψει'), c.estimates));
  const top = [...counted].sort((a, b) => b.amount - a.amount).slice(0, SHOWN);
  const grown = c.lines.flatMap(({ item }) => { const g = growthOf(item); return g ? [{ item, g }] : []; }).sort((a, b) => b.g.ratio - a.g.ratio);
  const excluded = c.lines.filter((l) => !l.included).length;
  const notes = [
    c.fromPurchase > 0 && tn(c.fromPurchase, '{n} μετρά με την τιμή αγοράς', '{n} μετρούν με την τιμή αγοράς'),
    c.noValue > 0 && tn(c.noValue, '{n} προϊόν χωρίς αξία', '{n} προϊόντα χωρίς αξία'),
    c.otherCurrency > 0 && tn(c.otherCurrency, '{n} σε άλλο νόμισμα, δεν προστέθηκε', '{n} σε άλλο νόμισμα, δεν προστέθηκαν'),
    excluded > 0 && tn(excluded, '{n} δεν μετρά στο περιεχόμενο', '{n} δεν μετρούν στο περιεχόμενο'),
  ].filter(Boolean);
  return (
    <>
      <Card title={t('Συνολική αξία')}>
        <p className="mt-1 text-[34px] font-extrabold leading-tight">{money(c.total)}</p>
        {notes.length > 0 && <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{notes.join(' · ')}</p>}
        <Link to="/insurance/contents" className="mt-2 inline-block text-[14px] font-semibold text-accent">{t('Αξίες και τι μετράει')}</Link>
      </Card>
      {rows.length > 0 && (
        <Card title={t('Πού βρίσκεται η αξία')}>
          <div className="mb-3 mt-2.5"><Segmented label={t('Ανά')} value={by} onChange={setBy} options={[['room', t('Ανά χώρο')], ['category', t('Ανά κατηγορία')]]} /></div>
          <Bars key={by} rows={rows} />
        </Card>
      )}
      {grown.length > 0 && (
        <Card title={t('Πώς άλλαξε η αξία')}>
          <ul className="mt-1 divide-y divide-line">
            {grown.map(({ item, g }) => (
              <li key={item.id}><Link to={`/item/${item.id}`} className="flex items-baseline justify-between gap-3 py-2.5 text-[15px]">
                <span className="min-w-0 break-words font-semibold">{nameOf(item)}</span>
                <span className={`shrink-0 tabular-nums ${g.amount > 0 ? 'text-ok' : 'text-ink-2'}`}>{growthText(g.amount, g.ratio, g.currency)}</span>
              </Link></li>
            ))}
          </ul>
        </Card>
      )}
      {top.length > 1 && <Card title={t('Τα πιο ακριβά')}><BarList rows={top.map((l) => ({ ...row(l.item.id, nameOf(l.item), l.amount), to: `/item/${l.item.id}` }))} /></Card>}
    </>
  );
}

function SpendTab() {
  const { currency } = useCoverage(), items = useItems(), all = useAllItems(), tasks = useTasks(), day = today();
  const money = (n: number) => fmtMoney(n, currency);
  const s = spendByYear(all, tasks, currency), own = ownershipList(items, tasks, currency, day), series = s.years.length ? yearSeries(s.years, CHART_YEARS) : [];
  const split = (x: Spend, purchases = t('Αγορές')) => [x.purchases > 0 && `${purchases} ${money(x.purchases)}`, x.repairs > 0 && `${t('Επισκευές')} ${money(x.repairs)}`, x.maintenance > 0 && `${t('Συντηρήσεις')} ${money(x.maintenance)}`].filter(Boolean).join(' · ');
  const notes = [
    s.undated > 0 && tn(s.undated, '{n} αγορά χωρίς ημερομηνία δεν εμφανίζεται στα έτη', '{n} αγορές χωρίς ημερομηνία δεν εμφανίζονται στα έτη'),
    s.otherCurrency > 0 && tn(s.otherCurrency, '{n} σε άλλο νόμισμα, δεν προστέθηκε', '{n} σε άλλο νόμισμα, δεν προστέθηκαν'),
  ].filter(Boolean);
  if (!own.length && !s.years.length) return <Nothing>{t('Γράψε τιμές αγοράς και κόστη εργασιών για να δεις τα έξοδα.')}</Nothing>;
  return (
    <>
      {s.years.length > 0 && (
        <Card title={t('Έξοδα ανά έτος')}>
          {series.length > 1 && <SpendChart years={series} currency={currency} />}
          <Bars plain={series.length > 1} rows={s.years.map((y) => ({ key: String(y.year), name: String(y.year), amount: y.total, value: money(y.total), sub: [split(y), y.sold > 0 && t('Από πωλήσεις: {x}', { x: money(y.sold) })].filter(Boolean).join(' · ') }))} />
          {notes.length > 0 && <Note>{notes.join(' · ')}</Note>}
        </Card>
      )}
      {own.length > 0 && (
        <Card title={t('Συνολικό κόστος κατοχής')}>
          <Bars rows={own.map((o) => ({
            key: o.item.id, name: nameOf(o.item), amount: o.total, value: money(o.total), to: `/item/${o.item.id}`,
            sub: <>{split(o, t('Αγορά'))}{o.perYear !== null && <span className="block">{t('{x} ανά έτος, σε {y}', { x: money(o.perYear), y: yearsText(o.years!) })}</span>}</>,
          }))} />
          <Note>{t('Αγορά, επισκευές και συντηρήσεις που έχεις γράψει. Δεν περιλαμβάνει ρεύμα και αναλώσιμα.')}</Note>
        </Card>
      )}
    </>
  );
}

function WarrantyTab() {
  const items = useItems(), show = useShow(), day = today();
  const all = items.map((item) => ({ item, w: warrantyInfo(item, day) }));
  const count = (k: WarrantyState) => all.filter((x) => x.w.state === k).length;
  const next = all.filter((x) => x.w.daysLeft !== null && x.w.daysLeft >= 0).sort((a, b) => a.w.daysLeft! - b.w.daysLeft!).slice(0, SHOWN * 2);
  const months = expiryMonths(items, day, CHART_MONTHS);
  const rows: [WarrantyState, string][] = [['active', t('Ενεργή')], ['expiring', t('Λήγει σύντομα')], ['expired', t('Έχει λήξει')], ['none', t('Χωρίς στοιχεία')]];
  return (
    <>
      <Card title={t('Εγγυήσεις')}><Counts rows={rows.map(([k, label]) => ({ key: k, label, n: count(k), open: () => show({ warranty: [k] }) }))} /></Card>
      {next.length > 0 && (
        <Card title={t('Επόμενες λήξεις')}>
          {months.reduce((n, m) => n + m.items.length, 0) > 1 && <ExpiryChart months={months} />}
          <ul className="mt-1 divide-y divide-line">
            {next.map(({ item, w }) => (
              <li key={item.id}><Link to={`/item/${item.id}`} className="flex items-baseline justify-between gap-3 py-2.5 text-[15px]">
                <span className="min-w-0 break-words font-semibold">{nameOf(item)}</span>
                <span className={`shrink-0 ${w.state === 'expiring' ? 'font-semibold text-warn' : 'text-ink-2'}`}>{fmtDate(w.until!)}</span>
              </Link></li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function MissingTab() {
  const items = useItems(), show = useShow();
  const filter = (k: Missing): Partial<Filters> => (k === 'receipt' || k === 'manual' ? { [k]: 'no' } : { missing: [k] });
  const rows = missingKinds.map((k) => ({ key: k, label: missingLabel(k), n: items.filter((i) => isMissing(i, k)).length, open: () => show(filter(k)) })).sort((a, b) => b.n - a.n);
  const complete = items.filter((i) => missingKinds.every((k) => !isMissing(i, k))).length;
  return (
    <Card title={t('Προϊόντα στα οποία λείπει')}>
      <Counts rows={rows} />
      <Note>{t('{n} από {all} έχουν όλα τα στοιχεία.', { n: complete, all: items.length })}</Note>
    </Card>
  );
}

function Counts({ rows }: { rows: { key: string; label: string; n: number; open: () => void }[] }) {
  return (
    <ul className="mt-1 divide-y divide-line">
      {rows.map((r) => (
        <li key={r.key}><button type="button" disabled={!r.n} onClick={r.open} className="flex w-full items-center justify-between gap-3 py-3 text-left text-[15px] disabled:text-ink-3">
          <span className="font-semibold">{r.label}</span><span className="flex items-center gap-2 tabular-nums"><span className="font-bold">{r.n}</span>{r.n > 0 && <span className="text-ink-3" aria-hidden="true">›</span>}</span>
        </button></li>
      ))}
    </ul>
  );
}
