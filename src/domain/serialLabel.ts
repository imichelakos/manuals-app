/** Σειριακός αριθμός από φωτογραφία της ετικέτας: πρώτα ό,τι γράφεται ρητά «S/N», μετά barcode, μετά ό,τι μοιάζει με κωδικό. */
import { serialsIn } from './receiptFields';

const codeLike = (s: string) => /^[A-Z0-9][A-Z0-9/-]{5,29}$/i.test(s) && (s.match(/\d/g)?.length ?? 0) >= 3;

/** `codes`: όσα διαβάστηκαν από barcode ή QR που δεν είναι σύνδεσμοι ή barcode προϊόντος· `known`: μοντέλο, SKU, barcode — όχι σειριακοί */
export function serialCandidates(text: string, codes: string[], known: string[]): string[] {
  const not = new Set(known.map((k) => k.trim().toUpperCase()).filter(Boolean));
  const loose = text.split(/[\s:|,;()]+/).filter((w) => w.length >= 8 && codeLike(w));
  return [...new Set([...serialsIn([text]), ...codes.filter(codeLike), ...loose].map((s) => s.toUpperCase()))].filter((s) => !not.has(s)).slice(0, 6);
}
