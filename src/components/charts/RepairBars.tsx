/** Επισκευές (όσες έγιναν και η νέα προσφορά) απέναντι σε ένα καινούργιο, στην ίδια κλίμακα. */
import { fmtMoney, t } from '@/i18n';

export function RepairBars({ past, quote, fresh, currency }: { past: number; quote: number; fresh: number; currency: string }) {
  const max = Math.max(past + quote, fresh), money = (n: number) => fmtMoney(n, currency), size = (n: number) => ({ width: `${(n / max) * 100}%` });
  const head = (name: string, amount: number) => <p className="flex justify-between gap-3 text-[14px]"><span>{name}</span><span className="font-semibold tabular-nums">{money(amount)}</span></p>;
  return (
    <div className="mt-3 space-y-3">
      <div>
        {head(t('Επισκευές'), past + quote)}
        <div className="mt-1 flex h-3 gap-0.5" aria-hidden="true">
          {past > 0 && <div className="bg-chart-2 opacity-50" style={size(past)} />}<div className="min-w-1 rounded-r-[4px] bg-chart-2" style={size(quote)} />
        </div>
        {past > 0 && (
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-chart-2 opacity-50" aria-hidden="true" />{t('Ως τώρα {x}', { x: money(past) })}</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-chart-2" aria-hidden="true" />{t('Αυτή {x}', { x: money(quote) })}</span>
          </p>
        )}
      </div>
      <div>{head(t('Ένα καινούργιο'), fresh)}<div className="mt-1 h-3" aria-hidden="true"><div className="h-full rounded-r-[4px] bg-chart-1" style={size(fresh)} /></div></div>
    </div>
  );
}
