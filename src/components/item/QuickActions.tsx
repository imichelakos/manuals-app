/** Κάτω από τον τίτλο: τα τρία που χρειάζονται πιο συχνά. Ένα αρχείο → ανοίγει αμέσως· κανένα ή πολλά → η ενότητά τους. */
import type { ReactNode } from 'react';
import { IconFile, IconReceipt, IconWarn } from '@/components/icons';
import type { AttachmentKind, Item } from '@/domain/model';
import { t } from '@/i18n';
import { useOpenAttachment } from './openAttachment';

export function QuickActions({ item, onFind, onSection, onBroken }: {
  item: Item; onFind: () => void; onSection: (kind: 'manual' | 'receipt') => void; onBroken: () => void;
}) {
  const { open, viewer } = useOpenAttachment(item.id);
  const files = (kind: AttachmentKind) => item.attachments.filter((a) => a.kind === kind);
  const manuals = files('manual'), receipts = files('receipt');
  const button = (icon: ReactNode, label: string, has: boolean, onClick: () => void) => (
    <button type="button" onClick={onClick} className={`flex min-h-[4.75rem] flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2 text-center text-[13px] font-semibold leading-tight transition active:scale-[0.98] ${has ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-ink-2'}`}>
      <span className="text-2xl">{icon}</span>{label}
    </button>
  );
  return (
    <div className="mb-4 grid grid-cols-3 gap-2.5" role="group" aria-label={t('Γρήγορες ενέργειες')}>
      {button(<IconFile />, manuals.length ? t('Εγχειρίδιο') : t('Βρες εγχειρίδιο'), manuals.length > 0, () => (manuals.length === 1 ? void open(manuals[0]!) : manuals.length ? onSection('manual') : onFind()))}
      {button(<IconReceipt />, receipts.length ? t('Απόδειξη') : t('Βάλε απόδειξη'), receipts.length > 0, () => (receipts.length === 1 ? void open(receipts[0]!) : onSection('receipt')))}
      {button(<IconWarn />, t('Κάτι χάλασε;'), true, onBroken)}
      {viewer}
    </div>
  );
}
