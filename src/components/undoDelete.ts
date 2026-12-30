/** Μήνυμα μετά από διαγραφή, με «Αναίρεση». Αν το χάσει ο χρήστης, η εγγραφή είναι στα «Πρόσφατα διαγραμμένα». */
import { restoreRecord } from '@/data/records';
import { t } from '@/i18n';
import { toast } from './Toast';

export const toastDeleted = (text: string, id: string): void => toast(text, 'ok', { label: t('Αναίρεση'), run: () => void restore(id) });

export async function restore(id: string): Promise<void> {
  const ok = await restoreRecord(id).catch(() => false);
  toast(ok ? t('Επανήλθε') : t('Η επαναφορά απέτυχε.'), ok ? 'ok' : 'error');
}
