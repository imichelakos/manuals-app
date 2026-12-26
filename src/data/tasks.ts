/** Οι εργασίες (domain/task): η όψη τους πάνω στην κοινή αποθήκη εγγραφών. */
import { useSyncExternalStore } from 'react';
import { emptyTask, type Task } from '@/domain/task';
import { isTask } from '@/domain/records';
import { deleteRecord, onRecordsChange, recordView, saveRecord, updateRecord } from './records';

const live = recordView(isTask, { deleted: false });
const find = (id: string) => () => live().find((x) => x.id === id);

export const liveTasks = live;
export const useTasks = (): Task[] => useSyncExternalStore(onRecordsChange, live);
export const saveTask = (task: Task): Promise<Task> => saveRecord(task);
export const updateTask = (id: string, patch: (cur: Task) => Task) => updateRecord(find(id), patch);
export const deleteTask = (id: string) => deleteRecord(find(id), (cur) => emptyTask(cur.createdAt));
