/** Ο κατάλογος τεχνικών (domain/technician): η όψη του πάνω στην κοινή αποθήκη εγγραφών. */
import { useSyncExternalStore } from 'react';
import { isTechnician } from '@/domain/records';
import { emptyTechnician, findTechnician, type TaskTechnician, type Technician } from '@/domain/technician';
import { deleteRecord, onRecordsChange, recordView, saveRecord, updateRecord } from './records';

const live = recordView(isTechnician, { deleted: false });
const find = (id: string) => () => live().find((x) => x.id === id);

export const useTechnicians = (): Technician[] => useSyncExternalStore(onRecordsChange, live);
export const saveTechnician = (x: Technician): Promise<Technician> => saveRecord(x);
export const deleteTechnician = (id: string) => deleteRecord(find(id), (cur) => emptyTechnician(cur.createdAt));

/** Οι τεχνικοί μιας εργασίας που αποθηκεύεται: όποιος λείπει μπαίνει στον κατάλογο, και νέο τηλέφωνο ενημερώνει τον υπάρχοντα. */
export async function linkTechnicians(list: TaskTechnician[]): Promise<TaskTechnician[]> {
  const out: TaskTechnician[] = [];
  for (const x of list) {
    const name = x.name.trim(), phone = x.phone.trim();
    if (!name && !phone) continue;
    if (!name) { out.push({ name, phone }); continue; } // μόνο τηλέφωνο: μένει στην εργασία
    const known = findTechnician({ ...x, name, phone }, live());
    if (known && phone && phone !== known.phone) await updateRecord(find(known.id), (cur) => ({ ...cur, phone }));
    const id = known?.id ?? (await saveRecord({ ...emptyTechnician(), name, phone })).id;
    if (!out.some((o) => o.id === id)) out.push({ id, name: known?.name ?? name, phone: phone || known?.phone || '' });
  }
  return out;
}
