import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'fflate';
import { modelMatcher, modelVariants } from '@/domain/manualFinder/modelMatch';
import { parseRobots } from '@/domain/manualFinder/robots';
import { parseSitemap, sitemapScore } from '@/domain/manualFinder/sitemap';
import { domainEnding, localeOf, localeScore } from '@/domain/manualFinder/locale';
import { siblingUrl } from '@/domain/manualFinder/siblingUrl';
import { docLanguage } from '@/domain/manualFinder/docLanguage';
import { readPage } from '@/domain/manualFinder/pageManuals';
import { SiteQueue, hostHasBrand, mainDomain } from '@/services/manualFinder/sites';
import { findManual } from '@/services/manualFinder';
import type { Fetcher } from '@/services/manualFinder/client';

const EL = { countries: ['gr', 'gb', 'de'], languages: ['el', 'en'] };
const enc = (s: string) => new TextEncoder().encode(s);

test('modelMatcher: διαχωριστικά, καταλήξεις χώρας, όχι άλλα μοντέλα', () => {
  assert.equal(modelMatcher('WWB360 WCS')('https://miele.de/product/1/w1-frontlader-wwb360-wcs-pwash'), 'exact');
  assert.equal(modelMatcher('HD9285/90')('/c-p/HD9285_90/x'), 'exact');
  assert.equal(modelMatcher('WW90DB7U94GB')('/ww7400d-ww90db7u94gbu1/'), 'prefix');
  assert.equal(modelMatcher('Archer AX5')('/archer-ax55/'), 'none');
  assert.equal(modelMatcher('AX55')('/archer-max55/'), 'none');
  assert.equal(modelMatcher('V15 Detect')('/draadloos/v15-detect'), 'exact');
  assert.equal(modelMatcher('Vertuo Pop+')('/vertuo/pop-yellow vertuo-pop/'), 'none');       // άλλο προϊόν
  assert.equal(modelMatcher('Vertuo Pop+')('/vertuo/vertuo-pop-plus'), 'exact');
  assert.equal(modelMatcher('Vertuo Pop+')('Nespresso-Vertuo-Pop%2B_User'), 'exact');
  assert.equal(modelMatcher('S20')('/robot-s20plus'), 'none');                  // σύντομο: μόνο ολόκληρο
  assert.deepEqual(modelVariants('HD9285/90'), ['HD9285/90', 'HD9285']);
  assert.deepEqual(modelVariants('WAU28PH9BY'), ['WAU28PH9BY']);
});

test('parseRobots: ομάδα «*», μακρύτερος κανόνας, wildcards, sitemaps', () => {
  const r = parseRobots('User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /content/ # σχόλιο\nAllow: /content/dam/\nDisallow: /*.pdf$\nSitemap: https://x.com/s.xml\n');
  assert.deepEqual(r.sitemaps, ['https://x.com/s.xml']);
  assert.equal(r.allowed('https://x.com/content/a'), false);
  assert.equal(r.allowed('https://x.com/content/dam/a.html'), true);
  assert.equal(r.allowed('https://x.com/m/a.pdf'), false);                      // Olight: απαγορεύει τα PDF
  assert.equal(r.allowed('https://x.com/m/a.pdf?v=1'), true);
  assert.equal(parseRobots('').allowed('https://x.com/'), true);
});

test('sitemaps: index, CDATA, όχι image:loc· σειρά ανάγνωσης', () => {
  const s = parseSitemap('<urlset><url><loc><![CDATA[https://x.com/a?b=1&amp;c=2]]></loc><image:image><image:loc>https://x.com/i.jpg</image:loc></image:image></url></urlset>');
  assert.deepEqual(s, { index: [], urls: ['https://x.com/a?b=1&c=2'] });
  assert.deepEqual(parseSitemap('<sitemapindex><sitemap><loc> https://x.com/p.xml </loc></sitemap></sitemapindex>').index, ['https://x.com/p.xml']);
  const score = (u: string) => sitemapScore(u, EL);
  assert.ok(score('https://x.com/gr/sitemap-products.xml') > score('https://x.com/fr/sitemap-products.xml'));
  assert.ok(score('https://x.com/sitemap-products.xml') > score('https://x.com/sitemap-news.xml'));
  assert.ok(sitemapScore('https://www.nespresso.com/shared_res/sitemap-index.xml', EL) >= 0);        // όχι «press»
  const long = `https://x.com/s.xml?context=${'a'.repeat(400)}`;
  assert.deepEqual(parseSitemap(`<sitemapindex><loc>${long}</loc></sitemapindex>`).index, [long]);
  assert.ok(score('https://x.com/support/audio-video/sitemap.xml') > 0);           // Sony: κατηγορία, όχι βίντεο
  assert.ok(score('https://x.com/gr/sitemap-videos.xml') < score('https://x.com/gr/sitemap.xml'));
});

