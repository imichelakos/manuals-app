/** Εκτίμηση αξίας για πράγματα που δεν καταγράφονται ένα ένα (ρούχα, σκεύη, βιβλία): μετρά στο περιεχόμενο του σπιτιού. */
import { z } from 'zod';
import { CURRENCY_CODE } from './currency';
import { idSchema, newId, short } from './model';

export const estimateSchema = z.object({
  id: idSchema,
  type: z.literal('estimate'),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  name: short,
  amount: z.number().nonnegative().max(1_000_000_000).optional(),
  currency: z.string().regex(CURRENCY_CODE).optional(),
  attachments: z.undefined().optional(), // δεν έχει αρχεία
});
export type Estimate = z.infer<typeof estimateSchema>;
export const emptyEstimate = (now: number = Date.now()): Estimate => ({ id: newId(), type: 'estimate', createdAt: now, updatedAt: now, name: '' });
