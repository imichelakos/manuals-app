/** Οι λέξεις όλων των γλωσσών μαζί. Νέα γλώσσα: ένα αρχείο `<code>.ts` και μια θέση εδώ. */
import type { CategoryId } from '../categories';
import type { GroupId } from '../groups';
import type { ImportField } from '../productImport';
import type { Lexicon, ReceiptWords } from './types';
import { el } from './el';
import { en } from './en';
import { fr } from './fr';
import { de } from './de';
import { it } from './it';
import { es } from './es';

export const LEXICONS = { el, en, fr, de, it, es } satisfies Record<string, Lexicon>;
const all: Lexicon[] = Object.values(LEXICONS);
/** κάθε λέξη μία φορά: κοινή σε δύο γλώσσες δεν μετρά διπλά */
const union = (pick: (l: Lexicon) => string[] | undefined): string[] => [...new Set(all.flatMap((l) => pick(l) ?? []))];

export const receiptWords = (key: keyof ReceiptWords): string[] => union((l) => l.receipt[key]);
export const categoryWords = (id: CategoryId): string[] => union((l) => l.categories?.[id]);
export const groupWords = (id: GroupId): string[] => union((l) => l.groups?.[id]);
export const COOLING = union((l) => l.cooling);
export const LAMPS = union((l) => l.lamps);

let columns: Map<string, ImportField> | null = null;
/** Τίτλος στήλης → πεδίο προϊόντος, σε όλες τις γλώσσες. */
export const columnFields = (): Map<string, ImportField> =>
  (columns ??= new Map(all.flatMap((l) => Object.entries(l.columns ?? {}) as [ImportField, string[]][]).flatMap(([field, titles]) => titles.map((title) => [title, field] as const))));