test('localeScore: χώρα και γλώσσα στη διεύθυνση', () => {
  assert.ok(localeScore('https://www.lg.com/uk/x', EL) > 0);
  assert.ok(localeScore('https://www.x.com/el-gr/p', EL) > localeScore('https://www.x.com/de-de/p', EL));
  assert.ok(localeScore('https://www.x.fr/p', EL) < 0);
  assert.equal(localeScore('https://www.x.com/products/a', EL), 0);
  for (const other of ['uk-UA', 'ua-uk', 'de-at', 'cs-cz', 'fr-fr']) assert.ok(localeScore(`https://x.com/${other}/p`, EL) < 0, other);
  for (const mine of ['gr-el', 'el-gr', 'en-gb', 'uk', 'de-de', 'de']) assert.ok(localeScore(`https://x.com/${mine}/p`, EL) > 0, mine);
});

const best = (html: string, model = 'WGG244F40') => readPage(html, 'https://www.brand.com/de/p/x', modelMatcher(model), EL);

test('readPage: σύνδεσμος, JSON, κουμπί, χωρίς .pdf — και όχι τα άλλα έγγραφα', () => {
  // κανονικοί σύνδεσμοι: το εγχειρίδιο, όχι η ενεργειακή ετικέτα ή η δήλωση συμμόρφωσης
  const a = best('<a href="/d/energy-label.pdf">Energielabel</a><a href="https://m.x.com/01_C7F1.pdf"><span>Gebrauchsanweisung</span></a><a href="/d/2.pdf">Declaration of conformity</a>');
  assert.deepEqual(a.manuals.map((m) => m.url), ['https://m.x.com/01_C7F1.pdf']);
  assert.equal(a.manuals[0]!.title, 'Gebrauchsanweisung');
  // Bosch: μόνο σε JSON, με κενό όνομα αρχείου· το πλησιέστερο κλειδί κρίνει
  const b = best('<script>{"docs":[{"titleKey":"energy-label","items":[{"url":"https:\\/\\/media3.x.com\\/Documents\\/111_A.pdf"}]},{"titleKey":"user-manuals","items":[{"url":"https:\\/\\/media3.x.com\\/Documents\\/9001899509_C.pdf"}]}]}</script>');
  assert.deepEqual(b.manuals.map((m) => m.url), ['https://media3.x.com/Documents/9001899509_C.pdf']);
  // Canon: διεύθυνση σε κουμπί, χωρίς .pdf
  const c = best('<button data-download-url="https://pdisp01.x.com/gdl/WWUFORedirectTarget.do?id=MDMw">Advanced User Guide (DE)</button>');
  assert.equal(c.manuals.length, 1);
  // LG: «download» χωρίς .pdf, με τίτλο εγχειριδίου· το ίδιο χωρίς τίτλο εγχειριδίου δεν αρκεί
  const d = best('<a href="https://gscs.x.com/open/downloadFile?fileId=A1">Owner’s Manual</a><a href="https://gscs.x.com/open/downloadFile?fileId=B2">Software</a>');
  assert.deepEqual(d.manuals.map((m) => m.url), ['https://gscs.x.com/open/downloadFile?fileId=A1']);
  // Dyson, Anker: το μόνο PDF της σελίδας είναι άσχετο
  assert.equal(best('<a href="/n.pdf">Data notice</a><a href="/battery.pdf">Battery document</a>').manuals.length, 0);
  // Miele: ετικέτα πριν από ένα γενικό «Λήψεις», με λατινικό O — όχι το φυλλάδιο που προηγείται
  const row = (label: string, f: string) => `<div><h4>${label}</h4><a href="https://m.x.com/${f}.pdf">Λήψεις</a></div>`;
  const g = best(row('Δήλωση συμμόρφωσης ΕΕ', '00') + row('Φυλλάδιο προϊόντος', 'FS_1') + row('Oδηγίες χρήσης', '01') + row('Ενεργειακή ετικέτα', '04') + row('Κάτι άλλο', '05'));
  assert.deepEqual(g.manuals.map((m) => m.url), ['https://m.x.com/01.pdf']);
  // De'Longhi, LG: κουμπί κατεβάσματος χωρίς .pdf και με γενικό κείμενο
  const h = best('<p>Εγχειρίδιο χρήσης</p><a href="https://lib.x.com/directLinkImage?assetId=303203&amp;download=true">Κατεβάστε</a><p>Software</p><a href="https://lib.x.com/directLinkImage?assetId=9&amp;download=true">Κατεβάστε</a>');
  assert.deepEqual(h.manuals.map((m) => m.url), ['https://lib.x.com/directLinkImage?assetId=303203&download=true']);
  // Electrolux: η νομική εγγύηση δεν είναι εγχειρίδιο
  assert.equal(best('<a href="/legal-guarantee_notice-den.pdf">Deine gesetzlichen Gewährleistungsrechte</a>').manuals.length, 0);
  // πλήρες εγχειρίδιο πριν από τον γρήγορο οδηγό
  const e = best('<a href="/q.pdf">Quick start guide</a><a href="/f.pdf">User manual</a>');
  assert.equal(e.manuals[0]!.url, 'https://www.brand.com/f.pdf');
  // μόνο https
  assert.equal(best('<a href="http://x.com/m.pdf">User manual</a>').manuals.length, 0);
});

