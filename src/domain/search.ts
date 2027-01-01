/**
 * Αναζήτηση και φίλτρα πάνω στη βιβλιοθήκη — όλα στη μνήμη, καθαρές συναρτήσεις.
 *
 * Κάθε λέξη της αναζήτησης πρέπει να ταιριάζει κάπου στο προϊόν (ΚΑΙ). Ταίριασμα, από το ισχυρότερο:
 * ίδια λέξη → αρχή λέξης → μέσα σε λέξη → ένα λάθος πληκτρολόγησης. Αγνοούνται τόνοι/κεφαλαία· ελληνική λέξη βρίσκεται
 * και με λατινικούς χαρακτήρες («psyg» → «Ψυγείο»)· κωδικοί μοντέλου βρίσκονται και χωρίς παύλες/κενά («rb34» → «RB-34 T»).
 */
import { groupOf, type GroupId } from './groups';
import { categoryById, type CategoryId } from './categories';
import { displayName, hasDigitalManual, hasReceipt, type Item } from './model';
import { roomLabeler, sameRoom } from './rooms';
import { isMissing, missingKinds, type Missing } from './missing';
import { field as f, matchFields, queryWords, type Field } from './match';
import { fold } from './text';
import { warrantyInfo, type WarrantyState } from './warranty';
import type { IsoDate } from './dates';

export type YesNo = 'any' | 'yes' | 'no';
export interface Filters {
  categories: CategoryId[];
  warranty: WarrantyState[];
  manual: YesNo;
  receipt: YesNo;
  paper: 'any' | 'kept' | 'recycled';
  /** ομάδες (μεγάλες / μικρές συσκευές …) — η ομάδα του χρήστη ή η πρόταση (domain/groups) */
  groups: GroupId[];
  /** μάρκες ως brandKey (χωρίς κεφαλαία/κενά: «BOSCH» και «Bosch» είναι η ίδια) */
  brands: string[];
  rooms: string[];
  tags: string[];
  /** στοιχεία που λείπουν (domain/missing)· εγχειρίδιο και παραστατικό έχουν δικό τους φίλτρο */
  missing: Missing[];
}

/** Κλειδί μάρκας για φίλτρα και ομαδοποίηση. */
export const brandKey = (brand: string): string => brand.trim().toLocaleLowerCase('el').replace(/\s+/g, ' ');
export const NO_FILTERS: Filters = { categories: [], warranty: [], manual: 'any', receipt: 'any', paper: 'any', groups: [], brands: [], rooms: [], tags: [], missing: [] };
export const activeFilterCount = (f: Filters): number =>
  f.categories.length + f.groups.length + f.warranty.length + f.brands.length + f.rooms.length + f.tags.length + f.missing.length + +(f.manual !== 'any') + +(f.receipt !== 'any') + +(f.paper !== 'any');

export const sorts = ['relevance', 'recent', 'name', 'brand', 'bought', 'warranty'] as const;
export type Sort = (typeof sorts)[number];

interface Entry { item: Item; fields: Field[]; compact: string; name: string }
export interface SearchIndex { entries: Entry[]; compare: (a: string, b: string) => number }
/** Η γλώσσα του χρήστη: σειρά των ονομάτων και ετικέτες κατηγοριών όπως τις βλέπει στην οθόνη. */
export interface SearchLanguage { compare: (a: string, b: string) => number; label: (text: string) => string }

const compactOf = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, '');

