/** Σπίτι → «Αναφορές»: το έτος, οι πωλήσεις, και όσες φτιάχνει ο χρήστης, σε PDF ή για Excel (CSV). */
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAllItems } from '@/data/library';
import { useReports } from '@/data/reports';
import { useTasks } from '@/data/tasks';
import { today } from '@/domain/dates';
import { annualReport, MAX_PDF_COLUMNS, reportItems, reportYears, salesOf, saleYears, type Report } from '@/domain/report';
import { compareText, t, tn } from '@/i18n';
import { buildPdf, pdfName, type StoredAppendix } from '@/services/pdf/build';
import type { PdfAppendix, PdfSpec } from '@/services/pdf/writer';
import { saveFile } from '@/services/platform';
import { Switch } from '@/components/controls';
import { IconPlus } from '@/components/icons';
import { useCoverage } from '@/components/insurance/CoverageCard';
import { receiptAppendix } from '@/components/insurance/insuranceDoc';
import { PageBack } from '@/components/PageBack';
import { PdfReady, type ReadyPdf } from '@/components/PdfReady';
import { annualCsv, annualSpec, annualTitle, annualTotals, customCsv, customSpec, salesCsv, salesSpec, salesTitle, salesTotal } from '@/components/reports/reportDoc';
import { ReportSheet } from '@/components/reports/ReportSheet';
import { toast } from '@/components/Toast';

