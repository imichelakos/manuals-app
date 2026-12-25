/**
 * Ασφαλιστήριο κατοικίας: ό,τι χρειάζεται κάποιος όταν το ψάχνει (εταιρεία, αριθμός, λήξη, τηλέφωνο ζημιών) και τα ποσά
 * του συμβολαίου για το περιεχόμενο. Μόνο όσα γράφει το συμβόλαιο· η εφαρμογή δεν συμβουλεύει τι να ασφαλιστεί.
 */
import { z } from 'zod';
import { CURRENCY_CODE } from './currency';
import { daysBetween, type IsoDate } from './dates';
import { attachmentSchema, idSchema, isoDate, newId, short } from './model';

const amount = z.number().nonnegative().max(1_000_000_000);
export const policySchema = z.object({
  id: idSchema,
  type: z.literal('policy'),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  company: short,
  number: short,
  until: isoDate.optional(),
  /** τηλέφωνο δήλωσης ζημιάς */
  phone: short,
  /** ασφαλισμένο κεφάλαιο περιεχομένου */
  contents: amount.optional(),
  /** απαλλαγή: το μέρος κάθε ζημιάς που δεν πληρώνει η ασφάλεια */
  deductible: amount.optional(),
  currency: z.string().regex(CURRENCY_CODE).optional(),
  /** ασφάλιση «σε πρώτο κίνδυνο» (χωρίς αναλογική μείωση)· λείπει → δεν το ξέρει ο χρήστης */
  firstLoss: z.boolean().optional(),
  notes: z.string().max(5000),
  attachments: z.array(attachmentSchema).max(50),
});
export type Policy = z.infer<typeof policySchema>;

export const emptyPolicy = (now: number = Date.now()): Policy =>
  ({ id: newId(), type: 'policy', createdAt: now, updatedAt: now, company: '', number: '', phone: '', notes: '', attachments: [] });

export type PolicyState = 'none' | 'active' | 'expiring' | 'expired';
/** ίδιο όριο με την προεπιλογή των υπενθυμίσεων */
export const POLICY_EXPIRING_DAYS = 30;
export function policyState(p: Pick<Policy, 'until'>, today: IsoDate): { state: PolicyState; daysLeft: number | null } {
  const daysLeft = p.until ? daysBetween(today, p.until) : null;
  if (daysLeft === null) return { state: 'none', daysLeft: null };
  return { state: daysLeft < 0 ? 'expired' : daysLeft <= POLICY_EXPIRING_DAYS ? 'expiring' : 'active', daysLeft };
}
/** Κενό τηλεφώνου για σύνδεσμο tel: μόνο ψηφία και ένα «+» στην αρχή. */
export const dialable = (phone: string): string => phone.replace(/(?!^\+)\D/g, '');