/** Ευρετήριο: φτιάχνεται μία φορά ανά αλλαγή της βιβλιοθήκης, όχι σε κάθε πλήκτρο. */
export function buildIndex(items: Item[], language: SearchLanguage): SearchIndex {
  return {
    compare: language.compare,
    entries: items.filter((i) => !i.deleted).map((item) => {
      return {
        item,
        name: displayName(item),
        compact: [item.model, item.serial, item.ean ?? '', item.sku ?? ''].map(compactOf).filter(Boolean).join(' '),
        fields: [
          f(item.name, 5), f(item.model, 5), f(item.brand, 4),
          f(item.tags.join(' '), 3), f(item.serial, 3), f(item.ean ?? '', 3), f(item.sku ?? '', 3),
          f(language.label(categoryById(item.category).label), 2), f(item.room, 2), f(item.purchase.store ?? '', 2),
          f(item.notes, 1.5), f(item.warranty.note ?? '', 1),
          f(item.links.map((l) => l.title).join(' '), 1), f(item.attachments.map((a) => a.name).join(' '), 1),
          f(item.ocrText ?? '', 0.5),
        ].filter((x) => x.tokens.length),
      };
    }),
  };
}

/** Βαθμός συνάφειας ενός προϊόντος για την αναζήτηση· 0 = δεν ταιριάζει. */
function score(e: Entry, qTokens: string[], qCompact: string): number {
  let total = matchFields(e.fields, qTokens);
  // κωδικός γραμμένος με άλλα διαχωριστικά: «rb 34 t» ↔ «RB34T»
  if (total === 0 && qCompact.length >= 3 && e.compact.includes(qCompact)) total = 3;
  return total;
}

const yesNo = (want: YesNo, has: boolean) => want === 'any' || (want === 'yes') === has;

/** Ομάδες φίλτρων: μέσα στην ομάδα Ή, μεταξύ ομάδων ΚΑΙ. `skip`: ομάδα που αγνοείται (για τα πλήθη των επιλογών της). */
function passes(i: Item, f: Filters, todayIso: IsoDate, skip?: keyof Filters): boolean {
  if (skip !== 'categories' && f.categories.length && !f.categories.includes(i.category)) return false;
  if (skip !== 'warranty' && f.warranty.length && !f.warranty.includes(warrantyInfo(i, todayIso).state)) return false;
  if (skip !== 'manual' && !yesNo(f.manual, hasDigitalManual(i))) return false;
  if (skip !== 'receipt' && !yesNo(f.receipt, hasReceipt(i))) return false;
  if (skip !== 'paper' && f.paper !== 'any' && i.paper !== f.paper) return false;
  if (skip !== 'groups' && f.groups.length && !f.groups.includes(groupOf(i) as GroupId)) return false;
  if (skip !== 'brands' && f.brands.length && !f.brands.includes(brandKey(i.brand))) return false;
  if (skip !== 'rooms' && f.rooms.length && !f.rooms.some((r) => sameRoom(r, i.room))) return false;
  if (skip !== 'tags' && f.tags.length && !f.tags.some((t) => i.tags.includes(t))) return false;
  if (skip !== 'missing' && f.missing.length && !f.missing.some((k) => isMissing(i, k))) return false;
  return true;
}

function matching(index: SearchIndex, query: string): { e: Entry; s: number }[] {
  const qTokens = queryWords(query);
  if (!qTokens.length) return index.entries.map((e) => ({ e, s: 0 }));
  const qCompact = compactOf(query);
  const out: { e: Entry; s: number }[] = [];
  for (const e of index.entries) { const s = score(e, qTokens, qCompact); if (s > 0) out.push({ e, s }); }
  return out;
}

export interface SearchParams { query: string; filters: Filters; sort: Sort; today: IsoDate }