test('readPage: σελίδα υποστήριξης του μοντέλου', () => {
  const r = best('<a href="/uk/support/product-support/cs-WGG244F40/">Manuals & software</a><a href="/careers">Careers</a>');
  assert.deepEqual(r.support, ['https://www.brand.com/uk/support/product-support/cs-WGG244F40/']);
});

test('SiteQueue: ο ιστότοπος της μάρκας στη χώρα του χρήστη πριν από υποτομείς και συγγενικές εταιρείες', () => {
  const q = new SiteQueue('Samsung', EL);
  for (const u of ['https://www.samsungshi.com/', 'https://csr.samsung.com/', 'https://shop.samsung.com/', 'https://www.samsung.com/', 'https://www.samsung.gr/']) q.add(u, 'wikidata');
  assert.deepEqual([q.next()?.url, q.next()?.url], ['https://www.samsung.gr/', 'https://www.samsung.com/']);
  assert.equal(mainDomain('www.bosch-home.co.uk'), 'bosch-home.co.uk');
});

test('hostHasBrand: στην αρχή ενός κομματιού του ιστότοπου', () => {
  assert.ok(hostHasBrand('www.bosch-home.com', 'Bosch'));
  assert.ok(hostHasBrand('www.siemens-home.bsh-group.com', 'Siemens'));
  assert.ok(hostHasBrand('www.delonghi.com', "De'Longhi"));
  assert.ok(!hostHasBrand('www.manualslib.com', 'Bosch'));
  assert.ok(!hostHasBrand('notbosch.com', 'Bosch'));
});

/** Ψεύτικο διαδίκτυο: διεύθυνση → περιεχόμενο· ό,τι λείπει είναι 404. */
function web(pages: Record<string, string | Uint8Array>): { fetcher: Fetcher; asked: string[] } {
  const asked: string[] = [];
  return { asked, fetcher: (url) => {
    asked.push(url);
    const key = Object.keys(pages).find((k) => (k.endsWith('*') ? url.startsWith(k.slice(0, -1)) : k === url));
    const body = key === undefined ? undefined : pages[key]!;
    return Promise.resolve({ status: body === undefined ? 404 : 200, url, type: url.endsWith('robots.txt') ? 'text/plain' : 'text/html', body: typeof body === 'string' ? enc(body) : body ?? new Uint8Array() });
  } };
}
const WIKI = {
  'https://www.wikidata.org/robots.txt': 'User-agent: *\nDisallow: /w/',
  'https://www.wikidata.org/w/api.php?format=json&origin=*&action=wbsearchentities*': JSON.stringify({ search: [{ id: 'Q1', label: 'Acme', description: 'family name' }, { id: 'Q2', label: 'Acme', description: 'German company' }] }),
  'https://www.wikidata.org/w/api.php?format=json&origin=*&action=wbgetentities*': JSON.stringify({ entities: { Q2: { claims: { P856: [{ mainsnak: { datavalue: { value: 'https://www.acme.com/' } } }] } } } }),
};

