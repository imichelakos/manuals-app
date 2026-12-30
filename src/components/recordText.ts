/** Πώς ονομάζεται μια εγγραφή οποιουδήποτε είδους σε κοινές λίστες (διαγραμμένα, επαναφορά από αντίγραφο). */
import { displayName } from '@/domain/model';
import { isDamage, isEstimate, isFloor, isItem, isPolicy, isReport, isTask, isTechnician, type LibraryRecord } from '@/domain/records';
import { fmtDate, t } from '@/i18n';
import { damageKindLabel } from './insurance/insuranceDoc';

export function recordText(r: LibraryRecord): { kind: string; name: string } {
  if (isItem(r)) return { kind: t('Προϊόν'), name: displayName(r) || t('Χωρίς όνομα') };
  if (isPolicy(r)) return { kind: t('Ασφαλιστήριο'), name: r.company.trim() || r.number.trim() || t('Χωρίς όνομα') };
  if (isDamage(r)) return { kind: t('Ζημιά'), name: `${damageKindLabel(r.kind)} · ${fmtDate(r.date)}` };
  if (isTask(r)) return { kind: t('Εργασία'), name: r.title };
  if (isTechnician(r)) return { kind: t('Τεχνικός'), name: r.name };
  if (isReport(r)) return { kind: t('Αναφορά'), name: r.name || t('Χωρίς όνομα') };
  if (isFloor(r)) return { kind: t('Όροφος'), name: r.name || t('Χωρίς όνομα') };
  if (isEstimate(r)) return { kind: t('Εκτίμηση'), name: r.name || t('Χωρίς όνομα') };
  return { kind: t('Άλλο'), name: t('Χωρίς όνομα') };
}
