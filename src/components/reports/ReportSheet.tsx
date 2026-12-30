/** Νέα ή υπάρχουσα αναφορά του χρήστη: όνομα, στήλες, φίλτρα (τα ίδια με της Βιβλιοθήκης), σειρά. Η εξαγωγή γίνεται από τη λίστα. */
import { useMemo, useState } from 'react';
import { useAllItems } from '@/data/library';
import { deleteReport, saveReport } from '@/data/reports';
import { today } from '@/domain/dates';
import { emptyReport, MAX_PDF_COLUMNS, reportColumns, reportItems, reportSorts, type Report, type ReportColumn, type ReportSort } from '@/domain/report';
import { activeFilterCount, buildIndex, facets } from '@/domain/search';
import { compareText, t, tn } from '@/i18n';
import { ConfirmDelete, Switch } from '@/components/controls';
import { FilterSheet } from '@/components/FilterSheet';
import { IconFilter } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { toastDeleted } from '@/components/undoDelete';
import { columnLabel, reportSortLabel } from './columns';

export function ReportSheet({ report, onClose }: { report?: Report; onClose: () => void }) {
  const all = useAllItems(), day = today();
  const [f, setF] = useState<Report>(() => report ?? emptyReport());
  const [filtering, setFiltering] = useState(false);
  const [busy, setBusy] = useState(false);
  const language = { compare: compareText, label: t };
  const pool = useMemo(() => all.filter((i) => f.withGone || !i.gone), [all, f.withGone]);
  const counts = useMemo(() => facets(buildIndex(pool, { compare: compareText, label: t }), { query: '', filters: f.filters, today: day }), [pool, f.filters, day]);
  if (filtering) return <FilterSheet filters={f.filters} counts={counts} onChange={(filters) => setF({ ...f, filters })} onClose={() => setFiltering(false)} />;

  const n = reportItems(f, all, day, language).length, active = activeFilterCount(f.filters);
  // οι στήλες κρατούν πάντα την ίδια σειρά, όποια κι αν πατηθεί πρώτη
  const toggle = (c: ReportColumn) => setF({ ...f, columns: reportColumns.filter((x) => (x === c ? !f.columns.includes(c) : f.columns.includes(x))) });
  const save = async () => {
    setBusy(true);
    try { await saveReport({ ...f, name: f.name.trim() }); onClose(); } catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={report ? t('Αναφορά') : t('Νέα αναφορά')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy || !f.name.trim() || !f.columns.length} onClick={() => void save()}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      <div className="space-y-4">
        <div><label className="label" htmlFor="r-name">{t('Όνομα')}</label><input id="r-name" className="input" maxLength={120} autoComplete="off" value={f.name} placeholder={t('π.χ. Συσκευές κουζίνας')} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <fieldset>
          <legend className="label">{t('Στήλες')}</legend>
          <div className="flex flex-wrap gap-2">
            {reportColumns.map((c) => { const on = f.columns.includes(c); return <button key={c} type="button" aria-pressed={on} className={`chip ${on ? 'chip-on' : ''}`} onClick={() => toggle(c)}>{columnLabel(c)}</button>; })}
          </div>
          {f.columns.length > MAX_PDF_COLUMNS && <p className="mt-2 text-[13px] leading-relaxed text-warn" role="status">{t('Το PDF χωρά έως {n} στήλες. Με περισσότερες, η αναφορά βγαίνει μόνο για Excel.', { n: MAX_PDF_COLUMNS })}</p>}
        </fieldset>
        <div>
          <p className="label">{t('Ποια προϊόντα')}</p>
          <button type="button" className="btn btn-plain w-full" onClick={() => setFiltering(true)}><IconFilter className="text-xl" />{t('Φίλτρα')}{active > 0 && ` (${active})`}</button>
          {all.some((i) => i.gone) && (
            <div className="mt-3 flex items-center justify-between gap-3"><p className="text-[15px] font-semibold">{t('Και όσα δεν έχω πια')}</p><Switch label={t('Και όσα δεν έχω πια')} on={f.withGone} onChange={(withGone) => setF({ ...f, withGone })} /></div>
          )}
        </div>
        <div>
          <label className="label" htmlFor="r-sort">{t('Ταξινόμηση')}</label>
          <select id="r-sort" className="input" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as ReportSort })}>{reportSorts.map((s) => <option key={s} value={s}>{reportSortLabel(s)}</option>)}</select>
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] font-semibold" role="status">{tn(n, 'Η αναφορά έχει {n} προϊόν', 'Η αναφορά έχει {n} προϊόντα')}</p>
          {report && <ConfirmDelete label={t('Διαγραφή αναφοράς')} onConfirm={() => void deleteReport(report.id).then(() => { toastDeleted(t('Η αναφορά διαγράφηκε'), report.id); onClose(); })} />}
        </div>
      </div>
    </Sheet>
  );
}
