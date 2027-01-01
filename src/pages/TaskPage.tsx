/** Μια εργασία: πότε, για τι, ποιος την κάνει, και το ιστορικό της με κόστος και αποδείξεις. */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Attachment } from '@/domain/model';
import { useTechnicians } from '@/data/technicians';
import { currentTechnicians } from '@/domain/technician';
import { dialable } from '@/domain/policy';
import { isOpen, withoutDone, type Task, type TaskDone } from '@/domain/task';
import { blobStore } from '@/data/blobs';
import { useAllItems } from '@/data/library';
import { remindersSupported } from '@/data/reminderRuntime';
import { useSettings } from '@/data/settings';
import { deleteTask, updateTask, useTasks } from '@/data/tasks';
import { fmtDate, t } from '@/i18n';
import { ConfirmDelete } from '@/components/controls';
import { FileRow } from '@/components/FileRow';
import { useFileViewer } from '@/components/FileViewer';
import { DoneSheet } from '@/components/tasks/DoneSheet';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { costText, dueText, placeText, repeatText, taskKindLabel } from '@/components/tasks/taskText';
import { toastDeleted } from '@/components/undoDelete';
import { PageBack } from '@/components/PageBack';
import { IconCheck, IconPhone } from '@/components/icons';

const removeBlobs = (list: Attachment[]) => blobStore.remove(list.flatMap((a) => (a.thumbId ? [a.blobId, a.thumbId] : [a.blobId])));

export default function TaskPage() {
  const { id } = useParams();
  const task = useTasks().find((x) => x.id === id);
  const nav = useNavigate();
  const back = () => void nav('/tasks');
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        <PageBack label={t('Πίσω στις εργασίες')} onBack={back} />
        {task && <ConfirmDelete label={t('Διαγραφή εργασίας')} onConfirm={() => void deleteTask(task.id).then(() => { toastDeleted(t('Η εργασία διαγράφηκε'), task.id); back(); })} />}
      </div>
      {task ? <TaskView task={task} /> : <p className="py-10 text-center text-ink-2">{t('Η εργασία δεν υπάρχει πια.')}</p>}
    </div>
  );
}

