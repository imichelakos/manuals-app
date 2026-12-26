/** Τα ασφαλιστήρια: η όψη τους πάνω στην κοινή αποθήκη εγγραφών (data/records), όπως το data/library για τα προϊόντα. */
import { useSyncExternalStore } from 'react';
import { emptyPolicy, type Policy } from '@/domain/policy';
import { isPolicy } from '@/domain/records';
import { deleteRecord, onRecordsChange, recordView, saveRecord, updateRecord } from './records';

const live = recordView(isPolicy, { deleted: false });
const find = (id: string) => () => live().find((p) => p.id === id);

export const livePolicies = live;
export const usePolicies = (): Policy[] => useSyncExternalStore(onRecordsChange, live);
export const addPolicy = (): Promise<Policy> => saveRecord(emptyPolicy());
export const updatePolicy = (id: string, patch: (cur: Policy) => Policy) => updateRecord(find(id), patch);
export const deletePolicy = (id: string) => deleteRecord(find(id), (cur) => emptyPolicy(cur.createdAt));
