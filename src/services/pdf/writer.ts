/**
 * Σύνταξη PDF στη συσκευή (pdf-lib), χωρίς server: μία σελίδα ή περισσότερες με κείμενο, και συνημμένα αρχεία στο τέλος
 * (PDF: οι σελίδες τους όπως είναι· εικόνες: μία ανά σελίδα). Γενικό: δεν ξέρει τίποτα για προϊόντα ή εγγυήσεις.
 * Φορτώνεται μόνο όταν χρειαστεί (δυναμικό import από τον καλούντα).
 */
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from '@cantoo/pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import regularUrl from '@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf?url';
import boldUrl from '@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf?url';
import { fitInside, wrapText } from './layout';

export type PdfBlock =
  | { type: 'title'; text: string; sub?: string }
  | { type: 'heading'; text: string }
  | { type: 'rows'; rows: [label: string, value: string][] }
  | { type: 'text'; text: string }
  | { type: 'note'; text: string }
  | { type: 'gap' }
  /** πλάτη ως μέρη του 1· κελί με «\n»: οι επόμενες γραμμές γράφονται μικρότερες */
  | { type: 'table'; columns: readonly PdfColumn[]; rows: string[][]; total?: readonly string[] };
export interface PdfColumn { title: string; width: number; right?: boolean }
export interface PdfAppendix { caption: string; blob: Blob }
export interface PdfSpec { title: string; lang: string; blocks: PdfBlock[]; appendix: PdfAppendix[]; footer: string; /** οριζόντια σελίδα, για πίνακες με πολλές στήλες */ landscape?: boolean }
/** failed: λεζάντες αρχείων που δεν μπήκαν (π.χ. PDF με κωδικό) */
export interface PdfResult { blob: Blob; failed: string[] }

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 48;
const BOTTOM = MARGIN + 24; // χώρος για το υποσέλιδο
const LABEL_W = 170;
const INK = rgb(0.08, 0.09, 0.11);
const MUTED = rgb(0.36, 0.38, 0.42);
const LINE = rgb(0.87, 0.86, 0.83);

type Weight = 'regular' | 'bold';

class Writer {
  private page!: PDFPage;
  private y = 0;
  private readonly width: number;
  private constructor(readonly doc: PDFDocument, private fonts: Record<Weight, PDFFont>, private glyphs: Set<number>, private size: { w: number; h: number }) {
    this.width = size.w - 2 * MARGIN;
    this.newPage();
  }

  static async create(landscape: boolean): Promise<Writer> {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const [regular, bold] = await Promise.all([regularUrl, boldUrl].map(async (u) => (await fetch(u)).arrayBuffer()));
    // ολόκληρη η γραμματοσειρά (~20 KB συμπιεσμένη): η περικοπή (subset) του fontkit αποτυγχάνει με το Manrope
    const fonts = { regular: await doc.embedFont(regular!, { subset: false }), bold: await doc.embedFont(bold!, { subset: false }) };
    return new Writer(doc, fonts, new Set(fonts.regular.getCharacterSet()), landscape ? { w: A4.h, h: A4.w } : A4);
  }

  newPage() { this.page = this.doc.addPage([this.size.w, this.size.h]); this.y = this.size.h - MARGIN; }
  gap(h: number) { this.y -= h; }
  /** Νέα σελίδα αν δεν χωρά αυτό το ύψος (επικεφαλίδα που θα έμενε μόνη στο τέλος). */
  keep(h: number) { this.room(h); }
  private room(h: number) { if (this.y - h < BOTTOM) this.newPage(); }

  private known = (s: string) => [...s].every((c) => this.glyphs.has(c.codePointAt(0)!));

  private widthOf(s: string, size: number, weight: Weight): number {
    return this.known(s) ? this.fonts[weight].widthOfTextAtSize(s, size) : canvasWidth(s, size, weight);
  }
  lines(text: string, size: number, weight: Weight, width: number) { return wrapText(text, width, (s) => this.widthOf(s, size, weight)); }