function TaskView({ task }: { task: Task }) {
  const items = useAllItems();
  const { reminders } = useSettings();
  const [sheet, setSheet] = useState<'edit' | 'done' | TaskDone | null>(null);
  const { open, viewer } = useFileViewer();
  const due = dueText(task), place = placeText(task, items);
  const technicians = currentTechnicians(task, useTechnicians());
  const linked = items.some((i) => i.id === task.itemId);
  const removeEntry = async (e: TaskDone) => {
    const files = task.attachments.filter((a) => e.files.includes(a.id));
    await updateTask(task.id, (c) => withoutDone(c, e.id));
    await removeBlobs(files);
  };
  const removeFile = async (a: Attachment) => {
    await updateTask(task.id, (c) => ({ ...c, attachments: c.attachments.filter((x) => x.id !== a.id), done: c.done.map((d) => ({ ...d, files: d.files.filter((f) => f !== a.id) })) }));
    await removeBlobs([a]);
  };
  return (
    <>
      <h1 className="break-words pt-1 text-[28px] font-extrabold leading-tight">{task.title}</h1>
      <p className="pb-4 pt-1 text-[15px] text-ink-2">{taskKindLabel(task.kind)}{place && ' · '}{linked ? <Link to={`/item/${task.itemId}`} className="font-semibold text-accent">{place}</Link> : place}</p>
      <div className="flex flex-col gap-4">
        <section className="card p-5" aria-label={t('Στοιχεία')}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">{t('Στοιχεία')}</h2>
            <button type="button" className="btn btn-ghost -my-2 -mr-3 min-h-9 px-3 text-sm" onClick={() => setSheet('edit')}>{t('Επεξεργασία')}</button>
          </div>
          <p className={`mt-3 rounded-2xl p-3.5 text-[15px] font-bold ${due.late ? 'bg-warn-soft text-warn' : isOpen(task) ? 'bg-surface-2' : 'bg-ok-soft text-ok'}`}>{due.text}{task.repeatMonths && ` · ${repeatText(task.repeatMonths)}`}</p>
          {isOpen(task) && task.due && remindersSupported && !reminders && (
            <p className="mt-2 text-[13px] text-ink-2">{t('Οι υπενθυμίσεις είναι κλειστές.')} <Link to="/settings" className="font-semibold text-accent">{t('Άνοιγμα στις Ρυθμίσεις')}</Link></p>
          )}
          {task.notes && <p className="mt-3 whitespace-pre-line break-words text-[14px] leading-relaxed text-ink-2">{task.notes}</p>}
          {technicians.length > 0 && (
            <ul className="mt-3 divide-y divide-line border-t border-line" aria-label={t('Τεχνικοί')}>
              {technicians.map((x, i) => (
                <li key={x.id ?? i} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[15px] font-semibold">{x.name || t('Τεχνικός')}</p>
                    <p className="break-words text-[13px] leading-snug text-ink-2">{[x.record?.specialty, x.phone].filter(Boolean).join(' · ')}</p>
                    {x.record?.notes && <p className="whitespace-pre-line break-words text-[13px] leading-snug text-ink-2">{x.record.notes}</p>}
                  </div>
                  {dialable(x.phone) && <a href={`tel:${dialable(x.phone)}`} className="icon-btn shrink-0 bg-accent-soft text-accent" aria-label={t('Κλήση: {name}', { name: x.name || x.phone })}><IconPhone className="text-xl" /></a>}
                </li>
              ))}
            </ul>
          )}
          {isOpen(task) && <button type="button" className="btn btn-primary mt-2.5 w-full" onClick={() => setSheet('done')}><IconCheck className="text-xl" />{t('Έγινε')}</button>}
        </section>
        {task.done.length > 0 && (
          <section className="card p-5" aria-label={t('Ιστορικό')}>
            <h2 className="section-title">{t('Ιστορικό')}</h2>
            <ul className="mt-1 divide-y divide-line">
              {[...task.done].sort((a, b) => b.date.localeCompare(a.date)).map((e) => (
                <li key={e.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSheet(e)} aria-label={t('Αλλαγή καταχώρισης {date}', { date: fmtDate(e.date) })}>
                      <span className="block text-[15px] font-semibold">{fmtDate(e.date)}{e.cost !== undefined && ` · ${costText([e])}`}</span>
                      {e.note && <span className="block break-words text-[14px] text-ink-2">{e.note}</span>}
                    </button>
                    <ConfirmDelete label={t('Διαγραφή καταχώρισης {date}', { date: fmtDate(e.date) })} onConfirm={() => void removeEntry(e)} />
                  </div>
                  {e.files.length > 0 && (
                    <ul className="mt-2 space-y-2">
                      {task.attachments.filter((a) => e.files.includes(a.id)).map((a) => (
                        <FileRow key={a.id} a={a} title={a.name} onOpen={() => void open(a, { title: a.name })}>
                          <ConfirmDelete label={t('Διαγραφή αρχείου {name}', { name: a.name })} onConfirm={() => void removeFile(a)} />
                        </FileRow>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            {task.done.filter((d) => d.cost !== undefined).length > 1 && <p className="flex justify-between border-t border-line pt-3 text-[15px] font-bold"><span>{t('Έξοδα συνολικά')}</span><span className="tabular-nums">{costText(task.done)}</span></p>}
          </section>
        )}
      </div>
      {sheet === 'edit' && <TaskSheet task={task} onClose={() => setSheet(null)} />}
      {sheet && sheet !== 'edit' && <DoneSheet task={task} entry={sheet === 'done' ? undefined : sheet} onClose={() => setSheet(null)} />}
      {viewer}
    </>
  );
}