interface Output { title: string; pdf: (files: PdfAppendix[]) => PdfSpec; csv: () => Blob; stored?: StoredAppendix[]; noPdf?: boolean }

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="card p-5" aria-label={title}><h2 className="section-title">{title}</h2>{children}</section>;
}
function YearSelect({ years, value, onChange }: { years: number[]; value: number; onChange: (y: number) => void }) {
  return <select aria-label={t('Έτος')} className="input mt-2.5" value={value} onChange={(e) => onChange(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>;
}

export default function ReportsPage() {
  const nav = useNavigate(), day = today(), { currency } = useCoverage();
  const all = useAllItems(), tasks = useTasks(), reports = [...useReports()].sort((a, b) => compareText(a.name, b.name));
  const years = reportYears(all, tasks), soldIn = saleYears(all);
  const [pickedYear, setYear] = useState<number | null>(null);
  const [pickedSales, setSalesYear] = useState<number | null>(null);
  const [withReceipts, setReceipts] = useState(false);
  const [sheet, setSheet] = useState<Report | 'new' | null>(null);
  const [made, setMade] = useState<ReadyPdf | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async (o: Output) => {
    setBusy(true);
    try { setMade({ pdf: await buildPdf(o.pdf, o.stored ?? []), name: pdfName(o.title), title: o.title }); }
    catch { toast(t('Το PDF δεν δημιουργήθηκε. Δοκίμασε ξανά.'), 'error'); } finally { setBusy(false); }
  };
  const buttons = (o: Output, empty = false) => (
    <div className="mt-3 grid grid-cols-2 gap-2.5">
      <button type="button" className="btn btn-soft" disabled={busy || empty || o.noPdf} aria-label={`PDF: ${o.title}`} onClick={() => void create(o)}>PDF</button>
      <button type="button" className="btn btn-plain" disabled={busy || empty} aria-label={`Excel (CSV): ${o.title}`} onClick={() => void saveFile(o.csv(), pdfName(o.title).replace(/pdf$/, 'csv'))}>Excel (CSV)</button>
    </div>
  );
  const year = pickedYear !== null && years.includes(pickedYear) ? pickedYear : years[0], salesYear = pickedSales !== null && soldIn.includes(pickedSales) ? pickedSales : soldIn[0];
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <PageBack label={t('Πίσω στο σπίτι')} onBack={() => void nav('/home')} />
      <h1 className="pb-3 pt-1 text-[28px] font-extrabold leading-tight">{t('Αναφορές')}</h1>
      <div className="flex flex-col gap-4">
        <Card title={t('Ετήσια αναφορά')}>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Αγορές, επισκευές, συντηρήσεις, εγγυήσεις που λήγουν και όσα έφυγαν.')}</p>
          {year === undefined ? <p className="mt-2 text-[15px] text-ink-2">{t('Χρειάζονται ημερομηνίες σε αγορές ή εργασίες.')}</p> : (() => {
            const r = annualReport(all, tasks, year), sum = annualTotals(r);
            return (
              <>
                <YearSelect years={years} value={year} onChange={setYear} />
                {(sum.total || sum.sold) && <p className="mt-2 text-[14px] text-ink-2">{[sum.total && t('Έξοδα: {x}', { x: sum.total }), sum.sold && t('Από πωλήσεις: {x}', { x: sum.sold })].filter(Boolean).join(' · ')}</p>}
                {buttons({ title: annualTitle(year), pdf: () => annualSpec(r, all, tasks, currency, day), csv: () => annualCsv(r, all) })}
              </>
            );
          })()}
        </Card>

        <Card title={t('Πωλήσεις')}>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Αγορά, πώληση, χρόνια κατοχής και απόδειξη για κάθε προϊόν που πούλησες, για τον λογιστή σου.')}</p>
          {salesYear === undefined ? <p className="mt-2 text-[15px] text-ink-2">{t('Δεν έχεις σημειώσει πωλήσεις.')}</p> : (() => {
            const sales = salesOf(all, salesYear), receipts = receiptAppendix(sales.map((s) => s.item));
            return (
              <>
                <YearSelect years={soldIn} value={salesYear} onChange={setSalesYear} />
                <p className="mt-2 text-[14px] text-ink-2">{[tn(sales.length, '{n} πώληση', '{n} πωλήσεις'), salesTotal(sales)].filter(Boolean).join(' · ')}</p>
                {receipts.length > 0 && (
                  <div className="mt-2 flex items-center justify-between gap-3"><p className="text-[15px] font-semibold">{t('Μαζί με τα παραστατικά')}</p><Switch label={t('Μαζί με τα παραστατικά')} on={withReceipts} onChange={setReceipts} /></div>
                )}
                {buttons({ title: salesTitle(salesYear), pdf: (files) => salesSpec(sales, salesYear, day, files), csv: () => salesCsv(sales), stored: withReceipts ? receipts : [] })}
                <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{t('Η εφαρμογή δεν υπολογίζει φόρο. Πες στον λογιστή σου αν κάτι ήταν δώρο ή κληρονομιά: σε κάποιες χώρες αλλάζει τι ισχύει.')}</p>
              </>
            );
          })()}
        </Card>

        <Card title={t('Οι δικές μου αναφορές')}>
          {!reports.length && <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Διάλεξε στήλες, φίλτρα και σειρά μία φορά, και βγάλε την αναφορά όποτε τη χρειάζεσαι, με τα στοιχεία της ημέρας.')}</p>}
          {reports.length > 0 && (
            <ul className="mt-1 divide-y divide-line">
              {reports.map((r) => {
                const items = reportItems(r, all, day, { compare: compareText, label: t });
                return (
                  <li key={r.id} className="py-3">
                    <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setSheet(r)}>
                      <span className="min-w-0"><span className="block break-words text-[16px] font-semibold">{r.name}</span><span className="block text-[13px] text-ink-2">{[tn(items.length, '{n} προϊόν', '{n} προϊόντα'), tn(r.columns.length, '{n} στήλη', '{n} στήλες')].join(' · ')}</span></span>
                      <span className="shrink-0 text-[14px] font-semibold text-accent">{t('Αλλαγή')}</span>
                    </button>
                    {buttons({ title: r.name, pdf: () => customSpec(r, items, tasks, day), csv: () => customCsv(r, items, tasks, day), noPdf: r.columns.length > MAX_PDF_COLUMNS }, !items.length)}
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => setSheet('new')}><IconPlus className="text-xl" />{t('Νέα αναφορά')}</button>
        </Card>

        <p className="px-1 text-[14px] leading-relaxed text-ink-2">
          {t('Ο φάκελος για τον ασφαλιστή είναι στην «Ασφάλεια σπιτιού», και το ιστορικό μιας συσκευής στην καρτέλα της.')} <Link to="/insurance" className="font-semibold text-accent">{t('Ασφάλεια σπιτιού')}</Link>
        </p>
      </div>
      {sheet && <ReportSheet report={sheet === 'new' ? undefined : sheet} onClose={() => setSheet(null)} />}
      {made && <PdfReady made={made} onClose={() => setMade(null)} />}
    </div>
  );
}
