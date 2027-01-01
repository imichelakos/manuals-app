/** Εγγυήσεις που λήγουν τους επόμενους μήνες: μία κουκκίδα για κάθε προϊόν, στον μήνα του. Πάτημα δείχνει ποια είναι. */
import { useState } from 'react';
import { displayName, type Item } from '@/domain/model';
import { fmtMonth, t } from '@/i18n';
import { CHART, ChartFrame, GridLines } from './ChartFrame';

const { w: W, top: TOP, bottom: BOTTOM } = CHART;

export function ExpiryChart({ months }: { months: { month: string; items: Item[] }[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  // λίγες λήξεις ανά μήνα: χαμηλότερο διάγραμμα, χωρίς άδειο χώρο από πάνω
  const slot = W / months.length, most = Math.max(...months.map((m) => m.items.length), 1), step = Math.min(14, (BOTTOM - TOP) / most), r = Math.min(5, step / 2 - 0.75, slot / 2 - 1);
  const shown = months.find((m) => m.month === picked) ?? months.find((m) => m.items.length)!, i = months.indexOf(shown);
  const height = Math.min(CHART.h, step * Math.max(most, 2) + CHART.h - BOTTOM + 8), y = CHART.h - height;
  return (
    <ChartFrame label={t('Εγγυήσεις που λήγουν')} title={`${fmtMonth(shown.month)}: ${shown.items.map((x) => displayName(x) || t('Χωρίς όνομα')).join(', ') || t('καμία')}`} height={height} ends={[fmtMonth(months[0]!.month), fmtMonth(months.at(-1)!.month)]}
      onPoint={(x) => setPicked(months[Math.min(months.length - 1, Math.max(0, Math.floor(x / slot)))]!.month)}>
      <rect x={i * slot} y={y} width={slot} height={BOTTOM - y} rx={4} className="fill-surface-2" />
      <GridLines at={[0]} />
      {months.map((m, k) => m.items.map((x, n) => <circle key={x.id} cx={(k + 0.5) * slot} cy={BOTTOM - step * (n + 0.5) - 1} r={r} className="fill-accent" />))}
    </ChartFrame>
  );
}
