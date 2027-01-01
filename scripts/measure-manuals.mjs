// Μέτρηση της αυτόματης εύρεσης εγχειριδίου (src/services/manualFinder) στα πραγματικά sites των κατασκευαστών, χωρίς
// εκτέλεση JavaScript — όπως θα το έκανε η εφαρμογή. Δεν κατεβάζει εγχειρίδια: διαβάζει μόνο την αρχή κάθε PDF.
// Χρήση: node scripts/measure-manuals.mjs [--log] [--lang=ja-JP] [μάρκα…]   (--log: κάθε αίτημα, --lang: γλώσσα συσκευής)   Αποτελέσματα: πίνακας και .measure/results.json
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

// τα 27 προϊόντα της μέτρησης της 25/11/2026 (ένα ανά μάρκα) — δείγμα ελέγχου, η εφαρμογή δεν έχει λίστα μαρκών
const PRODUCTS = [
  ['Bosch', 'WGG244F40'], ['Siemens', 'WG44G2140'], ['Miele', 'WWB360 WCS'], ['Samsung', 'WW90DB7U94GBU1'], ['LG', 'F4Y510GBLN1'],
  ['Whirlpool', 'W8 99AD SILENCE UK'], ['Electrolux', 'KESC7325L'], ['Beko', 'BM3WFU4941W'], ['AEG', 'LR7FA69FL'],
  ['Philips', 'HD9285/90'], ["De'Longhi", 'ECAM290.21.B'], ['Braun', '9660cc'], ['Dyson', 'V15 Detect'], ['Tefal', 'EY9228'],
  ['Kenwood', 'KVC85.124SI'], ['Rowenta', 'DW9520'], ['Xiaomi', 'Robot Vacuum S20'], ['Nespresso', 'Vertuo Pop+'],
  ['Sony', 'WH-1000XM6'], ['Canon', 'EOS R50'], ['Logitech', 'MX Master 4'], ['Garmin', 'Forerunner 265'], ['Bosch Professional', 'GSR 18V-55'],
  ['Makita', 'DHP486'], ['Olight', 'Baton Turbo'], ['Anker', 'A1289'], ['TP-Link', 'Archer AX55'],
];
const PARALLEL = 5; // διαφορετικές μάρκες μαζί· σε κάθε ιστότοπο έως 3 αιτήματα μαζί. Χρόνος: 120" αντί 60", λόγω της αναμονής στο Wikidata

const out = path.resolve('.measure');
mkdirSync(out, { recursive: true });
const lib = path.join(out, 'finder.mjs');
await build({ stdin: { contents: "export { findManual } from '@/services/manualFinder'; export { localeOf } from '@/domain/manualFinder/locale';", resolveDir: process.cwd(), loader: 'ts' }, outfile: lib, bundle: true, platform: 'node', format: 'esm', alias: { '@': './src' }, logLevel: 'warning' });
const { findManual, localeOf } = await import(pathToFileURL(lib).href);
const LANG = process.argv.find((x) => x.startsWith('--lang='))?.slice(7) ?? 'el-GR';
const LOCALE = localeOf([LANG]);
console.log(`Χρήστης ${LANG}: ${JSON.stringify(LOCALE)}`);

// Wikidata: ένα αίτημα τη φορά και αργά (API:Etiquette)· στην εφαρμογή ψάχνει ένας χρήστης ένα προϊόν
let wiki = Promise.resolve();
function fetcher(url, o) {
  if (!url.startsWith('https://www.wikidata.org/')) return load(url, o);
  const r = wiki.then(async () => {
    for (let i = 0; ; i++) {
      await new Promise((f) => setTimeout(f, 700 + i * 3000));
      const x = await load(url, o);
      if (x.status !== 429 || i >= 3) return x;
    }
  });
  wiki = r.catch(() => {});
  return r;
}

/** διαβάζει έως maxBytes και διακόπτει το υπόλοιπο */
async function load(url, { maxBytes, signal }) {
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]), headers: { 'user-agent': 'Manualex/1.0', accept: '*/*', 'accept-language': `${LANG},en;q=0.8` } });
  const chunks = [];
  let size = 0;
  const reader = r.body?.getReader();
  while (reader && size < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  void reader?.cancel().catch(() => {});
  return { status: r.status, url: r.url, type: r.headers.get('content-type') ?? '', body: new Uint8Array(Buffer.concat(chunks)).subarray(0, maxBytes) };
}

const args = process.argv.slice(2);
const only = args.filter((x) => !x.startsWith('--')).map((x) => x.toLowerCase());
const todo = PRODUCTS.filter(([b]) => !only.length || only.includes(b.toLowerCase()));
const results = [];
const queue = [...todo];
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let p = queue.shift(); p; p = queue.shift()) {
    const [brand, model] = p;
    const t = Date.now();
    const r = await findManual({ brand, model, locale: LOCALE }, fetcher, { limits: { requests: 60, ms: 120_000 } }).catch((e) => ({ ok: false, stop: `error: ${e.message}`, requests: 0, log: [] }));
    results.push({ brand, model, seconds: Math.round((Date.now() - t) / 1000), ...r });
    console.log(`${r.ok ? '✓' : '·'} ${brand} ${model}: ${r.ok ? `${(r.manuals[0] ?? r.others[0]).title} — ${(r.manuals[0] ?? r.others[0]).url}` : r.stop}`);
  }
}));

results.sort((a, b) => PRODUCTS.findIndex(([x]) => x === a.brand) - PRODUCTS.findIndex(([x]) => x === b.brand));
console.log('\n| Μάρκα | Μοντέλο | Αποτέλεσμα | Από | Αιτήματα | Δευτ. |\n|---|---|---|---|---|---|');
for (const r of results) console.log(`| ${r.brand} | ${r.model} | ${r.ok ? `✓ ${(r.manuals[0] ?? r.others[0]).url}` : `${r.stop === 'by-hand' ? `με το χέρι: ${r.manuals[0].url}` : r.page ? `σελίδα: ${r.page}` : r.stop}${r.cut ? ' (όριο)' : ''}`} | ${r.site?.source ?? ''} | ${r.requests} | ${r.seconds} |`);
console.log(`\nPDF: ${results.filter((r) => r.ok).length}, PDF που ανοίγει ο χρήστης (robots.txt): ${results.filter((r) => r.stop === 'by-hand').length}, μόνο επίσημη σελίδα του μοντέλου: ${results.filter((r) => !r.ok && r.stop !== 'by-hand' && r.page).length}, από ${results.length}. Χρειάζεται έλεγχος με το μάτι ότι κάθε PDF είναι το σωστό εγχειρίδιο.`);
writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
if (args.includes('--log')) {
  for (const r of results) {
    console.log(`\n## ${r.brand} ${r.model}: ${r.ok ? 'ok' : r.stop}`);
    for (const m of r.manuals ?? []) console.log(`   = ${m.score} ${m.title} ${m.url}`);
    for (const l of r.log) console.log(`   ${l}`);
  }
}
process.exit(0); // ανοιχτές συνδέσεις δεν κρατούν τη διεργασία