test('findManual: εταιρικός ιστότοπος → ιστότοπος προϊόντων → sitemap (gzip) → υποστήριξη → PDF', async () => {
  const { fetcher, asked } = web({
    ...WIKI,
    'https://www.acme.com/': '<a href="https://www.acme-careers.com/">Jobs</a><a href="https://www.acme-home.com/gr/">Household</a>',
    'https://www.acme-home.com/robots.txt': 'User-agent: *\nDisallow: /private/\nSitemap: https://www.acme-home.com/index.xml',
    'https://www.acme-home.com/index.xml': '<sitemapindex><sitemap><loc>https://www.acme-home.com/news.xml</loc></sitemap><sitemap><loc>https://www.acme-home.com/products.xml.gz</loc></sitemap></sitemapindex>',
    'https://www.acme-home.com/products.xml.gz': gzipSync(enc('<urlset><url><loc>https://www.acme-home.com/gr/p/washer-wm1234x</loc></url><url><loc>https://www.acme-home.com/gr/p/washer-wm1235x</loc></url></urlset>')),
    'https://www.acme-home.com/gr/p/washer-wm1234x': '<a href="/d/energy.pdf">Energy label</a><a href="/gr/support/wm1234x">Manuals</a>',
    'https://www.acme-home.com/gr/support/wm1234x': '<h1>WM1234X</h1><a href="/open/downloadFile?fileId=1">User manual</a>',
    'https://www.acme-home.com/open/downloadFile?fileId=1': '%PDF-1.7 …',
  });
  const r = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, fetcher);
  assert.ok(r.ok, r.log.join('\n'));
  assert.equal(r.manuals[0]!.url, 'https://www.acme-home.com/open/downloadFile?fileId=1');
  assert.equal(r.site.source, 'linked');
  assert.ok(!asked.includes('https://www.acme-home.com/news.xml'), 'δεν χρειάστηκε το sitemap των νέων');
  assert.ok(!asked.some((u) => u.includes('wm1235x')), 'όχι άλλο μοντέλο');
});

test('SiteQueue: για τον ίδιο ιστότοπο μένει η σελίδα της χώρας του χρήστη', () => {
  const q = new SiteQueue('Acme', EL);
  q.add('https://www.acme-home.com/ae', 'linked');
  q.add('https://www.acme-home.com/de/', 'linked');
  q.add('https://www.acme-home.com/cz', 'linked');
  assert.equal(q.next()?.url, 'https://www.acme-home.com/de/');
  assert.equal(q.next(), null);
});

test('findManual: ο ιστότοπος των συσκευών σε κουμπί της σελίδας «At home» (bosch.com → bosch-home)', async () => {
  const { fetcher } = web({
    ...WIKI,
    'https://www.acme.com/': '<a href="/jobs/">Jobs</a><a href="/products/at-home/">At home</a><a href="https://jobs.acme.com/">Careers</a><a href="https://acme-api.cloudhost.com/x"></a><a href="https://assets.acme.de/"></a>',
    'https://www.acme.com/products/at-home/': '<button data-url="https://www.acme-home.cz/">CZ</button><script>{"u":"https:\\/\\/www.acme-home.gr\\/"}</script>',
    'https://www.acme-home.gr/sitemap.xml': '<urlset><url><loc>https://www.acme-home.gr/p/wm1234x</loc></url></urlset>',
    'https://www.acme-home.gr/p/wm1234x': '<a href="/m.pdf">Οδηγίες χρήσης</a>',
    'https://www.acme-home.gr/m.pdf': '%PDF-1.7',
  });
  const r = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, fetcher);
  assert.ok(r.ok, r.log.join('\n'));
  assert.equal(r.manuals[0]!.url, 'https://www.acme-home.gr/m.pdf');
});

