/** Αρχεία ενός προϊόντος: προσθήκη, και ο τίτλος τους (όνομα αρχείου χωρίς κατάληξη). */
import { blobIdsOf, type Attachment, type AttachmentKind } from '@/domain/model';
import { updateItem } from '@/data/library';
import { dropFiles } from '@/data/records';
import { t } from '@/i18n';
import { storeFiles } from '@/components/FileRow';
import { shareManual } from '@/components/shareManual';
import { toast } from '@/components/Toast';

/** Αποθηκεύει αρχεία ως συνημμένα του προϊόντος· επιστρέφει όσα μπήκαν. Τα σφάλματα εμφανίζονται ως μήνυμα. */
export async function addFiles(itemId: string, files: File[], kind: AttachmentKind, origin: Attachment['origin'], sourceUrl?: string): Promise<Attachment[]> {
  const added = await storeFiles(files, { kind, origin, sourceUrl, fallbackName: kind === 'receipt' ? t('Παραστατικό') : t('Εγχειρίδιο') });
  if (!added.length) return added;
  try { await updateItem(itemId, (c) => ({ ...c, attachments: [...c.attachments, ...added] })); }
  catch {
    // τα αρχεία γράφτηκαν, η καρτέλα όχι: δεν μένουν ορφανά (αν αποτύχει κι αυτό, το dropFiles ξαναδοκιμάζει στο επόμενο σβήσιμο)
    await dropFiles(added.flatMap(blobIdsOf)).catch(() => {});
    toast(t('Η αποθήκευση απέτυχε. Ίσως δεν υπάρχει ελεύθερος χώρος.'), 'error');
    return [];
  }
  if (kind === 'manual') await shareManual([itemId]);
  return added;
}

const EXT = /\.(pdf|jpg)$/i;
/** τίτλος χωρίς κατάληξη (η κατάληξη μένει στο όνομα: χρειάζεται όταν το αρχείο ανοίγει ή μοιράζεται) */
export const titleOf = (name: string) => name.replace(EXT, '');
export const genericName = (name: string) => titleOf(name) === t('Έγγραφο') || /^scan-\d{8}-\d{6}$/.test(titleOf(name));
/** νέος τίτλος → όνομα αρχείου με την ίδια κατάληξη, χωρίς χαρακτήρες που δεν επιτρέπονται σε ονόματα αρχείων */
export const renamed = (name: string, title: string) => `${[...title].map((ch) => (ch.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(ch) ? ' ' : ch)).join('').trim().slice(0, 120) || t('Έγγραφο')}${name.match(EXT)?.[0] ?? ''}`;
