/**
 * Κείμενο ενός παραστατικού πριν αποθηκευτεί: για την εκτίμηση «μοιάζει με παραστατικό;» (domain/receiptHints) και τις
 * προτάσεις πεδίων (domain/receiptFields). Πηγές, με τη σειρά: η εικόνα της 1ης σελίδας από τον σαρωτή, μια εικόνα από αρχείο,
 * ή ένα PDF — το κείμενό του κατευθείαν (PDFKit, iOS) ή OCR στην εικόνα της 1ης σελίδας του. null: δεν υπάρχει τρόπος
 * ανάγνωσης εδώ (π.χ. PDF στο web).
 */
import type { ReceiptSource } from '@/domain/receiptFields';
import { readText } from './ocr';
import { readPdf } from './pdfReader';

async function ocr(image: Blob): Promise<ReceiptSource> {
  const r = await readText(image, { langs: ['eng', 'ell+eng'], sparse: false });
  return { main: r['ell+eng'], digits: r.eng };
}

export async function readReceipt(files: File[], firstPage?: Blob | null): Promise<ReceiptSource | null> {
  try {
    if (firstPage) return await ocr(firstPage);
    const image = files.find((f) => f.type.startsWith('image/'));
    if (image) return await ocr(image);
    const pdf = files.find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (!pdf) return null;
    const info = await readPdf(pdf);
    if (!info || info.locked) return null;
    const text = info.pageTexts.join('\n').trim();
    if (text) return { main: text, digits: text };              // ηλεκτρονικό παραστατικό: κείμενο χωρίς OCR
    return info.cover ? await ocr(info.cover) : null;       // σκαναρισμένο PDF: OCR στην 1η σελίδα
  } catch { return null; }
}