test('findManual: άλλη εταιρεία κατασκευάζει τις συσκευές της μάρκας (Siemens → BSH)', async () => {
  const { fetcher } = web({
    'https://www.wikidata.org/w/api.php?format=json&origin=*&action=query*': JSON.stringify({ query: { search: [{ title: 'Q9' }, { title: 'Q8' }] } }),
    'https://www.wikidata.org/w/api.php?format=json&origin=*&action=wbgetentities*': JSON.stringify({ entities: { Q8: { descriptions: { en: { value: 'home appliance repair website' } }, claims: { P856: [{ mainsnak: { datavalue: { value: 'https://repair.example/' } } }] } }, Q9: { descriptions: { en: { value: 'German manufacturer of home appliances' } }, claims: { P856: [{ mainsnak: { datavalue: { value: 'https://www.maker-group.com/' } } }] } } } }),
    'https://www.maker-group.com/': '<i data-u="https://press.acme-home.maker-group.com/"></i><a href="/career/">Career</a><a href="/products-brands/appliance-brands/#section_Acme">Acme</a>',
    'https://www.maker-group.com/products-brands/appliance-brands/': '<button data-url="https://www.acme-home.maker-group.com/">Acme</button><button data-url="https://www.other.com/">Other</button>',
    'https://www.acme-home.maker-group.com/sitemap.xml': '<urlset><url><loc>https://www.acme-home.maker-group.com/gr/p/wm1234x</loc></url></urlset>',
    'https://www.acme-home.maker-group.com/gr/p/wm1234x': '<a href="/m.pdf">User manual</a>',
    'https://www.acme-home.maker-group.com/m.pdf': '%PDF-1.7',
  });
  const r = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, fetcher);
  assert.ok(r.ok, r.log.join('\n'));
  assert.equal(r.site.source, 'linked');
});

test('findManual: το QR του εντύπου προηγείται, τηρείται το robots.txt, «.pdf» που δεν είναι PDF απορρίπτεται', async () => {
  const pages = {
    'https://support.acme.eu/robots.txt': 'User-agent: *\nDisallow: /*.pdf$',
    'https://support.acme.eu/wm1234x': '<a href="/files/wm1234x-user-manual.pdf">User manual</a>',
    'https://support.acme.eu/files/wm1234x-user-manual.pdf': '%PDF-1.4',
  };
  const input = { brand: 'Acme', model: 'WM1234X', printed: ['https://support.acme.eu/wm1234x', 'https://bit.ly/x'], locale: EL };
  const blocked = web(pages);
  const r1 = await findManual(input, blocked.fetcher);
  assert.ok(!r1.ok && r1.stop === 'by-hand');                                                    // το ανοίγει ο χρήστης
  assert.deepEqual(r1.manuals?.map((m) => m.url), ['https://support.acme.eu/files/wm1234x-user-manual.pdf']);
  assert.ok(!blocked.asked.some((u) => u.endsWith('.pdf')), 'το PDF που απαγορεύεται δεν ζητείται');
  const allowed = await findManual(input, web({ ...pages, 'https://support.acme.eu/robots.txt': '' }).fetcher);
  assert.ok(allowed.ok && allowed.site.source === 'print');
  const fake = await findManual(input, web({ ...pages, 'https://support.acme.eu/robots.txt': '', 'https://support.acme.eu/files/wm1234x-user-manual.pdf': '<html>404</html>' }).fetcher);
  assert.ok(!fake.ok && fake.stop === 'not-pdf');
});

test('findManual: όρια αιτημάτων και άγνωστη μάρκα', async () => {
  const many = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, web(WIKI).fetcher, { limits: { requests: 3, ms: 5000 } });
  assert.ok(!many.ok && many.cut && many.requests === 3);
  const none = await findManual({ brand: 'Nobody', model: 'WM1234X', locale: EL }, web({}).fetcher);
  assert.ok(!none.ok && none.stop === 'no-site');
  const noModel = await findManual({ brand: 'Acme', model: ' ', locale: EL }, web(WIKI).fetcher);
  assert.ok(!noModel.ok && noModel.requests === 0);
});

test('findManual: λέει ποιον ιστότοπο ψάχνει και σταματά όταν ακυρωθεί', async () => {
  const sites: string[] = [];
  const ctl = new AbortController();
  const { fetcher, asked } = web(WIKI);
  const r = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, fetcher, { signal: ctl.signal, onSite: (s) => { sites.push(s.url); ctl.abort(); } });
  assert.equal(sites.length, 1, sites.join(' '));
  assert.ok(!r.ok && r.cut);
  const n = asked.length;
  await new Promise((f) => setTimeout(f, 20));
  assert.equal(asked.length, n);
});

test('findManual: μάρκα με δύο γράμματα, όταν το Wikidata δεν απαντά', async () => {
  const { fetcher, asked } = web({});
  await findManual({ brand: 'LG', model: 'F4Y510GBLN1', locale: EL }, fetcher);
  assert.ok(asked.includes('https://www.lg.com/robots.txt'), asked.join('\n'));
});

