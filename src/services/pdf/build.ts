/** Από τα αποθηκευμένα αρχεία της εφαρμογής σε ένα PDF: διαβάζει τα συνημμένα και λέει ποια δεν μπήκαν. */
import type { Attachment } from '@/domain/model';
import { blobStore } from '@/data/blobs';
import type { PdfAppendix, PdfResult, PdfSpec } from './writer';

/** Οι λεζάντες είναι μοναδικές: με αυτές δηλώνεται ποιο αρχείο δεν μπήκε. */
export interface StoredAppendix { caption: string; attachment: Attachment }

export async function buildPdf(spec: (files: PdfAppendix[]) => PdfSpec, stored: StoredAppendix[], fresh: PdfAppendix[] = []): Promise<PdfResult> {
  const files = [...fresh], lost: string[] = [];
  for (const { caption, attachment: a } of stored) {
    const blob = await blobStore.get(a.blobId);
    if (blob) files.push({ caption, blob: new Blob([blob], { type: a.mime }) }); else lost.push(caption);
  }
  const { writePdf } = await import('./writer');
  let pdf = await writePdf(spec(files));
  // αρχείο που δεν ενσωματώνεται (π.χ. PDF με κωδικό) δεν πρέπει να αναφέρεται ως συνημμένο: ξανά χωρίς αυτό
  if (pdf.failed.length) pdf = { ...(await writePdf(spec(files.filter((f) => !pdf.failed.includes(f.caption))))), failed: pdf.failed };
  return { ...pdf, failed: [...lost, ...pdf.failed] };
}

/** Όνομα αρχείου χωρίς χαρακτήρες που δεν επιτρέπονται. */
export const pdfName = (title: string): string => `${title.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)}.pdf`;
