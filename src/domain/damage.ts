/**
 * Μια ζημιά στο σπίτι και όσα έπαθαν ζημιά, για τη δήλωση στην ασφαλιστική. Κάθε γραμμή κρατά δικό της όνομα και ποσό: η
 * δήλωση δεν αλλάζει αν αργότερα διορθωθεί ή διαγραφεί το προϊόν· το `itemId` χρειάζεται για τα παραστατικά του.
 */
import { z } from 'zod';
import { CURRENCY_CODE } from './currency';
import { addDays, daysBetween, today, type IsoDate } from './dates';
import type { InsuranceRules } from './insuranceRules';
import { attachmentSchema, idSchema, isoDate, newId, short } from './model';

export const damageKinds = ['fire', 'water', 'theft', 'other'] as const;
export type DamageKind = (typeof damageKinds)[number];

const lineSchema = z.object({ id: idSchema, itemId: idSchema.optional(), name: short, amount: z.number().nonnegative().max(1_000_000_000).optional() });
export type DamageLine = z.infer<typeof lineSchema>;

export const damageSchema = z.object({
  id: idSchema,
  type: z.literal('damage'),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  kind: z.enum(damageKinds),
  /** πότε έγινε γνωστή η ζημιά: από εδώ μετρά η προθεσμία */
  date: isoDate,
  policyId: idSchema.optional(),
  description: z.string().max(5000),
  /** πότε ειδοποιήθηκε η ασφαλιστική */
  notified: isoDate.optional(),
  currency: z.string().regex(CURRENCY_CODE).optional(),
  lines: z.array(lineSchema).max(1000),
  attachments: z.array(attachmentSchema).max(200),
});
export type Damage = z.infer<typeof damageSchema>;

export const emptyDamage = (now: number = Date.now()): Damage =>
  ({ id: newId(), type: 'damage', createdAt: now, updatedAt: now, kind: 'water', date: today(new Date(now)), description: '', lines: [], attachments: [] });

export const damageTotal = (d: Pick<Damage, 'lines'>): number => Math.round(d.lines.reduce((n, l) => n + (l.amount ?? 0), 0) * 100) / 100;

/** Πόσες ημέρες μένουν για την ειδοποίηση (αρνητικό: πέρασε), ή null αν έγινε ήδη ή δεν ξέρουμε τον κανόνα της χώρας. */
export function noticeLeft(d: Pick<Damage, 'date' | 'notified'>, rules: InsuranceRules, todayIso: IsoDate): number | null {
  const last = rules.noticeDays === undefined || d.notified ? null : addDays(d.date, rules.noticeDays);
  return last ? daysBetween(todayIso, last) : null;
}
