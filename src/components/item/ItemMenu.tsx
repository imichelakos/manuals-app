/**
 * «⋯» στην κορυφή της καρτέλας: όσα γίνονται σπάνια. Η διαγραφή είναι τελευταία και λέει πότε είναι η σωστή επιλογή:
 * σβήνει την καρτέλα μετά από 30 ημέρες, ενώ το «Δεν το έχω πια» την κρατά.
 */
import { useId, useState, type ReactNode } from 'react';
import { ConfirmDelete } from '@/components/controls';
import { IconBox, IconMore, IconTag, IconTasks } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import type { Item } from '@/domain/model';
import { t } from '@/i18n';

export type MenuAction = 'choose' | 'listing' | 'gone';

export function ItemMenu({ item, onAction, onDelete }: { item: Item; onAction: (a: MenuAction) => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const row = (a: MenuAction, icon: ReactNode, title: string, text: string) => (
    <li>
      <button type="button" className="flex min-h-14 w-full items-center gap-3 py-3 text-left" aria-label={title} aria-describedby={`${id}-${a}`} onClick={() => { setOpen(false); onAction(a); }}>
        <span className="shrink-0 text-2xl text-accent">{icon}</span>
        <span className="min-w-0"><span className="block text-[15px] font-bold">{title}</span><span id={`${id}-${a}`} className="block text-[13px] leading-snug text-ink-2">{text}</span></span>
      </button>
    </li>
  );
  return (
    <>
      <button type="button" className="icon-btn -mr-2" aria-label={t('Περισσότερες ενέργειες')} aria-haspopup="dialog" onClick={() => setOpen(true)}><IconMore className="text-2xl" /></button>
      {open && (
        <Sheet title={t('Ενέργειες')} onClose={() => setOpen(false)}>
          <ul className="divide-y divide-line">
            {!item.gone && item.category !== 'collectible' && row('choose', <IconTasks />, t('Επισκευή ή αλλαγή;'), t('Η προσφορά του τεχνικού δίπλα στην τιμή ενός καινούργιου'))}
            {!item.gone && row('listing', <IconTag />, t('Ετοίμασε αγγελία'), t('Κείμενο και φωτογραφίες για πώληση'))}
            {!item.gone && row('gone', <IconBox />, t('Δεν το έχω πια'), t('Πουλήθηκε, χαρίστηκε ή χάλασε. Το ιστορικό μένει.'))}
            <li className="flex min-h-14 items-center justify-between gap-3 py-3">
              <span className="min-w-0"><span className="block text-[15px] font-bold text-bad">{t('Διαγραφή προϊόντος')}</span><span className="block text-[13px] leading-snug text-ink-2">{t('Μόνο αν μπήκε κατά λάθος. Μένει στα «Πρόσφατα διαγραμμένα» για 30 ημέρες.')}</span></span>
              <ConfirmDelete label={t('Διαγραφή προϊόντος')} onConfirm={onDelete} className="icon-btn shrink-0 text-bad" />
            </li>
          </ul>
        </Sheet>
      )}
    </>
  );
}
