/** Το εγχειρίδιο περνά σε όλα τα ίδια προϊόντα (domain/twins), με μήνυμα και «Αναίρεση». Καλείται όταν μπει εγχειρίδιο, όταν δημιουργηθούν προϊόντα και όταν αλλάξει μάρκα ή μοντέλο. */
import { getItem, liveItems, updateItem } from '@/data/library';
import { hasDigitalManual } from '@/domain/model';
import { manualSharing } from '@/domain/twins';
import { t, tn } from '@/i18n';
import { toast } from './Toast';

export async function shareManual(ids: string[]): Promise<void> {
  const added = new Map<string, string[]>();
  let received = 0;
  for (const id of ids) {
    const item = getItem(id);
    if (!item || item.gone) continue;
    for (const { itemId, attachments } of manualSharing(item, liveItems())) {
      // το patch ξαναελέγχει: στο μεταξύ μπορεί να μπήκε άλλο εγχειρίδιο
      let put = false;
      await updateItem(itemId, (c) => { put = !hasDigitalManual(c); return put ? { ...c, attachments: [...c.attachments, ...attachments] } : c; });
      if (!put) continue;
      added.set(itemId, attachments.map((a) => a.id));
      if (ids.includes(itemId)) received++;
    }
  }
  if (!added.size) return;
  const undo = async () => { for (const [id, own] of added) await updateItem(id, (c) => ({ ...c, attachments: c.attachments.filter((a) => !own.includes(a.id)) })); };
  toast(received === added.size && added.size === 1 ? t('Το εγχειρίδιο υπήρχε ήδη σε ίδιο προϊόν και μπήκε κι εδώ') : tn(added.size, 'Το εγχειρίδιο μπήκε και σε {n} ίδιο προϊόν', 'Το εγχειρίδιο μπήκε και σε {n} ίδια προϊόντα'),
    'ok', { label: t('Αναίρεση'), run: () => void undo() });
}