test('readPage: το όνομα του αρχείου ανάμεσα στην ετικέτα και στη διεύθυνση (BSH)', () => {
  const doc = (key: string, f: string) => `{\\"titleKey\\":\\"${key}\\",\\"filename\\":\\"${f}\\",\\"url\\":\\"https://m.x.com/Documents/${f}\\"}`;
  const html = `<script>"[${doc('user-manuals', '900_C.pdf')},${doc('repair-hints', '800_H.pdf')}]"</script>`;
  assert.deepEqual(readPage(html, 'https://www.x.com/p', () => 'none', EL).manuals.map((m) => m.url), ['https://m.x.com/Documents/900_C.pdf']);
});

test('siblingUrl: διεύθυνση από συγγενικό μοντέλο', () => {
  assert.deepEqual(siblingUrl('https://x.com/de/p/WGG244120', 'WGG244F40'), { url: 'https://x.com/de/p/WGG244F40', shared: 6 });
  assert.equal(siblingUrl('https://x.com/p/wgg244120', 'WGG244F40')?.url, 'https://x.com/p/wgg244f40');
  assert.equal(siblingUrl('https://x.com/p/KGN39', 'WGG244F40'), null);
  assert.equal(siblingUrl('https://x.com/p/washing-machines', 'WGG244F40'), null);
  assert.equal(siblingUrl('https://x.com/p/HD9285_93', 'HD9285/90'), null);
});

test('findManual: μοντέλο που έφυγε από το sitemap αλλά έχει ακόμη σελίδα', async () => {
  const site = (title: string) => web({
    ...WIKI,
    'https://www.acme.com/sitemap.xml': '<urlset><url><loc>https://www.acme.com/de/p/WM1234A</loc></url><url><loc>https://www.acme.com/de/p/WM1239Z</loc></url></urlset>',
    'https://www.acme.com/de/p/WM1234X': `<title>${title}</title><a href="/m.pdf">User manual</a>`,
    'https://www.acme.com/m.pdf': '%PDF-1.7',
  }).fetcher;
  const r = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, site('WM1234X Waschmaschine'));
  assert.ok(r.ok, r.log.join('\n'));
  const soft404 = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, site('Seite nicht gefunden'));
  assert.equal(soft404.ok, false);
});

test('χώρες εκτός Ευρώπης: καταλήξεις, κοντινές αγορές, .co.id', () => {
  assert.deepEqual(['gr', 'gb', 'us', 'jp', 'au', 'BR'].map(domainEnding), ['gr', 'co.uk', 'com', 'co.jp', 'com.au', 'com.br']);
  assert.deepEqual(localeOf(['ja-JP']), { countries: ['jp', 'us', 'gb'], languages: ['ja', 'en'] });
  assert.deepEqual(localeOf(['en-US']), { countries: ['us', 'gb'], languages: ['en'] });
  assert.ok(localeScore('https://www.x.co.id/p', EL) < 0);
  assert.equal(localeScore('https://www.x.io/p', EL), 0);
});

test('readPage: «εγχειρίδιο» και «εγγύηση» σε άλλα αλφάβητα', () => {
  const locale = localeOf(['ja-JP']);
  for (const [manual, other] of [['取扱説明書', '保証書'], ['使用说明书', '保修'], ['사용 설명서', '보증서'], ['Руководство пользователя', 'Гарантия'], ['دليل المستخدم', 'ضمان'], ['คู่มือการใช้งาน', 'รับประกัน']]) {
    const r = readPage(`<a href="/a.pdf">${other}</a> <a href="/b.pdf">${manual}</a>`, 'https://www.x.com/p', () => 'none', locale);
    assert.deepEqual(r.manuals.map((m) => m.url), ['https://www.x.com/b.pdf'], manual);
  }
});

test('localeOf: γλώσσες της συσκευής → χώρες και γλώσσες', () => {
  assert.deepEqual(localeOf(['el-GR', 'en-US', 'el']), { countries: ['gr', 'us', 'gb', 'de'], languages: ['el', 'en'] });
  assert.deepEqual(localeOf(['el', '??']), { countries: ['gr', 'gb', 'de'], languages: ['el', 'en'] });
  assert.deepEqual(localeOf(['de-AT']), { countries: ['at', 'gb', 'de'], languages: ['de', 'en'] });
});

