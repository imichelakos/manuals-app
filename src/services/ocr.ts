/**
 * Ανάγνωση κειμένου από εικόνα στη συσκευή (Tesseract) — η εικόνα δεν φεύγει ποτέ από τη συσκευή.
 * Τα αρχεία (≈8 MB) είναι στο public/ocr και φορτώνονται μόνο την πρώτη φορά που χρειαστούν.
 *
 * Εξώφυλλα: κάθε γλώσσα διαβάζεται ΧΩΡΙΣΤΑ (ένα πέρασμα ανά γλώσσα): σε δοκιμές, το ελληνικό μοντέλο χαλά τους
 * λατινικούς κωδικούς και τα ψηφία («WAU28…» → «ΨΨΝΑΟ…», «03» → «05»), ενώ το αγγλικό δεν διαβάζει ελληνικά. Άρα:
 * μάρκα, μοντέλο, ημερομηνίες από το πέρασμα «eng»· ελληνικές λέξεις από το «ell».
 * Παραστατικά: «ell+eng» = τα δύο μοντέλα ΜΑΖΙ σε ένα πέρασμα (όπως στο GF Smart Choice). Σε συνθετικές αποδείξεις
 * (25/12/2026) λάθος στο 0,2–2,2% των χαρακτήρων, έναντι 8–9% του «ell» μόνου.
 */
import type { Worker } from 'tesseract.js';

export type OcrLang = 'eng' | 'ell' | 'ell+eng';
export interface OcrOptions {
  langs: OcrLang[];
  /** true: σκόρπιο κείμενο (εξώφυλλο: λογότυπο, τίτλος, κωδικός)· false: συνεχές κείμενο σε γραμμές (απόδειξη) */
  sparse: boolean;
  onProgress?: (p: number) => void;
}

let worker: Promise<Worker> | null = null;
let loaded: OcrLang | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let busy = false;
let report: ((p: number) => void) | null = null;

function get(first: OcrLang): Promise<Worker> {
  return (worker ??= import('tesseract.js').then(async ({ createWorker }) => {
    const base = new URL('ocr/', document.baseURI).href;
    const w = await createWorker(first, 1, {
      workerPath: `${base}worker.min.js`,
      workerBlobURL: false, // ο worker ξεκινά κατευθείαν από το δικό μας αρχείο (όχι μέσω blob:)
      corePath: `${base}tesseract-core-simd-lstm.wasm.js`,
      langPath: `${base}lang`,
      gzip: true,
      cacheMethod: 'none', // τα αρχεία είναι ήδη τοπικά στην εφαρμογή
      logger: (m) => { if (m.status === 'recognizing text') report?.(m.progress); },
    });
    loaded = first;
    return w;
  }));
}

/**
 * Worker έτοιμος για τη γλώσσα. Η reinitialize του tesseract.js 7.0.0 προς ΔΥΟ γλώσσες αποτυγχάνει σιωπηλά (μένει μόνο
 * η πρώτη· 0/5 σε Chromium, 25/12/2026), ενώ η δημιουργία με δύο γλώσσες δουλεύει: εκεί φτιάχνεται νέος worker.
 */
async function ready(lang: OcrLang): Promise<Worker> {
  if (worker && loaded !== lang && lang.includes('+')) { const old = worker; worker = null; loaded = null; await (await old).terminate(); }
  const w = await get(lang);
  if (loaded !== lang) { await w.reinitialize(lang); loaded = lang; }
  return w;
}

/** Ο worker (WASM + δεδομένα γλώσσας, δεκάδες MB μνήμης) τερματίζεται 60 s μετά την τελευταία ανάγνωση. */
function release() {
  const w = worker;
  worker = null;
  loaded = null;
  void w?.then((x) => x.terminate()).catch(() => {});
}
// στο παρασκήνιο ο worker κλείνει: «appbackground» του iOS (ios/App/App/AppViewController.swift) = πραγματική έξοδος από την εφαρμογή (όχι η κάμερα ή ο επιλογέας
// φωτογραφιών, που απλώς κρύβουν τη σελίδα). Στο web δεν υπάρχει τέτοιο σήμα· εκεί αρκεί το κλείσιμο μετά από αδράνεια.
if (typeof document !== 'undefined') document.addEventListener('appbackground', () => { if (!busy) release(); });

/**
 * Προθέρμανση: φορτώνει worker, WASM και αγγλικό μοντέλο όσο ο χρήστης φωτογραφίζει, ώστε η ανάγνωση να ξεκινά αμέσως.
 * Αν δεν ακολουθήσει ανάγνωση, κλείνει μόνος του μετά από 2 λεπτά.
 */
export function warmOcr(): void {
  if (busy) return;
  clearTimeout(idle);
  void get('eng').catch(() => release());
  idle = setTimeout(() => { if (!busy) release(); }, 120_000);
}

// οι αναγνώσεις εκτελούνται μία-μία (ένας worker, εναλλαγή γλώσσας)
let queue: Promise<unknown> = Promise.resolve();

/** Κείμενο εικόνας ανά γλώσσα. Γλώσσα που απέτυχε να διαβαστεί δίνει κενό κείμενο — η ροή δεν σταματά. */
export function readText(image: Blob | HTMLCanvasElement, o: OcrOptions): Promise<Record<OcrLang, string>> {
  const run = async () => {
    const out: Record<OcrLang, string> = { eng: '', ell: '', 'ell+eng': '' };
    clearTimeout(idle);
    busy = true;
    try {
      const { PSM } = await import('tesseract.js');
      for (const [i, lang] of o.langs.entries()) {
        const w = await ready(lang);
        await w.setParameters({ tessedit_pageseg_mode: o.sparse ? PSM.SPARSE_TEXT : PSM.SINGLE_BLOCK });
        report = (p) => o.onProgress?.((i + p) / o.langs.length);
        out[lang] = (await w.recognize(image)).data.text.trim();
      }
    } catch {
      release();
    } finally {
      report = null;
      busy = false;
      idle = setTimeout(release, 60_000);
    }
    return out;
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}