  /** Μία γραμμή. Χαρακτήρες εκτός γραμματοσειράς (π.χ. ιαπωνικά, emoji): η γραμμή ζωγραφίζεται με τις γραμματοσειρές της συσκευής. */
  private async line(s: string, x: number, y: number, size: number, weight: Weight, color = INK) {
    if (!s) return;
    if (this.known(s)) { this.page.drawText(s, { x, y, size, font: this.fonts[weight], color }); return; }
    const img = await textImage(s, size, weight);
    this.page.drawImage(await this.doc.embedPng(img.png), { x, y: y - img.descent, width: img.width, height: img.height });
  }

  async paragraph(text: string, size: number, weight: Weight = 'regular', color = INK) {
    const step = size * 1.45;
    for (const l of this.lines(text, size, weight, this.width)) { this.room(step); this.y -= step; await this.line(l, MARGIN, this.y, size, weight, color); }
  }

  async row(label: string, value: string) {
    const size = 11, step = 16;
    const left = this.lines(label, size, 'regular', LABEL_W - 12), right = this.lines(value, size, 'bold', this.width - LABEL_W);
    this.room(Math.min(left.length, right.length, 3) * step + 8);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      this.room(step);
      this.y -= step;
      await this.line(left[i] ?? '', MARGIN, this.y, size, 'regular', MUTED);
      await this.line(right[i] ?? '', MARGIN + LABEL_W, this.y, size, 'bold');
    }
    this.y -= 7;
    this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: this.size.w - MARGIN, y: this.y }, thickness: 0.6, color: LINE });
  }

  async table(columns: readonly PdfColumn[], rows: string[][], total?: readonly string[]) {
    const pad = 8, main = columns.length > 7 ? 9 : 10.5; // πολλές στήλες: μικρότερα γράμματα, ώστε οι κωδικοί να μη σπάνε
    const at = columns.map((_, i) => MARGIN + this.width * columns.slice(0, i).reduce((n, c) => n + c.width, 0));
    // στήλη στοιχισμένη δεξιά: κενό πριν από την επόμενη· η τελευταία φτάνει ως το περιθώριο
    const inset = (i: number) => (columns[i]!.right && i < columns.length - 1 ? pad * 2 : 0);
    const width = (i: number) => this.width * columns[i]!.width - Math.max(pad, inset(i));
    const put = async (cells: readonly string[], style: (first: boolean) => { size: number; weight: Weight; color: typeof INK }) => {
      const laid = columns.map((_, i) => (cells[i] ?? '').split('\n').flatMap((part, n) => { const s = style(n === 0); return this.lines(part, s.size, s.weight, width(i)).map((text) => ({ text, ...s })); }));
      const height = Math.max(...laid.map((c) => c.reduce((n, l) => n + l.size * 1.4, 0))) + 8;
      // μια γραμμή του πίνακα δεν χωρίζεται σε δύο σελίδες· στη νέα σελίδα ξαναγράφονται οι τίτλοι
      if (this.y - height < BOTTOM) { this.newPage(); if (cells !== titles) await put(titles, titleStyle); }
      const top = this.y;
      for (const [i, cell] of laid.entries()) {
        let y = top;
        for (const l of cell) {
          y -= l.size * 1.4;
          await this.line(l.text, columns[i]!.right ? at[i]! + this.width * columns[i]!.width - inset(i) - this.widthOf(l.text, l.size, l.weight) : at[i]!, y, l.size, l.weight, l.color);
        }
      }
      this.y = top - height;
      this.page.drawLine({ start: { x: MARGIN, y: this.y + 2 }, end: { x: this.size.w - MARGIN, y: this.y + 2 }, thickness: 0.6, color: LINE });
    };
    const titles = columns.map((c) => c.title);
    const titleStyle = () => ({ size: 9, weight: 'regular' as const, color: MUTED });
    await put(titles, titleStyle);
    for (const r of rows) await put(r, (first) => (first ? { size: main, weight: 'regular', color: INK } : { size: Math.min(main, 9), weight: 'regular', color: MUTED }));
    if (total) await put(total, () => ({ size: main, weight: 'bold', color: INK }));
  }

  async image(caption: string, img: PDFImage) {
    this.newPage();
    await this.paragraph(caption, 12, 'bold');
    this.gap(12);
    const { width, height } = fitInside(img.width, img.height, this.width, this.y - BOTTOM);
    this.page.drawImage(img, { x: MARGIN + (this.width - width) / 2, y: this.y - height, width, height });
  }

  /** Υποσέλιδο με αρίθμηση στις δικές μας σελίδες· οι ξένες σελίδες (παραστατικά PDF) δεν πειράζονται. */
  async footer(text: string, own: PDFPage[]) {
    const all = this.doc.getPages();
    for (const p of own) {
      this.page = p;
      const n = `${all.indexOf(p) + 1} / ${all.length}`;
      await this.line(text, MARGIN, MARGIN - 8, 9, 'regular', MUTED);
      await this.line(n, this.size.w - MARGIN - this.widthOf(n, 9, 'regular'), MARGIN - 8, 9, 'regular', MUTED);
    }
  }
}

