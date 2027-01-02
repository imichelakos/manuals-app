// Δοκιμή από άκρη σε άκρη στο build (dist), σε Chromium με διαστάσεις κινητού και iPad:
// σάρωση εξωφύλλου (OCR + QR) → αποθήκευση → κατέβασμα PDF → ανακύκλωση → εγγύηση → παραστατικό → αναζήτηση/φίλτρα →
// αντίγραφο ασφαλείας (εξαγωγή, εισαγωγή σε «άλλη συσκευή»). Αποτυγχάνει και σε οποιοδήποτε σφάλμα κονσόλας (π.χ. CSP).
// Χρήση: npm run build && npm run e2e   (χρειάζεται εγκατεστημένο το playwright με Chromium)
import { PDFDocument } from '@cantoo/pdf-lib';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import { createRequire } from 'node:module';
// require: βρίσκει το playwright και όταν είναι εγκατεστημένο καθολικά (NODE_PATH), όχι μόνο στο project
const { chromium } = createRequire(import.meta.url)('playwright');

const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const OUT = path.resolve(process.env.E2E_OUT ?? '.e2e');
mkdirSync(OUT, { recursive: true });

const PDF_URL = 'https://example.com/manuals/WAU28PH9BY.pdf';
const VIDEO_URL = 'https://youtu.be/abc123xyz';
const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 3>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const stop = () => server.kill();
process.on('exit', stop);
for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }

process.env.LC_ALL ||= 'C.UTF-8'; // αλλιώς ο Chromium σε Linux αλλάζει τα ελληνικά ονόματα αρχείων σε «download»
const browser = await chromium.launch();
const errors = [];
const watch = (page) => {
  // διαγνωστικά που τυπώνει το ίδιο το Tesseract (όχι σφάλματα της εφαρμογής)
  const benign = /Parameter not found: language_model_ngram_on|Estimating resolution as/;
  page.on('console', (m) => { if (m.type() === 'error' && !benign.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
};
const stepOf = (flow) => (name) => console.log(`• [${flow}] ${name}`);
const shot = (name, p) => p.screenshot({ path: path.join(OUT, `${name}.png`) });
/** Περιμένει μέχρι ο locator να έχει n στοιχεία (έως 5 s): η λίστα ενημερώνεται με καθυστέρηση (useDeferredValue). */
async function expectCount(loc, n, msg) {
  const until = Date.now() + 5000;
  let c = await loc.count();
  while (c !== n && Date.now() < until) { await new Promise((r) => setTimeout(r, 50)); c = await loc.count(); }
  assert.equal(c, n, msg);
}

// ημερομηνίες σχετικές με το σήμερα: αγορά πέρυσι στις 14 Μαρτίου → η διετής εγγύηση ισχύει πάντα, όποτε κι αν τρέξει
const YEAR = new Date().getFullYear(), BOUGHT = YEAR - 1;
const inDays = (n) => { const d = new Date(Date.now() + n * 86_400_000); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'); };

const purchaseOf = (p) => p.locator('section:has-text("Αγορά και εγγύηση")');
const editPurchase = (p) => purchaseOf(p).getByRole('button', { name: 'Επεξεργασία' }).click();
const donePurchase = (p) => purchaseOf(p).getByRole('button', { name: 'Τέλος' }).click();
const itemMenu = (p) => p.getByRole('button', { name: 'Περισσότερες ενέργειες' }).click();

/** Δοκιμαστικές εικόνες, ζωγραφισμένες σε canvas: εξώφυλλο εγχειριδίου με δύο QR, και απόδειξη με ημερομηνία. */
async function makeImages(page) {
  const [qrPdf, qrVideo] = await Promise.all([PDF_URL, VIDEO_URL].map((u) => QRCode.toDataURL(u, { margin: 2, width: 300 })));
  const draw = (fn, arg) => page.evaluate(fn, arg).then((d) => Buffer.from(d.split(',')[1], 'base64'));
  const cover = await draw(async ({ qrPdf, qrVideo }) => {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1600;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 1600);
    x.fillStyle = '#111';
    x.font = 'bold 150px Arial'; x.fillText('BOSCH', 90, 240);
    x.font = '64px Arial'; x.fillText('Πλυντήριο ρούχων', 90, 400); x.fillText('Εγχειρίδιο χρήσης', 90, 490);
    x.font = '56px Arial'; x.fillText('Μοντέλο: WAU28PH9BY', 90, 640);
    x.font = '40px Arial'; x.fillText('220-240V 50Hz   EN60335', 90, 740);
    const img = (src, px, py) => new Promise((res) => { const i = new Image(); i.onload = () => { x.drawImage(i, px, py, 360, 360); res(); }; i.src = src; });
    await img(qrPdf, 90, 1050); await img(qrVideo, 700, 1050);
    return c.toDataURL('image/png');
  }, { qrPdf, qrVideo });
  const receipt = await draw((year) => {
    const c = document.createElement('canvas');
    c.width = 1100; c.height = 1200;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1100, 1200);
    x.fillStyle = '#111'; x.font = '48px Arial';
    ['ΗΛΕΚΤΡΙΚΑ ΠΑΠΑΔΟΠΟΥΛΟΣ Α.Ε.', 'ΑΠΟΔΕΙΞΗ ΛΙΑΝΙΚΗΣ', `14/03/${year}  12:41`, 'BOSCH WAU28PH9BY   499,00', 'ΜΕΤΑΦΟΡΑ   25,00', 'ΣΥΝΟΛΟ   524,00', 'ΕΓΓΥΗΣΗ ΔΥΟ ΕΤΗ'].forEach((s, i) => x.fillText(s, 60, 150 + i * 110));
    return c.toDataURL('image/png');
  }, BOUGHT);
  writeFileSync(path.join(OUT, 'test-cover.png'), cover);
  writeFileSync(path.join(OUT, 'test-receipt.png'), receipt);
  return { cover: path.join(OUT, 'test-cover.png'), receipt: path.join(OUT, 'test-receipt.png') };
}

// Δύο ανεξάρτητες ροές (χωριστά browser contexts, δικά τους δεδομένα), που τρέχουν ταυτόχρονα στο ίδιο build.

/** κινητό στο web και, με το αντίγραφο ασφαλείας του, iPad */
async function webFlow(page, files) {
  const step = stepOf('web');
  step('σάρωση εξωφύλλου (OCR + QR)');
  await page.getByRole('link', { name: 'Σάρωση εντύπου' }).first().click();
  await shot('02-scan-start', page);
  await page.locator('label:has-text("Από τις φωτογραφίες") input[type=file]').setInputFiles(files.cover);
  await page.getByText('Διαβάζω το κείμενο').waitFor();
  await shot('03-scan-working', page);
  await page.getByRole('heading', { name: 'Τι βρήκαμε' }).waitFor({ timeout: 120_000 });
  assert.equal(await page.locator('#sc-brand').inputValue(), 'Bosch');
  // το OCR μπορεί να μπερδέψει έναν χαρακτήρα του κωδικού (π.χ. 9 ↔ I): ο χρήστης τον διορθώνει, όπως εδώ
  assert.match(await page.locator('#sc-model').inputValue(), /^WAU28PH.BY$/);
  await page.locator('#sc-model').fill('WAU28PH9BY');
  assert.equal(await page.locator('#sc-cat').inputValue(), 'laundry');
  await page.getByText('Έγγραφο PDF').waitFor();
  await page.getByText('youtu.be').waitFor();
  await shot('04-scan-review', page);
  await page.screenshot({ path: path.join(OUT, '04b-scan-review-full.png'), fullPage: true });

  step('όρια στη σάρωση, με το πληκτρολόγιο');
  const shotSize = () => page.evaluate(async () => { const i = document.querySelector('img.size-20'); await i.decode(); return i.naturalHeight / i.naturalWidth; });
  const uncut = await shotSize();
  await page.getByRole('button', { name: 'Όρια', exact: true }).click();
  await page.waitForFunction(() => { const c = document.querySelector('[role=dialog] canvas'); return c && c.width > 300; });
  for (const corner of ['Κάτω δεξιά γωνία', 'Κάτω αριστερή γωνία']) {
    await page.getByRole('button', { name: corner }).focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');                                // 10 × 2% → 80% του ύψους
  }
  await page.getByRole('dialog').getByRole('button', { name: 'Αποθήκευση' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.ok(Math.abs((await shotSize()) / uncut - 0.8) < 0.02);

  step('αποθήκευση → το PDF του QR κατεβαίνει μόνο του (χωρίς κουμπί)');
  await page.getByRole('button', { name: 'Αποθήκευση και εύρεση ψηφιακού' }).click();
  await page.getByRole('heading', { name: 'Το ψηφιακό αποθηκεύτηκε' }).waitFor();
  await page.waitForTimeout(400);
  await shot('06-saved', page);
  await page.getByRole('dialog').getByRole('button', { name: 'Το ανακύκλωσα' }).click();
  await page.getByText('Το έντυπο ανακυκλώθηκε').first().waitFor();
  await page.getByText('WAU28PH9BY.pdf').waitFor();

  step('εγγύηση: ανάγνωση → «Επεξεργασία»');
  assert.equal(await page.locator('#w-date').count(), 0);                                          // πρώτα ανάγνωση, όχι πεδία
  await editPurchase(page);
  await page.locator('#w-date').fill(`${BOUGHT}-03-14`);
  await page.getByRole('button', { name: /^2 χρόνια/, pressed: true }).waitFor(); // νέο προϊόν: 2 χρόνια από προεπιλογή
  await page.getByText(`Εγγύηση έως 14 Μαρ ${BOUGHT + 2}`).first().waitFor();
  assert.equal(await page.getByRole('button', { name: '1 χρόνος' }).count(), 0); // με επιλεγμένη διάρκεια οι άλλες κρύβονται
  await page.getByRole('button', { name: /^2 χρόνια/ }).click();                 // νέο πάτημα: ξανά όλες οι επιλογές
  await page.getByRole('button', { name: '1 χρόνος' }).waitFor();
  // «Άλλη» σε χρόνια (προεπιλογή): 8 → 96 μήνες, chip «8 χρόνια»
  const otherYears = page.getByLabel('Διάρκεια εγγύησης σε χρόνια');
  await otherYears.pressSequentially('8');
  await otherYears.press('Enter');
  await page.getByRole('button', { name: /^8 χρόνια/, pressed: true }).waitFor();
  await page.getByText(`Εγγύηση έως 14 Μαρ ${BOUGHT + 8}`).first().waitFor();
  await page.getByRole('button', { name: /^8 χρόνια/ }).click();
  // «Άλλη» σε μήνες: διψήφιος αριθμός πληκτρολογημένος ψηφίο-ψηφίο (το πεδίο δεν πρέπει να αδειάζει στη μέση)
  await page.getByLabel('Μονάδα').selectOption('months');
  const other = page.getByLabel('Διάρκεια εγγύησης σε μήνες');
  await other.pressSequentially('30');
  assert.equal(await other.inputValue(), '30');
  await other.press('Enter');                                          // αποθήκευση → γίνεται chip
  await page.getByRole('button', { name: /^30 μήνες/, pressed: true }).waitFor();
  await page.getByText(`Εγγύηση έως 14 Σεπ ${BOUGHT + 2}`).first().waitFor();
  assert.equal(await other.count(), 0);                                // «Άλλη» κρύβεται όσο υπάρχει διάρκεια
  await page.getByRole('button', { name: /^30 μήνες/ }).click();
  await page.getByRole('button', { name: '2 χρόνια' }).click();
  await page.getByText(`Εγγύηση έως 14 Μαρ ${BOUGHT + 2}`).first().waitFor();
  // συγκεκριμένη ημερομηνία λήξης: κρυφή μέχρι να ζητηθεί, υπερισχύει, καταργείται
  assert.equal(await page.locator('#w-until').count(), 0);
  await page.getByRole('button', { name: 'Λήγει σε άλλη ημερομηνία;' }).click();
  await page.locator('#w-until').fill(`${BOUGHT + 2}-06-30`);
  await page.locator('#w-until').scrollIntoViewIfNeeded();
  await shot('06b-warranty', page);
  await page.getByText(`Εγγύηση έως 30 Ιουν ${BOUGHT + 2}`).first().waitFor();
  await page.getByRole('button', { name: 'Κατάργηση ημερομηνίας λήξης' }).click();
  await page.getByText(`Εγγύηση έως 14 Μαρ ${BOUGHT + 2}`).first().waitFor();
  assert.equal(await page.locator('#w-until').count(), 0);
  await page.locator('#w-store').fill('Ηλεκτρικά Παπαδόπουλος');
  await page.locator('#w-price').fill('499');
  await page.locator('#w-price').blur();

  step('παραστατικό: προτάσεις κάτω από τα πεδία, τίποτα χωρίς πάτημα, «Βάλε σε…» για τις υπόλοιπες γραμμές');
  await page.locator('#w-date').fill('');
  await page.locator('#w-store').fill('');
  await page.locator('#w-price').fill('');
  await page.locator('#w-price').blur();
  await donePurchase(page);
  await page.locator('section:has-text("Παραστατικό αγοράς") label:has-text("Αρχείο") input[type=file]').setInputFiles(files.receipt);
  const fromReceipt = (field) => page.getByRole('group', { name: `Από το παραστατικό: ${field}` });
  await fromReceipt('Ημερομηνία αγοράς').waitFor({ timeout: 120_000 });
  const filled = page.locator('section:has-text("Αγορά και εγγύηση") dd');                          // οι προτάσεις φαίνονται και στην ανάγνωση
  assert.equal(await filled.filter({ hasText: /^—/ }).count(), 3);                                   // μόνο προτάσεις
  await fromReceipt('Κατάστημα').scrollIntoViewIfNeeded();
  await shot('06d-receipt-suggestions', page);
  await page.getByText('Διαβάστηκε από το παραστατικό').scrollIntoViewIfNeeded();
  await shot('06f-receipt-lines', page);
  await fromReceipt('Ημερομηνία αγοράς').getByRole('button', { name: `14 Μαρ ${BOUGHT}` }).click();
  await filled.filter({ hasText: new RegExp(`^14 Μαρ ${BOUGHT}`) }).waitFor();                                         // η αποθήκευση είναι ασύγχρονη
  await fromReceipt('Κατάστημα').getByRole('button', { name: 'ΗΛΕΚΤΡΙΚΑ ΠΑΠΑΔΟΠΟΥΛΟΣ' }).click();   // ελληνικά και λατινικά στην ίδια ανάγνωση (ell+eng)
  await filled.filter({ hasText: /^ΗΛΕΚΤΡΙΚΑ ΠΑΠΑΔΟΠΟΥΛΟΣ/ }).waitFor();
  await fromReceipt('Τιμή').getByRole('button', { name: '499,00' }).click();                      // η τιμή του προϊόντος· το σύνολο (524,00) είναι η δεύτερη
  await filled.filter({ hasText: /^499/ }).waitFor();
  await fromReceipt('Τιμή').getByRole('button', { name: '524,00' }).waitFor();
  await page.getByRole('button', { name: /^ΕΓΓΥΗΣΗ/ }).click();
  const putIn = page.getByRole('dialog', { name: 'Βάλε σε…' });
  await page.waitForTimeout(400);                                                                   // μόνο για το στιγμιότυπο: τέλος της κίνησης του φύλλου
  await shot('06e-receipt-put-in', page);
  assert.equal(await putIn.getByRole('button', { name: /^Τιμή/ }).count(), 0);                     // γραμμή χωρίς ποσό: δεν προσφέρεται η τιμή
  await putIn.getByLabel('Κείμενο (διόρθωσέ το αν χρειάζεται)').fill('ΕΓΓΥΗΣΗ ΔΥΟ ΕΤΗ');                  // το OCR διαβάζει «ΑΥΟ»: διορθώνεται πριν μπει
  await putIn.getByRole('button', { name: /^Σημείωση εγγύησης/ }).click();
  await filled.filter({ hasText: 'ΕΓΓΥΗΣΗ ΔΥΟ ΕΤΗ' }).waitFor();
  await page.getByRole('button', { name: 'Απόκρυψη' }).click();
  await fromReceipt('Τιμή').waitFor({ state: 'detached' });

  step('παραστατικό που δεν μοιάζει με παραστατικό → ερώτηση πριν από την αποθήκευση');
  const receiptInput = page.locator('section:has-text("Παραστατικό αγοράς") label:has-text("Αρχείο") input[type=file]');
  await receiptInput.setInputFiles(files.cover);                                   // εξώφυλλο εγχειριδίου, όχι απόδειξη
  await page.getByText('Δεν μοιάζει με παραστατικό αγοράς').waitFor({ timeout: 120_000 });
  assert.equal(await page.getByText('test-cover.jpg').count(), 0);                  // δεν αποθηκεύτηκε πριν απαντήσει
  await page.getByRole('alert').getByRole('button', { name: 'Άκυρο' }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.getByText('test-cover.jpg').count(), 0);                  // «Άκυρο»: τίποτα
  await receiptInput.setInputFiles(files.cover);
  await page.getByRole('alert').getByRole('button', { name: 'Αποθήκευση' }).click({ timeout: 120_000 });
  await page.getByText('test-cover.jpg').waitFor();                                 // «Αποθήκευση»: μπαίνει
  await page.getByRole('button', { name: 'Διαγραφή αρχείου test-cover.jpg' }).click();
  await page.getByRole('button', { name: 'Σίγουρα;' }).click();
  await page.getByText('test-cover.jpg').waitFor({ state: 'detached' });

  step('καρτέλα: αλλαγή φωτογραφίας (από τις φωτογραφίες)');
  const coverSrc = await page.locator('header img').getAttribute('src');
  await page.getByRole('button', { name: 'Αλλαγή φωτογραφίας' }).click();
  await page.getByRole('dialog').locator('label:has-text("Από τις φωτογραφίες") input[type=file]').setInputFiles(files.receipt);
  await page.waitForFunction((old) => { const i = document.querySelector('header img'); return i && i.getAttribute('src') !== old; }, coverSrc);
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  step('όρια φωτογραφίας: σύρσιμο γωνίας, περιστροφή, ξανά ολόκληρη από την αρχική');
  const coverSize = () => page.evaluate(async () => { const i = document.querySelector('header img'); await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
  const coverChanged = (old) => page.waitForFunction((o) => { const i = document.querySelector('header img'); return i && i.getAttribute('src') !== o; }, old);
  const wholeSize = await coverSize();
  const openCrop = async () => {
    await page.getByRole('button', { name: 'Αλλαγή φωτογραφίας' }).click();
    await page.getByRole('button', { name: 'Όρια φωτογραφίας' }).click();
    const d = page.getByRole('dialog', { name: 'Όρια φωτογραφίας' });
    await page.waitForFunction(() => { const c = document.querySelector('[role=dialog] canvas'); return c && c.width > 300; });
    await page.waitForTimeout(350);
    return d;
  };
  let cropBox = await openCrop();
  const photoBox = await cropBox.locator('canvas').first().boundingBox();
  const centre = async (d, name) => { const b = await d.getByRole('button', { name }).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const dragTo = async (name, dx, dy) => { const [x, y] = await centre(cropBox, name); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2); await page.mouse.move(x + dx, y + dy); await page.mouse.up(); };
  const still = await centre(cropBox, 'Κάτω δεξιά γωνία');
  const result = cropBox.getByRole('figure', { name: 'Ισιωμένη φωτογραφία' }).locator('canvas');
  const wide = () => result.evaluate((c) => c.width / c.height);
  const unhalved = await wide(), loupe = cropBox.locator('[data-loupe]');
  { // όσο σέρνεται η γωνία φαίνεται ο φακός, απέναντι από το δάχτυλο· με το άφημα φεύγει
    const [x, y] = await centre(cropBox, 'Πάνω αριστερή γωνία');
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y + 30);
    await loupe.waitFor();
    assert.ok((await loupe.boundingBox()).x > x + 60);
    await shot('75-loupe', page);
    await page.mouse.move(x, y); await page.mouse.up();
    await loupe.waitFor({ state: 'detached' });
  }
  await dragTo('Πάνω δεξιά γωνία', -photoBox.width / 2, 0);
  assert.deepEqual(await centre(cropBox, 'Κάτω δεξιά γωνία'), still);                                // κάθε γωνία μόνη της
  await shot('71-photo-crop', page);
  await dragTo('Κάτω δεξιά γωνία', -photoBox.width / 2, 0);
  await page.waitForTimeout(100);
  assert.ok(Math.abs((await wide()) / unhalved - 0.5) < 0.03);                                        // το αποτέλεσμα ακολουθεί, πριν την αποθήκευση
  let coverUrl = await page.locator('header img').getAttribute('src');
  await cropBox.getByRole('button', { name: 'Περιστροφή' }).click();
  await cropBox.getByRole('button', { name: 'Αποθήκευση' }).click();
  await coverChanged(coverUrl);
  const ratio = ([w, h]) => w / h;
  assert.ok(Math.abs(ratio(await coverSize()) - 2 / ratio(wholeSize)) < 0.05);                      // μισό πλάτος, γυρισμένο
  cropBox = await openCrop();                                                                         // τα όρια είναι όπως έμειναν, πάνω στην αρχική
  const turned = await cropBox.locator('canvas').first().boundingBox();
  assert.ok(Math.abs((await centre(cropBox, 'Κάτω δεξιά γωνία'))[1] - (turned.y + turned.height / 2)) < 4);
  await cropBox.getByRole('button', { name: 'Ολόκληρη' }).click();
  coverUrl = await page.locator('header img').getAttribute('src');
  await cropBox.getByRole('button', { name: 'Αποθήκευση' }).click();
  await coverChanged(coverUrl);
  assert.deepEqual(await coverSize(), wholeSize);

  step('σημειώσεις, χώρος, ετικέτες: αλλαγές που επικαλύπτονται δεν σβήνουν η μία την άλλη');
  // η πρώτη αποθήκευση (σημείωση) αργεί, όπως σε φορτωμένη συσκευή· οι επόμενες ξεκινούν πριν τελειώσει
  await page.evaluate(() => {
    const real = crypto.subtle.encrypt.bind(crypto.subtle);
    crypto.subtle.encrypt = async (...a) => { crypto.subtle.encrypt = real; await new Promise((r) => setTimeout(r, 600)); return real(...a); };
  });
  await page.locator('#d-notes').fill('Καθάρισμα φίλτρου αντλίας κάθε 3 μήνες');
  await page.locator('section:has-text("Στοιχεία")').getByRole('button', { name: 'Επεξεργασία' }).click();   // συμπαγής μορφή → φόρμα
  await page.locator('#d-room').selectOption({ label: 'Νέος χώρος…' });
  await page.getByRole('dialog', { name: 'Νέος χώρος' }).getByRole('button', { name: 'Μπάνιο' }).click();
  await page.waitForFunction(() => document.querySelector('#d-room').value === 'Μπάνιο');
  await page.locator('#d-tags').fill('δώρο, εξοχικό');
  await page.locator('#d-tags').blur();
  await page.locator('section:has-text("Στοιχεία")').getByRole('button', { name: 'Τέλος' }).click();
  await page.locator('section:has-text("Στοιχεία") dd', { hasText: 'Μπάνιο' }).waitFor();            // πίσω στη συμπαγή μορφή
  await page.locator('section:has-text("Στοιχεία") dd', { hasText: 'δώρο, εξοχικό' }).waitFor();

  step('άλλα έγγραφα: αρχείο, τίτλος από πρόταση, σημείωση');
  const otherDocs = page.locator('section:has-text("Άλλα έγγραφα")');
  // η καρτέλα δεν γράφεται (π.χ. γεμάτη συσκευή): μήνυμα, τίποτα μισό στη λίστα, κανένα ορφανό αρχείο
  const storedFiles = () => page.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('manuals-v1'); r.onerror = () => rej(r.error); r.onsuccess = () => { const c = r.result.transaction('blobs').objectStore('blobs').count(); c.onsuccess = () => { res(c.result); r.result.close(); }; }; }));
  const filesBefore = await storedFiles();
  const addDoc = () => otherDocs.locator('label:has-text("Αρχείο") input[type=file]').setInputFiles(files.receipt);
  const whileFull = async (methods, run) => {
    await page.evaluate((list) => {
      window.__real = Object.fromEntries(list.map((m) => [m, IDBObjectStore.prototype[m]]));
      for (const m of list) IDBObjectStore.prototype[m] = function (...a) { if (this.name === (m === 'put' ? 'items' : 'blobs')) throw new DOMException('full', 'QuotaExceededError'); return window.__real[m].apply(this, a); };
    }, methods);
    try { await run(); } finally { await page.evaluate(() => Object.assign(IDBObjectStore.prototype, window.__real)); }
  };
  const refused = page.getByText('Η αποθήκευση απέτυχε.', { exact: false });
  await whileFull(['put'], async () => { await addDoc(); await refused.waitFor(); });
  assert.equal(await otherDocs.getByRole('listitem').count(), 0);
  assert.equal(await storedFiles(), filesBefore);
  // αποτυγχάνει και το καθάρισμα: τα αρχεία φεύγουν στο επόμενο σβήσιμο
  await whileFull(['put', 'delete'], async () => { await refused.first().waitFor({ state: 'detached' }); await addDoc(); await refused.waitFor(); });
  assert.ok(await storedFiles() > filesBefore);
  await addDoc();
  await page.getByRole('dialog', { name: 'Στοιχεία εγγράφου' }).getByRole('button', { name: 'Τέλος' }).click();
  await otherDocs.getByRole('button', { name: /^Διαγραφή αρχείου/ }).click();
  await otherDocs.getByRole('button', { name: 'Σίγουρα;' }).click();
  await otherDocs.getByRole('listitem').waitFor({ state: 'detached' });
  for (let k = 0; k < 40 && await storedFiles() !== filesBefore; k++) await page.waitForTimeout(50);
  assert.equal(await storedFiles(), filesBefore);
  await otherDocs.locator('label:has-text("Αρχείο") input[type=file]').setInputFiles(files.receipt);
  // μόλις μπει, ανοίγουν τα «Στοιχεία εγγράφου»: τίτλος από πρόταση, σημείωση
  const docSheet = page.getByRole('dialog', { name: 'Στοιχεία εγγράφου' });
  await docSheet.getByRole('button', { name: 'Φύλλο σέρβις' }).click();
  await page.waitForFunction(() => document.querySelector('#doc-title')?.value === 'Φύλλο σέρβις');
  await docSheet.getByLabel('Σημείωση (προαιρετική)').fill('Σέρβις Νοεμβρίου');
  await shot('24-doc-details', page);
  await docSheet.getByRole('button', { name: 'Τέλος' }).click();
  await otherDocs.getByRole('button', { name: 'Άνοιγμα Φύλλο σέρβις' }).waitFor();             // πάτημα στη γραμμή = άνοιγμα
  await otherDocs.getByText('Σέρβις Νοεμβρίου').waitFor();                                       // η σημείωση ως κείμενο
  assert.equal(await otherDocs.getByRole('textbox').count(), 0);                                 // κανένα πεδίο στη γραμμή
  // μολύβι → ξανά τα στοιχεία· μεγάλος τίτλος σε έως 2 γραμμές, χωρίς κατάληξη
  await otherDocs.getByRole('button', { name: 'Στοιχεία εγγράφου Φύλλο σέρβις' }).click();
  await docSheet.getByLabel('Τίτλος εγγράφου').fill('Φύλλο σέρβις Νοεμβρίου 2026 από το εξουσιοδοτημένο κατάστημα');
  await docSheet.getByRole('button', { name: 'Τέλος' }).click();
  await otherDocs.getByRole('button', { name: 'Άνοιγμα Φύλλο σέρβις Νοεμβρίου 2026 από το εξουσιοδοτημένο κατάστημα' }).waitFor();
  assert.equal(await page.getByText('Φύλλο σέρβις Νοεμβρίου 2026 από το εξουσιοδοτημένο κατάστημα.jpg').count(), 0); // η κατάληξη δεν φαίνεται

  step('«Κάτι χάλασε;»: τι λείπει, σειριακός επί τόπου, φωτογραφία → PDF με το παραστατικό μέσα');
  await page.getByRole('button', { name: 'Κάτι χάλασε;' }).click();
  const claim = page.getByRole('dialog', { name: 'Κάτι χάλασε;' });
  await claim.getByText(`έως 14 Μαρ ${BOUGHT + 2}`).waitFor();
  await claim.getByLabel('Σειριακός αριθμός').fill('FD9912 00123');
  await claim.getByLabel('Σειριακός αριθμός').blur();
  await claim.getByText('Λείπει').waitFor({ state: 'detached' });
  await claim.getByLabel('Τι συνέβη;').fill('Δεν αδειάζει το νερό και δείχνει E18.\n排水できません');           // και γλώσσα εκτός γραμματοσειράς
  await claim.locator('label:has-text("Φωτογραφίες") input[type=file]').setInputFiles(files.cover);
  await claim.getByRole('img', { name: 'Φωτογραφία βλάβης 1' }).waitFor();
  await page.waitForTimeout(300);                                                                   // μόνο για το στιγμιότυπο
  await shot('25-claim', page);
  await claim.getByRole('button', { name: 'Δημιουργία PDF' }).click();
  const ready = page.getByRole('dialog', { name: 'Το PDF είναι έτοιμο' });
  // το PDF όπως θα το πάρει ο χρήστης: πιάνεται τη στιγμή που ανοίγει
  const openedPdf = async () => {
    await page.evaluate(() => { window.__realOpen = window.open; window.open = (u) => { window.__opened = u; return window; }; window.__opened = null; });
    await ready.getByRole('button', { name: 'Άνοιγμα και αποστολή' }).click();
    await page.waitForFunction(() => window.__opened);
    const bytes = Buffer.from(await page.evaluate(async () => [...new Uint8Array(await (await fetch(window.__opened)).arrayBuffer())]));
    await page.evaluate(() => { window.open = window.__realOpen; });
    return bytes;
  };
  const claimPdf = await openedPdf();
  writeFileSync(path.join(OUT, 'claim.pdf'), claimPdf);
  const claimDoc = await PDFDocument.load(claimPdf);
  assert.equal(claimDoc.getPageCount(), 3);                                                         // στοιχεία, φωτογραφία, παραστατικό
  assert.match(claimDoc.getTitle(), /^Αίτημα εγγύησης: /);
  assert.equal(await ready.getByRole('alert').count(), 0);
  await shot('26-claim-ready', page);
  await ready.getByRole('button', { name: 'Αποθήκευση στα έγγραφα του προϊόντος' }).click();
  await ready.getByRole('button', { name: 'Αποθηκεύτηκε' }).waitFor();
  await ready.getByRole('button', { name: 'Κλείσιμο' }).click();
  await otherDocs.getByRole('button', { name: /^Άνοιγμα Αίτημα εγγύησης/ }).waitFor();

  step('σάρωση QR αργότερα (web: φωτογραφία) → οι σύνδεσμοι υπάρχουν ήδη');
  await page.locator('section:has-text("Σύνδεσμοι και QR") label:has-text("Σάρωση QR") input[type=file]').setInputFiles(files.cover);
  await page.getByText('Ο σύνδεσμος υπάρχει ήδη.').waitFor();
  await page.waitForTimeout(300);
  // γενικές συμβουλές ανακύκλωσης της συσκευής
  await page.getByRole('button', { name: 'Όταν δεν θα το χρειάζεσαι' }).click();
  await page.getByText(/Πολλοί κατασκευαστές και καταστήματα/).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Κλείσιμο' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('07-item', page);
  await page.screenshot({ path: path.join(OUT, '07b-item-full.png'), fullPage: true });

  step('γρήγορες ενέργειες και αντιγραφή σειριακού');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  await page.getByRole('button', { name: 'Αντιγραφή: Σειριακός αριθμός' }).click();
  await page.getByText('Αντιγράφηκε').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'FD9912 00123');
  await page.evaluate(() => { window.__realOpen = window.open; window.open = (u) => { window.__opened = u; return window; }; window.__opened = null; });
  await page.getByRole('group', { name: 'Γρήγορες ενέργειες' }).getByRole('button', { name: 'Εγχειρίδιο' }).click();
  await page.waitForFunction(() => window.__opened);                                                // ένα αρχείο: ανοίγει αμέσως
  await page.evaluate(() => { window.open = window.__realOpen; });

  step('δεύτερο προϊόν χωρίς σάρωση');
  await page.getByRole('button', { name: 'Πίσω στη βιβλιοθήκη' }).click();
  await page.goto(`${BASE}#/scan`);
  await page.getByRole('link', { name: 'Προσθήκη χωρίς σάρωση' }).click();                    // και όταν υπάρχουν ήδη προϊόντα
  await page.locator('#d-name').waitFor();
  await page.locator('#d-name').fill('Ψυγειοκαταψύκτης');
  await page.locator('#d-brand').fill('Samsung');
  await page.locator('#d-model').fill('RB34T632ESA');
  await page.locator('#d-model').blur();
  await page.getByRole('button', { name: 'Πρόταση: Κουζίνα' }).click(); // κατηγορία από το όνομα
  await page.waitForFunction(() => document.querySelector('#d-cat').value === 'kitchen');
  await editPurchase(page);
  await page.locator('#w-date').fill(inDays(-450)); // εγγύηση ενός έτους: έληξε πριν από λίγο → ειδοποιήσεις στη λίστα
  await page.getByRole('button', { name: /^2 χρόνια/, pressed: true }).click(); // από την προεπιλογή των 2 ετών → 1 χρόνος
  await page.getByRole('button', { name: '1 χρόνος' }).click();
  // εγγύηση μέρους: η κύρια έχει λήξει, ο συμπιεστής καλύπτεται 10 χρόνια
  await page.getByRole('button', { name: 'Εγγύηση για μέρος' }).click();
  await page.getByLabel('Μέρος').fill('Συμπιεστής');
  await page.getByLabel('Μέρος').blur();
  await page.getByLabel('Διάρκεια', { exact: true }).fill('10');
  await page.getByLabel('Διάρκεια', { exact: true }).blur();
  await page.getByText(new RegExp(`Εγγύηση έως .* ${Number(inDays(-450).slice(0, 4)) + 10}`)).waitFor();
  await page.getByLabel('Μέρος').scrollIntoViewIfNeeded();
  await shot('07c-part-warranty', page);
  await page.locator('#d-model').blur();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Πίσω στη βιβλιοθήκη' }).click();

  step('αναζήτηση και φίλτρα');
  const cards = page.locator('ul > li a[href^="#/item/"]');
  await expectCount(cards, 2, 'βιβλιοθήκη');
  await cards.filter({ hasText: 'Samsung' }).getByText('Έληξε').waitFor();                          // ετικέτα μόνο για ό,τι ξεφεύγει
  await cards.filter({ hasText: 'Bosch' }).getByText('Μπάνιο').waitFor();                            // ο χώρος στη γραμμή του
  assert.equal(await cards.filter({ hasText: 'Bosch' }).locator('.badge').filter({ hasText: 'Χωρίς ψηφιακό' }).count(), 0);
  await cards.filter({ hasText: 'Samsung' }).getByText('+1 μέρος σε εγγύηση').waitFor();
  await page.getByRole('link', { name: 'Σπίτι' }).click();
  await page.getByText('σελίδες ψηφιακά').waitFor();                   // 3 σελίδες στο PDF → 2 φύλλα → ≈ 5 g
  await page.getByText('≈ 5 g χαρτί').waitFor();
  await page.getByText('CO₂ για εκτύπωση').waitFor();                  // αποτύπωμα: CO₂ και δέντρα στην ίδια γραμμή
  await page.getByRole('link', { name: 'Βιβλιοθήκη' }).click();
  await shot('08-library', page);
  const search = page.getByRole('searchbox');
  for (const [q, n] of [['πλυντ', 1], ['psyg', 1], ['wau28', 1], ['samsnug', 1], ['φιλτρο', 1], ['εξοχικο', 1], ['παπαδοπουλος', 1], ['zzz', 0], ['', 2]]) {
    await search.fill(q);
    await expectCount(cards, n, `αναζήτηση «${q}»`);
  }
  await search.fill('bosch');
  await expectCount(cards, 1, 'αναζήτηση «bosch»');
  await shot('09-search', page);
  await search.fill('');
  await page.getByRole('button', { name: /^Χωρίς ψηφιακό/ }).click();
  await expectCount(cards, 1, 'φίλτρο «Χωρίς ψηφιακό»');
  await page.getByRole('button', { name: /^Χωρίς ψηφιακό/ }).click();
  await page.getByRole('button', { name: /^Φίλτρα/ }).click();
  await page.getByRole('heading', { name: 'Φίλτρα' }).waitFor();
  await page.getByRole('button', { name: /^Samsung/ }).click();               // μάρκα
  await page.getByRole('button', { name: 'Εμφάνιση 1 προϊόντος' }).waitFor();
  await page.getByRole('button', { name: /^Samsung/ }).click();
  await page.getByRole('button', { name: /^Μεγάλες συσκευές 2/ }).waitFor();   // ψυγειοκαταψύκτης + πλυντήριο ρούχων: ομάδα από το όνομα
  await page.getByRole('button', { name: /^Έχει λήξει/ }).click();
  await page.waitForTimeout(400);
  await shot('10-filters', page);
  await page.getByRole('button', { name: 'Εμφάνιση 1 προϊόντος' }).click();
  await expectCount(cards, 1, 'φίλτρο «Έχει λήξει»');
  await page.getByRole('button', { name: 'Καθαρισμός', exact: true }).click();
  await expectCount(cards, 2, 'καθαρισμός φίλτρων');

  step('Βιβλιοθήκη: κουμπί ανά φίλτρο, που γράφει την επιλογή του');
  await page.getByRole('button', { name: 'Χώρος', exact: true }).click();
  const roomPick = page.getByRole('dialog', { name: 'Χώρος' });
  assert.equal(await roomPick.getByText('Μάρκα').count(), 0);                                       // μόνο οι χώροι
  await roomPick.getByRole('button', { name: /^Μπάνιο/ }).click();
  await roomPick.getByRole('button', { name: 'Εμφάνιση 1 προϊόντος' }).click();
  await expectCount(cards, 1, 'φίλτρο χώρου');
  await page.waitForTimeout(300);
  await shot('72-room-filter', page);
  await page.getByRole('button', { name: 'Χώρος: Μπάνιο' }).click();
  await roomPick.getByRole('button', { name: 'Καθαρισμός' }).click();
  await roomPick.getByRole('button', { name: 'Εμφάνιση 2 προϊόντων' }).click();
  await page.getByRole('button', { name: 'Χώρος', exact: true }).waitFor();

  step('ειδοποιήσεις: κρατιούνται στη λίστα μέχρι να σβηστούν (σύρσιμο ή ×)');
  await page.getByRole('button', { name: 'Ειδοποιήσεις: 1' }).click(); // έληξε: μένει μόνο η ειδοποίηση της ημέρας λήξης
  await page.getByRole('heading', { name: 'Ειδοποιήσεις' }).waitFor();
  await page.getByText('Η εγγύηση έληξε').first().waitFor();     // ο τίτλος λογαριάζεται από σήμερα
  await page.waitForTimeout(400);
  await shot('10b-inbox', page);
  const first = page.locator('[role=dialog] li > div').first();
  const box = await first.boundingBox();
  await page.mouse.move(box.x + box.width - 40, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 120, box.y + box.height / 2, { steps: 6 });
  await page.mouse.move(box.x + 20, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.getByText('Δεν υπάρχουν ειδοποιήσεις.').waitFor();    // σβήστηκε με σύρσιμο
  await page.getByRole('button', { name: 'Κλείσιμο' }).click();
  await page.getByRole('button', { name: 'Ειδοποιήσεις', exact: true }).waitFor();

  step('Βιβλιοθήκη: σύρσιμο αριστερά → κουμπί «Διαγραφή» (χωρίς να σβήνει μόνο του)');
  const card = cards.first();
  const cb = await card.boundingBox();
  await page.mouse.move(cb.x + cb.width - 30, cb.y + cb.height / 2);
  await page.mouse.down();
  await page.mouse.move(cb.x + cb.width - 90, cb.y + cb.height / 2, { steps: 5 });
  await page.mouse.move(cb.x + cb.width - 160, cb.y + cb.height / 2, { steps: 5 });
  await page.mouse.up();
  const del = page.getByRole('button', { name: 'Διαγραφή', exact: true });
  await del.waitFor();
  await shot('10c-swipe-delete', page);
  assert.equal(await cards.count(), 2);                                   // δεν σβήστηκε από το σύρσιμο
  await card.click();                                                     // πάτημα στη γραμμή: κλείνει, δεν ανοίγει το προϊόν
  await page.waitForTimeout(300);
  assert.ok(!(await page.url()).includes('/item/'));

  step('ασφάλεια σπιτιού: ασφαλιστήριο με συμβόλαιο, ποσά, λήξη, ειδοποίηση που το ανοίγει');
  await page.goto(`${BASE}#/`);
  await page.getByRole('link', { name: 'Σπίτι' }).click();
  await page.getByRole('link', { name: /Ασφάλεια σπιτιού/ }).click();
  await shot('27-insurance-empty', page);
  await page.getByRole('button', { name: 'Προσθήκη ασφαλιστηρίου' }).click();
  await page.getByLabel('Εταιρεία').fill('Ασφαλιστική Δοκιμή');
  await page.getByLabel('Αριθμός συμβολαίου').fill('ΠΕΡ-778899');
  await page.getByLabel('Λήξη').fill(inDays(20));
  await page.getByLabel('Τηλέφωνο ζημιών').fill('210 000 0000');
  await page.getByLabel('Κεφάλαιο περιεχομένου').fill('20.000');                                    // χιλιάδες, όχι 20
  await page.getByLabel('Απαλλαγή').fill('150');
  await page.getByRole('radiogroup', { name: 'Σε πρώτο κίνδυνο' }).getByRole('radio', { name: 'Όχι' }).click();
  await page.locator('label:has-text("Αρχείο") input[type=file]').setInputFiles({ name: 'συμβόλαιο.pdf', mimeType: 'application/pdf', buffer: PDF_BYTES });
  await page.getByRole('button', { name: 'Άνοιγμα συμβόλαιο.pdf' }).waitFor();
  await page.screenshot({ path: path.join(OUT, '28-insurance-form.png'), fullPage: true });
  await page.getByRole('button', { name: 'Τέλος' }).click();
  await page.getByRole('region', { name: 'Ασφαλιστική Δοκιμή' }).getByText('20.000 €').waitFor();
  await page.getByText('150 €').waitFor();
  await page.getByText('σε 20 ημέρες').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Δήλωση ζημιάς: 210 000 0000' }).getAttribute('href'), 'tel:2100000000');
  await shot('29-insurance', page);
  // σύγκριση με το κεφάλαιο: τιμές αγοράς, αξία αντικατάστασης, εκτιμήσεις, τι μετράει
  const coverage = page.getByRole('region', { name: 'Αξία και κεφάλαιο' });
  await coverage.getByText('Όσα έχεις καταγράψει χωρούν στο κεφάλαιο.', { exact: false }).waitFor();
  await coverage.getByRole('link', { name: 'Αξίες και τι μετράει' }).click();
  await page.getByRole('heading', { name: 'Αξίες περιεχομένου' }).waitFor();
  await page.getByLabel('Αξία: Πλυντήριο ρούχων').fill('900');
  await page.getByLabel('Αξία: Ψυγειοκαταψύκτης').fill('1.100');
  await page.getByRole('button', { name: 'Ρούχα και παπούτσια' }).click();
  await page.getByLabel('Αξία: Ρούχα και παπούτσια').fill('23.000');
  await page.getByLabel('Αξία: Ρούχα και παπούτσια').blur();
  await page.getByText('Σύνολο: 25.000 €').waitFor();
  await page.getByRole('switch', { name: 'Μετράει: Ψυγειοκαταψύκτης' }).click();
  await page.getByText('Σύνολο: 23.900 €').waitFor();
  await page.getByRole('switch', { name: 'Μετράει: Ψυγειοκαταψύκτης' }).click();
  await page.getByText('Σύνολο: 25.000 €').waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('32-contents', page);
  await page.getByRole('button', { name: 'Πίσω στην ασφάλεια σπιτιού' }).click();
  await coverage.getByText('5.000 € πάνω από το κεφάλαιο').waitFor();
  await coverage.getByText('σε ζημιά 1.000 €, περίπου 800 €', { exact: false }).waitFor();             // 20.000 / 25.000
  await coverage.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, '33-coverage.png'), fullPage: true });

  step('φάκελος για τον ασφαλιστή και δήλωση ζημιάς: PDF με παραστατικά, κατάλογος CSV, προθεσμία');
  await coverage.getByRole('button', { name: 'Φάκελος για τον ασφαλιστή' }).click();
  const dossier = page.getByRole('dialog', { name: 'Φάκελος για τον ασφαλιστή' });
  await dossier.getByRole('switch', { name: 'Μαζί με τα παραστατικά' }).click();
  const [csv] = await Promise.all([page.waitForEvent('download'), dossier.getByRole('button', { name: 'Κατάλογος για Excel (CSV)' }).click()]);
  assert.match(csv.suggestedFilename(), /^Περιεχόμενο κατοικίας .*\.csv$/);
  const csvText = readFileSync(await csv.path(), 'utf8');
  assert.match(csvText, /^\uFEFFΧώρος;Προϊόν;/);
  assert.match(csvText, new RegExp(`;FD9912 00123;${BOUGHT}-03-14;.*;Ναι;900;EUR;Αντικατάσταση\r\n`));
  await dossier.getByRole('button', { name: 'Δημιουργία PDF' }).click();
  const dossierPdf = await openedPdf();
  writeFileSync(path.join(OUT, 'dossier.pdf'), dossierPdf);
  assert.equal((await PDFDocument.load(dossierPdf)).getPageCount(), 2);                              // στοιχεία + ένα παραστατικό
  await ready.getByRole('button', { name: 'Κλείσιμο' }).click();

  await page.getByRole('button', { name: 'Καταγραφή ζημιάς' }).click();
  await page.getByText('Απομένουν 8 ημέρες για να ειδοποιήσεις την ασφαλιστική.').waitFor();
  await page.getByLabel('Πότε το έμαθες').fill(inDays(-2));
  await page.getByText('Απομένουν 6 ημέρες για να ειδοποιήσεις την ασφαλιστική.').waitFor();
  await page.getByLabel('Τι συνέβη;').fill('Έσπασε σωλήνας στο μπάνιο.');
  await page.getByRole('button', { name: 'Προϊόντα' }).click();
  await page.getByRole('dialog', { name: 'Ποια προϊόντα;' }).getByRole('checkbox', { name: 'Πλυντήριο ρούχων' }).check();
  await page.getByRole('button', { name: 'Προσθήκη 1 προϊόντος' }).click();
  await page.getByText('1 παραστατικό, μπαίνει στο PDF').waitFor();
  assert.equal(await page.getByLabel('Αξία: Πλυντήριο ρούχων').inputValue(), '900');
  await page.getByRole('button', { name: 'Κάτι άλλο' }).click();
  await page.getByLabel('Περιγραφή').nth(1).fill('Χαλί σαλονιού');
  await page.getByLabel('Περιγραφή').nth(1).blur();
  await page.getByLabel('Αξία: Χαλί σαλονιού').fill('300');
  await page.getByLabel('Αξία: Χαλί σαλονιού').blur();
  await page.getByText('1.200 €').waitFor();
  await page.locator('section:has-text("Φωτογραφίες και έγγραφα") label:has-text("Αρχείο") input[type=file]').setInputFiles(files.cover);
  await page.getByRole('button', { name: /^Άνοιγμα test-cover/ }).waitFor();
  await page.screenshot({ path: path.join(OUT, '34-damage.png'), fullPage: true });
  await page.getByRole('button', { name: 'Δημιουργία PDF' }).click();
  const damagePdf = await openedPdf();
  writeFileSync(path.join(OUT, 'damage.pdf'), damagePdf);
  assert.equal((await PDFDocument.load(damagePdf)).getPageCount(), 3);                               // στοιχεία, φωτογραφία, παραστατικό
  await ready.getByRole('button', { name: 'Κλείσιμο' }).click();
  await page.goto(`${BASE}#/`);
  await page.getByRole('img', { name: 'Θέλει προσοχή' }).waitFor();                                    // κουκκίδα στην καρτέλα, από όποια οθόνη κι αν είσαι
  await page.getByRole('link', { name: /Σπίτι/ }).click();
  const attention = page.getByRole('region', { name: 'Θέλουν προσοχή' });
  await attention.getByText('Το ασφαλιστήριο λήγει σε 20 ημέρες').waitFor();
  assert.equal(await attention.locator('.text-bad').count(), 0);                                    // κόκκινο μόνο όταν περάσει η προθεσμία
  await shot('74-attention', page);
  await attention.getByText('Απομένουν 6 ημέρες για να ειδοποιήσεις την ασφαλιστική.').click();           // φαίνεται και στη Βιβλιοθήκη
  await page.getByRole('button', { name: 'Την ειδοποίησα σήμερα' }).click();
  await page.getByText(/^Ειδοποιήθηκε η ασφαλιστική /).waitFor();
  assert.equal(await page.getByText(/^Απομένουν/).count(), 0);
  assert.equal(await page.getByRole('img', { name: 'Θέλει προσοχή' }).count(), 0);
  await page.getByRole('button', { name: 'Πίσω στην ασφάλεια σπιτιού' }).click();

  step('εργασίες: επανάληψη, εκπρόθεσμη, «Έγινε» με απόδειξη, επισκευή στο προϊόν, ιστορικό στο PDF');
  await page.goto(`${BASE}#/tasks`);
  await page.getByText('Ό,τι θέλει φροντίδα, στην ώρα του').waitFor();
  await page.getByRole('button', { name: 'Νέα εργασία' }).click();
  const form = page.getByRole('dialog', { name: 'Νέα εργασία' });
  assert.ok(await form.getByRole('button', { name: 'Αποθήκευση' }).isDisabled());
  await form.getByLabel('Τι', { exact: true }).fill('Καθάρισμα φίλτρου');
  await form.getByLabel('Προϊόν ή χώρος').selectOption({ label: 'Πλυντήριο ρούχων' });
  await form.getByRole('button', { name: 'Κάθε 3 μήνες' }).click();
  await form.getByLabel('Επόμενη φορά').fill(inDays(-5));
  await form.getByRole('button', { name: 'Αποθήκευση' }).click();
  await page.getByText('1 εκπρόθεσμη').waitFor();
  await page.getByRole('link', { name: /^Καθάρισμα φίλτρου.*πριν 5 ημέρες/ }).click();
  await page.getByRole('button', { name: 'Έγινε' }).click();
  const doneSheet = page.getByRole('dialog', { name: 'Καθάρισμα φίλτρου' });
  await doneSheet.getByLabel('Κόστος (προαιρετικά)').fill('12,5');
  await doneSheet.locator('label:has-text("Αρχείο") input[type=file]').setInputFiles(files.cover);
  await doneSheet.getByRole('button', { name: 'Αποθήκευση' }).click();
  await page.getByRole('button', { name: /^Άνοιγμα test-cover/ }).waitFor();
  await page.getByText(/12,50\s€/).first().waitFor();
  assert.equal(await page.getByText(/πριν \d+ ημέρ/).count(), 0);                                   // η επόμενη φορά μετακινήθηκε

  // χωρίς απόδειξη και χωρίς κόστος: αρκεί ο τίτλος
  await page.getByRole('link', { name: 'Πλυντήριο ρούχων' }).last().click();
  const itemTasks = page.getByRole('region', { name: 'Εργασίες' });
  await itemTasks.getByRole('button', { name: 'Επισκευή' }).click();
  await form.getByLabel('Τι', { exact: true }).fill('Αλλαγή αντλίας');
  await form.getByRole('switch', { name: 'Έχει ήδη γίνει' }).click();
  await form.getByLabel('Πότε έγινε').fill(inDays(-8));
  await form.getByLabel('Κόστος (προαιρετικά)').fill('85');
  await form.getByLabel('Τεχνικός').fill('Νίκος');
  await form.getByRole('button', { name: 'Αποθήκευση' }).click();
  await itemTasks.getByText('Αλλαγή αντλίας').waitFor();
  await itemTasks.getByText('Έξοδα συνολικά').waitFor();
  await itemTasks.scrollIntoViewIfNeeded();
  await itemTasks.screenshot({ path: path.join(OUT, '36-item-tasks.png') });
  await page.getByRole('button', { name: 'Κάτι χάλασε;' }).click();
  const historySwitch = claim.getByRole('switch', { name: 'Με το ιστορικό εργασιών' });
  assert.equal(await historySwitch.getAttribute('aria-checked'), 'false');                           // δεν φεύγει χωρίς να ζητηθεί
  await claim.getByRole('button', { name: 'Δημιουργία PDF' }).click();
  const plainPdf = await openedPdf();
  await ready.getByRole('button', { name: 'Αλλαγές' }).click();
  await historySwitch.click();
  await claim.getByRole('button', { name: 'Δημιουργία PDF' }).click();
  const historyPdf = await openedPdf();
  writeFileSync(path.join(OUT, 'claim-plain.pdf'), plainPdf);
  writeFileSync(path.join(OUT, 'claim-history.pdf'), historyPdf);
  await ready.getByRole('button', { name: 'Κλείσιμο' }).click();
  // ιστορικό συσκευής: κόστη και τεχνικοί μόνο αν ζητηθούν
  await itemTasks.getByRole('button', { name: 'Εξαγωγή ιστορικού' }).click();
  const exporter = page.getByRole('dialog', { name: 'Εξαγωγή ιστορικού' });
  for (const n of ['Με τα κόστη', 'Με τους τεχνικούς']) assert.equal(await exporter.getByRole('switch', { name: n }).getAttribute('aria-checked'), 'false');
  await exporter.getByRole('button', { name: 'Δημιουργία PDF' }).click();
  writeFileSync(path.join(OUT, 'device-plain.pdf'), await openedPdf());
  await ready.getByRole('button', { name: 'Αλλαγές' }).click();
  for (const n of ['Με τα κόστη', 'Με τους τεχνικούς', 'Μαζί με τα παραστατικά']) await exporter.getByRole('switch', { name: n }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '46-history-export.png') });
  const [deviceCsv] = await Promise.all([page.waitForEvent('download'), exporter.getByRole('button', { name: 'Κατάλογος για Excel (CSV)' }).click()]);
  const deviceRows = readFileSync(await deviceCsv.path(), 'utf8');
  assert.match(deviceRows, /;Αλλαγή αντλίας;Επισκευή;85;EUR;Νίκος;/);
  await exporter.getByRole('button', { name: 'Δημιουργία PDF' }).click();
  writeFileSync(path.join(OUT, 'device-full.pdf'), await openedPdf());
  await ready.getByRole('button', { name: 'Κλείσιμο' }).click();

  await page.goto(`${BASE}#/tasks`);
  await page.getByRole('button', { name: 'Νέα εργασία' }).click();
  await form.getByLabel('Τι', { exact: true }).fill('Σέρβις λέβητα');
  await form.getByRole('button', { name: 'Κάθε χρόνο' }).click();
  await form.getByLabel('Επόμενη φορά').fill(inDays(17));
  // δεύτερη εργασία: ο Νίκος προτείνεται από τον κατάλογο, και δεύτερος τεχνικός με τηλέφωνο
  await form.getByRole('button', { name: 'Από τον κατάλογο: Νίκος' }).click();
  await form.getByRole('button', { name: 'Κι άλλος τεχνικός' }).click();
  await form.getByLabel('Τεχνικός').nth(1).fill('Εύα Λέκκα');
  await form.getByLabel('Τηλέφωνο').nth(1).fill('210 555 0000');
  await page.screenshot({ path: path.join(OUT, '37-task-form.png') });
  await form.getByRole('button', { name: 'Αποθήκευση' }).click();
  await page.getByText('Σέρβις λέβητα').waitFor();
  await page.getByRole('region', { name: 'Έγιναν' }).waitFor();
  await page.getByRole('link', { name: 'Τεχνικοί' }).click();
  await page.getByRole('button', { name: /^Νίκος/ }).click();
  const person = page.getByRole('dialog', { name: 'Τεχνικός' });
  assert.equal(await person.getByRole('link').count(), 2);                                           // μία εγγραφή, δύο εργασίες
  await person.getByLabel('Ειδικότητα').fill('Υδραυλικός');
  await person.getByLabel('Σημειώσεις').fill('Έρχεται και Σάββατο');
  await person.getByRole('button', { name: 'Αποθήκευση' }).click();
  await page.getByText('Υδραυλικός · 2 εργασίες').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Κλήση: Εύα Λέκκα' }).getAttribute('href'), 'tel:2105550000');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '47-technicians.png') });
  // σβήσιμο από τον κατάλογο: η εργασία εξακολουθεί να λέει ποιος ήταν
  await page.getByRole('button', { name: /^Εύα Λέκκα/ }).click();
  await person.getByRole('button', { name: 'Διαγραφή τεχνικού' }).click();
  await person.getByRole('button', { name: 'Σίγουρα;' }).click();
  await page.getByRole('button', { name: /^Εύα Λέκκα/ }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Πίσω στις εργασίες' }).click();
  await page.getByRole('link', { name: /^Σέρβις λέβητα/ }).click();
  await page.getByText('Εύα Λέκκα').waitFor();
  await page.getByText('Έρχεται και Σάββατο').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '48-task-technicians.png') });
  await page.goto(`${BASE}#/tasks`);
  await page.screenshot({ path: path.join(OUT, '35-tasks.png') });

  step('χάρτης σπιτιού: από τους χώρους των προϊόντων, σύρσιμο, επικάλυψη, σημείο με φωτογραφία, δεύτερος όροφος');
  await page.goto(`${BASE}#/home`);
  await page.getByRole('link', { name: /^Χάρτης/ }).click();
  await page.getByRole('button', { name: 'Φτιάξε τον χάρτη' }).click();
  const plan = page.getByRole('group', { name: 'Κάτοψη' });
  const tile = (name) => plan.getByRole('button', { name: new RegExp(`^${name}`) });
  await tile('Μπάνιο').waitFor();                                                                    // ο χώρος του πλυντηρίου μπήκε μόνος του
  for (const r of ['Κουζίνα', 'Σαλόνι']) {
    await page.getByLabel('Νέος χώρος').fill(r);
    await page.getByRole('button', { name: 'Προσθήκη', exact: true }).click();
    await tile(r).waitFor();
  }
  await page.getByLabel('Νέος χώρος').fill('μπανιο');                                                 // ίδιος χώρος, άλλη γραφή
  await page.getByRole('button', { name: 'Προσθήκη', exact: true }).click();
  await page.getByText('Ο χώρος υπάρχει ήδη στον όροφο.').waitFor();
  await page.getByLabel('Νέος χώρος').fill('');
  const dragTile = async (name, cx, cy, corner) => {
    await plan.scrollIntoViewIfNeeded();
    const cell = (await plan.boundingBox()).width / 6, b = await tile(name).boundingBox();
    const [x, y] = corner ? [b.x + b.width - 6, b.y + b.height - 6] : [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + (cx * cell) / 2, y + (cy * cell) / 2); await page.mouse.move(x + cx * cell, y + cy * cell);
    await page.mouse.up();
    await page.waitForTimeout(150);
    const p = await plan.boundingBox(), a = await tile(name).boundingBox(), n = (v) => Math.round(v / cell);
    return [n(a.x - p.x), n(a.y - p.y), n(a.width + 8), n(a.height + 8)].join();
  };
  assert.equal(await dragTile('Κουζίνα', -3, 0), '3,0,3,2');                                         // πάνω στο Μπάνιο: γυρίζει πίσω
  assert.equal(await dragTile('Κουζίνα', 0, 2), '3,2,3,2');
  await tile('Σαλόνι').click();
  assert.equal(await dragTile('Σαλόνι', 0, 1, true), '0,2,3,3');                                     // μέγεθος από τη γωνία
  await tile('Μπάνιο').click();
  await page.getByRole('button', { name: 'Φαρδύτερος' }).click();                                    // το ίδιο με κουμπί
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, '39-map-edit.png'), fullPage: true });
  await page.getByRole('button', { name: 'Τέλος' }).click();
  await tile('Μπάνιο').click();
  const bath = page.getByRole('dialog', { name: 'Μπάνιο' });
  await bath.getByRole('link', { name: /Πλυντήριο ρούχων/ }).first().waitFor();
  await bath.getByRole('link', { name: /Καθάρισμα φίλτρου/ }).waitFor();                             // η εργασία του προϊόντος φαίνεται στον χώρο του
  await page.waitForTimeout(350);
  await shot('68-room-sheet', page);
  await bath.getByRole('button', { name: 'Προϊόν εδώ' }).click();
  await page.getByRole('dialog', { name: 'Τι υπάρχει εδώ: Μπάνιο' }).getByRole('checkbox').first().waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Κλείσιμο' }).click();
  await bath.getByRole('button', { name: 'Σημείο εδώ' }).click();
  const pointForm = page.getByRole('dialog', { name: 'Νέο σημείο' });
  await pointForm.getByRole('button', { name: 'Διακόπτης νερού' }).click();
  assert.equal(await pointForm.getByLabel('Χώρος').inputValue(), 'Μπάνιο');
  await pointForm.getByLabel('Πού ακριβώς').fill('Κάτω από τον νιπτήρα');
  await pointForm.locator('label:has-text("Φωτογραφίες") input[type=file]').setInputFiles(files.cover);
  await pointForm.getByRole('button', { name: 'Αποθήκευση' }).click();
  await bath.getByRole('button', { name: /Διακόπτης νερού/ }).waitFor();                              // πίσω στον χώρο
  await bath.getByRole('button', { name: 'Κλείσιμο' }).click();
  await page.getByRole('region', { name: 'Σημεία' }).getByRole('button', { name: /Διακόπτης νερού.*Κάτω από τον νιπτήρα/ }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '38-map.png'), fullPage: true });
  await page.getByRole('button', { name: 'Όροφος' }).click();
  await page.getByLabel('Όροφος').fill('1ος όροφος');
  await page.getByRole('button', { name: 'Τέλος' }).click();
  await page.getByRole('button', { name: 'Ισόγειο', exact: true }).click();
  await tile('Κουζίνα').waitFor();
  await page.getByRole('button', { name: 'Πίσω στο σπίτι' }).click();
  await page.getByText('3 χώροι · 1 σημείο').waitFor();
  await page.goto(`${BASE}#/insurance`);
  await page.getByRole('button', { name: 'Πίσω στο σπίτι' }).click();
  await page.getByRole('link', { name: /^Ασφάλεια σπιτιού Το ασφαλιστήριο λήγει / }).waitFor();
  await page.waitForTimeout(300);
  await shot('40-home', page);
  await page.getByRole('region', { name: 'Ανακύκλωση' }).getByRole('button', { name: /χωρίς ψηφιακό/ }).click(); // πλήθος → τα προϊόντα στη Βιβλιοθήκη
  await page.getByText('1 αποτέλεσμα', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Καθαρισμός', exact: true }).click();

  step('πλοήγηση: ταξινόμηση που μένει, σύρσιμο από την άκρη → πίσω');
  const sort = page.getByRole('combobox', { name: 'Ταξινόμηση' });
  const order = () => cards.evaluateAll((all) => all.map((a) => (a.textContent.includes('Ψυγειο') ? 'Ψ' : 'Π')).join(''));
  await sort.selectOption({ label: 'Όνομα' });
  assert.equal(await order(), 'ΠΨ');
  await sort.selectOption({ label: 'Λήξη εγγύησης' });
  assert.equal(await order(), 'ΠΨ');                                                                 // το ψυγείο έχει ήδη λήξει
  await sort.selectOption({ label: 'Ημερομηνία αγοράς' });
  const bought = await order();
  await page.reload();
  await cards.first().waitFor();
  assert.deepEqual([await sort.evaluate((e) => e.selectedOptions[0].textContent), await order()], ['Ημερομηνία αγοράς', bought]);
  await page.waitForTimeout(300);
  await shot('44-library', page);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (x0, x1, y0 = 400, y1 = 404) => {
    const at = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await at('touchStart', x0, y0);
    for (let i = 1; i <= 6; i++) await at('touchMove', x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6);
    await at('touchEnd');
    await page.waitForTimeout(250);
  };
  const back = page.getByRole('button', { name: 'Πίσω στη βιβλιοθήκη' });
  await cards.first().click();
  await back.waitFor();
  await swipe(120, 320);                                                                             // από τη μέση: τίποτα
  await swipe(8, 60);                                                                                // μικρή κίνηση: τίποτα
  await swipe(8, 60, 300, 600);                                                                      // κάθετη κύλιση από την άκρη: τίποτα
  assert.equal(await back.count(), 1);
  await swipe(8, 220);
  await cards.first().waitFor();
  assert.equal(await back.count(), 0);
  await swipe(8, 220);                                                                               // στη Βιβλιοθήκη δεν υπάρχει «πίσω»
  assert.equal(await cards.count(), 2);

  step('εργασίες: αναζήτηση, φίλτρα, ταξινόμηση');
  await page.goto(`${BASE}#/tasks`);
  const openList = page.getByRole('region', { name: 'Εκκρεμούν' }).getByRole('link'), doneList = page.getByRole('region', { name: 'Έγιναν' }).getByRole('link');
  const find = page.getByRole('searchbox', { name: 'Αναζήτηση' });
  const counts = async () => [await openList.count(), await doneList.count()].join();
  await openList.first().waitFor();
  const everything = await counts();
  await find.fill('λεβητ');
  await page.getByText('1 αποτέλεσμα', { exact: true }).waitFor();
  assert.equal(await counts(), '1,0');
  await openList.first().click();                                                                    // η αναζήτηση μένει όταν γυρνάς
  await page.getByRole('button', { name: 'Πίσω στις εργασίες' }).click();
  assert.equal(await find.inputValue(), 'λεβητ');
  await page.getByRole('button', { name: 'Καθαρισμός', exact: true }).click();
  await page.getByRole('button', { name: 'Επισκευές' }).click();
  assert.equal(await openList.count(), 0);
  assert.ok(await doneList.count() > 0);
  await page.getByRole('combobox', { name: 'Προϊόν ή χώρος' }).selectOption({ label: 'Πλυντήριο ρούχων' });
  await page.waitForTimeout(200);
  await shot('45-tasks-filtered', page);
  await page.getByRole('button', { name: 'Καθαρισμός', exact: true }).click();
  assert.equal(await counts(), everything);
  await page.goto(`${BASE}#/`);
  await page.getByRole('button', { name: 'Ειδοποιήσεις: 1' }).click();
  await page.getByRole('button', { name: /Το ασφαλιστήριο λήγει σε 20 ημέρες/ }).click();
  await page.getByRole('heading', { name: 'Ασφαλιστική Δοκιμή' }).waitFor();                         // πάτημα → το ασφαλιστήριο
  await page.goto(`${BASE}#/`);

  step('κρυπτογράφηση: στον δίσκο δεν φαίνεται περιεχόμενο');
  const disk = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('manuals-v1'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const all = (store) => new Promise((res) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result); });
    const td = new TextDecoder();
    const view = (rec) => ({ keys: Object.keys(rec).sort().join(','), text: rec.ct instanceof ArrayBuffer ? td.decode(rec.ct) : JSON.stringify(rec) });
    return { items: (await all('items')).map(view), blobs: (await all('blobs')).map(view) };
  });
  assert.ok(disk.items.length >= 2 && disk.blobs.length >= 3, 'υπάρχουν εγγραφές');
  for (const r of disk.items) assert.equal(r.keys, 'ct,id,iv');
  for (const r of disk.blobs) assert.equal(r.keys, 'ct,iv');
  for (const r of [...disk.items, ...disk.blobs]) for (const secret of ['WAU28', 'Bosch', 'Παπαδόπουλος', 'φίλτρου', '%PDF', 'application/pdf', 'ΠΕΡ-778899']) assert.ok(!r.text.includes(secret), `στον δίσκο φαίνεται «${secret}»`);

  step('ρυθμίσεις, σκοτεινή εμφάνιση, αντίγραφο ασφαλείας');
  await page.getByRole('link', { name: 'Ρυθμίσεις' }).click();
  await shot('11-settings', page);
  await page.getByRole('radiogroup', { name: 'Εμφάνιση' }).getByRole('radio', { name: 'Σκοτεινή' }).click();
  await page.getByRole('link', { name: 'Βιβλιοθήκη' }).click();
  await cards.first().waitFor();
  await shot('12-library-dark', page);
  await cards.first().click();
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForTimeout(400);
  await shot('13-item-dark', page);
  await page.getByRole('button', { name: 'Πίσω στη βιβλιοθήκη' }).click();
  await page.getByRole('link', { name: 'Ρυθμίσεις' }).click();
  await page.getByRole('radiogroup', { name: 'Εμφάνιση' }).getByRole('radio', { name: 'Φωτεινή' }).click();
  await page.getByRole('button', { name: 'Εξαγωγή' }).click();
  const pw1 = page.getByLabel('Κωδικός', { exact: true }), pw2 = page.getByLabel('Ξανά ο κωδικός');
  await pw1.fill('abc123');
  await page.getByText('Τουλάχιστον 12 χαρακτήρες.').waitFor();             // αδύναμος κωδικός: όχι εξαγωγή
  await pw1.fill('Πορτοκαλί-ποδήλατο 42');
  await pw2.fill('Πορτοκαλί-ποδήλατο 4');
  await page.getByText('Οι δύο κωδικοί δεν είναι ίδιοι.').waitFor();
  assert.ok(await page.locator('button[form="backup-pw"]').isDisabled());
  await pw2.fill('Πορτοκαλί-ποδήλατο 42');
  await page.waitForTimeout(400); // τέλος της κίνησης του φύλλου
  await shot('11b-backup-password', page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button[form="backup-pw"]').click()]);
  assert.match(download.suggestedFilename(), /\.mbackup$/);
  const backup = path.join(OUT, 'backup.mbackup');
  await download.saveAs(backup);
  const raw = readFileSync(backup);
  assert.equal(raw.subarray(0, 7).toString(), 'MNLSBAK');
  for (const plain of ['manifest.json', 'Bosch', 'WAU28PH9BY', 'Παπαδόπουλος']) assert.equal(raw.includes(Buffer.from(plain)), false, `φαίνεται «${plain}» στο αντίγραφο`);

  // ---------- «άλλη συσκευή»: iPad, άδεια, εισαγωγή του αντιγράφου ----------
  step('iPad: εισαγωγή αντιγράφου σε άδεια συσκευή, δύο στήλες');
  const ipad = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, locale: 'el-GR' });
  const tab = await ipad.newPage();
  watch(tab);
  await tab.goto(`${BASE}#/settings`);
  await tab.locator('label:has-text("Εισαγωγή") input[type=file]').setInputFiles(backup);
  await tab.getByLabel('Κωδικός', { exact: true }).fill('λάθος κωδικός');
  await tab.locator('button[form="backup-pw"]').click();
  await tab.getByText('Λάθος κωδικός — ή το αρχείο έχει αλλοιωθεί.').waitFor({ timeout: 30_000 });
  await tab.getByLabel('Κωδικός', { exact: true }).fill('Πορτοκαλί-ποδήλατο 42');
  await tab.locator('button[form="backup-pw"]').click();
  const tcards = tab.locator('aside ul > li a[href^="#/item/"]');
  await tcards.first().waitFor();
  assert.equal(await tcards.count(), 2);
  await tab.getByRole('link', { name: /Πλυντήριο|Bosch/ }).first().click();
  await tab.getByText('WAU28PH9BY.pdf').waitFor();          // το PDF ήρθε μαζί
  await tab.getByText('Το έντυπο ανακυκλώθηκε').first().waitFor();
  assert.equal(await tab.locator('#d-notes').inputValue(), 'Καθάρισμα φίλτρου αντλίας κάθε 3 μήνες');
  await tab.waitForTimeout(500);
  await shot('14-ipad', tab);
  await tab.getByRole('link', { name: 'Σπίτι' }).click();
  await tab.getByRole('link', { name: /Ασφάλεια σπιτιού/ }).click();                                // το ασφαλιστήριο ήρθε με το αντίγραφο, μαζί με το αρχείο του
  await tab.getByText('ΠΕΡ-778899').waitFor();
  const [policyPdf] = await Promise.all([ipad.waitForEvent('page'), tab.getByRole('button', { name: 'Άνοιγμα συμβόλαιο.pdf' }).click()]);
  await policyPdf.close();
  await shot('31-ipad-insurance', tab);
  // δεύτερη εισαγωγή του ίδιου αντιγράφου: καμία διπλή εγγραφή
  await tab.goto(`${BASE}#/settings`);
  await tab.locator('label:has-text("Εισαγωγή") input[type=file]').setInputFiles(backup);
  await tab.getByLabel('Κωδικός', { exact: true }).fill('Πορτοκαλί-ποδήλατο 42');
  await tab.locator('button[form="backup-pw"]').click();
  await tab.getByText('0 νέα προϊόντα').waitFor({ timeout: 30_000 });
  assert.equal(await tcards.count(), 2);
  await shot('15-ipad-settings', tab);

  step('εισαγωγή CSV: προεπισκόπηση, στήλες, ημερομηνίες, διπλά, αναίρεση');
  const csvFile = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  const chooseCsv = (f) => tab.locator('label:has-text("Διάλεξε αρχείο CSV") input[type=file]').setInputFiles(f);
  await tab.goto(`${BASE}#/settings`);
  await tab.getByRole('link', { name: 'Εισαγωγή από άλλη εφαρμογή' }).click();
  await chooseCsv({ name: 'list.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from([0x50, 0x4b, 3, 4, 0, 0]) });
  await tab.getByText('Αυτό είναι αρχείο Excel ή Numbers.').waitFor();
  await chooseCsv(csvFile('under-my-roof.csv', 'Name,Serial Number,Make,Model,Price,Purchase Date,Location,Category,Color,Photo\n'
    + 'Τοστιέρα,,Philips,HD2581,"€39,90",03/04/2025,Κουζίνα,Appliances,Μαύρη,https://x.test/1.jpg\nΤρυπάνι,TR-1,Makita,DF333,$120.50,05/06/2024,Αποθήκη,,,\n'
    + 'Washer,FD9912 00123,Bosch,X,,,,,,\n,,,,,,,,,https://x.test/2.jpg\n'));
  const incoming = tab.getByRole('region', { name: 'Τι θα μπει' });
  await incoming.getByText('2 προϊόντα θα προστεθούν').waitFor();
  await incoming.getByText('1 υπάρχει ήδη στη βιβλιοθήκη σου.').waitFor();                           // ίδιος σειριακός με το πλυντήριο
  await incoming.getByText('1 γραμμή χωρίς προϊόν αγνοείται.').waitFor();
  assert.equal(await tcards.count(), 2);                                                             // τίποτα δεν έχει μπει ακόμη
  await incoming.getByText(/3 Απρ 2025/).waitFor();
  await tab.getByRole('radio', { name: 'Τον μήνα' }).click();
  await incoming.getByText(/4 Μαρ 2025/).waitFor();
  await tab.getByRole('radio', { name: 'Την ημέρα' }).click();
  assert.equal(await tab.getByRole('combobox', { name: 'Στήλη: Photo' }).inputValue(), 'skip');
  await tab.getByRole('combobox', { name: 'Στήλη: Color' }).selectOption('tags');
  await tab.setViewportSize({ width: 390, height: 844 });
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: path.join(OUT, '50-import-review.png'), fullPage: true });
  await tab.setViewportSize({ width: 1180, height: 820 });
  await tab.getByRole('button', { name: 'Εισαγωγή 2 προϊόντων' }).click();
  await tab.getByText('2 προϊόντα προστέθηκαν').waitFor();
  await expectCount(tcards, 4, 'μετά την εισαγωγή');
  await tab.getByRole('button', { name: 'Αναίρεση εισαγωγής' }).click();
  await expectCount(tcards, 2, 'μετά την αναίρεση');
  await tab.goto(`${BASE}#/deleted`);
  await tab.getByText('Δεν υπάρχει τίποτα εδώ.').waitFor();
  // χωρίς τίτλους: ο χρήστης λέει ποια στήλη είναι το όνομα
  await tab.goto(`${BASE}#/import`);
  await chooseCsv(csvFile('list.csv', 'Σκάλα;Αποθήκη\nΚουβάς;Μπαλκόνι\n'));
  await tab.getByText('Διάλεξε ποια στήλη έχει το όνομα του προϊόντος.').waitFor();
  await tab.getByRole('combobox', { name: 'Στήλη: Στήλη 1' }).selectOption('name');
  await tab.getByRole('button', { name: 'Εισαγωγή 2 προϊόντων' }).click();
  await tab.getByText('2 προϊόντα προστέθηκαν').waitFor();
  await tab.getByRole('button', { name: 'Αναίρεση εισαγωγής' }).click();
  await expectCount(tcards, 2, 'μετά τη δεύτερη αναίρεση');
  await tab.setViewportSize({ width: 390, height: 844 });
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: path.join(OUT, '51-import-start.png') });
  await tab.setViewportSize({ width: 1180, height: 820 });

  step('διαγραφή: αναίρεση, πρόσφατα διαγραμμένα, οριστική διαγραφή, επιστροφή από αντίγραφο, λήξη σε 30 ημέρες');
  const blobs = () => tab.evaluate(() => new Promise((res, rej) => {
    const r = indexedDB.open('manuals-v1');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => { const c = r.result.transaction('blobs').objectStore('blobs').count(); c.onsuccess = () => { res(c.result); r.result.close(); }; };
  }));
  const washer = tab.locator('aside').getByRole('link', { name: /Πλυντήριο|Bosch/ }).first();
  const removeWasher = async () => {
    await washer.click();
    await itemMenu(tab);
    await tab.getByRole('button', { name: 'Διαγραφή προϊόντος' }).click();
    await tab.getByRole('button', { name: 'Σίγουρα;' }).click();
    await tab.getByText('Το προϊόν διαγράφηκε').last().waitFor();
    await washer.waitFor({ state: 'detached' });
  };
  const manualIsBack = async () => { await washer.click(); await tab.getByText('WAU28PH9BY.pdf').waitFor(); };
  /** ίδια σελίδα σε πλάτος κινητού, και πίσω */
  const phoneShot = async (name, onlyLastToast = false) => {
    // το τεστ πατά πιο γρήγορα από άνθρωπο: μηνύματα προηγούμενων βημάτων δεν ανήκουν στην εικόνα
    const old = (hide) => tab.evaluate(([h, last]) => document.querySelectorAll('.animate-pop').forEach((e, i, all) => { if (e.closest('[aria-live=polite]')) e.style.display = h && !(last && i === all.length - 1) ? 'none' : ''; }), [hide, onlyLastToast]);
    await tab.setViewportSize({ width: 390, height: 844 });
    await tab.waitForTimeout(250);
    await old(true);
    await shot(name, tab);
    await old(false);
    await tab.setViewportSize({ width: 1180, height: 820 });
  };
  const allBlobs = await blobs();
  await removeWasher();
  assert.equal(await blobs(), allBlobs);                                     // τα αρχεία περιμένουν
  await phoneShot('41-undo', true);
  await tab.getByRole('button', { name: 'Αναίρεση' }).last().click();
  await manualIsBack();
  await removeWasher();
  await tab.reload();                                                       // μένει και μετά από επανεκκίνηση
  await tab.goto(`${BASE}#/deleted`);
  await tab.getByText(/απομένουν 30 ημέρες/).waitFor();
  await tab.waitForTimeout(300);
  await phoneShot('42-deleted');
  await tab.getByRole('button', { name: 'Επαναφορά' }).click();
  await tab.getByText('Δεν υπάρχει τίποτα εδώ.').waitFor();
  await manualIsBack();
  assert.equal(await blobs(), allBlobs);
  // οριστική διαγραφή: φεύγουν και τα αρχεία· το αντίγραφο ρωτά πριν τα φέρει πίσω
  await removeWasher();
  await tab.goto(`${BASE}#/deleted`);
  await tab.getByRole('button', { name: /^Οριστική διαγραφή:/ }).click();
  await tab.getByRole('button', { name: 'Σίγουρα;' }).click();
  await tab.getByText('Δεν υπάρχει τίποτα εδώ.').waitFor();
  const without = await blobs();
  assert.ok(without < allBlobs);
  const importAgain = async () => {
    await tab.goto(`${BASE}#/settings`);
    await tab.locator('label:has-text("Εισαγωγή") input[type=file]').setInputFiles(backup);
    await tab.getByLabel('Κωδικός', { exact: true }).fill('Πορτοκαλί-ποδήλατο 42');
    await tab.locator('button[form="backup-pw"]').click();
    await tab.getByRole('dialog', { name: 'Επαναφορά διαγραμμένων;' }).waitFor({ timeout: 30_000 });
  };
  await importAgain();
  await tab.getByRole('button', { name: 'Καμία επαναφορά' }).click();
  await tab.getByText('0 νέα προϊόντα').last().waitFor();
  assert.deepEqual([await tcards.count(), await blobs()], [1, without]);
  await importAgain();
  await tab.waitForTimeout(400);
  await phoneShot('43-restore-from-backup');
  await tab.getByRole('checkbox').first().click();
  await tab.getByRole('button', { name: 'Επαναφορά (1)' }).click();
  await manualIsBack();
  // άλλο είδος, και λήξη: 31 ημέρες μετά δεν μένει ούτε καταχώριση ούτε αρχείο
  await tab.goto(`${BASE}#/insurance`);
  await tab.getByRole('button', { name: 'Επεξεργασία' }).first().click();
  await tab.getByRole('button', { name: 'Διαγραφή ασφαλιστηρίου' }).click();
  await tab.getByRole('button', { name: 'Σίγουρα;' }).click();
  await tab.getByRole('button', { name: 'Αναίρεση' }).last().click();
  await tab.getByText('ΠΕΡ-778899').waitFor();
  await removeWasher();
  const before = await blobs();
  await tab.addInitScript(() => { const now = Date.now; Date.now = () => now() + 31 * 86_400_000; });
  await tab.reload();
  await tab.goto(`${BASE}#/deleted`);
  await tab.getByText('Δεν υπάρχει τίποτα εδώ.').waitFor();
  assert.ok(await blobs() < before);

}

