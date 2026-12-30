/**
 * Κάτω από την «αξία αντικατάστασης σήμερα»: εκτίμηση από τον δείκτη τιμών (domain/replacement), που γράφεται μόνο με
 * πάτημα, και αναζήτηση της σημερινής τιμής, με το προϊόν συμπληρωμένο.
 */
import { usePriceIndex } from '@/data/priceIndex';
import { useSettings } from '@/data/settings';
import { priceSearchUrl } from '@/domain/manualSearch';
import type { Item } from '@/domain/model';
import { regionOf } from '@/domain/region';
import { estimateReplacement, losesBySpecs, type PriceKind, type ReplacementEstimate } from '@/domain/replacement';
import { ExternalLink } from '@/components/ExternalLink';
import { IconExternal, IconPlus } from '@/components/icons';
import { fmtMoney, fmtMonth, getLang, regionName, t, userLanguages } from '@/i18n';

const kindLabel = (k: PriceKind): string => ({
  furniture: t('έπιπλα'), large: t('μεγάλες συσκευές'), small: t('μικρές συσκευές'), tools: t('εργαλεία'),
  computing: t('τηλέφωνα και υπολογιστές'), av: t('εικόνα και ήχος'),
})[k];

export function ReplacementHint({ item, onPick }: { item: Item; onPick: (e: ReplacementEstimate) => void }) {
  const index = usePriceIndex(), { engine } = useSettings();
  const e = index && item.insurance?.value === undefined ? estimateReplacement(item, index, regionOf(userLanguages())) : null;
  const url = priceSearchUrl(item, engine, getLang());
  if (!e && !url) return null;
  return (
    <div className="mt-1.5">
      {e && (
        <>
          <button type="button" className="chip max-w-full shrink gap-1 rounded-2xl border-transparent bg-accent-soft px-2 py-1 text-left text-[13px] text-accent" onClick={() => onPick(e)}>
            <IconPlus className="shrink-0 text-xs" /><span className="min-w-0 break-words">{t('περίπου {x}', { x: fmtMoney(e.amount, e.currency) })}</span>
          </button>
          <p className="mt-1 text-[13px] leading-snug text-ink-2">
            {t('Εκτίμηση από την τιμή αγοράς. Δείκτης τιμών Eurostat: {kind}, {country}, {from} → {to}.', { kind: kindLabel(e.kind), country: regionName(e.country), from: e.year, to: fmtMonth(e.latest) })}
            {losesBySpecs(e.kind) && ` ${t('Αφορά συσκευή με ίδιες δυνατότητες: ένα σημερινό μοντέλο μπορεί να κοστίζει περισσότερο.')}`}
          </p>
        </>
      )}
      {url && <ExternalLink href={url} className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent">{t('Βρες τη σημερινή τιμή')}<IconExternal className="text-base" /></ExternalLink>}
    </div>
  );
}
