/** Αναζήτηση, φίλτρα και ταξινόμηση εργασιών — καθαρές συναρτήσεις, όπως το domain/search για τα προϊόντα. */
import type { IsoDate } from './dates';
import { field, matchFields, queryWords } from './match';
import { displayName, type Item } from './model';
import { sameRoom } from './rooms';
import { currentTechnicians, type Technician } from './technician';
import { dueIn, historyOf, openTasks, type HistoryRow, type Task, type TaskKind } from './task';

export const taskSorts = ['date', 'name', 'place', 'cost'] as const;
export type TaskSort = (typeof taskSorts)[number];
export interface TaskFilters {
  kind: TaskKind | 'any';
  /** μόνο εκπρόθεσμες */
  late: boolean;
  /** '' = παντού· προϊόν ή χώρος (και οι εργασίες των προϊόντων του χώρου) */
  itemId: string;
  room: string;
}
export const NO_TASK_FILTERS: TaskFilters = { kind: 'any', late: false, itemId: '', room: '' };
export const isFiltering = (f: TaskFilters): boolean => f.kind !== 'any' || f.late || !!f.itemId || !!f.room;

export interface TaskSearchParams {
  query: string; filters: TaskFilters; sort: TaskSort; today: IsoDate;
  compare: (a: string, b: string) => number;
  /** πού αφορά η εργασία, όπως φαίνεται στην οθόνη */
  place: (t: Task) => string;
  technicians: Technician[];
}

export function searchTasks(tasks: Task[], items: Item[], p: TaskSearchParams): { open: Task[]; history: HistoryRow[] } {
  const byId = new Map(items.map((i) => [i.id, i]));
  const roomOf = (t: Task) => (t.itemId ? byId.get(t.itemId)?.room : t.room)?.trim() ?? '';
  const f = p.filters, words = queryWords(p.query);
  const found = tasks.filter((t) => {
    if (f.kind !== 'any' && t.kind !== f.kind) return false;
    if (f.itemId && t.itemId !== f.itemId) return false;
    if (f.room && !sameRoom(roomOf(t), f.room)) return false;
    if (!words.length) return true;
    const item = t.itemId ? byId.get(t.itemId) : undefined;
    return matchFields([
      field(t.title, 5), field(item ? `${displayName(item)} ${item.brand} ${item.model}` : '', 4), field(roomOf(t), 3),
      ...currentTechnicians(t, p.technicians).flatMap((x) => [field(x.name, 3), field(x.phone, 2), field(x.record?.specialty ?? '', 2)]),
       field(t.notes, 1.5), field(t.done.map((d) => d.note).join(' '), 1),
    ], words) > 0;
  });
  // openTasks / historyOf δίνουν ήδη τη σειρά ημερομηνίας· η sort είναι σταθερή, άρα μένει ως δεύτερο κριτήριο
  const order = <T>(list: T[], task: (x: T) => Task, cost: (x: T) => number): T[] =>
    p.sort === 'name' ? [...list].sort((a, b) => p.compare(task(a).title, task(b).title))
      : p.sort === 'place' ? [...list].sort((a, b) => { const x = p.place(task(a)), y = p.place(task(b)); return Number(!x) - Number(!y) || p.compare(x, y); })
        : p.sort === 'cost' ? [...list].sort((a, b) => cost(b) - cost(a)) : list;
  const spent = (t: Task) => t.done.reduce((n, d) => n + (d.cost ?? 0), 0);
  return {
    open: order(openTasks(found).filter((t) => !byId.get(t.itemId ?? '')?.gone && (!f.late || (dueIn(t, p.today) ?? 0) < 0)), (t) => t, spent),
    history: f.late ? [] : order(historyOf(found), (h) => h.task, (h) => h.entry.cost ?? -1),
  };
}