export function search(index: SearchIndex, p: SearchParams): Item[] {
  const hits = matching(index, p.query).filter(({ e }) => passes(e.item, p.filters, p.today));
  const recent = (a: Entry, b: Entry) => b.item.updatedAt - a.item.updatedAt;
  const sort = p.sort === 'relevance' && !p.query.trim() ? 'recent' : p.sort;
  hits.sort((a, b) => {
    if (sort === 'relevance') return b.s - a.s || recent(a.e, b.e);
    if (sort === 'name') return index.compare(a.e.name, b.e.name) || recent(a.e, b.e);
    // χωρίς μάρκα ή ημερομηνία: στο τέλος
    if (sort === 'brand') { const x = a.e.item.brand.trim(), y = b.e.item.brand.trim(); return Number(!x) - Number(!y) || index.compare(x, y) || index.compare(a.e.name, b.e.name); }
    if (sort === 'bought') return (b.e.item.purchase.date ?? '').localeCompare(a.e.item.purchase.date ?? '') || recent(a.e, b.e);
    if (sort === 'warranty') {
      // πρώτα όσα λήγουν νωρίτερα (και δεν έχουν λήξει), μετά τα ληγμένα, τελευταία όσα δεν έχουν εγγύηση
      const key = (e: Entry) => { const w = warrantyInfo(e.item, p.today); return w.daysLeft === null ? Infinity : w.daysLeft < 0 ? 1e9 - w.daysLeft : w.daysLeft; };
      return key(a.e) - key(b.e) || recent(a.e, b.e);
    }
    return recent(a.e, b.e);
  });
  return hits.map((h) => h.e.item);
}

export interface Facets {
  total: number;
  categories: Map<CategoryId, number>;
  warranty: Map<WarrantyState, number>;
  manual: { yes: number; no: number };
  receipt: { yes: number; no: number };
  paper: { kept: number; recycled: number };
  groups: Map<GroupId, number>;
  /** brandKey → πλήθος και η πιο συχνή γραφή της μάρκας για την οθόνη */
  brands: Map<string, { label: string; n: number }>;
  rooms: Map<string, number>;
  tags: Map<string, number>;
  missing: Map<Missing, number>;
}

/** Πόσα προϊόντα θα έδινε κάθε επιλογή φίλτρου (με την τρέχουσα αναζήτηση και τα φίλτρα των ΑΛΛΩΝ ομάδων). */
export function facets(index: SearchIndex, p: Omit<SearchParams, 'sort'>): Facets {
  const items = matching(index, p.query).map((h) => h.e.item);
  const inc = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1);
  const only = (skip: keyof Filters) => items.filter((i) => passes(i, p.filters, p.today, skip));
  const out: Facets = {
    total: items.filter((i) => passes(i, p.filters, p.today)).length,
    categories: new Map(), warranty: new Map(), manual: { yes: 0, no: 0 }, receipt: { yes: 0, no: 0 },
    paper: { kept: 0, recycled: 0 }, groups: new Map(), brands: new Map(), rooms: new Map(), tags: new Map(), missing: new Map(),
  };
  for (const i of only('categories')) inc(out.categories, i.category);
  for (const i of only('warranty')) inc(out.warranty, warrantyInfo(i, p.today).state);
  for (const i of only('manual')) out.manual[hasDigitalManual(i) ? 'yes' : 'no']++;
  for (const i of only('receipt')) out.receipt[hasReceipt(i) ? 'yes' : 'no']++;
  for (const i of only('paper')) out.paper[i.paper]++;
  for (const i of only('groups')) { const g = groupOf(i); if (g) inc(out.groups, g); }
  const spellings = new Map<string, Map<string, number>>();
  for (const i of only('brands')) {
    const k = brandKey(i.brand);
    if (!k) continue;
    const b = out.brands.get(k) ?? { label: '', n: 0 };
    out.brands.set(k, { ...b, n: b.n + 1 });
    inc(spellings.get(k) ?? spellings.set(k, new Map()).get(k)!, i.brand.trim());
  }
  for (const [k, m] of spellings) out.brands.get(k)!.label = [...m.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  const inRooms = only('rooms'), room = roomLabeler(index.entries.map((e) => e.item.room));
  for (const i of inRooms) if (i.room.trim()) inc(out.rooms, room(i.room));
  for (const i of only('tags')) for (const t of i.tags) inc(out.tags, t);
  for (const i of only('missing')) for (const k of missingKinds) if (isMissing(i, k)) inc(out.missing, k);
  return out;
}
