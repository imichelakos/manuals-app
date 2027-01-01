/** Οι αναφορές που φτιάχνει ο χρήστης (domain/report): η όψη τους πάνω στην κοινή αποθήκη εγγραφών. */
import { useSyncExternalStore } from 'react';
import { emptyReport, type Report } from '@/domain/report';
import { isReport } from '@/domain/records';
import { deleteRecord, onRecordsChange, recordView, saveRecord } from './records';

const live = recordView(isReport, { deleted: false });

export const useReports = (): Report[] => useSyncExternalStore(onRecordsChange, live);
export const saveReport = (r: Report): Promise<Report> => saveRecord(r);
export const deleteReport = (id: string) => deleteRecord(() => live().find((r) => r.id === id), (cur) => emptyReport(cur.createdAt));
