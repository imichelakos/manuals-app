/**
 * Κατάλογος σε CSV που ανοίγει σωστά σε Excel και Numbers: UTF-8 με BOM, και διαχωριστικό ανάλογα με το δεκαδικό σύμβολο
 * (όπου τα δεκαδικά γράφονται με κόμμα, το Excel περιμένει «;»). Κείμενο που αρχίζει σαν τύπος (=, +, -, @) παίρνει
 * απόστροφο, ώστε ένα όνομα προϊόντος να μην εκτελεστεί ποτέ ως τύπος.
 */
export type CsvCell = string | number | undefined;
export function toCsv(rows: CsvCell[][], decimalComma: boolean): string {
  const sep = decimalComma ? ';' : ',';
  const cell = (c: CsvCell): string => {
    if (c === undefined) return '';
    if (typeof c === 'number') return decimalComma ? String(c).replace('.', ',') : String(c);
    const s = /^[=+\-@\t\r]/.test(c) ? `'${c}` : c;
    return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${rows.map((r) => r.map(cell).join(sep)).join('\r\n')}\r\n`;
}
