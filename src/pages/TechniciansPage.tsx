/** Εργασίες → «Τεχνικοί»: ο κατάλογος, με κλήση και τις εργασίες του καθενός. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTasks } from '@/data/tasks';
import { useTechnicians } from '@/data/technicians';
import { dialable } from '@/domain/policy';
import { techniciansOf, type Technician } from '@/domain/technician';
import { compareText, t, tn } from '@/i18n';
import { PageBack } from '@/components/PageBack';
import { TechnicianSheet } from '@/components/tasks/TechnicianSheet';
import { IconPhone, IconPlus } from '@/components/icons';

export default function TechniciansPage() {
  const technicians = [...useTechnicians()].sort((a, b) => compareText(a.name, b.name)), tasks = useTasks();
  const nav = useNavigate();
  const [sheet, setSheet] = useState<Technician | 'new' | null>(null);
  const tasksOf = (x: Technician) => tasks.filter((k) => techniciansOf(k).some((y) => y.id === x.id));
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <PageBack label={t('Πίσω στις εργασίες')} onBack={() => void nav('/tasks')} />
      <h1 className="pb-4 pt-1 text-[28px] font-extrabold leading-tight">{t('Τεχνικοί')}</h1>
      {technicians.length === 0 && <p className="card mb-4 p-6 text-center text-[15px] leading-relaxed text-ink-2">{t('Όποιον γράφεις σε μια εργασία τον βρίσκεις εδώ, με το τηλέφωνό του.')}</p>}
      {technicians.length > 0 && (
        <ul className="card mb-4 divide-y divide-line px-5 py-1">
          {technicians.map((x) => {
            const n = tasksOf(x).length;
            return (
              <li key={x.id} className="flex items-center gap-3">
                <button type="button" className="min-w-0 flex-1 py-3 text-left" onClick={() => setSheet(x)}>
                  <span className="block break-words text-[16px] font-semibold">{x.name}</span>
                  <span className="block break-words text-[13px] leading-snug text-ink-2">{[x.specialty, n > 0 && tn(n, '{n} εργασία', '{n} εργασίες')].filter(Boolean).join(' · ') || x.phone}</span>
                  {x.notes && <span className="line-clamp-2 break-words text-[13px] leading-snug text-ink-2">{x.notes}</span>}
                </button>
                {dialable(x.phone) && <a href={`tel:${dialable(x.phone)}`} className="icon-btn -mr-2 shrink-0 text-accent" aria-label={t('Κλήση: {name}', { name: x.name })}><IconPhone className="text-2xl" /></a>}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="btn btn-primary w-full" onClick={() => setSheet('new')}><IconPlus className="text-xl" />{t('Νέος τεχνικός')}</button>
      {sheet && <TechnicianSheet technician={sheet === 'new' ? undefined : sheet} tasks={sheet === 'new' ? [] : tasksOf(sheet)} onClose={() => setSheet(null)} />}
    </div>
  );
}
