import { t } from '@/i18n';
import { toast } from './Toast';

/** Αντιγραφή στο πρόχειρο, με μήνυμα για το αποτέλεσμα. */
export async function copyText(text: string): Promise<void> {
  try { await navigator.clipboard.writeText(text); toast(t('Αντιγράφηκε')); } catch { toast(t('Η αντιγραφή απέτυχε.'), 'error'); }
}
