/** Τι είναι μια προστασία που αγοράστηκε μαζί με το προϊόν («Protection Plus»), και πού γράφονται οι όροι της. */
import { useSettings } from '@/data/settings';
import { currencyOf } from '@/domain/currency';
import { termsSearchUrl } from '@/domain/manualSearch';
import type { Item, WarrantyPart } from '@/domain/model';
import { ExternalLink } from '@/components/ExternalLink';
import { IconExternal } from '@/components/icons';
import { fmtDate, fmtMoney, getLang, t } from '@/i18n';

export function TermsLink({ item, part }: { item: Item; part: WarrantyPart }) {
  const { engine } = useSettings();
  const url = termsSearchUrl({ brand: item.brand, store: item.purchase.store ?? '', name: part.name }, engine, getLang());
  return url && <ExternalLink href={url} className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent">{t('Βρες τους όρους')}<IconExternal className="text-base" /></ExternalLink>;
}

export function ProtectionNote({ item, part }: { item: Item; part: WarrantyPart }) {
  const bought = [part.price !== undefined && fmtMoney(part.price, currencyOf(part)), item.purchase.date && fmtDate(item.purchase.date), item.purchase.store].filter(Boolean).join(' · ');
  return (
    <div className="mb-3">
      <p className="text-[13px] font-bold text-accent">{t('Προστασία που αγόρασες')}</p>
      {bought && <p className="break-words text-[13px] text-ink-2">{bought}</p>}
      <p className="mt-1 text-[14px] leading-relaxed">{t('Την πλήρωσες χωριστά, μαζί με το προϊόν. Συνήθως επεκτείνει την εγγύηση ή καλύπτει ατυχήματα. Τι ισχύει για σένα το γράφουν οι όροι του καταστήματος.')}</p>
      <TermsLink item={item} part={part} />
    </div>
  );
}
