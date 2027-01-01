/**
 * Ανάγνωση αρχείου CSV άγνωστης προέλευσης: κωδικοποίηση (UTF-8, UTF-16, παλιά Windows), διαχωριστικό (, ; tab |), εισαγωγικά με
 * αλλαγές γραμμής μέσα σε κελί. Δεν ξέρει τίποτα για προϊόντα.
 */
export const MAX_CSV_BYTES = 20 * 1024 * 1024;
const MAX_ROWS = 5000, MAX_COLUMNS = 200, MAX_CELL = 20_000;

/** `legacy`: κωδικοποίηση όταν δεν είναι έγκυρο UTF-8 — το Excel των Windows γράφει ακόμη στην τοπική. */
export function decodeCsv(bytes: Uint8Array, legacy: string): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder(legacy).decode(bytes); }
}
/** Excel ή Numbers (συμπιεσμένο αρχείο), όχι κείμενο. */
export const isSpreadsheetFile = (bytes: Uint8Array): boolean => (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf);

function split(text: string, sep: string, limit: number): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endCell = () => { if (row.length < MAX_COLUMNS) row.push(cell.trim().slice(0, MAX_CELL)); cell = ''; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length && rows.length < limit; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) endCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else cell += c;
  }
  if (rows.length < limit && (cell || row.length)) endRow();
  return rows;
}

export function parseCsv(raw: string): string[][] {
  let text = raw.replace(/^\uFEFF/, '');
  const declared = /^sep=(.)\r?\n/i.exec(text); // το γράφει το Excel
  if (declared) text = text.slice(declared[0].length);
  // διαχωριστικό: εκείνο με το οποίο οι περισσότερες γραμμές έχουν το ίδιο πλήθος στηλών, πάνω από μία
  const score = (sep: string) => {
    const counts = new Map<number, number>();
    for (const r of split(text, sep, 30)) if (r.length > 1) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
    return Math.max(0, ...[...counts].map(([columns, n]) => n * 100 + columns));
  };
  const sep = declared?.[1] ?? [',', ';', '\t', '|'].map((s) => ({ s, n: score(s) })).sort((a, b) => b.n - a.n)[0]!.s;
  const rows = split(text, sep, MAX_ROWS + 1), width = Math.max(0, ...rows.map((r) => r.length));
  // απόστροφος που βάζουν οι εξαγωγές (και η δική μας) μπροστά από κάτι που μοιάζει με τύπο
  return rows.map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? '').replace(/^'(?=[=+\-@])/, '')));
}
