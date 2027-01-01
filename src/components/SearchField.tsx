/** Πεδίο αναζήτησης μιας λίστας, με δικό του «×» (του συστήματος κρύβεται, για να μη φαίνονται δύο). */
import { t } from '@/i18n';
import { IconClose, IconSearch } from './icons';

export function SearchField({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <IconSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-ink-3" />
      <input type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
        className="input rounded-full pl-12 pr-12 [&::-webkit-search-cancel-button]:hidden" placeholder={placeholder} aria-label={t('Αναζήτηση')}
        value={value} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" className="icon-btn absolute right-1 top-1/2 size-9 -translate-y-1/2" onClick={() => onChange('')} aria-label={t('Καθαρισμός αναζήτησης')}>
          <IconClose className="text-lg" />
        </button>
      )}
    </div>
  );
}
