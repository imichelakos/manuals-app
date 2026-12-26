/** Περιεχόμενο των εγγράφων για την ασφαλιστική, στη γλώσσα της εφαρμογής: φάκελος περιεχομένου και δήλωση ζημιάς. */
import type { Coverage, ValueLine } from '@/domain/coverage';
import { toCsv, type CsvCell } from '@/domain/csv';
import { damageTotal, type Damage, type DamageKind } from '@/domain/damage';
import { DEFAULT_CURRENCY } from '@/domain/currency';
import type { IsoDate } from '@/domain/dates';
import type { Estimate } from '@/domain/estimate';
import { displayName, hasReceipt, type Item } from '@/domain/model';
import type { Policy } from '@/domain/policy';
import { fmtDate, fmtMoney, getLang, locale, t } from '@/i18n';
import type { PdfAppendix, PdfBlock, PdfSpec } from '@/services/pdf/writer';
import type { StoredAppendix } from '@/services/pdf/build';

export const damageKindLabel = (k: DamageKind): string => ({ fire: t('Φωτιά'), water: t('Νερό'), theft: t('Κλοπή'), other: t('Άλλο') })[k];

const nameOf = (i: Item) => displayName(i) || t('Χωρίς όνομα');
/** «Bosch WAU28 · S/N 123»: ό,τι δεν υπάρχει ήδη στο όνομα */
const detailOf = (i: Item) => [i.name.trim() ? [i.brand, i.model].filter(Boolean).join(' ') : '', i.serial && `S/N ${i.serial}`].filter(Boolean).join(' · ');
const yesNo = (v: boolean) => (v ? t('Ναι') : t('Όχι'));
const filled = (rows: [string, string | undefined][]) => rows.filter((r): r is [string, string] => !!r[1]?.trim());

function policyBlocks(policies: Policy[], withAmounts: boolean): PdfBlock[] {
  return policies.flatMap((p): PdfBlock[] => {
    const money = (n: number | undefined) => (n === undefined ? undefined : fmtMoney(n, p.currency ?? DEFAULT_CURRENCY));
    const rows = filled([[t('Εταιρεία'), p.company], [t('Αριθμός συμβολαίου'), p.number], [t('Λήξη'), p.until && fmtDate(p.until)],
      ...(withAmounts ? [[t('Κεφάλαιο περιεχομένου'), money(p.contents)], [t('Απαλλαγή'), money(p.deductible)]] as [string, string | undefined][] : [])]);
    return rows.length ? [{ type: 'heading', text: t('Ασφαλιστήριο') }, { type: 'rows', rows }] : [];
  });
}

/** Παραστατικά προϊόντων ως παράρτημα· ο αύξων αριθμός κάνει κάθε λεζάντα μοναδική. */
export const receiptAppendix = (items: Item[]): StoredAppendix[] =>
  items.flatMap((i) => i.attachments.filter((a) => a.kind === 'receipt').map((attachment) => ({ name: nameOf(i), attachment })))
    .map(({ name, attachment }, n) => ({ caption: t('Παραστατικό {n}: {name}', { n: n + 1, name }), attachment }));

const attachedBlocks = (files: PdfAppendix[]): PdfBlock[] => (files.length
  ? [{ type: 'heading', text: t('Συνημμένα') }, { type: 'text', text: files.map((f) => f.caption).join('\n') }] : []);

/* ---------- φάκελος περιεχομένου ---------- */

export interface DossierInput { coverage: Coverage; estimates: Estimate[]; policies: Policy[]; today: IsoDate }

const valueText = (l: ValueLine, c: Coverage) =>
  l.source === 'none' ? '—' : l.source === 'other-currency' ? t('άλλο νόμισμα') : `${fmtMoney(l.amount, c.currency)}${l.source === 'purchase' ? ' *' : ''}`;
const inRoom = (c: Coverage, room: string) => c.lines.filter((l) => l.included && l.item.room.trim() === room);

export function dossierSpec({ coverage: c, estimates, policies, today }: DossierInput, files: PdfAppendix[]): PdfSpec {
  const title = t('Περιεχόμενο κατοικίας');
  const columns = [
    { title: t('Προϊόν'), width: 0.42 }, { title: t('Αγορά'), width: 0.2 }, { title: t('Παραστατικό'), width: 0.16 }, { title: t('Αξία'), width: 0.22, right: true },
  ];
  const known = estimates.filter((e) => e.amount !== undefined && (e.currency ?? DEFAULT_CURRENCY) === c.currency);
  const blocks: PdfBlock[] = [
    { type: 'title', text: title, sub: fmtDate(today) },
    ...policyBlocks(policies, true),
    { type: 'heading', text: t('Σύνοψη') },
    { type: 'table', columns: [{ title: t('Χώρος'), width: 0.5 }, { title: t('Προϊόντα'), width: 0.2, right: true }, { title: t('Αξία'), width: 0.3, right: true }],
      rows: [...c.rooms.map((r) => [r.room || t('Χωρίς χώρο'), String(r.count), fmtMoney(r.amount, c.currency)]),
        ...(c.estimates > 0 ? [[t('Εκτιμήσεις'), '', fmtMoney(c.estimates, c.currency)]] : [])],
      total: [t('Σύνολο'), String(c.rooms.reduce((n, r) => n + r.count, 0)), fmtMoney(c.total, c.currency)] },
    ...c.rooms.flatMap((r): PdfBlock[] => [
      { type: 'heading', text: r.room || t('Χωρίς χώρο') },
      { type: 'table', columns, rows: inRoom(c, r.room).map((l) => [
        [nameOf(l.item), detailOf(l.item)].filter(Boolean).join('\n'),
        [l.item.purchase.date && fmtDate(l.item.purchase.date), l.item.purchase.store].filter(Boolean).join('\n') || '—',
        yesNo(hasReceipt(l.item)), valueText(l, c)]) },
    ]),
    ...(known.length ? [{ type: 'heading', text: t('Εκτιμήσεις') } as const,
      { type: 'table', columns: [{ title: t('Περιγραφή'), width: 0.7 }, { title: t('Αξία'), width: 0.3, right: true }], rows: known.map((e) => [e.name || t('Εκτίμηση'), fmtMoney(e.amount!, c.currency)]) } as const] : []),
    { type: 'note', text: [t('Οι αξίες είναι δηλώσεις του κατόχου: κόστος αντικατάστασης με καινούργιο.'), c.fromPurchase > 0 ? t('* Τιμή αγοράς.') : ''].filter(Boolean).join(' ') },
  ];
  return { title, lang: getLang(), blocks, appendix: files, footer: title };
}

