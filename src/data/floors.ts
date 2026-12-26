/** Οι όροφοι του χάρτη (domain/floor): η όψη τους πάνω στην κοινή αποθήκη εγγραφών, με τη σειρά που φτιάχτηκαν. */
import { useMemo, useSyncExternalStore } from 'react';
import { emptyFloor, type Floor } from '@/domain/floor';
import { isFloor } from '@/domain/records';
import { deleteRecord, onRecordsChange, recordView, saveRecord, updateRecord } from './records';

const live = recordView(isFloor, { deleted: false });
const find = (id: string) => () => live().find((x) => x.id === id);

export function useFloors(): Floor[] {
  const all = useSyncExternalStore(onRecordsChange, live);
  return useMemo(() => [...all].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)), [all]);
}
export const addFloor = (f: Pick<Floor, 'name' | 'rooms'>): Promise<Floor> => saveRecord({ ...emptyFloor(), ...f });
export const updateFloor = (id: string, patch: (cur: Floor) => Floor) => updateRecord(find(id), patch);
export const deleteFloor = (id: string) => deleteRecord(find(id), (cur) => emptyFloor(cur.createdAt));