/** παλιά δεδομένα και εφαρμογή iOS (προσομοίωση των native plugins), εισαγωγή PDF στο web, αγγλικά */
async function iosFlow(files) {
  const step = stepOf('ios');
  // ---------- παλιά απλά δεδομένα (από πριν την κρυπτογράφηση) ----------
  step('μετάβαση: παλιές απλές εγγραφές διαβάζονται και ξαναγράφονται κρυπτογραφημένες');
  const legacy = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'el-GR' });
  const lp = await legacy.newPage();
  watch(lp);
  // ο browser ζητά /favicon.ico για σελίδα που δεν είναι HTML: απάντηση χωρίς περιεχόμενο, όχι 404
  await legacy.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }));
  await lp.goto(BASE + 'manifest.webmanifest'); // ίδιο origin, χωρίς να ξεκινήσει η εφαρμογή
  await lp.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('manuals-v1', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('blobs'); r.result.createObjectStore('meta'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    const now = Date.now();
    const item = { id: 'legacyItem000000000001', createdAt: now, updatedAt: now, name: 'Παλιό τοστιέρα', brand: 'Izzy', model: 'T100', serial: '', category: 'kitchen', room: '', tags: [], notes: 'παλιά σημείωση', purchase: {}, warranty: {},
      attachments: [{ id: 'legacyAtt0000000000001', kind: 'manual', name: 'old.pdf', mime: 'application/pdf', size: 8, blobId: 'legacyBlob00000000001', addedAt: now, origin: 'import' }], links: [], paper: 'kept' };
    const tx = db.transaction(['items', 'blobs'], 'readwrite');
    tx.objectStore('items').put(item);
    tx.objectStore('blobs').put({ mime: 'application/pdf', data: new TextEncoder().encode('%PDF-1.4').buffer }, 'legacyBlob00000000001');
    // είδος εγγραφής που αυτή η έκδοση δεν γνωρίζει (από νεότερη), με δικό του αρχείο
    tx.objectStore('items').put({ id: 'foreignRecord000000001', type: 'from-the-future', updatedAt: now, secret: 'μυστικό', attachments: [{ blobId: 'foreignBlob0000000001', mime: 'application/pdf' }] });
    tx.objectStore('blobs').put({ mime: 'application/pdf', data: new TextEncoder().encode('%PDF-1.4').buffer }, 'foreignBlob0000000001');
    await new Promise((res) => { tx.oncomplete = res; });
    db.close();
  });
  await lp.goto(BASE);
  await lp.getByText('Παλιό τοστιέρα').waitFor();
  await lp.getByText('Παλιό τοστιέρα').click();
  await lp.getByText('old.pdf').waitFor();
  const after = await lp.evaluate(async () => {
    const db = await new Promise((res) => { const r = indexedDB.open('manuals-v1'); r.onsuccess = () => res(r.result); });
    const get = (store, key) => new Promise((res) => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result); });
    const it = await get('items', 'legacyItem000000000001');
    return { itemKeys: Object.keys(it).sort().join(',') };
  });
  assert.equal(after.itemKeys, 'ct,id,iv');

  step('άγνωστο είδος εγγραφής: διατηρείται, ταξιδεύει στο αντίγραφο, το αρχείο του δεν σβήνεται ως ορφανό');
  const newer = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'el-GR' });
  const np = await newer.newPage();
  watch(np);
  const password = 'Πορτοκαλί-ποδήλατο 42';
  await lp.goto(`${BASE}#/settings`);
  await lp.getByRole('button', { name: 'Εξαγωγή' }).click();
  await lp.getByLabel('Κωδικός', { exact: true }).fill(password);
  await lp.getByLabel('Ξανά ο κωδικός').fill(password);
  const [saved] = await Promise.all([lp.waitForEvent('download'), lp.locator('button[form="backup-pw"]').click()]);
  const foreignBackup = path.join(OUT, 'foreign.mbackup');
  await saved.saveAs(foreignBackup);
  const importInto = async (toastText) => {
    await np.locator('label:has-text("Εισαγωγή") input[type=file]').setInputFiles(foreignBackup);
    await np.getByLabel('Κωδικός', { exact: true }).fill(password);
    await np.locator('button[form="backup-pw"]').click();
    await np.getByText(toastText).waitFor({ timeout: 30_000 });
    await np.getByText(toastText).waitFor({ state: 'detached', timeout: 30_000 });
  };
  const disk = (put) => np.evaluate(async (put) => {
    const db = await new Promise((res) => { const r = indexedDB.open('manuals-v1'); r.onsuccess = () => res(r.result); });
    const tx = db.transaction(['items', 'blobs'], 'readwrite');
    if (put?.item) tx.objectStore('items').put(put.item);
    if (put?.blob) tx.objectStore('blobs').put({ iv: new Uint8Array(12), ct: new ArrayBuffer(16) }, put.blob);
    const all = (store) => new Promise((res) => { const r = tx.objectStore(store).getAllKeys(); r.onsuccess = () => res(r.result); });
    const out = { items: await all('items'), blobs: await all('blobs') };
    db.close();
    return out;
  }, put);
  await np.goto(`${BASE}#/settings`);
  await importInto('1 νέο προϊόν');                                              // μετρά μόνο το προϊόν
  assert.deepEqual((await disk()).items, ['foreignRecord000000001', 'legacyItem000000000001']);
  assert.deepEqual((await disk({ blob: 'orphanBlob00000000001' })).blobs, ['foreignBlob0000000001', 'legacyBlob00000000001', 'orphanBlob00000000001']);
  await importInto('0 νέα προϊόντα');                                            // καθαρισμός: φεύγει μόνο το ορφανό
  assert.deepEqual((await disk()).blobs, ['foreignBlob0000000001', 'legacyBlob00000000001']);
  // εγγραφή που δεν διαβάζεται: άγνωστο ποια αρχεία είναι δικά της → κανένας καθαρισμός
  await disk({ item: { id: 'unreadable00000000001', iv: new Uint8Array(12), ct: new ArrayBuffer(32) }, blob: 'maybeItsBlob000000001' });
  await np.reload();
  await importInto('0 νέα προϊόντα');
  assert.ok((await disk()).blobs.includes('maybeItsBlob000000001'));
  await newer.close();

  // ---------- κλειδί web → Keychain (εφαρμογή iOS όπου τα plugins Swift εμφανίζονται αργότερα) ----------
  step('μετάβαση κλειδιού: δεδομένα με κλειδί web, μετά εμφανίζεται Keychain (προσομοίωση iOS)');
  // προσομοίωση της γέφυρας iOS του Capacitor: πλατφόρμα «ios», plugin SecureKey με «Keychain» στο localStorage
  // κάτι σβησμένο πριν από τη μετάβαση κλειδιού (πιο κάτω): πρέπει να ανοίγει και με το νέο κλειδί
  await lp.goto(`${BASE}#/tasks`);
  await lp.getByRole('button', { name: 'Νέα εργασία' }).click();
  await lp.getByLabel('Τι', { exact: true }).fill('Σβησμένη εργασία');
  await lp.getByRole('button', { name: 'Αποθήκευση' }).click();
  await lp.getByRole('link', { name: /^Σβησμένη εργασία/ }).click();
  await lp.getByRole('button', { name: 'Διαγραφή εργασίας' }).click();
  await lp.getByRole('button', { name: 'Σίγουρα;' }).click();
  await lp.getByText('Η εργασία διαγράφηκε').waitFor();
  await legacy.addInitScript(() => {
    window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
    window.Capacitor = {
      PluginHeaders: [
        { name: 'SecureKey', methods: [{ name: 'storageKey', rtype: 'promise' }, { name: 'deleteStorageKey', rtype: 'promise' }] },
        { name: 'PdfReader', methods: [{ name: 'read', rtype: 'promise' }] },
        { name: 'Region', methods: [{ name: 'info', rtype: 'promise' }] },
        { name: 'DocumentScanner', methods: [{ name: 'isSupported', rtype: 'promise' }, { name: 'scan', rtype: 'promise' }] },
        { name: 'PhotoCorners', methods: [{ name: 'find', rtype: 'promise' }] },
        { name: 'ProductReader', methods: [{ name: 'status', rtype: 'promise' }, { name: 'read', rtype: 'promise' }] },
        { name: 'CapacitorHttp', methods: ['request', 'get'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'Filesystem', methods: ['writeFile', 'rmdir'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'FilePreview', methods: [{ name: 'preview', rtype: 'promise' }] },
        { name: 'ManualBrowser', methods: [{ name: 'open', rtype: 'promise' }] },
        { name: 'WebFetch', methods: ['get', 'cancel', 'discard'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'SharedInbox', methods: ['list', 'remove', 'clear'].map((name) => ({ name, rtype: 'promise' })) },
        { name: 'PdfDownload', methods: [...['download', 'cancel', 'discard'].map((name) => ({ name, rtype: 'promise' })), { name: 'addListener' }, { name: 'removeListener' }] },
        // Face ID: μόνο στο σενάριο του κλειδώματος (αλλιώς η εφαρμογή θα ξεκινούσε κλειδωμένη σε όλα τα σενάρια iOS)
        ...(localStorage.getItem('mock-bio') ? [{ name: 'Biometric', methods: ['info', 'authenticate'].map((name) => ({ name, rtype: 'promise' })) }] : []),
        { name: 'LocalNotifications', methods: [{ name: 'addListener' }, { name: 'removeListener' }, ...['checkPermissions', 'requestPermissions', 'getPending', 'schedule', 'cancel'].map((name) => ({ name, rtype: 'promise' }))] },
      ],
      // οι listeners (π.χ. πρόοδος κατεβάσματος) κρατιούνται, για να τους καλεί η προσομοίωση
      nativeCallback: (plugin, method, o, cb) => { if (method === 'addListener') (window.__listeners ??= {})[`${plugin}.${o.eventName}`] = cb; return 'mock-callback'; },
      nativePromise: async (plugin, method, o) => {
        if (plugin === 'PdfReader' && method === 'read' && window.__mockLogoOnly) {
          // η μάρκα μόνο ως λογότυπο: το κείμενο δεν τη γράφει· το εξώφυλλο (εικόνα) τη δείχνει → OCR
          return { pages: 12, locked: false, cover: window.__mockCover ?? null, page2: null, pageTexts: ['Owner manual\nModel: WAU28PH9BY', 'Washing machine safety instructions'] };
        }
        if (plugin === 'PdfReader' && method === 'read' && window.__mockReceipt) return { pages: 1, locked: false, cover: null, page2: null, pageTexts: [window.__mockReceipt] };
        if (plugin === 'PdfReader' && method === 'read') {
          // «PDFKit»: κείμενο των πρώτων σελίδων και πρώτη σελίδα ως εικόνα (εδώ: το εξώφυλλο της δοκιμής)
          // 1η σελίδα: εξώφυλλο· 2η: περιεχόμενα με λέξεις που ΔΕΝ πρέπει να γίνουν μάρκα («Seat», «Smart»)
          return { pages: 24, locked: false, cover: window.__mockCover ?? null, pageTexts: ['Bosch Serie 6\nWashing machine\nModel: WAU28PH9BY\nInstruction manual', 'Seat the appliance firmly. Smart programmes. Οδηγίες χρήσης πλυντηρίου ρούχων'] };
        }
        // σαρωτής εγγράφων (VisionKit): 2 σελίδες· η 1η ως εικόνα, όλες σε PDF όταν ζητηθεί
        if (plugin === 'DocumentScanner' && method === 'isSupported') return { supported: true };
        if (plugin === 'DocumentScanner' && method === 'scan') return { cancelled: false, pages: [window.__mockScanPage], pageCount: 2, pdf: o.pdf ? window.__mockScanPdf : null };
        // OCR της Apple (Vision): γραμμές με ύψος· εδώ οι πραγματικές γραμμές του εξωφύλλου Olight από iPhone
        if (plugin === 'PhotoCorners') return { corners: (await window.__mockCorners) ?? null };
        if (plugin === 'ProductReader' && method === 'status') return { ios: '27.2', device: 'iPhone14,2', xcode: '2720', sdk: 'iphoneos27.2', ai: 'deviceNotEligible' };
        if (plugin === 'ProductReader' && method === 'read') return { lines: window.__mockLines ?? [], ocrMs: 300, ai: null, aiMs: 0, aiStatus: 'deviceNotEligible', aiError: null };
        // CapacitorHttp (native): oEmbed του YouTube και η μικρογραφία του
        if (plugin === 'CapacitorHttp') {
          // σύντομος σύνδεσμος: η ανακατεύθυνση (HEAD) καταλήγει στο YouTube
          if (o.url.startsWith('https://bit.ly/')) return { status: 200, headers: { 'Content-Type': 'text/html' }, url: 'https://youtu.be/abc', data: '' };
          if (o.url.startsWith('https://www.youtube.com/oembed')) return { status: 200, headers: { 'Content-Type': 'application/json' }, url: o.url, data: { provider_name: 'YouTube', title: 'X7 Usage EN', thumbnail_url: 'https://i.ytimg.com/vi/abc/hqdefault.jpg' } };
          if (o.url.startsWith('https://i.ytimg.com/')) return { status: 200, headers: { 'Content-Type': 'image/png' }, url: o.url, data: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJAQoAAB8AAQ0iLqkAAAAASUVORK5CYII=' };
          return { status: 404, headers: {}, url: o.url, data: '' };
        }
        // αρχεία στο cache και QuickLook: καταγράφονται οι κλήσεις· το «αντίγραφο με σημειώσεις» το ορίζει το σενάριο
        if (plugin === 'Filesystem' && method === 'writeFile') { (window.__files ??= []).push(o.path); return { uri: `file:///cache/${o.path}` }; }
        if (plugin === 'Filesystem' && method === 'rmdir') { (window.__rmdirs ??= []).push(o.path); return {}; }
        // κατέβασμα μέσω iOS: window.__mockDownloads[url] = { path, mime } · hang: περιμένει «Άκυρο» μετά από πρόοδο 50%
        if (plugin === 'PdfDownload' && method === 'download') {
          (window.__downloads ??= []).push(o.url);
          const m = window.__mockDownloads?.[o.url];
          if (!m) throw Object.assign(new Error('http'), { code: 'http' });
          window.__listeners?.['PdfDownload.progress']?.({ id: o.id, bytes: 5e6, total: 1e7 });
          if (m.hang) await new Promise((_, no) => { window.__cancelDownload = () => no(Object.assign(new Error('cancelled'), { code: 'cancelled' })); });
          return { path: m.path, finalUrl: o.url, mime: m.mime, size: 1 };
        }
        // αυτόματη εύρεση: window.__mockWeb = { αρχή διεύθυνσης: κείμενο }· άγνωστη διεύθυνση → 404· __webHold: περιμένει
        if (plugin === 'WebFetch' && method === 'get') {
          (window.__web ??= []).push(o.url);
          if (window.__webHold) await window.__webHold;
          const body = Object.entries(window.__mockWeb ?? {}).find(([k]) => o.url.startsWith(k))?.[1];
          return { status: body === undefined ? 404 : 200, url: o.url, type: 'text/html', path: `data:text/plain;base64,${btoa(body ?? '')}` };
        }
        if (plugin === 'WebFetch') return {};
        // Safari της εφαρμογής: ο χρήστης «αποθηκεύει» τη διεύθυνση window.__mockSaved
        if (plugin === 'ManualBrowser' && method === 'open') { (window.__browserOpened ??= []).push(o); return { url: window.__mockSaved ?? null }; }
        if (plugin === 'PdfDownload' && method === 'cancel') { window.__cancelDownload?.(); return {}; }
        if (plugin === 'PdfDownload' && method === 'discard') { (window.__discarded ??= []).push(o.path); return {}; }
        // κοινός χώρος με την επέκταση κοινοποίησης: στο localStorage, για να μένει και μετά από επανεκκίνηση
        if (plugin === 'SharedInbox') {
          const all = JSON.parse(localStorage.getItem('mock-shared') ?? '[]');
          if (method === 'list') return { entries: all };
          localStorage.setItem('mock-shared', JSON.stringify(method === 'clear' ? [] : all.filter((e) => e.id !== o.id)));
          return {};
        }
        if (plugin === 'Region' && method === 'info') return { currency: 'PLN', languages: JSON.parse(localStorage.getItem('mock-languages') ?? 'null') ?? undefined };
        if (plugin === 'Biometric' && method === 'info') return { available: true, type: 'faceID' };
        if (plugin === 'Biometric' && method === 'authenticate') { window.__faceId = (window.__faceId ?? 0) + 1; return { ok: true }; }
        if (plugin === 'FilePreview' && method === 'preview') { (window.__previews ??= []).push(o); return { edited: window.__mockEdited ?? null }; }
        if (plugin === 'LocalNotifications') {
          // προσομοίωση: άδεια δίνεται στο πρώτο αίτημα· οτιδήποτε άλλο (π.χ. μια «then») είναι σφάλμα
          const granted = localStorage.getItem('mock-notif') === 'granted';
          if (method === 'checkPermissions') return { display: granted ? 'granted' : 'prompt' };
          if (method === 'requestPermissions') { localStorage.setItem('mock-notif', 'granted'); return { display: 'granted' }; }
          if (method === 'getPending') return { notifications: [] };
          if (method === 'schedule' || method === 'cancel' || method === 'removeListener') return {};
        }
        if (plugin === 'SecureKey' && method === 'storageKey') {
          let k = localStorage.getItem('mock-keychain');
          if (!k && o.create) { k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))); localStorage.setItem('mock-keychain', k); }
          return { key: k };
        }
        throw new Error(`mock: ${plugin}.${method}`);
      },
    };
  });
  const webKeyCount = () => lp.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('manuals-keys', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onsuccess = () => { const c = r.result.transaction('k').objectStore('k').count(); c.onsuccess = () => { res(c.result); r.result.close(); }; };
  }));
  assert.equal(await webKeyCount(), 1); // τα δεδομένα είναι ακόμη με κλειδί web
  await lp.goto(BASE);
  await lp.getByText('Παλιό τοστιέρα').click();
  await lp.getByText('old.pdf').waitFor();                    // ξανακρυπτογραφήθηκαν με το νέο κλειδί χωρίς απώλεια
  assert.equal(await webKeyCount(), 0);                         // το κλειδί web σβήστηκε
  await lp.goto(`${BASE}#/deleted`);
  await lp.getByText('Σβησμένη εργασία').waitFor();             // και τα διαγραμμένα πέρασαν στο νέο κλειδί
  await lp.goto(BASE);
  await lp.getByText('Παλιό τοστιέρα').click();
  await editPurchase(lp);
  assert.equal(await lp.getByRole('combobox', { name: 'Νόμισμα' }).inputValue(), 'PLN'); // δεν έχει διαλέξει ποτέ νόμισμα: της περιοχής της συσκευής
  // χωρίς ασφαλιστήριο: και η σύγκριση αξίας στο νόμισμα της περιοχής, όχι σιωπηλά σε ευρώ
  await lp.goto(`${BASE}#/insurance/contents`);
  await lp.getByText('PLN').first().waitFor();
  assert.ok(await lp.evaluate(() => !!localStorage.getItem('mock-keychain')));
  await lp.goto(`${BASE}#/settings`);
  await lp.getByText('Τεχνικά στοιχεία').click();
  await lp.getByText('Keychain της συσκευής').waitFor();
  await lp.reload();                                            // δεύτερη εκκίνηση: μόνο με το Keychain
  await lp.goto(BASE);
  await lp.getByText('Παλιό τοστιέρα').click();
  await lp.getByText('old.pdf').waitFor();                      // το αρχείο (το μόνο blob) το επαληθεύει ήδη το openVault με το νέο κλειδί· χωρίς άνοιγμα (θέλει το plugin αρχείων)

  step('υπενθυμίσεις: ο διακόπτης ανοίγει (προσομοίωση iOS με LocalNotifications)');
  await lp.goto(`${BASE}#/settings`);
  const remSwitch = lp.getByRole('switch', { name: 'Υπενθύμιση λήξης εγγύησης' });
  await remSwitch.click();
  await lp.waitForFunction(() => document.querySelector('[role=switch][aria-label="Υπενθύμιση λήξης εγγύησης"]')?.getAttribute('aria-checked') === 'true', null, { timeout: 5000 });
  // πολλαπλή επιλογή «πόσο νωρίς», έως 5
  await lp.getByRole('button', { name: '30 ημέρες πριν', pressed: true }).waitFor();          // προεπιλογή
  await lp.getByRole('button', { name: '7 ημέρες πριν' }).click();
  await lp.getByRole('button', { name: '60 ημέρες πριν' }).click();
  const otherDays = lp.getByLabel('Ημέρες πριν από τη λήξη');
  await otherDays.pressSequentially('14'); await otherDays.press('Enter');
  await lp.getByRole('button', { name: '14 ημέρες πριν', pressed: true }).waitFor();
  await otherDays.pressSequentially('3'); await otherDays.press('Enter');
  await lp.getByRole('button', { name: '3 ημέρες πριν', pressed: true }).waitFor();         // 5 επιλογές
  assert.equal(await lp.getByLabel('Ημέρες πριν από τη λήξη').count(), 0);                 // στο όριο: όχι «Άλλο»
  await lp.getByRole('switch', { name: 'Υπενθύμιση λήξης εγγύησης' }).scrollIntoViewIfNeeded();
  await shot('17-reminders', lp);
  await lp.getByRole('button', { name: '7 ημέρες πριν' }).click();                          // μία λιγότερη → ξανά «Άλλο»
  await lp.getByLabel('Ημέρες πριν από τη λήξη').waitFor();
  await lp.getByLabel('Ημέρες πριν από τη λήξη').scrollIntoViewIfNeeded();
  await shot('76-reminder-other', lp);
  assert.deepEqual(await lp.evaluate(() => JSON.parse(localStorage.getItem('manuals-settings-v1')).reminderDays), [60, 30, 14, 3]);

  // ---------- αγγλικά ----------
  step('εισαγωγή PDF στη σάρωση — iOS (PDFKit): προσυμπλήρωση από το κείμενο του PDF');
  writeFileSync(path.join(OUT, 'Bosch-WAU28PH9BY-manual.pdf'), PDF_BYTES);
  await lp.evaluate((b64) => { window.__mockCover = b64; }, readFileSync(files.cover).toString('base64'));
  await lp.goto(`${BASE}#/scan`);
  await lp.locator('label:has-text("Εισαγωγή PDF") input[type=file]').setInputFiles(path.join(OUT, 'Bosch-WAU28PH9BY-manual.pdf'));
  await lp.getByRole('heading', { name: 'Τι βρήκαμε' }).waitFor({ timeout: 60_000 });
  assert.equal(await lp.locator('#sc-brand').inputValue(), 'Bosch');
  assert.equal(await lp.locator('#sc-model').inputValue(), 'WAU28PH9BY');
  await lp.getByAltText('Η πρώτη σελίδα του PDF').waitFor();
  await lp.waitForFunction(() => document.querySelector('#sc-cat').value === 'laundry');           // κατηγορία από το κείμενο
  await shot('18-pdf-review-ios', lp);
  await lp.getByRole('button', { name: /Αποθήκευση/ }).click();
  await lp.getByText('Bosch-WAU28PH9BY-manual.pdf').waitFor();                                       // το PDF έγινε το ψηφιακό
  assert.equal(await lp.getByRole('heading', { name: 'Βρες το ψηφιακό' }).count(), 0);              // χωρίς «βρες το ψηφιακό»

  step('εισαγωγή PDF — iOS: η μάρκα μόνο ως λογότυπο → OCR στο εξώφυλλο');
  writeFileSync(path.join(OUT, 'manual.pdf'), PDF_BYTES);
  await lp.evaluate(() => { window.__mockLogoOnly = true; });
  await lp.goto(`${BASE}#/scan`);
  await lp.locator('label:has-text("Εισαγωγή PDF") input[type=file]').setInputFiles(path.join(OUT, 'manual.pdf'));
  await lp.getByRole('heading', { name: 'Τι βρήκαμε' }).waitFor({ timeout: 120_000 });
  assert.equal(await lp.locator('#sc-brand').inputValue(), 'Bosch');       // από το OCR του εξωφύλλου («BOSCH» στην εικόνα)
  assert.equal(await lp.locator('#sc-model').inputValue(), 'WAU28PH9BY');
  await lp.evaluate(() => { window.__mockLogoOnly = false; });

  step('σαρωτής iOS (VisionKit): παραστατικό → ένα PDF, πρόταση ημερομηνίας από την 1η σελίδα');
  await lp.goto(BASE);
  await lp.locator('ul > li a[href^="#/item/"]').filter({ hasText: 'Bosch' }).first().click();
  // μετά την πλοήγηση: το goto ξαναφορτώνει τη σελίδα και σβήνει ό,τι ορίστηκε πριν
  await lp.evaluate(([img, pdf]) => { window.__mockScanPage = img; window.__mockScanPdf = pdf; }, [readFileSync(files.receipt).toString('base64'), PDF_BYTES.toString('base64')]);
  await lp.locator('section:has-text("Παραστατικό αγοράς")').getByRole('button', { name: 'Σάρωση' }).click(); // κουμπί, όχι επιλογέας αρχείων
  await lp.getByText(/^scan-\d{8}-\d{6}\.pdf$/).waitFor();                                      // ένα PDF με τις σελίδες
  await lp.getByRole('group', { name: 'Από το παραστατικό: Ημερομηνία αγοράς' }).waitFor({ timeout: 120_000 });          // OCR στην εικόνα της 1ης σελίδας

  step('iOS: μάρκα χωρίς λίστα — OCR της Apple + Wikidata (παραλλαγή «OBLIGHT» → «Olight»), μοντέλο ως πρόταση');
  const wikidataAsked = [];
  await lp.route('https://www.wikidata.org/w/api.php?**', (r) => {
    const q = new URL(r.request().url()).searchParams.get('search');
    wikidataAsked.push(q);
    const hit = q === 'olight' ? [{ id: 'Q106179908', label: 'Olight', description: 'Chinese flashlight brand' }] : q === 'blight' ? [{ id: 'Q1', label: 'blight', description: 'plant disease' }] : [];
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ search: hit }) });
  });
  await lp.goto(`${BASE}#/scan`);
  await lp.evaluate(() => { window.__mockLines = [
    { text: 'MANUAL', size: 0.053, top: 0.2 }, { text: 'USER', size: 0.053, top: 0.15 }, { text: 'Portable, long-range EDC flashlight.', size: 0.032, top: 0.95 },
    { text: 'OBLIGHT', size: 0.029, top: 0.05 }, { text: 'Baton Turbo', size: 0.026, top: 0.9 }]; });
  await lp.locator('label:has-text("Από τις φωτογραφίες") input[type=file]').setInputFiles(files.cover);
  await lp.getByRole('heading', { name: 'Τι βρήκαμε' }).waitFor({ timeout: 120_000 });
  await lp.waitForFunction(() => document.querySelector('#sc-brand').value === 'Olight');   // χωρίς ερώτηση (πολιτική απορρήτου)
  assert.deepEqual(wikidataAsked, ['oblight', 'blight', 'olight']);                // ένα-ένα, σταματά στο πρώτο ταίριασμα
  assert.equal(await lp.getByText(/Wikidata/).count(), 0);                         // η εξήγηση είναι στις «Πηγές», όχι εδώ
  await lp.getByRole('button', { name: 'Baton Turbo' }).waitFor();                // μοντέλο: μόνο πρόταση
  assert.equal(await lp.locator('#sc-model').inputValue(), '');
  assert.equal(await lp.getByRole('button', { name: 'OBLIGHT' }).count(), 0);      // η λέξη της μάρκας έφυγε από τις προτάσεις
  await shot('20-brand-web', lp);
  await lp.unroute('https://www.wikidata.org/w/api.php?**');

  step('iOS: σάρωση χωρίς QR στη φωτογραφία → «Σάρωση QR» (άλλη σελίδα) → αποθήκευση → το PDF κατεβαίνει μόνο του');
  await lp.goto(BASE);                                                                         // από το «Τι βρήκαμε» της προηγούμενης σάρωσης
  await lp.goto(`${BASE}#/scan`);
  await lp.evaluate(([page, pdfUrl]) => {
    window.__mockLines = [{ text: 'Siemens', size: 0.06, top: 0.1 }, { text: 'WG44G2140', size: 0.04, top: 0.2 }];   // όχι «Bosch»: τα επόμενα σενάρια ψάχνουν το Bosch
    window.__mockScanPage = page;                                                              // η «άλλη σελίδα»: έχει τα QR
    window.__mockDownloads = { [pdfUrl]: { path: 'https://mock.local/qr.pdf', mime: 'application/pdf' } };
    window.__downloads = [];
  }, [readFileSync(files.cover).toString('base64'), PDF_URL]);
  await lp.route('https://mock.local/**', (r) => r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF_BYTES }));
  await lp.locator('label:has-text("Από τις φωτογραφίες") input[type=file]').setInputFiles(files.receipt);
  await lp.getByRole('heading', { name: 'Τι βρήκαμε' }).waitFor({ timeout: 120_000 });
  await lp.getByText('Δεν βρήκα QR στη φωτογραφία.', { exact: false }).waitFor();
  await lp.getByRole('button', { name: 'Σάρωση QR' }).click();                                // σαρωτής → η σελίδα με τα QR
  await lp.getByText('Έγγραφο PDF').waitFor();
  assert.equal(await lp.getByText('Δεν βρήκα QR στη φωτογραφία.', { exact: false }).count(), 0);
  await lp.getByRole('button', { name: 'Σάρωση κι άλλου QR' }).scrollIntoViewIfNeeded();
  await shot('27-scan-second-qr', lp);
  await lp.getByRole('button', { name: 'Αποθήκευση και εύρεση ψηφιακού' }).click();
  await lp.getByRole('heading', { name: 'Το ψηφιακό αποθηκεύτηκε' }).waitFor();               // χωρίς κουμπί
  assert.deepEqual(await lp.evaluate(() => window.__downloads), [PDF_URL]);
  await lp.getByRole('button', { name: 'Όχι ακόμη' }).click();
  await lp.unroute('https://mock.local/**');

  step('iOS: σύντομος σύνδεσμος bit.ly → τελικός YouTube, τίτλος και μικρογραφία (CapacitorHttp)');
  await lp.goto(BASE);
  await lp.locator('ul > li a[href^="#/item/"]').filter({ hasText: 'Bosch' }).first().click();
  await lp.locator('section:has-text("Σύνδεσμοι και QR")').getByRole('button', { name: 'Προσθήκη' }).click();
  await lp.getByPlaceholder(/https/).fill('https://bit.ly/x7');
  await lp.getByPlaceholder(/https/).press('Enter');
  await lp.getByRole('link', { name: 'Άνοιγμα X7 Usage EN' }).first().waitFor();          // όλη η γραμμή ανοίγει τον σύνδεσμο

  await lp.locator('section:has-text("Σύνδεσμοι και QR") li img[src^="data:image/png"]').first().waitFor();
  await lp.getByText('bit.ly').waitFor({ state: 'detached' });                     // κρατιέται μόνο ο τελικός σύνδεσμος
  await shot('21-link-title', lp);
  // μολύβι → φύλλο με τον τίτλο· Enter → αποθήκευση και κλείσιμο
  await lp.getByRole('button', { name: 'Αλλαγή τίτλου: X7 Usage EN' }).first().click();
  await lp.getByRole('dialog').getByLabel('Τίτλος συνδέσμου').fill('Οδηγίες χρήσης X7 (βίντεο)');
  await lp.getByRole('dialog').getByLabel('Τίτλος συνδέσμου').press('Enter');
  await lp.getByRole('link', { name: 'Άνοιγμα Οδηγίες χρήσης X7 (βίντεο)' }).waitFor();
  assert.equal(await lp.getByRole('dialog').count(), 0);

  step('iOS: προβολή με QuickLook — σημειώσεις σε αντίγραφο στα «Άλλα έγγραφα»· φωτογραφία: προβολή, αλλαγή από τη γωνία');
  await lp.evaluate((pdf) => { window.__mockEdited = pdf; }, PDF_BYTES.toString('base64'));
  const scanned = lp.getByText(/^scan-\d{8}-\d{6}\.pdf$/).first();
  const scannedName = await scanned.textContent();
  await scanned.click();
  await lp.getByText('Το αντίγραφο με τις σημειώσεις μπήκε στα «Άλλα έγγραφα».').waitFor();
  const marked = lp.locator('section:has-text("Άλλα έγγραφα")').getByRole('button', { name: 'Άνοιγμα Παραστατικό (με σημειώσεις)' });   // όχι «scan-…»: το είδος του εγγράφου
  await marked.waitFor();
  const firstPreview = await lp.evaluate(() => ({ p: window.__previews[0], files: window.__files, rmdirs: window.__rmdirs }));
  assert.equal(firstPreview.p.editable, true);
  assert.equal(firstPreview.p.title, scannedName.replace(/\.pdf$/, ''));
  assert.ok(firstPreview.p.path.startsWith('file:///cache/preview/') && firstPreview.p.path.endsWith(`/${scannedName}`));
  assert.equal(firstPreview.rmdirs.length, 1);                                       // το προσωρινό αρχείο σβήνεται
  assert.ok(firstPreview.files[0].startsWith(`${firstPreview.rmdirs[0]}/`));
  await lp.evaluate(() => { window.__mockEdited = null; });
  await lp.getByRole('button', { name: 'Προβολή φωτογραφίας' }).click();            // πάτημα στη φωτογραφία → προβολή, χωρίς σημειώσεις
  await lp.waitForFunction(() => window.__previews.length === 2);
  const coverPreview = await lp.evaluate(() => window.__previews[1]);
  assert.equal(coverPreview.editable, false);
  assert.ok(coverPreview.path.endsWith('/cover.jpg'));
  assert.equal(await lp.getByRole('dialog').count(), 0);                             // όχι φύλλο αλλαγής
  await shot('22-quicklook-item', lp);
  await marked.scrollIntoViewIfNeeded();
  await shot('23-quicklook-copy', lp);
  await lp.evaluate(() => window.scrollTo(0, 0));
  await lp.getByRole('button', { name: 'Αλλαγή φωτογραφίας' }).click();             // κουμπί κάμερας στη γωνία → αλλαγή
  await lp.getByRole('dialog').getByText('Από τις φωτογραφίες').waitFor();
  await lp.getByRole('button', { name: 'Κλείσιμο' }).click();

  step('iOS: κοινοποίηση από άλλη εφαρμογή — «Νέο έγγραφο»: αργότερα, σε προϊόν, από ιστοσελίδα, παραστατικό, νέο προϊόν');
  const PAGE_URL = 'https://support.example.com/wau28';
  await lp.route('https://mock.local/**', (r) => {
    const f = r.request().url();
    if (f.endsWith('.html')) return r.fulfill({ status: 200, contentType: 'text/html', body: '<a href="/guide.pdf">Οδηγός εγκατάστασης</a><a href="/energy.pdf">Ενεργειακή ετικέτα</a>' });
    if (f.endsWith('.jpg')) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: readFileSync(files.receipt) });
    return r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF_BYTES });
  });
  /** η επέκταση έγραψε στον κοινό χώρο και η εφαρμογή επιστρέφει στο προσκήνιο */
  const share = (...entries) => lp.evaluate((list) => {
    localStorage.setItem('mock-shared', JSON.stringify(list));
    document.dispatchEvent(new Event('appforeground'));
  }, entries);
  const waiting = () => lp.evaluate(() => JSON.parse(localStorage.getItem('mock-shared')).length);
  const sharedFile = (id, name, mime, file) => ({ id, kind: 'file', name, mime, size: 1000, url: null, addedAt: Date.now(), path: `https://mock.local/${file}` });
  const sheet = lp.getByRole('dialog', { name: /^Νέο έγγραφο/ });
  await lp.goto(BASE);
  await share(sharedFile('S1', 'WAU28-guide.pdf', 'application/pdf', 'a.pdf'), { id: 'bad', kind: 'file' });   // η άκυρη εγγραφή αγνοείται
  await sheet.getByText('WAU28-guide.pdf').waitFor();
  assert.equal(await sheet.getByRole('button', { name: 'Εγχειρίδιο', pressed: true }).count(), 1);
  assert.equal(await sheet.getByRole('radio', { checked: true }).count(), 0);                    // χωρίς προηγούμενη αναζήτηση δεν επιλέγεται τίποτα μόνο του
  await lp.waitForTimeout(400);                                                                 // μόνο για το στιγμιότυπο: τέλος της κίνησης του φύλλου
  await shot('30-shared-sheet', lp);
  await sheet.getByRole('button', { name: 'Αργότερα' }).click();
  const banner = lp.getByRole('button', { name: /1 έγγραφο περιμένει/ });
  await banner.waitFor();
  assert.equal(await sheet.count(), 0);
  assert.equal(await waiting(), 2);                                                              // τίποτα δεν χάθηκε
  await shot('31-shared-banner', lp);
  await lp.evaluate(() => document.dispatchEvent(new Event('appforeground')));                  // ίδια έγγραφα: δεν ξαναρωτά
  await lp.waitForTimeout(200);
  assert.equal(await sheet.count(), 0);
  await banner.click();
  await sheet.getByRole('radio', { name: /Bosch/ }).first().click();
  await sheet.getByRole('button', { name: /^Αποθήκευση στο «/ }).click();
  await lp.locator('section:has-text("Ψηφιακό εγχειρίδιο")').getByText('WAU28-guide.pdf').waitFor();
  assert.equal(await waiting(), 1);                                                              // έφυγε από τον κοινό χώρο (μένει η άκυρη)

  // ιστοσελίδα → τα PDF της → «Άλλο έγγραφο»· το προϊόν της τελευταίας αναζήτησης είναι πρώτο και επιλεγμένο
  const boschId = await lp.evaluate(() => location.hash.match(/item\/([^/?]+)/)[1]);
  await lp.evaluate((id) => localStorage.setItem('manuals-last-search-v1', id), boschId);
  await lp.evaluate((page) => { window.__mockDownloads = {
    [page]: { path: 'https://mock.local/page.html', mime: 'text/html' }, 'https://support.example.com/guide.pdf': { path: 'https://mock.local/guide.pdf', mime: 'application/pdf' } }; }, PAGE_URL);
  await share({ id: 'S2', kind: 'link', name: 'Υποστήριξη WAU28', url: PAGE_URL, addedAt: Date.now() });
  await sheet.getByText('Οδηγός εγκατάστασης').waitFor();
  assert.ok(await sheet.getByRole('button', { name: /Αποθήκευση στο|Διάλεξε προϊόν/ }).isDisabled());   // όχι αποθήκευση πριν υπάρξει αρχείο
  assert.equal(await sheet.getByRole('radio').first().getAttribute('aria-checked'), 'true');
  await sheet.getByText('τελευταία αναζήτηση').waitFor();
  await lp.waitForTimeout(400);                                                                 // μόνο για το στιγμιότυπο
  await shot('32-shared-page', lp);
  await sheet.getByRole('button', { name: /Οδηγός εγκατάστασης/ }).click();
  await sheet.getByText('guide.pdf', { exact: true }).waitFor();
  await sheet.getByRole('button', { name: 'Άλλο έγγραφο' }).click();
  await sheet.getByRole('button', { name: /^Αποθήκευση στο «/ }).click();
  await lp.locator('section:has-text("Άλλα έγγραφα")').getByText('guide', { exact: true }).waitFor();
  assert.equal(await waiting(), 0);

  // φωτογραφία απόδειξης → «Παραστατικό» από μόνη της → έλεγχος και προτάσεις στην καρτέλα
  await share(sharedFile('S3', 'IMG_1.jpg', 'image/jpeg', 'r.jpg'));
  await sheet.getByRole('button', { name: 'Παραστατικό', pressed: true }).waitFor();
  await sheet.getByRole('radio', { name: 'Νέο προϊόν' }).click();
  await sheet.getByRole('button', { name: 'Συνέχεια σε νέο προϊόν' }).click();
  await lp.locator('section:has-text("Παραστατικό αγοράς")').getByText('IMG_1.jpg').waitFor({ timeout: 120_000 });
  await lp.getByRole('group', { name: 'Από το παραστατικό: Ημερομηνία αγοράς' }).waitFor();
  assert.equal(await waiting(), 0);

  // νέο προϊόν από PDF → σάρωση με προσυμπλήρωση· το έγγραφο φεύγει από την αναμονή μόνο με την αποθήκευση
  await lp.evaluate((b64) => { window.__mockCover = b64; }, readFileSync(files.cover).toString('base64'));   // χάθηκε με την επαναφόρτωση
  await share(sharedFile('S4', 'serie6.pdf', 'application/pdf', 'b.pdf'));
  await sheet.getByRole('radio', { name: 'Νέο προϊόν από αυτό το PDF' }).click();
  await sheet.getByRole('button', { name: 'Συνέχεια σε νέο προϊόν' }).click();
  await lp.getByRole('heading', { name: 'Τι βρήκαμε' }).waitFor({ timeout: 120_000 });
  assert.equal(await lp.locator('#sc-model').inputValue(), 'WAU28PH9BY');
  assert.equal(await sheet.count(), 0);
  assert.equal(await waiting(), 1);
  await lp.locator('#sc-name').fill('Από κοινοποίηση');
  await lp.getByRole('button', { name: 'Αποθήκευση προϊόντος' }).click();
  await lp.getByText('serie6.pdf').waitFor();
  await lp.waitForFunction(() => JSON.parse(localStorage.getItem('mock-shared')).length === 0);
  assert.equal(await sheet.count(), 0);

  step('iOS: κλείδωμα — Face ID μόνο σε πραγματική έξοδο («appbackground»), όχι όταν ανοίγει η προβολή αρχείου');
  await lp.evaluate(() => localStorage.setItem('mock-bio', '1'));
  await lp.goto(BASE);                                                               // εκκίνηση: κλειδωμένη → Face ID → ξεκλείδωμα
  await lp.waitForFunction(() => window.__faceId === 1);
  await lp.getByRole('dialog', { name: 'Κλειδωμένο' }).waitFor({ state: 'detached' });
  await lp.locator('ul > li a[href^="#/item/"]').filter({ hasText: 'Bosch' }).first().click();
  // η προβολή κρύβει τη σελίδα (hidden → visible): ούτε κλείδωμα ούτε Face ID
  await lp.evaluate(() => {
    window.__previews = [];
    const realPreview = window.Capacitor.nativePromise;
    window.Capacitor.nativePromise = async (plugin, method, o) => {
      if (plugin === 'FilePreview') {
        for (const v of ['hidden', 'visible']) {
          Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }
      }
      return realPreview(plugin, method, o);
    };
  });
  await lp.getByRole('button', { name: 'Προβολή φωτογραφίας' }).click();
  await lp.waitForFunction(() => window.__previews.length === 1);
  assert.equal(await lp.evaluate(() => window.__previews[0].closeOnBackground), true);   // ενεργό κλείδωμα → κλείνει στο παρασκήνιο
  await lp.waitForTimeout(300);
  assert.equal(await lp.getByRole('dialog', { name: 'Κλειδωμένο' }).count(), 0);
  assert.equal(await lp.evaluate(() => window.__faceId), 1);
  // πραγματική έξοδος (appbackground του iOS) → κλειδώνει· στην επιστροφή ζητείται Face ID
  await lp.evaluate(() => document.dispatchEvent(new Event('appbackground')));
  await lp.waitForFunction(() => window.__faceId === 2);
  await lp.getByRole('dialog', { name: 'Κλειδωμένο' }).waitFor({ state: 'detached' });
  await lp.evaluate(() => localStorage.removeItem('mock-bio'));

  step('iOS: κατέβασμα PDF — αποθηκευμένη ιστοσελίδα → τα PDF της, μπάρα με ποσοστό, «Άκυρο», αποθήκευση');
  await lp.route('https://mock.local/**', (r) => r.request().url().endsWith('.pdf')
    ? r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF_BYTES })
    : r.fulfill({ status: 200, contentType: 'text/html', body: '<a href="/files/X7_manual_EN.pdf">User manual (EN)</a> <a href="https://cdn.example.com/x7-quick.pdf">Quick start</a> <a href="/about">About</a>' }));
  await lp.goto(BASE);
  await lp.locator('ul > li a[href^="#/item/"]').filter({ hasText: 'Bosch' }).first().click();
  await lp.evaluate(() => { window.__mockDownloads = {
    'https://www.example.com/support/x7': { path: 'https://mock.local/page.html', mime: 'text/html' },
    'https://www.example.com/files/X7_manual_EN.pdf': { path: 'https://mock.local/x7.pdf', mime: 'application/pdf', hang: true },
  }; });
  await lp.getByRole('button', { name: 'Προσθήκη ή αναζήτηση άλλου' }).click();
  assert.equal(await lp.getByText('Έχεις τη διεύθυνση του PDF;').count(), 0);                // το βήμα αφαιρέθηκε
  await lp.evaluate(() => { window.__mockSaved = 'https://www.example.com/support/x7'; });      // «Αποθήκευση στο προϊόν» μιας σελίδας
  await lp.getByRole('button', { name: 'Σελίδα υποστήριξης (αγγλικά)' }).click();
  await lp.getByText('Η διεύθυνση είναι ιστοσελίδα. Βρήκα σε αυτήν αυτά τα PDF').waitFor();
  assert.equal(await lp.getByRole('button', { name: /About/ }).count(), 0);                 // μόνο PDF
  await lp.getByRole('button', { name: /Quick start/ }).waitFor();
  await lp.getByRole('button', { name: /User manual \(EN\)/ }).click();                       // κατέβασμα του PDF που διάλεξε
  await lp.getByText('Κατεβάζω… 50%').waitFor();                                               // ποσοστό από την πρόοδο του iOS
  assert.equal(await lp.getByRole('progressbar', { name: 'Πρόοδος κατεβάσματος' }).getAttribute('aria-valuenow'), '50');
  await shot('25-pdf-download', lp);
  await lp.getByRole('status').getByRole('button', { name: 'Άκυρο' }).click();
  await lp.getByText('Κατεβάζω… 50%').waitFor({ state: 'detached' });
  assert.equal(await lp.getByText('Το ψηφιακό αποθηκεύτηκε').count(), 0);
  await lp.evaluate(() => { window.__mockDownloads['https://www.example.com/files/X7_manual_EN.pdf'].hang = false; });
  await lp.getByRole('button', { name: /User manual \(EN\)/ }).click();
  await lp.getByText('Το ψηφιακό αποθηκεύτηκε').waitFor();
  const dl = await lp.evaluate(() => ({ downloads: window.__downloads, discarded: window.__discarded }));
  assert.deepEqual(dl.downloads, ['https://www.example.com/support/x7', 'https://www.example.com/files/X7_manual_EN.pdf', 'https://www.example.com/files/X7_manual_EN.pdf']);
  assert.deepEqual(dl.discarded, ['https://mock.local/page.html', 'https://mock.local/x7.pdf']);   // τα προσωρινά αρχεία σβήνονται
  await lp.getByRole('button', { name: 'Όχι ακόμη' }).click();
  await lp.getByText('X7_manual_EN.pdf').waitFor();                                            // μπήκε ως εγχειρίδιο

  step('iOS: αναζήτηση στο Safari της εφαρμογής → «Αποθήκευση στο προϊόν» → κατέβασμα');
  await lp.evaluate(() => { window.__mockSaved = 'https://www.example.com/files/X7_manual_EN.pdf'; });
  await lp.getByRole('button', { name: 'Προσθήκη ή αναζήτηση άλλου' }).click();
  await lp.getByText('Όταν βρεις το εγχειρίδιο ή τη σελίδα του, πάτα Κοινοποίηση', { exact: false }).waitFor();
  await lp.getByRole('button', { name: 'PDF του εγχειριδίου (αγγλικά)' }).scrollIntoViewIfNeeded();
  await lp.waitForTimeout(400);                                                                // τέλος της κίνησης του φύλλου
  await shot('26-search-safari', lp);
  await lp.getByRole('button', { name: 'PDF του εγχειριδίου (αγγλικά)' }).click();
  await lp.getByText('Το ψηφιακό αποθηκεύτηκε').waitFor();
  const opened = await lp.evaluate(() => window.__browserOpened);
  assert.equal(opened.length, 2);
  assert.ok(opened[1].url.startsWith('https://duckduckgo.com/?q='));                           // η έτοιμη αναζήτηση
  assert.equal(opened[1].actionTitle, 'Αποθήκευση στο προϊόν');
  await lp.getByRole('button', { name: 'Όχι ακόμη' }).click();
  // κλείσιμο του Safari χωρίς αποθήκευση: τίποτα δεν κατεβαίνει
  await lp.evaluate(() => { window.__mockSaved = null; window.__downloads = []; });
  await lp.getByRole('button', { name: 'Προσθήκη ή αναζήτηση άλλου' }).click();
  await lp.getByRole('button', { name: 'PDF του εγχειριδίου (αγγλικά)' }).click();
  await lp.waitForFunction(() => window.__browserOpened.length === 3);
  assert.deepEqual(await lp.evaluate(() => window.__downloads), []);
  await lp.getByRole('button', { name: 'Κλείσιμο' }).click();

  step('iOS: αυτόματη εύρεση στον κατασκευαστή — ξεκινά μόνη της, «Άκυρο», τίποτα, PDF με πάτημα, μόνο σελίδα, διακόπτης');
  await lp.goto(BASE);
  await lp.locator('ul > li a[href^="#/item/"]').filter({ hasText: 'Χωρίς όνομα' }).first().click();
  const find = lp.getByRole('dialog', { name: 'Βρες το ψηφιακό' });
  const openFind = () => lp.getByRole('button', { name: 'Βρες το ψηφιακό εγχειρίδιο' }).click();
  const setModel = async (model) => {
    // χωρίς στοιχεία, η φόρμα είναι ήδη ανοιχτή
    if (!(await lp.locator('#d-brand').count())) await lp.locator('section:has-text("Στοιχεία")').getByRole('button', { name: 'Επεξεργασία' }).click();
    await lp.locator('#d-brand').fill('Acme');
    await lp.locator('#d-model').fill(model);
    await lp.locator('#d-model').blur();
    await lp.locator('section:has-text("Στοιχεία")').getByRole('button', { name: 'Τέλος' }).click();
    await lp.locator('section:has-text("Στοιχεία") dd', { hasText: model }).waitFor();
  };
  await openFind();
  await find.getByText('Συμπλήρωσε μάρκα και μοντέλο στην καρτέλα').waitFor();                 // χωρίς στοιχεία δεν ψάχνει
  await find.getByRole('button', { name: 'Κλείσιμο' }).click();
  await setModel('WM1234X');
  await lp.evaluate(() => { window.__web = []; window.__downloads = []; window.__webHold = new Promise((go) => { window.__webGo = go; }); });
  await openFind();
  await find.getByText('Ψάχνω τον ιστότοπο της μάρκας…').waitFor();                             // ξεκίνησε μόνη της
  await lp.waitForTimeout(400);                                                                // τέλος της κίνησης του φύλλου
  assert.equal(await find.getByText('Αναζήτηση στο διαδίκτυο').count(), 0);                     // ένα βήμα κάθε φορά
  await shot('28-maker-searching', lp);
  await find.getByRole('button', { name: 'Άκυρο' }).click();
  await find.getByRole('button', { name: 'Αναζήτηση στον κατασκευαστή' }).waitFor();
  await lp.evaluate(() => { window.__webGo(); window.__webHold = null; });
  await find.getByRole('button', { name: 'Αναζήτηση στον κατασκευαστή' }).click();
  await find.getByText('Δεν βρήκα το εγχειρίδιο στον ιστότοπο της Acme').waitFor();
  await find.getByRole('button', { name: 'Εγχειρίδιο στα Ελληνικά' }).waitFor();                  // σειρά έχει το διαδίκτυο, πρώτα στη γλώσσα του χρήστη
  await shot('29-maker-nothing', lp);
  await lp.evaluate(() => {
    const p = 'https://www.acme.com';
    window.__mockWeb = {
      [`${p}/sitemap.xml`]: `<urlset><url><loc>${p}/gr/p/washer-wm1234x</loc></url><url><loc>${p}/gr/p/washer-wm5678x</loc></url></urlset>`,
      [`${p}/gr/p/washer-wm1234x`]: '<h4>Energy label</h4><a href="/d/01.pdf">Download</a><h4>User manual</h4><a href="/d/02.pdf">Download</a><h4>Quick start guide</h4><a href="/d/03.pdf">Download</a><a href="/d/04.pdf">HU_utmutato.pdf</a><a href="/d/05.pdf">LT_vadovas.pdf</a>',
      [`${p}/gr/p/washer-wm5678x`]: '<h1>WM5678X</h1>',
      [`${p}/d/`]: '%PDF-1.7',
    };
    window.__mockDownloads = { 'https://www.acme.com/d/02.pdf': { path: 'https://mock.local/x7.pdf', mime: 'application/pdf' } };
  });
  await find.getByRole('button', { name: 'Δοκίμασε ξανά' }).click();
  await find.getByText('Από το acme.com').waitFor();
  assert.deepEqual(await find.locator('ul button').evaluateAll((b) => b.map((x) => x.innerText.split('\n').filter(Boolean))), [['User manual', 'Αγγλικά · PDF'], ['Quick start guide', 'Αγγλικά · PDF · σύντομος οδηγός']]);
  assert.deepEqual(await lp.evaluate(() => window.__downloads), []);                            // τίποτα χωρίς πάτημα
  await find.getByRole('button', { name: 'Σε 2 άλλες γλώσσες' }).click();
  await find.getByText('Ουγγρικά · PDF').waitFor();
  await find.getByRole('button', { name: 'Απόκρυψη' }).click();
  await find.getByRole('button', { name: 'Δεν είναι αυτό; Αναζήτηση στο διαδίκτυο' }).waitFor();
  await shot('30-maker-found', lp);
  await find.getByRole('button', { name: 'Κλείσιμο' }).click();
  await setModel('WM5678X');
  await openFind();
  await find.getByText('Βρήκα τη σελίδα του μοντέλου').waitFor();
  await lp.waitForTimeout(400);                                                                // τέλος της κίνησης του φύλλου
  await shot('31-maker-page', lp);
  await find.getByRole('button', { name: 'Άνοιγμα στο acme.com' }).click();
  await lp.waitForFunction(() => window.__browserOpened.at(-1).url === 'https://www.acme.com/gr/p/washer-wm5678x');
  await find.getByRole('button', { name: 'Κλείσιμο' }).click();
  const here = lp.url();
  await lp.goto(`${BASE}#/settings`);
  await lp.getByRole('switch', { name: 'Αυτόματη εύρεση εγχειριδίου' }).click();
  await lp.goto(here);
  await openFind();
  await find.getByText('Αναζήτηση στο διαδίκτυο').waitFor();
  assert.equal(await find.getByText('Στον κατασκευαστή').count(), 0);
  await lp.goto(`${BASE}#/settings`);
  await lp.getByRole('switch', { name: 'Αυτόματη εύρεση εγχειριδίου' }).click();
  await lp.goto(here);
  await setModel('WM1234X');
  const asked = await lp.evaluate(() => window.__web.length);
  await openFind();
  await find.getByRole('button', { name: /^User manual/ }).click();                             // θυμάται ό,τι βρήκε
  await lp.getByText('Το ψηφιακό αποθηκεύτηκε').waitFor();
  assert.equal(await lp.evaluate(() => window.__web.length), asked, 'δεν ξαναζητήθηκαν οι σελίδες');
  assert.deepEqual(await lp.evaluate(() => window.__downloads), ['https://www.acme.com/d/02.pdf']);
  await lp.getByRole('button', { name: 'Όχι ακόμη' }).click();
  await lp.unroute('https://mock.local/**');

  step('παραστατικό με πολλά προϊόντα: συμπλήρωση, νέα καρτέλα, προστασία στην εγγύηση, αναίρεση, ξανά ανάγνωση, «Κράτα μόνο»');
  const itemUrl = lp.url();
  await lp.evaluate(() => { window.__mockReceipt = 'INVOICE\nCompany Details\nAddress: Acme Store Ltd\nDate/Tax Point: 2026-12-12\nS/N: 8CBFEA9A12F4 ref 77\nProduct SKU Quantity Price/Unit SubTotal\nACME WM1234X WHITE 62542761263453 1 € 10.40 € 10.40\nProtectionPlus 55208702607709 1 € 1.04 € 1.04\nACME H&T SENSOR 56273481302365 2 € 30.56 € 61.12\nProtectionPlus 55208702607709 2 € 3.06 € 6.12\nItems Total € 78.68\nDelivery € 6.61\nOrder Total € 85.29\nTotal subject to 24% VAT € 85.29\nTotal VAT € 20.47\nTotal Invoice Amount € 105.76'; });
  const receiptBox = lp.locator('section:has(> h2:text-is("Παραστατικό αγοράς"))');
  await receiptBox.locator('label:has-text("Αρχείο") input[type=file]').setInputFiles({ name: 'acme-invoice.pdf', mimeType: 'application/pdf', buffer: PDF_BYTES });
  const onReceipt = lp.getByRole('region', { name: 'Προϊόντα στο παραστατικό' });
  await onReceipt.getByText('Βρήκα 2 προϊόντα στο παραστατικό').waitFor();
  assert.deepEqual(await onReceipt.locator('select').evaluateAll((x) => x.map((k) => k.value)), ['this', 'of-0', 'new', 'of-2']);
  await onReceipt.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  assert.equal(await onReceipt.getByRole('switch', { name: /Μία καρτέλα για κάθε τεμάχιο/ }).getAttribute('aria-checked'), 'true');
  await onReceipt.getByText('10,40 € χωρίς ΦΠΑ', { exact: false }).waitFor();
  await lp.waitForTimeout(300);
  await shot('66-receipt-items', lp);
  const apply = onReceipt.getByRole('button', { name: 'Συμπλήρωση και 2 νέες καρτέλες' });
  await apply.click();
  await lp.getByText('2 νέες καρτέλες από το παραστατικό').waitFor();
  const boughtHere = lp.locator('section:has-text("Αγορά και εγγύηση") dd');
  await boughtHere.filter({ hasText: /^12,90/ }).waitFor();
  await boughtHere.filter({ hasText: /^12 Δεκ 2026/ }).waitFor();
  await editPurchase(lp);
  await lp.locator('dd', { hasText: '62542761263453' }).waitFor();                                                       // SKU στο δικό του πεδίο, όχι ως σειριακός
  assert.equal(await lp.locator('input[id^=pw-name]').inputValue(), 'ProtectionPlus');
  const guard = lp.locator('li:has(input[id^=pw-name])');
  await guard.getByText('1,29 € · 12 Δεκ 2026 · Acme Store Ltd').waitFor();
  assert.match(decodeURIComponent(await guard.getByRole('link', { name: 'Βρες τους όρους' }).getAttribute('href')), /Acme Protection Plus όροι κάλυψη$/);
  await guard.getByLabel('Τι καλύπτει').fill('Δωρεάν αντικατάσταση, ατυχήματα');
  await guard.getByLabel('Τι καλύπτει').blur();
  await guard.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await lp.waitForTimeout(2500);
  await shot('69-protection', lp);
  await lp.getByRole('button', { name: 'Κάτι χάλασε;' }).click();
  await lp.getByRole('dialog').getByRole('region', { name: 'Προστασία που αγόρασες' }).getByText('Δωρεάν αντικατάσταση, ατυχήματα · Δεν έχεις γράψει πόσο διαρκεί.').waitFor();
  await lp.waitForTimeout(350);
  await shot('70-claim-protection', lp);
  await lp.getByRole('dialog').getByRole('button', { name: 'Κλείσιμο' }).click();
  await lp.getByRole('button', { name: 'Αναίρεση' }).last().click();
  await receiptBox.getByRole('button', { name: /Διάβασε ξανά/ }).last().click();                      // εκ των υστέρων
  await onReceipt.waitFor();
  assert.equal(await onReceipt.locator('select').nth(2).inputValue(), 'new');
  await apply.click();
  await lp.getByText('2 νέες καρτέλες από το παραστατικό').last().waitFor();
  await receiptBox.getByRole('button', { name: /Διάβασε ξανά/ }).last().click();
  await onReceipt.getByText('Υπάρχει ήδη στη βιβλιοθήκη.').waitFor();                                 // όχι δεύτερη φορά
  assert.equal(await onReceipt.locator('select').nth(2).inputValue(), 'skip');
  await receiptBox.getByRole('button', { name: /^\+\d+ ακόμη/ }).click();
  await receiptBox.getByRole('button', { name: /8CBFEA9A12F4/ }).click();
  const keepOnly = lp.getByRole('dialog', { name: 'Βάλε σε…' });
  await keepOnly.getByRole('button', { name: '8CBFEA9A12F4', exact: true }).click();
  await lp.waitForTimeout(300);
  await shot('67-keep-only', lp);
  await keepOnly.getByRole('button', { name: /^Σειριακός αριθμός/ }).click();
  await lp.locator('section:has-text("Στοιχεία") dd', { hasText: /^8CBFEA9A12F4/ }).waitFor();
  await lp.goto(BASE);
  await lp.locator('a[href^="#/item/"]').filter({ hasText: 'Acme H&T Sensor (2)' }).first().click();
  await lp.getByText('acme-invoice.pdf').waitFor();                                                  // δικό της αντίγραφο του παραστατικού
  await boughtHere.filter({ hasText: /^37,89/ }).waitFor();

  step('ίδια προϊόντα: ένα εγχειρίδιο για όλα, με αναίρεση· η διαγραφή από το ένα δεν το παίρνει από το άλλο');
  const second = lp.url();
  const addManual = async (name) => {
    await lp.getByRole('button', { name: /^(Βρες το ψηφιακό εγχειρίδιο|Προσθήκη ή αναζήτηση άλλου)$/ }).click();
    await lp.getByRole('dialog').locator('input[type=file][accept*="pdf"]').last().setInputFiles({ name, mimeType: 'application/pdf', buffer: PDF_BYTES });
    await lp.getByRole('heading', { name: 'Το ψηφιακό αποθηκεύτηκε' }).waitFor();
  };
  await addManual('sensor.pdf');
  await lp.getByText('Το εγχειρίδιο μπήκε και σε 1 ίδιο προϊόν').waitFor();
  await lp.waitForTimeout(300);
  await shot('72-shared-manual', lp);
  await lp.getByRole('dialog').getByRole('button', { name: 'Όχι ακόμη' }).click();
  await lp.goto(BASE);
  await lp.locator('a[href^="#/item/"]').filter({ hasText: 'Acme H&T Sensor (1)' }).first().click();
  await lp.getByText('sensor.pdf').waitFor();
  const first = lp.url();
  await lp.goto(second);
  await lp.locator('li', { hasText: 'sensor.pdf' }).getByRole('button', { name: /Διαγραφή/ }).click();
  await lp.getByRole('button', { name: 'Σίγουρα;' }).click();
  await lp.getByText('sensor.pdf').waitFor({ state: 'detached' });
  await lp.goto(first);
  await lp.getByText('sensor.pdf').click();                                                           // το αρχείο ανοίγει ακόμη
  await lp.waitForTimeout(500);
  assert.equal(await lp.getByText('Το αρχείο δεν βρέθηκε', { exact: false }).count(), 0);

  step('όρια φωτογραφίας στο iPhone: αυτόματες γωνίες, λοξή φωτογραφία → ίσιο ορθογώνιο');
  const quad = [{ x: 0.22, y: 0.18 }, { x: 0.8, y: 0.28 }, { x: 0.74, y: 0.84 }, { x: 0.15, y: 0.7 }];
  const tilted = Buffer.from((await lp.evaluate((q) => {
    window.__mockCorners = q;
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
    const x = c.getContext('2d'); x.fillStyle = '#444'; x.fillRect(0, 0, 1200, 900);
    const part = (color, pts) => { x.fillStyle = color; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p.x * 1200, p.y * 900)); x.fill(); };
    part('#e02020', q); part('#2040e0', [q[1], q[2], q[3]]);                                          // κόκκινο πάνω αριστερά, μπλε κάτω δεξιά
    x.fillStyle = '#fff'; x.font = 'bold 90px Arial'; x.translate(430, 420); x.rotate(0.17); x.fillText('ACME', 0, 0);
    return c.toDataURL('image/jpeg', 0.95);
  }, quad)).split(',')[1], 'base64');
  await lp.getByRole('button', { name: /^(Προσθήκη|Αλλαγή) φωτογραφίας$/ }).first().click();
  await lp.getByRole('dialog').locator('label:has-text("Από τις φωτογραφίες") input[type=file]').setInputFiles({ name: 'box.jpg', mimeType: 'image/jpeg', buffer: tilted });
  await lp.locator('header img').waitFor();
  await lp.getByRole('button', { name: 'Αλλαγή φωτογραφίας' }).click();
  await lp.getByRole('button', { name: 'Όρια φωτογραφίας' }).click();
  await lp.getByText('Βρήκα τις γωνίες.', { exact: false }).waitFor();
  await lp.waitForTimeout(500);
  await shot('73-auto-corners', lp);
  const rawSrc = await lp.locator('header img').getAttribute('src');
  await lp.getByRole('dialog').getByRole('button', { name: 'Αποθήκευση' }).click();
  await lp.waitForFunction((o) => { const i = document.querySelector('header img'); return i && i.getAttribute('src') !== o; }, rawSrc);
  await lp.waitForTimeout(300);
  await shot('74-flattened', lp);
  const colours = await lp.evaluate(async () => {
    const i = document.querySelector('header img'); await i.decode();
    const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const at = (u, v) => { const [r, , b] = x.getImageData(Math.floor(u * (c.width - 1)), Math.floor(v * (c.height - 1)), 1, 1).data; return r > 150 && b < 90 ? 'κόκκινο' : b > 150 && r < 90 ? 'μπλε' : `${r},${b}`; };
    return [at(0.03, 0.03), at(0.85, 0.03), at(0.03, 0.85), at(0.97, 0.97), at(0.15, 0.97), at(0.97, 0.15)];
  });
  assert.deepEqual(colours, ['κόκκινο', 'κόκκινο', 'κόκκινο', 'μπλε', 'μπλε', 'μπλε']);              // καθόλου γκρι φόντο στις άκρες
  await lp.evaluate(() => { const old = window.__mockCorners; window.__mockCorners = new Promise((r) => { window.__answerCorners = () => r(old); }); });
  await lp.getByRole('button', { name: 'Αλλαγή φωτογραφίας' }).click();
  await lp.getByRole('button', { name: 'Όρια φωτογραφίας' }).click();
  const topLeft = lp.getByRole('button', { name: 'Πάνω αριστερή γωνία' });
  const spot = () => topLeft.getAttribute('style');
  const centre2 = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await lp.getByRole('figure', { name: 'Ισιωμένη φωτογραφία' }).waitFor();
  await lp.getByRole('button', { name: 'Αυτόματα' }).click();
  await topLeft.press('ArrowRight');                                                                 // ο χρήστης πρόλαβε την απάντηση
  const moved = await spot();
  await lp.evaluate(() => window.__answerCorners());
  await lp.waitForTimeout(300);
  assert.equal(await spot(), moved);
  // απλό πάτημα χωρίς σύρσιμο δεν ακυρώνει την εύρεση
  await lp.evaluate(() => { window.__mockCorners = new Promise((r) => { window.__answerCorners = () => r([{ x: 0.3, y: 0.3 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }]); }); });
  await lp.getByRole('button', { name: 'Αυτόματα' }).click();
  const [tx, ty] = await centre2(topLeft), held = await spot();
  await lp.mouse.move(tx, ty); await lp.mouse.down();
  await lp.evaluate(() => window.__answerCorners());
  await lp.waitForTimeout(200);
  assert.equal(await spot(), held);                                                                  // με το δάχτυλο κάτω τίποτα δεν μετακινείται
  await lp.mouse.up();
  await lp.waitForFunction(() => /left: 30%/.test(document.querySelector('[aria-label="Πάνω αριστερή γωνία"]').getAttribute('style')));
  await lp.evaluate(() => { window.__mockCorners = null; });
  await lp.getByRole('button', { name: 'Αυτόματα' }).click();
  await lp.getByText('Δεν βρήκα καθαρές γωνίες.', { exact: false }).waitFor();
  await lp.getByRole('dialog').getByRole('button', { name: 'Κλείσιμο' }).click();
  await lp.goto(second);
  await setModel('H&T Sensor Pro');                                                                   // συμπληρώθηκε αργότερα, ίδιο SKU: το παίρνει κι αυτό
  await lp.getByText('Το εγχειρίδιο υπήρχε ήδη σε ίδιο προϊόν και μπήκε κι εδώ').waitFor();
  await lp.getByText('sensor.pdf').waitFor();
  await lp.getByRole('button', { name: 'Αναίρεση' }).last().click();
  await lp.getByText('sensor.pdf').waitFor({ state: 'detached' });
  await lp.getByRole('button', { name: 'Υπάρχει σε ίδιο προϊόν: βάλ’ το κι εδώ' }).click();             // και με δικό του πάτημα
  await lp.getByText('sensor.pdf').waitFor();
  await itemMenu(lp);
  await lp.getByRole('button', { name: 'Διαγραφή προϊόντος' }).click();
  await lp.getByRole('button', { name: 'Σίγουρα;' }).click();
  await lp.evaluate(() => { window.__mockReceipt = null; });
  await lp.goto(itemUrl);

  step('iOS: γλώσσα συσκευής που δεν έχει η εφαρμογή (γαλλικά) → αναζήτηση εγχειριδίου και σε αυτήν');
  await lp.evaluate(() => localStorage.setItem('mock-languages', JSON.stringify(['fr-FR', 'el-GR'])));
  await lp.reload();
  await setModel('WM5678X');                                                                   // άλλο μοντέλο: το ψηφιακό του προηγούμενου υπάρχει ήδη
  await lp.getByRole('button', { name: /^(Βρες το ψηφιακό εγχειρίδιο|Προσθήκη ή αναζήτηση άλλου)$/ }).click();
  await lp.getByRole('button', { name: 'Εγχειρίδιο στα Γαλλικά' }).waitFor();
  await lp.evaluate(() => localStorage.removeItem('mock-languages'));

  step('αξία αντικατάστασης: εκτίμηση από τον δείκτη, γράφεται μόνο με πάτημα, αναζήτηση τιμής, χωρίς δίκτυο');
  const worth = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'el-GR' });
  const wp = await worth.newPage();
  const outside = [];
  wp.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(BASE)) outside.push(r.url()); });
  await wp.goto(`${BASE}#/import`);
  await wp.locator('label:has-text("Διάλεξε αρχείο CSV") input[type=file]').setInputFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(
    'Προϊόν;Μάρκα;Μοντέλο;Κατηγορία;Τιμή;Ημερομηνία αγοράς\nΠλυντήριο ρούχων;Bosch;WAU28;;500;25/01/2021\nLaptop;Acme;L5;;800;20/05/2019\nΒάζο;;;;60;20/05/2019\n') });
  await wp.getByRole('button', { name: 'Εισαγωγή 3 προϊόντων' }).click();
  await wp.getByRole('link', { name: 'Στη Βιβλιοθήκη' }).click();
  await wp.getByRole('link', { name: /Laptop/ }).first().click();
  await editPurchase(wp);
  await wp.getByText('ένα σημερινό μοντέλο μπορεί να κοστίζει περισσότερο', { exact: false }).waitFor();
  await wp.goto(`${BASE}#/`);
  await wp.getByRole('link', { name: /Πλυντήριο/ }).first().click();
  const hint = wp.getByRole('button', { name: /περίπου \d+/ });
  await editPurchase(wp);
  await hint.waitFor();
  assert.equal(await wp.locator('#w-value').inputValue(), '');
  assert.match(decodeURIComponent(await wp.getByRole('link', { name: 'Βρες τη σημερινή τιμή' }).getAttribute('href')), /Bosch "WAU28" τιμή$/);
  await hint.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await wp.waitForTimeout(300);
  await wp.screenshot({ path: path.join(OUT, '52-replacement.png') });
  const shown = (await hint.innerText()).match(/\d+/)[0];
  await hint.click();
  await wp.waitForFunction((v) => document.querySelector('#w-value').value === v, shown);
  assert.equal(await hint.count(), 0);
  await wp.goto(`${BASE}#/insurance/contents`);
  await wp.getByRole('heading', { name: 'Αξίες περιεχομένου' }).waitFor();
  await expectCount(hint, 1, 'μόνο ο υπολογιστής έχει εκτίμηση: το πλυντήριο έχει αξία, το βάζο δεν έχει δείκτη');
  assert.match(decodeURIComponent(await wp.getByRole('link', { name: 'Βρες τη σημερινή τιμή' }).first().getAttribute('href')), /Acme "L5" τιμή$/);
  await wp.screenshot({ path: path.join(OUT, '53-replacement-list.png'), fullPage: true });
  assert.deepEqual(outside, []);

  step('στατιστικά: αξία, έξοδα, κόστος κατοχής, εγγυήσεις, τι λείπει → Βιβλιοθήκη');
  await wp.goto(`${BASE}#/`);
  await wp.getByRole('link', { name: /Πλυντήριο/ }).first().click();
  await wp.getByText('Ανά έτος κατοχής', { exact: false }).waitFor();                                 // 500 € από το 2021, χωρίς καμία εργασία ακόμη
  await wp.getByRole('region', { name: 'Εργασίες' }).getByRole('button', { name: 'Επισκευή' }).click();
  const repair = wp.getByRole('dialog');
  await repair.getByLabel('Τι', { exact: true }).fill('Αλλαγή αντλίας');
  await repair.getByRole('switch', { name: 'Έχει ήδη γίνει' }).click();
  await repair.getByLabel('Κόστος (προαιρετικά)').fill('80');
  await repair.getByRole('button', { name: 'Αποθήκευση' }).click();
  await wp.getByRole('region', { name: 'Εργασίες' }).getByText('580 €').waitFor();
  await wp.getByRole('link', { name: 'Σπίτι' }).click();
  await wp.getByRole('link', { name: /Στατιστικά/ }).click();
  const region = (name) => wp.getByRole('region', { name });
  await region('Συνολική αξία').getByText('1.380 €').waitFor();                                       // 520 (αξία) + 800 + 60 (τιμές αγοράς)
  await wp.screenshot({ path: path.join(OUT, '55-stats-value.png'), fullPage: true });
  await wp.getByRole('radio', { name: 'Έξοδα' }).click();
  await region('Έξοδα ανά έτος').getByText('Επισκευές 80 €').waitFor();
  await region('Έξοδα ανά έτος').getByText('860 €', { exact: true }).waitFor();                       // 2019: 800 + 60
  await region('Συνολικό κόστος κατοχής').getByText('580 €', { exact: true }).waitFor();
  const perYear = wp.getByRole('figure', { name: 'Έξοδα ανά έτος' });                                       // 2019 … 2026· πάτημα αριστερά → 2019
  await perYear.locator('svg').click({ position: { x: 6, y: 60 } });
  await perYear.locator('figcaption').getByText('860 €').waitFor();
  await wp.screenshot({ path: path.join(OUT, '56-stats-spend.png'), fullPage: true });
  await wp.getByRole('radio', { name: 'Εγγυήσεις' }).click();
  await region('Εγγυήσεις').getByRole('button', { name: /Χωρίς στοιχεία\s*3/ }).waitFor();
  await wp.getByRole('radio', { name: 'Λείπει' }).click();
  await wp.screenshot({ path: path.join(OUT, '57-stats-missing.png'), fullPage: true });
  await region('Προϊόντα στα οποία λείπει').getByRole('button', { name: /Φωτογραφία\s*3/ }).click();
  await wp.getByRole('button', { name: 'Καθαρισμός' }).waitFor();                                      // φίλτρο στη Βιβλιοθήκη
  await expectCount(wp.locator('a[href^="#/item/"]'), 3, 'χωρίς φωτογραφία');
  await wp.goto(`${BASE}#/home/stats`);
  assert.equal(await wp.getByRole('radio', { name: 'Λείπει' }).getAttribute('aria-checked'), 'true');  // θυμάται την καρτέλα

  step('επισκευή ή αλλαγή: ποσοστό της τιμής καινούργιου, παλιές επισκευές, εγγύηση, καταγραφή');
  await wp.goto(`${BASE}#/`);
  await wp.getByRole('link', { name: /Πλυντήριο/ }).first().click();
  await itemMenu(wp);
  await wp.waitForTimeout(300);
  await shot('73-item-menu', wp);
  assert.match(await wp.getByRole('button', { name: 'Δεν το έχω πια' }).evaluate((b) => document.getElementById(b.getAttribute('aria-describedby')).textContent), /Το ιστορικό μένει/);
  await wp.getByRole('button', { name: 'Επισκευή ή αλλαγή;' }).click();
  const choice = wp.getByRole('dialog');
  assert.equal(await choice.getByRole('region', { name: 'Σύγκριση' }).count(), 0);                      // χωρίς προσφορά δεν συγκρίνει
  await choice.getByLabel(/Προσφορά τεχνικού/).fill('130');
  await choice.getByText('Η επισκευή κοστίζει το 25% ενός καινούργιου').waitFor();                      // 130 / 520
  await choice.getByText('Μαζί με τις προηγούμενες επισκευές: 210 €, το 40%.').waitFor();
  await choice.getByText('1 επισκευή ως τώρα').waitFor();
  await choice.getByText('Ως τώρα 80 €').waitFor();
  await choice.getByText('Αυτή 130 €').waitFor();
  assert.equal(await choice.getByText('Δες πρώτα αν καλύπτει τη βλάβη.', { exact: false }).count(), 0);
  await wp.waitForTimeout(300);
  await wp.screenshot({ path: path.join(OUT, '58-repair.png') });
  await choice.getByRole('button', { name: 'Καταγραφή επισκευής' }).click();
  await wp.getByRole('dialog', { name: 'Νέα εργασία' }).getByRole('radio', { name: 'Επισκευή', checked: true }).waitFor();

  step('δεν το έχω πια: φεύγει από παντού, μένει στα παλιά με το ιστορικό του, αναίρεση, επιστροφή');
  const inLibrary = wp.locator('a[href^="#/item/"]');
  const leave = async () => {
    await wp.goto(`${BASE}#/`);
    await wp.getByRole('link', { name: /Πλυντήριο/ }).first().click();
    await itemMenu(wp);
    await wp.getByRole('button', { name: 'Δεν το έχω πια' }).click();
    const s = wp.getByRole('dialog', { name: 'Δεν το έχω πια' });
    assert.equal(await s.getByRole('button', { name: 'Αποθήκευση' }).isDisabled(), true);                 // πρώτα τι έγινε
    await s.getByRole('radio', { name: 'Πουλήθηκε' }).click();
    await s.getByLabel('Πόσο πουλήθηκε').fill('180');
    await s.getByLabel('Σε ποιον (προαιρετικά)').fill('Μαρία');
    return s;
  };
  let leaving = await leave();
  await wp.waitForTimeout(300);
  await wp.screenshot({ path: path.join(OUT, '59-gone-sheet.png') });
  await leaving.getByRole('button', { name: 'Αποθήκευση' }).click();
  await expectCount(inLibrary, 2, 'έφυγε από τη Βιβλιοθήκη');
  await wp.getByRole('button', { name: 'Αναίρεση' }).click();
  await expectCount(inLibrary, 3, 'αναίρεση');
  leaving = await leave();
  await leaving.getByRole('button', { name: 'Αποθήκευση' }).click();
  await expectCount(inLibrary, 2, 'έφυγε ξανά');
  await wp.goto(`${BASE}#/tasks`);
  await wp.getByRole('region', { name: 'Έγιναν' }).getByText('Πλυντήριο ρούχων', { exact: false }).waitFor(); // το ιστορικό κρατά το όνομα
  await wp.goto(`${BASE}#/home/stats`);
  await wp.getByRole('radio', { name: 'Αξία' }).click();
  await region('Συνολική αξία').getByText('860 €').waitFor();                                               // χωρίς τα 520 του πλυντηρίου
  await wp.getByRole('radio', { name: 'Έξοδα' }).click();
  await region('Έξοδα ανά έτος').getByText('Από πωλήσεις: 180 €', { exact: false }).waitFor();
  await region('Έξοδα ανά έτος').getByText('500 €', { exact: true }).waitFor();                             // η αγορά του 2021 έγινε
  await wp.goto(`${BASE}#/home`);
  await wp.getByRole('link', { name: /Παλιά προϊόντα/ }).click();
  await wp.getByText('Από πωλήσεις: 180 €').waitFor();
  await wp.getByRole('link', { name: /Πλυντήριο/ }).click();
  await wp.getByRole('region', { name: 'Δεν το έχω πια' }).getByText('Σε: Μαρία').waitFor();
  await wp.getByRole('region', { name: 'Εργασίες' }).getByText('−180 €').waitFor();
  const canChoose = async () => { await itemMenu(wp); const n = await wp.getByRole('button', { name: 'Επισκευή ή αλλαγή;' }).count(); await wp.getByRole('dialog').getByRole('button', { name: 'Κλείσιμο' }).click(); return n; };
  assert.equal(await canChoose(), 0);
  await wp.screenshot({ path: path.join(OUT, '60-gone-item.png') });
  await wp.getByRole('button', { name: 'Το έχω ξανά' }).click();
  await wp.getByRole('button', { name: 'Κάτι χάλασε;' }).waitFor();
  assert.equal(await canChoose(), 1);
  await wp.goto(`${BASE}#/`);
  await expectCount(inLibrary, 3, 'το έχω ξανά');

  step('συλλεκτικό: εκτιμήσεις με έγγραφο, πορεία αξίας, χωρίς δείκτη τιμών');
  await wp.getByRole('link', { name: /Βάζο/ }).first().click();
  await wp.getByRole('button', { name: 'Επεξεργασία' }).first().click();
  await wp.getByLabel('Κατηγορία').selectOption({ label: 'Συλλεκτικά & τέχνη' });
  const worthIt = region('Εκτιμήσεις αξίας');
  await worthIt.waitFor();
  assert.equal(await canChoose(), 0);
  const appraise = async (amount, date, by, file) => {
    await worthIt.getByRole('button', { name: 'Νέα εκτίμηση', exact: true }).click();
    const s = wp.getByRole('dialog', { name: 'Νέα εκτίμηση' });
    await s.getByLabel('Αξία').fill(amount);
    await s.getByLabel('Πότε').fill(date);
    await s.getByLabel('Ποιος την έκανε (προαιρετικά)').fill(by);
    if (file) { await s.locator('label:has-text("Αρχείο") input[type=file]').setInputFiles(file); await s.getByText('Θα μπει στα «Άλλα έγγραφα».').waitFor(); }
    await s.getByRole('button', { name: 'Αποθήκευση' }).click();
    await s.waitFor({ state: 'detached' });
  };
  await appraise('150', '2026-05-01', 'Οίκος Δοκιμή', { name: 'x.pdf', mimeType: 'application/pdf', buffer: PDF_BYTES });
  await appraise('90', '2022-05-01', 'Παλιός εκτιμητής');                                                  // παλιότερη: δεν αλλάζει τη σημερινή αξία
  await worthIt.getByText('+90 € (+150%)').waitFor();                                                    // 60 → 150
  await worthIt.getByRole('button', { name: /Άνοιγμα Εκτίμηση 2026-05-01.pdf/ }).waitFor();
  await editPurchase(wp);
  assert.equal(await wp.locator('#w-value').count(), 0);
  await donePurchase(wp);
  const course = worthIt.getByRole('figure', { name: 'Πορεία αξίας' });                                      // διάγραμμα: η νεότερη επιλεγμένη, πάτημα αριστερά → η αγορά
  await course.getByText('150 €').waitFor();
  await course.locator('svg').click({ position: { x: 4, y: 40 } });
  await course.getByText(/Αγορά/).waitFor();
  await course.locator('svg').click({ position: { x: 200, y: 40 } });
  await worthIt.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await wp.waitForTimeout(300);
  await wp.screenshot({ path: path.join(OUT, '61-appraisals.png') });
  await wp.goto(`${BASE}#/home/stats`);
  await wp.getByRole('radio', { name: 'Αξία' }).click();
  await region('Πώς άλλαξε η αξία').getByText('+90 € (+150%)').waitFor();
  await region('Συνολική αξία').getByText('1.470 €').waitFor();                                           // 520 + 800 + 150

  step('αγγελία: κείμενο χωρίς προσωπικά στοιχεία, φωτογραφίες, αντιγραφή, και «Πουλήθηκε» με την τιμή της');
  await worth.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  await wp.goto(`${BASE}#/`);
  await wp.getByRole('link', { name: /Πλυντήριο/ }).first().click();
  await itemMenu(wp);
  await wp.getByRole('button', { name: 'Ετοίμασε αγγελία' }).click();
  const ad = wp.getByRole('dialog', { name: 'Ετοίμασε αγγελία' });
  await ad.getByRole('radio', { name: 'Σαν καινούργιο' }).click();
  await ad.getByLabel('Τιμή (EUR)').fill('200');
  await ad.getByLabel('Τι άλλο να ξέρει ο αγοραστής').fill('Παραλαβή από κοντά');
  await ad.locator('label:has-text("Φωτογραφίες") input[type=file]').setInputFiles(files.receipt);
  await ad.getByRole('img', { name: 'Φωτογραφία 1' }).waitFor();
  assert.match(decodeURIComponent(await ad.getByRole('link', { name: 'Δες πόσο πωλούνται μεταχειρισμένα' }).getAttribute('href')), /Bosch "WAU28" μεταχειρισμένο$/);
  await wp.waitForTimeout(300);
  await wp.screenshot({ path: path.join(OUT, '62-listing.png') });
  await ad.getByLabel('Κείμενο', { exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await wp.waitForTimeout(200);
  await wp.screenshot({ path: path.join(OUT, '63-listing-text.png') });
  await ad.getByRole('button', { name: 'Αντιγραφή κειμένου' }).click();
  const copied = (await wp.evaluate(() => navigator.clipboard.readText())).replace(/\u00a0/g, ' ');
  assert.equal(copied, `Πλυντήριο ρούχων · Bosch WAU28\n\nΚατάσταση: Σαν καινούργιο\nΑγορά: 2021\nΕπισκευές: Αλλαγή αντλίας (${new Date().getFullYear()})\n\nΠαραλαβή από κοντά\n\nΤιμή: 200 €`);
  await ad.getByRole('button', { name: 'Πουλήθηκε' }).click();
  const soldNow = wp.getByRole('dialog', { name: 'Δεν το έχω πια' });
  assert.equal(await soldNow.getByLabel('Πόσο πουλήθηκε').inputValue(), '200');
  assert.equal(await soldNow.getByRole('radio', { name: 'Πουλήθηκε' }).getAttribute('aria-checked'), 'true');
  await soldNow.getByRole('button', { name: 'Αποθήκευση' }).click();
  await soldNow.waitFor({ state: 'detached' });

  step('αναφορές: έτος, πωλήσεις, και δική μου με στήλες και φίλτρα που αποθηκεύεται');
  await wp.goto(`${BASE}#/home`);
  await wp.getByRole('link', { name: /^Αναφορές/ }).click();
  const download = async (name) => { const [d] = await Promise.all([wp.waitForEvent('download'), wp.getByRole('button', { name }).click()]); return readFileSync(await d.path(), 'utf8'); };
  const makePdf = async (name) => {
    await wp.getByRole('button', { name }).click();
    const ready = wp.getByRole('dialog', { name: 'Το PDF είναι έτοιμο' });
    await ready.waitFor();
    await ready.getByRole('button', { name: 'Κλείσιμο' }).click();
    await ready.waitFor({ state: 'detached' });
  };
  await makePdf(/^PDF: Ετήσια αναφορά/);
  assert.match(await download(/CSV.*Ετήσια αναφορά/), /Πουλήθηκε/);
  await makePdf(/^PDF: Πωλήσεις/);
  const salesFile = await download(/CSV.*Πωλήσεις/);
  assert.match(salesFile, /WAU28/); assert.match(salesFile, /200/);
  await wp.getByRole('button', { name: 'Νέα αναφορά' }).click();
  const making = wp.getByRole('dialog', { name: 'Νέα αναφορά' });
  await making.getByLabel('Όνομα', { exact: true }).fill('Συλλεκτικά μου');
  for (const c of ['Μάρκα', 'Μοντέλο']) await making.getByRole('button', { name: c, exact: true }).click();       // εκτός
  for (const c of ['Αξία σήμερα', 'Παραστατικό']) await making.getByRole('button', { name: c, exact: true }).click(); // εντός
  await making.getByRole('button', { name: 'Φίλτρα' }).click();
  const narrowing = wp.getByRole('dialog', { name: 'Φίλτρα' });
  await narrowing.getByRole('button', { name: /Συλλεκτικά & τέχνη/ }).click();
  await narrowing.getByRole('button', { name: /Εμφάνιση 1 προϊόντος/ }).click();
  await making.getByText('Η αναφορά έχει 1 προϊόν').waitFor();
  await wp.waitForTimeout(300);
  await wp.screenshot({ path: path.join(OUT, '64-report-new.png') });
  await making.getByRole('button', { name: 'Αποθήκευση' }).click();
  await making.waitFor({ state: 'detached' });
  await wp.reload();
  await region('Οι δικές μου αναφορές').getByText('1 προϊόν · 5 στήλες').waitFor();                         // έμεινε αποθηκευμένη
  const mineFile = await download(/CSV.*Συλλεκτικά μου/);
  assert.match(mineFile, /Βάζο/); assert.match(mineFile, /150/); assert.doesNotMatch(mineFile, /WAU28/);
  await makePdf('PDF: Συλλεκτικά μου');
  await wp.evaluate(() => window.scrollTo(0, 0));
  await wp.waitForTimeout(200);
  await wp.screenshot({ path: path.join(OUT, '65-reports.png'), fullPage: true });
  await worth.close();

  step('εισαγωγή PDF στη σάρωση — web (χωρίς PDFKit): από το όνομα του αρχείου');
  const pc = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'el-GR' });
  const pp = await pc.newPage();
  watch(pp);
  await pp.goto(`${BASE}#/scan`);
  await pp.locator('label:has-text("Εισαγωγή PDF") input[type=file]').setInputFiles(path.join(OUT, 'Bosch-WAU28PH9BY-manual.pdf'));
  await pp.getByRole('heading', { name: 'Τι βρήκαμε' }).waitFor({ timeout: 30_000 });
  assert.equal(await pp.locator('#sc-brand').inputValue(), 'Bosch');
  assert.equal(await pp.locator('#sc-model').inputValue(), 'WAU28PH9BY');
  await pp.getByRole('button', { name: /Αποθήκευση/ }).click();
  await pp.getByText('Bosch-WAU28PH9BY-manual.pdf').waitFor();

  step('αγγλικά');
  const en = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-GB' });
  const ep = await en.newPage();
  watch(ep);
  await ep.goto(BASE);
  await ep.getByRole('heading', { name: 'Library' }).waitFor();
  await shot('16-english', ep);

}

