import { noticeLeft, type Damage } from '@/domain/damage';
import { today } from '@/domain/dates';
import { rulesFor } from '@/domain/insuranceRules';
import { t, tn, userLanguages } from '@/i18n';

/** Η προθεσμία με λόγια, ή null όταν δεν υπάρχει τίποτα να ειπωθεί. */
export function noticeText(d: Damage): string | null {
  const left = noticeLeft(d, rulesFor(userLanguages()), today());
  if (left === null) return null;
  return left < 0 ? t('Πέρασε η προθεσμία ειδοποίησης: επικοινώνησε αμέσως με την ασφαλιστική.')
    : left === 0 ? t('Σήμερα είναι η τελευταία ημέρα για να ειδοποιήσεις την ασφαλιστική.')
      : tn(left, 'Απομένει {n} ημέρα για να ειδοποιήσεις την ασφαλιστική.', 'Απομένουν {n} ημέρες για να ειδοποιήσεις την ασφαλιστική.');
}
