/** «Έγινε»: καταχώριση μιας φοράς στο ιστορικό, ή διόρθωσή της. */
import { useState } from 'react';
import { updateTask } from '@/data/tasks';
import { withDone, type Task, type TaskDone } from '@/domain/task';
import { t } from '@/i18n';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { commitDone, DoneFields, doneDraft } from './DoneFields';
import { repeatText } from './taskText';

export function DoneSheet({ task, entry, onClose }: { task: Task; entry?: TaskDone; onClose: () => void }) {
  const [draft, setDraft] = useState(() => doneDraft(entry));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const { entry: saved, added } = await commitDone(draft);
      await updateTask(task.id, (c) => withDone({ ...c, attachments: [...c.attachments, ...added] }, saved));
      onClose();
    } catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={task.title} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => void save()}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      {!entry && task.repeatMonths && <p className="mb-3 text-[14px] text-ink-2">{t('{repeat}: η επόμενη φορά υπολογίζεται από την ημέρα που έγινε.', { repeat: repeatText(task.repeatMonths) })}</p>}
      <DoneFields value={draft} onChange={setDraft} disabled={busy} />
    </Sheet>
  );
}
