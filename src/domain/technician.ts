/**
 * Τεχνικοί. Ο κατάλογος έχει μία εγγραφή για τον καθένα (τηλέφωνο, ειδικότητα, σημειώσεις). Κάθε εργασία κρατά και δικό της
 * αντίγραφο ονόματος και τηλεφώνου, ώστε το ιστορικό να λέει ποιος ήρθε ακόμη κι αν ο τεχνικός σβηστεί από τον κατάλογο.
 */
import { z } from 'zod';
import { idSchema, newId, short } from './model';
import { dialable } from './policy';
import { fold } from './text';

export const technicianSchema = z.object({
  id: idSchema,
  type: z.literal('technician'),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  name: short,
  phone: short,
  specialty: short,
  /** προσωπικές σημειώσεις: δεν μπαίνουν ποτέ σε έγγραφο που στέλνεται */
  notes: z.string().max(5000),
  attachments: z.undefined().optional(), // δεν έχει αρχεία
});
export type Technician = z.infer<typeof technicianSchema>;
export const emptyTechnician = (now: number = Date.now()): Technician =>
  ({ id: newId(), type: 'technician', createdAt: now, updatedAt: now, name: '', phone: '', specialty: '', notes: '' });

export const MAX_TASK_TECHNICIANS = 10;
/** Τεχνικός μέσα σε εργασία· `id`: η εγγραφή του στον κατάλογο. */
export const taskTechnicianSchema = z.object({ id: idSchema.optional(), name: short, phone: short });
export type TaskTechnician = z.infer<typeof taskTechnicianSchema>;

interface WithTechnicians { technicians?: TaskTechnician[]; technician: string; phone: string }
/** Εργασίες από πριν τον κατάλογο έχουν μόνο ένα όνομα και ένα τηλέφωνο. */
export const techniciansOf = (t: WithTechnicians): TaskTechnician[] =>
  t.technicians ?? (t.technician.trim() || t.phone.trim() ? [{ name: t.technician, phone: t.phone }] : []);
/** Ο πρώτος γράφεται και στα παλιά πεδία: παλιότερη έκδοση δείχνει τουλάχιστον αυτόν. */
export const technicianFields = (list: TaskTechnician[]): WithTechnicians => ({ technicians: list, technician: list[0]?.name ?? '', phone: list[0]?.phone ?? '' });

/** Με τα σημερινά στοιχεία του καταλόγου· όποιος σβήστηκε μένει όπως γράφτηκε στην εργασία. */
export function currentTechnicians(t: WithTechnicians, catalogue: Technician[]): (TaskTechnician & { record?: Technician })[] {
  return techniciansOf(t).map((x) => {
    const record = catalogue.find((c) => c.id === x.id);
    return record ? { id: x.id, name: record.name, phone: record.phone || x.phone, record } : { name: x.name, phone: x.phone };
  });
}
export const technicianNames = (t: WithTechnicians, catalogue: Technician[]): string => currentTechnicians(t, catalogue).map((x) => x.name || x.phone).join(', ');

/** Ο ίδιος άνθρωπος στον κατάλογο: από το id, αλλιώς ίδιο όνομα χωρίς άλλο τηλέφωνο. */
export function findTechnician(x: TaskTechnician, catalogue: Technician[]): Technician | undefined {
  const same = (a: string, b: string) => fold(a).trim().replace(/\s+/g, ' ') === fold(b).trim().replace(/\s+/g, ' ');
  const phones = (a: string, b: string) => !dialable(a) || !dialable(b) || dialable(a) === dialable(b);
  return catalogue.find((c) => c.id === x.id) ?? (x.name.trim() ? catalogue.find((c) => same(c.name, x.name) && phones(c.phone, x.phone)) : undefined);
}
