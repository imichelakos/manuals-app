/**
 * Δείκτες τιμών της Eurostat (HICP, 2025 = 100) για την εκτίμηση της αξίας αντικατάστασης → src/data/priceIndex.json.
 * Τρέχει με το χέρι πριν από κάθε έκδοση· η εφαρμογή δεν ζητά ποτέ κάτι από τη Eurostat.
 *   node scripts/update-price-index.mjs [ετήσια.json μηνιαία.json]   (χωρίς αρχεία: τα κατεβάζει)
 * Μόνο χώρες για τις οποίες η Eurostat επιτρέπει την εμπορική χρήση (ΕΕ, ΕΖΕΣ, υποψήφιες):
 * https://ec.europa.eu/eurostat/help/copyright-notice
 */
import fs from 'node:fs';

const FIRST = 2000;
/** είδος (domain/replacement) → κωδικός ECOICOP v2 */
const SERIES = { furniture: 'CP051', large: 'CP0531', small: 'CP0532', tools: 'CP055', computing: 'CP081', av: 'CP0814' };
const EURO = 'AT BE BG CY DE EE EL ES FI FR HR IE IT LT LU LV ME MT NL PT SI SK'.split(' ');
const CURRENCY = { ...Object.fromEntries(EURO.map((c) => [c, 'EUR'])), AL: 'ALL', CH: 'CHF', CZ: 'CZK', DK: 'DKK', HU: 'HUF', IS: 'ISK', MK: 'MKD', NO: 'NOK', PL: 'PLN', RO: 'RON', RS: 'RSD', SE: 'SEK', TR: 'TRY' };

const API = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/';
const query = Object.values(SERIES).map((c) => `coicop18=${c}`).join('&');
const load = async (file, url) => {
  if (file) return JSON.parse(fs.readFileSync(file, 'utf-8'));
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
/** JSON-stat: επίπεδος πίνακας → get({geo, coicop18, time}) */
function reader(j) {
  const step = j.size.map((_, i) => j.size.slice(i + 1).reduce((a, b) => a * b, 1));
  return (want) => {
    let at = 0;
    for (const [i, id] of j.id.entries()) {
      const index = j.dimension[id].category.index, k = id in want ? index[want[id]] : 0;
      if (k === undefined) return undefined;
      if (!(id in want) && j.size[i] !== 1) throw new Error(`περισσότερες από μία τιμές: ${id}`);
      at += k * step[i];
    }
    return j.value[at];
  };
}

const [annualFile, monthlyFile] = process.argv.slice(2);
const annual = await load(annualFile, `${API}prc_hicp_ainr?format=JSON&lang=EN&unit=INX_A_AVG&${query}&sinceTimePeriod=${FIRST}`);
const monthly = await load(monthlyFile, `${API}prc_hicp_minr?format=JSON&lang=EN&unit=I25&${query}&lastTimePeriod=1`);
const latest = Object.keys(monthly.dimension.time.category.index).sort().at(-1);
const year = reader(annual), month = reader(monthly);
const last = Math.max(...Object.keys(annual.dimension.time.category.index).map(Number));
const round = (n) => Math.round(n * 10) / 10;

const countries = {};
for (const [geo, currency] of Object.entries(CURRENCY)) {
  const series = {};
  for (const [kind, coicop18] of Object.entries(SERIES)) {
    const now = month({ geo, coicop18, time: latest });
    const years = Array.from({ length: last - FIRST + 1 }, (_, i) => year({ geo, coicop18, time: String(FIRST + i) }) ?? null);
    if (now === undefined || years.at(-1) === null) { console.warn(`λείπει: ${geo} ${coicop18}`); continue; }
    if (Math.abs(years.at(-1) - 100) > 0.1 && last === 2025) throw new Error(`άλλη βάση δείκτη: ${geo} ${coicop18}`);
    series[kind] = { now: round(now), years: years.map((v) => v && round(v)) };
  }
  countries[geo === 'EL' ? 'GR' : geo] = { currency, series };
}
fs.writeFileSync('src/data/priceIndex.json', JSON.stringify({ latest, updated: monthly.updated.slice(0, 10), first: FIRST, countries }).replace(/("[A-Z]{2}":\{"currency")/g, '\n$1') + '\n');
console.log(`${Object.keys(countries).length} χώρες, έως ${latest}`);
