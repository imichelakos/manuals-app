/** Ταξινόμηση λίστας, ορατή δίπλα στο πλήθος των αποτελεσμάτων· στο iOS ανοίγει το μενού του συστήματος. */
import { t } from '@/i18n';

export function SortSelect<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span className="relative inline-flex items-center font-semibold text-accent">
      <select aria-label={t('Ταξινόμηση')} className="min-h-9 appearance-none bg-transparent pl-1 pr-5 text-right text-sm font-semibold outline-offset-2" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute right-0 text-xs">▾</span>
    </span>
  );
}
