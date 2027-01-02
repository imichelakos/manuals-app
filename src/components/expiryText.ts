import type { Reminder } from '@/domain/reminders';
import { t, tn } from '@/i18n';

/** Πότε λήγει μια εγγύηση ή ένα ασφαλιστήριο, μετρώντας από σήμερα. */
export function expiryText(about: Exclude<Reminder['about'], 'task'>, left: number): string {
  if (about === 'policy') return left < 0 ? t('Το ασφαλιστήριο έληξε') : left === 0 ? t('Το ασφαλιστήριο λήγει σήμερα') : tn(left, 'Το ασφαλιστήριο λήγει σε {n} ημέρα', 'Το ασφαλιστήριο λήγει σε {n} ημέρες');
  return left < 0 ? t('Η εγγύηση έληξε') : left === 0 ? t('Η εγγύηση λήγει σήμερα') : tn(left, 'Η εγγύηση λήγει σε {n} ημέρα', 'Η εγγύηση λήγει σε {n} ημέρες');
}