const cssFont = (px: number, weight: Weight) => `${weight === 'bold' ? 700 : 500} ${px}px system-ui, sans-serif`;
function canvasWidth(s: string, size: number, weight: Weight): number {
  const x = document.createElement('canvas').getContext('2d')!;
  x.font = cssFont(size, weight);
  return x.measureText(s).width;
}
async function textImage(s: string, size: number, weight: Weight) {
  const scale = 4, width = canvasWidth(s, size, weight) + 2, height = size * 1.5, descent = size * 0.4;
  const c = document.createElement('canvas');
  c.width = Math.ceil(width * scale);
  c.height = Math.ceil(height * scale);
  const x = c.getContext('2d')!;
  x.scale(scale, scale);
  x.font = cssFont(size, weight);
  x.fillStyle = '#15171c';
  x.fillText(s, 0, height - descent);
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('canvas'))), 'image/png'));
  return { png: await blob.arrayBuffer(), width, height, descent };
}

export async function writePdf(spec: PdfSpec): Promise<PdfResult> {
  const w = await Writer.create(!!spec.landscape);
  w.doc.setTitle(spec.title);
  w.doc.setLanguage(spec.lang);
  w.doc.setProducer('Manualex');
  w.doc.setCreator('Manualex');

  for (const [i, b] of spec.blocks.entries()) {
    if (b.type === 'title') {
      await w.paragraph(b.text, 22, 'bold');
      if (b.sub) await w.paragraph(b.sub, 12, 'regular', MUTED);
      w.gap(8);
    } else if (b.type === 'heading') { w.gap(18); w.keep(spec.blocks[i + 1]?.type === 'table' ? 64 : 36); // η επικεφαλίδα μένει μαζί με την αρχή όσων ακολουθούν
      await w.paragraph(b.text, 13, 'bold'); w.gap(2); }
    else if (b.type === 'table') await w.table(b.columns, b.rows, b.total);
    else if (b.type === 'gap') w.gap(8);
    else if (b.type === 'note') { w.gap(12); await w.paragraph(b.text, 9, 'regular', MUTED); }
    else if (b.type === 'rows') for (const [label, value] of b.rows) await w.row(label, value);
    else await w.paragraph(b.text, 11);
  }

  const foreign = new Set<PDFPage>();
  const failed: string[] = [];
  for (const a of spec.appendix) {
    try {
      const bytes = await a.blob.arrayBuffer();
      if (a.blob.type === 'application/pdf') {
        const src = await PDFDocument.load(bytes);
        if (!src.getPageCount()) throw new Error('empty pdf');
        for (const p of await w.doc.copyPages(src, src.getPageIndices())) foreign.add(w.doc.addPage(p));
      } else await w.image(a.caption, a.blob.type === 'image/png' ? await w.doc.embedPng(bytes) : await w.doc.embedJpg(bytes));
    } catch { failed.push(a.caption); }
  }
  await w.footer(spec.footer, w.doc.getPages().filter((p) => !foreign.has(p)));
  return { blob: new Blob([new Uint8Array(await w.doc.save())], { type: 'application/pdf' }), failed };
}
