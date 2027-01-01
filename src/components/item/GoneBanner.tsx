/** Στην κορυφή της καρτέλας ενός προϊόντος που ο χρήστης δεν έχει πια: τι έγινε, διόρθωση, επιστροφή στη Βιβλιοθήκη. */
import { useState } from 'react';
import { Link } from 'react-router';
import { updateItem } from '@/data/library';
import { isLoss } from '@/domain/gone';
import type { Item } from '@/domain/model';
import { t } from '@/i18n';
import { GoneSheet } from './GoneSheet';
import { goneText } from './goneText';

export function GoneBanner({ item }: { item: Item }) {
  const [editing, setEditing] = useState(false);
  const g = item.gone!;
  return (
    <section className="card mb-4 p-5" aria-label={t('Δεν το έχω πια')}>
      <p className="text-[17px] font-bold">{goneText(item)}</p>
      {(g.to || g.note) && <p className="mt-1 break-words text-[15px] text-ink-2">{[g.to && t('Σε: {name}', { name: g.to }), g.note].filter(Boolean).join(' · ')}</p>}
      {isLoss(item) && <Link to="/insurance" className="mt-2 inline-block text-[14px] font-semibold text-accent">{t('Δήλωση ζημιάς στην ασφάλεια ›')}</Link>}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button type="button" className="btn btn-plain" onClick={() => setEditing(true)}>{t('Επεξεργασία')}</button>
        <button type="button" className="btn btn-plain" onClick={() => void updateItem(item.id, (c) => ({ ...c, gone: undefined }))}>{t('Το έχω ξανά')}</button>
      </div>
      {editing && <GoneSheet item={item} onClose={() => setEditing(false)} />}
    </section>
  );
}
