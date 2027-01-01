import type { Missing } from '@/domain/missing';
import { t } from '@/i18n';

export const missingLabel = (k: Missing): string => ({
  receipt: t('Παραστατικό αγοράς'), manual: t('Ψηφιακό εγχειρίδιο'), photo: t('Φωτογραφία'), serial: t('Σειριακός αριθμός'), date: t('Ημερομηνία αγοράς'), value: t('Αξία ή τιμή'),
  room: t('Χώρος'), protection: t('Διάρκεια προστασίας'),
})[k];
