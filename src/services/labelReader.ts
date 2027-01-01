/** Κείμενο και barcode μιας ετικέτας συσκευής, για τον σειριακό αριθμό. Διαβάζεται στη συσκευή· η φωτογραφία δεν αποθηκεύεται. */
import { prepareImage } from './image';
import { readCodes } from './codeReader';
import { readText } from './ocr';
import { productReaderAvailable, readProduct } from './productReader';

export async function readLabel(photo: Blob): Promise<{ text: string; codes: string[] }> {
  const { canvas, full } = await prepareImage(photo);
  const [codes, text] = await Promise.all([
    readCodes(canvas).catch(() => []),
    (productReaderAvailable ? readProduct(full).then((r) => r.lines.map((l) => l.text).join('\n')) : Promise.reject(new Error('web'))).catch(async () => (await readText(canvas, { langs: ['eng'], sparse: true })).eng),
  ]);
  return { text, codes: codes.flatMap((c) => (c.type === 'text' ? [c.text] : [])) };
}
