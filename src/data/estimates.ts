/** Οι εκτιμήσεις αξίας (domain/estimate): η όψη τους πάνω στην κοινή αποθήκη εγγραφών. */
import { useSyncExternalStore } from 'react';
import { emptyEstimate, type Estimate } from '@/domain/estimate';
import { isEstimate } from '@/domain/records';
import { deleteRecord, onRecordsChange, recordView, saveRecord, updateRecord } from './records';

const live = recordView(isEstimate, { deleted: false });
const find = (id: string) => () => live().find((e) => e.id === id);

export const useEstimates = (): Estimate[] => useSyncExternalStore(onRecordsChange, live);
export const addEstimate = (name: string): Promise<Estimate> => saveRecord({ ...emptyEstimate(), name });
export const updateEstimate = (id: string, patch: (cur: Estimate) => Estimate) => updateRecord(find(id), patch);
export const deleteEstimate = (id: string) => deleteRecord(find(id), (cur) => emptyEstimate(cur.createdAt));