test('readPage: τίτλος για τον χρήστη και σύντομος οδηγός', () => {
  const page = (html: string) => readPage(html, 'https://x.com/p', () => 'none', EL).manuals.map((m) => [m.title, m.short]);
  assert.deepEqual(page('<h4>Oδηγίες χρήσης</h4><a href="/1.pdf">Λήψεις</a>'), [['Oδηγίες χρήσης', false]]);
  assert.deepEqual(page("<b>Owner's Manual</b><a href=/2.pdf>English</a>"), [["Owner's Manual · English", false]]);
  assert.deepEqual(page('<a href="/3.pdf">Quick installation guide</a>'), [['Quick installation guide', true]]);
});

test('docLanguage: κωδικός στο όνομα, όνομα γλώσσας, αλφάβητο, λέξεις — και άγνωστο όταν δεν φαίνεται', () => {
  const of = (title: string, file = 'x.pdf') => docLanguage(title, file);
  assert.deepEqual(['EN_User and safety guide.pdf', 'EL_Οδηγός.pdf', 'IE_Treoir.pdf', 'Manual (DE)', 'Οδηγίες χρήσης · English', 'Bedienungsanleitung', 'Οδηγίες χρήσης'].map((x) => of(x)), ['en', 'el', 'ga', 'de', 'en', 'de', 'el']);
  assert.deepEqual([of('Download', 'x7-manual-fr.pdf'), of('Download', 'de-de_900.pdf'), of('Multilingual guide'), of('English / Deutsch'), of('Download', '9001899509_C.pdf'), of('Gebruik it now')], ['fr', 'de', 'multi', 'multi', null, null]);
});

test('readPage: ένα PDF ανά γλώσσα (Shelly) — πρώτα η γλώσσα του χρήστη, μετά αγγλικά, μετά οι άλλες', () => {
  const names = ['BG_Ръководство за употреба и безопасност', 'DE_Benutzer- und Sicherheitsleitfaden', 'EL_Οδηγός χρήσης και ασφάλειας'.normalize('NFD'), 'EN_User and safety guide', 'FR_Guide de l’utilisateur et informations de sécurité', 'LT_Naudojimo ir saugos vadovas', 'PT_Guia do usuário e informações de segurança', 'TR_Kullanıcı ve güvenlik kılavuzu'];
  const html = names.map((n, i) => `<a href="/${i}.pdf">${n} Plug M Gen3.pdf</a>`).join('') + '<a href="/doc.pdf">EU declaration of conformity</a><a href="/b.pdf">Buying guide</a><a href="/c.pdf">Οδηγός αγοράς</a>';
  const order = (tags: string[]) => readPage(html, 'https://kb.x.cloud/plug-m-gen3', modelMatcher('Plug M Gen3'), localeOf(tags)).manuals.map((m) => m.lang);
  assert.equal(order(['el-GR']).length, names.length);
  assert.deepEqual(order(['el-GR']).slice(0, 2), ['el', 'en']);
  assert.deepEqual(order(['ja-JP']).slice(0, 1), ['en']);
  assert.deepEqual(order(['fr-FR', 'el-GR']).slice(0, 3), ['fr', 'el', 'en']);
});

test('findManual: γλώσσες χωριστά· όταν λείπουν η γλώσσα του χρήστη και τα αγγλικά, το λέει', async () => {
  const site = (links: string) => web({ ...WIKI, 'https://www.acme.com/sitemap.xml': '<urlset><url><loc>https://www.acme.com/p/wm1234x</loc></url></urlset>', 'https://www.acme.com/p/wm1234x': links, 'https://www.acme.com/d/*': '%PDF-1.7' });
  const all = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, site('<a href="/d/1.pdf">BG_Ръководство.pdf</a><a href="/d/2.pdf">EN_User guide.pdf</a><a href="/d/3.pdf">LT_vadovas.pdf</a>').fetcher);
  assert.ok(all.ok);
  assert.deepEqual([all.manuals.map((m) => m.lang), all.others.map((m) => m.lang)], [['en'], ['bg', 'lt']]);
  const none = await findManual({ brand: 'Acme', model: 'WM1234X', locale: EL }, site('<a href="/d/1.pdf">BG_Ръководство.pdf</a>').fetcher);
  assert.ok(none.ok && !none.manuals.length && none.others.length === 1);
});