const decimalComma = () => new Intl.NumberFormat(locale()).format(1.5).includes(',');
const csvBlob = (rows: CsvCell[][]) => new Blob([toCsv(rows, decimalComma())], { type: 'text/csv;charset=utf-8' });

export function dossierCsv({ coverage: c, estimates }: DossierInput): Blob {
  return csvBlob([
    [t('Χώρος'), t('Προϊόν'), t('Μάρκα'), t('Μοντέλο'), t('Σειριακός αριθμός'), t('Ημερομηνία αγοράς'), t('Κατάστημα'), t('Παραστατικό'), t('Αξία'), t('Νόμισμα'), t('Βάση αξίας')],
    ...c.rooms.flatMap((r) => inRoom(c, r.room).map((l): CsvCell[] => {
      const i = l.item, own = l.source === 'replacement' || l.source === 'purchase';
      return [r.room, nameOf(i), i.brand, i.model, i.serial, i.purchase.date, i.purchase.store, yesNo(hasReceipt(i)), own ? l.amount : undefined, own ? c.currency : undefined,
        l.source === 'replacement' ? t('Αντικατάσταση') : l.source === 'purchase' ? t('Τιμή αγοράς') : undefined];
    })),
    ...estimates.filter((e) => e.amount !== undefined).map((e): CsvCell[] => ['', e.name || t('Εκτίμηση'), '', '', '', undefined, undefined, undefined, e.amount, e.currency ?? DEFAULT_CURRENCY, t('Εκτίμηση')]),
  ]);
}

/* ---------- δήλωση ζημιάς ---------- */

export interface DamageInput { damage: Damage; items: Item[]; policy: Policy | undefined; today: IsoDate }

export function damageSpec({ damage: d, items, policy, today }: DamageInput, files: PdfAppendix[]): PdfSpec {
  const title = t('Δήλωση ζημιάς');
  const currency = d.currency ?? DEFAULT_CURRENCY;
  const itemOf = (id: string | undefined) => items.find((i) => i.id === id);
  const blocks: PdfBlock[] = [
    { type: 'title', text: title, sub: fmtDate(today) },
    ...policyBlocks(policy ? [policy] : [], false),
    { type: 'heading', text: t('Η ζημιά') },
    { type: 'rows', rows: filled([[t('Αιτία'), damageKindLabel(d.kind)], [t('Έγινε γνωστή'), fmtDate(d.date)], [t('Ειδοποιήθηκε η ασφαλιστική'), d.notified && fmtDate(d.notified)]]) },
    ...(d.description.trim() ? [{ type: 'gap' } as const, { type: 'text', text: d.description.trim() } as const] : []),
    ...(d.lines.length ? [{ type: 'heading', text: t('Τι έπαθε ζημιά') } as const,
      { type: 'table', columns: [{ title: t('Τι'), width: 0.42 }, { title: t('Αγορά'), width: 0.2 }, { title: t('Παραστατικό'), width: 0.16 }, { title: t('Αξία'), width: 0.22, right: true }],
        rows: d.lines.map((l) => { const i = itemOf(l.itemId); return [
          [l.name || t('Χωρίς όνομα'), i && detailOf(i)].filter(Boolean).join('\n'), i?.purchase.date ? fmtDate(i.purchase.date) : '—',
          yesNo(!!i && hasReceipt(i)), l.amount === undefined ? '—' : fmtMoney(l.amount, currency)]; }),
        total: [t('Σύνολο'), '', '', fmtMoney(damageTotal(d), currency)] } as const] : []),
    ...attachedBlocks(files),
  ];
  return { title: `${title} ${fmtDate(d.date)}`, lang: getLang(), blocks, appendix: files, footer: title };
}

export function damageAppendix({ damage: d, items }: DamageInput): StoredAppendix[] {
  const affected = d.lines.flatMap((l) => items.find((i) => i.id === l.itemId) ?? []);
  return [...d.attachments.map((attachment, n) => ({ caption: t('Φωτογραφία ή έγγραφο ζημιάς {n}', { n: n + 1 }), attachment })), ...receiptAppendix(affected)];
}

export function damageCsv({ damage: d, items }: DamageInput): Blob {
  return csvBlob([
    [t('Τι'), t('Μάρκα'), t('Μοντέλο'), t('Σειριακός αριθμός'), t('Ημερομηνία αγοράς'), t('Κατάστημα'), t('Παραστατικό'), t('Αξία'), t('Νόμισμα')],
    ...d.lines.map((l): CsvCell[] => { const i = items.find((x) => x.id === l.itemId); return [l.name, i?.brand, i?.model, i?.serial, i?.purchase.date, i?.purchase.store, yesNo(!!i && hasReceipt(i)), l.amount, l.amount === undefined ? undefined : d.currency ?? DEFAULT_CURRENCY]; }),
  ]);
}
