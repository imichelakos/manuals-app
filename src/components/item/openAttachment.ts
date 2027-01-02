/** Άνοιγμα αρχείου ενός προϊόντος, από τη γραμμή του ή από τις γρήγορες ενέργειες· ίδιο αποτέλεσμα παντού. */
import type { ReactNode } from 'react';
import type { Attachment } from '@/domain/model';
import { useFileViewer } from '@/components/FileViewer';
import { toast } from '@/components/Toast';
import { t } from '@/i18n';
import { addFiles, genericName, renamed, titleOf } from './docFiles';

/**
 * Το αντίγραφο με τις σημειώσεις (QuickLook) μπαίνει ως νέο έγγραφο στα «Άλλα έγγραφα», με τον τίτλο του αρχικού (ή το
 * είδος του, αν το όνομα είναι αυτόματο) και «(με σημειώσεις)»· το αρχικό μένει όπως ήταν.
 */
async function addMarkedCopy(itemId: string, a: Attachment, marked: Blob) {
  // αυτόματο όνομα («scan-…», «Έγγραφο») → το είδος του εγγράφου, ώστε ο τίτλος να διαβάζεται και να χωρά
  const base = !genericName(a.name) ? titleOf(a.name) : a.kind === 'receipt' ? t('Παραστατικό') : a.kind === 'manual' ? t('Εγχειρίδιο') : t('Έγγραφο');
  const name = renamed(a.name, t('{title} (με σημειώσεις)', { title: base }));
  const added = await addFiles(itemId, [new File([marked], name, { type: marked.type })], 'other', a.origin);
  if (added.length) toast(t('Το αντίγραφο με τις σημειώσεις μπήκε στα «Άλλα έγγραφα».'));
}

export function useOpenAttachment(itemId: string): { open: (a: Attachment) => Promise<void>; viewer: ReactNode } {
  const { open: view, viewer } = useFileViewer();
  const open = async (a: Attachment) => {
    const copy = await view(a, { title: titleOf(a.name), editable: true });
    if (copy) await addMarkedCopy(itemId, a, copy);
  };
  return { open, viewer };
}
