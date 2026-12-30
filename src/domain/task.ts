/**
 * Εργασίες του σπιτιού: συντηρήσεις (με ή χωρίς επανάληψη) και επισκευές, για ένα προϊόν, έναν χώρο ή γενικά. Κάθε φορά που
 * μια εργασία γίνεται, μπαίνει μια καταχώριση στο ιστορικό της (`done`)· κόστος, σημείωση και απόδειξη είναι προαιρετικά.
 */
import { z } from 'zod';
import { CURRENCY_CODE, DEFAULT_CURRENCY } from './currency';
import { addMonths, daysBetween, type IsoDate } from './dates';
import { MAX_TASK_TECHNICIANS, taskTechnicianSchema } from './technician';
import { attachmentSchema, idSchema, isoDate, newId, short, type Item } from './model';

export const taskKinds = ['maintenance', 'repair'] as const;
export type TaskKind = (typeof taskKinds)[number];
export const MAX_REPEAT_MONTHS = 120;

const doneSchema = z.object({
  id: idSchema,
  date: isoDate,
  cost: z.number().nonnegative().max(1_000_000_000).optional(),
  currency: z.string().regex(CURRENCY_CODE).optional(),
  note: z.string().max(2000),
  /** αποδείξεις αυτής της φοράς: ids από τα `attachments` της εργασίας */
  files: z.array(idSchema).max(50),
});
export type TaskDone = z.infer<typeof doneSchema>;

export const taskSchema = z.object({
  id: idSchema,
  type: z.literal('task'),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deleted: z.boolean().optional(),
  kind: z.enum(taskKinds),
  title: short,
  itemId: idSchema.optional(),
  /** χώρος, όταν δεν αφορά προϊόν */
  room: short,
  /** πότε πρέπει να γίνει (η επόμενη φορά, όταν επαναλαμβάνεται) */
  due: isoDate.optional(),
  repeatMonths: z.number().int().min(1).max(MAX_REPEAT_MONTHS).optional(),
  /** ο πρώτος τεχνικός· όλοι μαζί στο `technicians` (domain/technician: techniciansOf) */
  technician: short,
  phone: short,
  technicians: z.array(taskTechnicianSchema).max(MAX_TASK_TECHNICIANS).optional(),
  notes: z.string().max(5000),
  done: z.array(doneSchema).max(1000),
  attachments: z.array(attachmentSchema).max(500),
});
export type Task = z.infer<typeof taskSchema>;

export const emptyTask = (now: number = Date.now()): Task =>
  ({ id: newId(), type: 'task', createdAt: now, updatedAt: now, kind: 'maintenance', title: '', room: '', technician: '', phone: '', notes: '', done: [], attachments: [] });

/** Εκκρεμεί: επαναλαμβάνεται, ή δεν έχει γίνει ακόμη. */
export const isOpen = (t: Pick<Task, 'repeatMonths' | 'done'>): boolean => t.repeatMonths !== undefined || t.done.length === 0;
/** Ημέρες μέχρι την εργασία (αρνητικό: εκπρόθεσμη), ή null όταν δεν εκκρεμεί ή δεν έχει ημερομηνία. */
export const dueIn = (t: Task, today: IsoDate): number | null => (isOpen(t) && t.due ? daysBetween(today, t.due) : null);

const latest = (done: TaskDone[]): IsoDate | undefined => done.map((d) => d.date).sort().at(-1);
/** Η επόμενη φορά μετρά από την τελευταία που έγινε, όχι από την προγραμματισμένη· παλιά καταχώριση δεν τη φέρνει πίσω. */
const nextDue = (t: Task, done: TaskDone[]): IsoDate | undefined => {
  const last = latest(done);
  return t.repeatMonths !== undefined && last ? addMonths(last, t.repeatMonths) ?? t.due : t.due;
};

/** Προσθήκη ή διόρθωση μιας καταχώρισης. */
export function withDone(t: Task, entry: TaskDone): Task {
  const done = [...t.done.filter((d) => d.id !== entry.id), entry];
  // διόρθωση (κόστος, σημείωση) χωρίς αλλαγή της τελευταίας ημερομηνίας: η επόμενη φορά μένει όπως την έχει ο χρήστης
  return { ...t, done, due: latest(done) === latest(t.done) ? t.due : nextDue(t, done) };
}
/** Αφαίρεση καταχώρισης, μαζί με τα αρχεία της. Αν ήταν η τελευταία, η εργασία ξαναζητείται για τότε που έπρεπε. */
export function withoutDone(t: Task, id: string): Task {
  const gone = t.done.find((d) => d.id === id);
  if (!gone) return t;
  const done = t.done.filter((d) => d.id !== id);
  const due = t.repeatMonths === undefined || latest(done) === latest(t.done) ? t.due : done.length ? nextDue(t, done) : gone.date;
  return { ...t, done, due, attachments: t.attachments.filter((a) => !gone.files.includes(a.id)) };
}

/** Εκκρεμείς με σειρά ημερομηνίας· όσες δεν έχουν ημερομηνία στο τέλος. */
export const openTasks = (tasks: Task[]): Task[] =>
  tasks.filter(isOpen).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.createdAt - b.createdAt);

/** Όσες έχουν νόημα να υπενθυμιστούν: η εργασία ενός προϊόντος που διαγράφηκε δεν ειδοποιεί. */
export function remindable(tasks: Task[], items: Pick<Item, 'id'>[]): Task[] {
  const live = new Set(items.map((i) => i.id));
  return tasks.filter((t) => !t.itemId || live.has(t.itemId));
}

export interface HistoryRow { task: Task; entry: TaskDone }
/** Όσα έγιναν, νεότερα πρώτα. */
export const historyOf = (tasks: Task[]): HistoryRow[] =>
  tasks.flatMap((task) => task.done.map((entry) => ({ task, entry }))).sort((a, b) => b.entry.date.localeCompare(a.entry.date) || (a.entry.id < b.entry.id ? -1 : 1));

/** Άθροισμα ανά νόμισμα: διαφορετικά νομίσματα δεν προστίθενται μεταξύ τους. */
export function sumCosts(list: { cost?: number; currency?: string }[]): [currency: string, amount: number][] {
  const by = new Map<string, number>();
  for (const { cost, currency = DEFAULT_CURRENCY } of list) if (cost !== undefined) by.set(currency, Math.round(((by.get(currency) ?? 0) + cost) * 100) / 100);
  return [...by];
}
