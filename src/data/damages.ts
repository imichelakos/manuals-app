/** Οι ζημιές (domain/damage): η όψη τους πάνω στην κοινή αποθήκη εγγραφών. */
import { useSyncExternalStore } from 'react';
import { emptyDamage, type Damage } from '@/domain/damage';
import { isDamage } from '@/domain/records';
import { deleteRecord, onRecordsChange, recordView, saveRecord, updateRecord } from './records';

const live = recordView(isDamage, { deleted: false });
const find = (id: string) => () => live().find((d) => d.id === id);

export const useDamages = (): Damage[] => useSyncExternalStore(onRecordsChange, live);
export const addDamage = (o: Partial<Pick<Damage, 'policyId' | 'currency'>>): Promise<Damage> => saveRecord({ ...emptyDamage(), ...o });
export const updateDamage = (id: string, patch: (cur: Damage) => Damage) => updateRecord(find(id), patch);
export const deleteDamage = (id: string) => deleteRecord(find(id), (cur) => emptyDamage(cur.createdAt));