try {
  // ---------- κινητό ----------
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'el-GR', acceptDownloads: true });
  await phone.route(PDF_URL, (r) => r.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF_BYTES }));
  const page = await phone.newPage();
  watch(page);
  await page.goto(BASE);

  stepOf('web')('κενή βιβλιοθήκη');
  await page.getByRole('heading', { name: 'Ξεκίνα με το πρώτο σου έντυπο' }).waitFor();
  await shot('01-empty', page);
  // αντίγραφο χωρίς κανένα προϊόν: αρκεί μια εργασία
  const canExport = async () => { await page.goto(`${BASE}#/settings`); return page.getByRole('button', { name: 'Εξαγωγή' }).isEnabled(); };
  assert.equal(await canExport(), false);
  await page.goto(`${BASE}#/tasks`);
  await page.getByRole('button', { name: 'Νέα εργασία' }).click();
  await page.getByLabel('Τι', { exact: true }).fill('Δοκιμή');
  await page.getByRole('button', { name: 'Αποθήκευση' }).click();
  await page.getByRole('link', { name: /^Δοκιμή/ }).waitFor();
  assert.equal(await canExport(), true);
  await page.goto(`${BASE}#/tasks`);
  await page.getByRole('link', { name: /^Δοκιμή/ }).click();
  await page.getByRole('button', { name: 'Διαγραφή εργασίας' }).click();
  await page.getByRole('button', { name: 'Σίγουρα;' }).click();
  await page.getByRole('heading', { name: 'Εργασίες' }).waitFor();
  assert.equal(await canExport(), false);
  await page.goto(`${BASE}#/`);
  const files = await makeImages(page);
  await Promise.all([webFlow(page, files), iosFlow(files)]);

  assert.deepEqual(errors, [], 'σφάλματα κονσόλας');
  console.log(`\nOK — στιγμιότυπα στο ${OUT}`);
} catch (e) {
  console.error('\nΑΠΟΤΥΧΙΑ:', e.message);
  // στιγμιότυπο κάθε ανοιχτής σελίδας τη στιγμή της αποτυχίας
  let n = 0;
  for (const ctx of browser.contexts()) for (const p of ctx.pages()) await p.screenshot({ path: path.join(OUT, `fail-${++n}.png`), fullPage: true }).catch(() => {});
  if (errors.length) console.error('σφάλματα κονσόλας:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  stop();
}
