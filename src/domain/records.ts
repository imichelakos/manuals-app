/**
 * Εγγραφές της βιβλιοθήκης: ό,τι αποθηκεύεται, κρυπτογραφείται, μπαίνει στο αντίγραφο ασφαλείας και συγχρονίζεται με τους
 * ΙΔΙΟΥΣ κανόνες, όποιο κι αν είναι το είδος του. Κάθε είδος έχει `id`, `updatedAt`, `deleted` (ταφόπλακα) και κρατά τα
 * αρχεία του στο `attachments` — από εκεί μαθαίνει το καθάρισμα ποια αρχεία χρησιμοποιούνται.
 *
 * Το προϊόν (Item) δεν έχει πεδίο `type`: έτσι τα δεδομένα και τα αντίγραφα από πριν μένουν όπως είναι. Κάθε άλλο είδος
 * έχει. Είδος που αυτή η έκδοση δεν γνωρίζει (από νεότερη) διατηρείται ακέραιο αντί να χαθεί, μαζί με τα αρχεία του.
 *
 * Νέο είδος: σχήμα με σταθερό `type` στο SCHEMAS, και όψη στο data (όπως το data/library για τα προϊόντα).
 */
import { z } from 'zod';
import { idSchema, itemSchema, type Item } from './model';
import { damageSchema, type Damage } from './damage';
import { estimateSchema, type Estimate } from './estimate';
import { taskSchema, type Task } from './task';
import { floorSchema, type Floor } from './floor';
import { technicianSchema, type Technician } from './technician';
import { policySchema, type Policy } from './policy';
import { reportSchema, type Report } from './report';

const foreignSchema = z.looseObject({
  id: idSchema,
  type: z.string().min(1).max(40),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  attachments: z.array(z.looseObject({ blobId: idSchema, thumbId: idSchema.optional(), original: z.looseObject({ blobId: idSchema }).optional(), mime: z.string().max(100) })).max(500).optional(),
});
/** Εγγραφή άγνωστου είδους: μόνο ό,τι χρειάζονται οι κοινοί κανόνες, τα υπόλοιπα πεδία περνούν όπως ήρθαν. */
export type ForeignRecord = z.infer<typeof foreignSchema>;
export type LibraryRecord = Item | Policy | Estimate | Damage | Task | Floor | Technician | Report | ForeignRecord;

/** Τα είδη που γνωρίζει αυτή η έκδοση, εκτός από το προϊόν. */
const SCHEMAS = new Map<unknown, z.ZodType<LibraryRecord>>([['policy', policySchema], ['estimate', estimateSchema], ['damage', damageSchema], ['task', taskSchema], ['floor', floorSchema], ['technician', technicianSchema], ['report', reportSchema]]);

export const isItem = (r: LibraryRecord): r is Item => !('type' in r);
export const isPolicy = (r: LibraryRecord): r is Policy => 'type' in r && r.type === 'policy';
export const isEstimate = (r: LibraryRecord): r is Estimate => 'type' in r && r.type === 'estimate';
export const isDamage = (r: LibraryRecord): r is Damage => 'type' in r && r.type === 'damage';
export const isTask = (r: LibraryRecord): r is Task => 'type' in r && r.type === 'task';
export const isFloor = (r: LibraryRecord): r is Floor => 'type' in r && r.type === 'floor';
export const isTechnician = (r: LibraryRecord): r is Technician => 'type' in r && r.type === 'technician';
export const isReport = (r: LibraryRecord): r is Report => 'type' in r && r.type === 'report';

/** Έλεγχος εγγραφής που έρχεται από δίσκο, αντίγραφο ή συγχρονισμό. null: άκυρη. */
export function parseRecord(raw: unknown): LibraryRecord | null {
  const schema: z.ZodType<LibraryRecord> = typeof raw === 'object' && raw !== null && 'type' in raw ? SCHEMAS.get(raw.type) ?? foreignSchema : itemSchema;
  const p = schema.safeParse(raw);
  return p.success ? p.data : null;
}
