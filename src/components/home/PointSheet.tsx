/** Ένα σημείο του σπιτιού που πρέπει να βρίσκεται γρήγορα: τι είναι, σε ποιον χώρο, πού ακριβώς, και προαιρετικά φωτογραφία. */
import { useState } from 'react';
import { blobStore } from '@/data/blobs';
import { updateFloor } from '@/data/floors';
import type { Floor, HomePoint } from '@/domain/floor';
import { newId, type Attachment } from '@/domain/model';
import { roomLabeler, roomNames } from '@/domain/rooms';
import { t } from '@/i18n';
import { ConfirmDelete, FilePick, IMAGE_TYPES } from '@/components/controls';
import { FileRow, storeFiles } from '@/components/FileRow';
import { useFileViewer } from '@/components/FileViewer';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { IconCamera, IconImage } from '@/components/icons';

export function PointSheet({ floor, point, room, onClose }: { floor: Floor; point?: HomePoint; room?: string; onClose: () => void }) {
  const [p, setP] = useState<HomePoint>(() => point ?? { id: newId(), name: '', room: room ?? '', note: '' });
  const [file, setFile] = useState<{ file: File; origin: Attachment['origin'] } | null>(null);
  const [busy, setBusy] = useState(false);
  const { open, viewer } = useFileViewer();
  const saved = floor.attachments.find((a) => a.id === p.photo);
  const SUGGESTIONS = [t('Διακόπτης νερού'), t('Ηλεκτρικός πίνακας'), t('Παροχή αερίου'), t('Λέβητας'), t('Πυροσβεστήρας')];
  const rooms = roomNames(floor.rooms.map((r) => r.name), [p.room]);

  /** Γράφει το σημείο (ή το αφαιρεί) και σβήνει τη φωτογραφία που δεν χρησιμοποιείται πια. */
  const write = async (next: HomePoint | null, added?: Attachment) => {
    const old = floor.attachments.find((a) => a.id === point?.photo && a.id !== next?.photo);
    await updateFloor(floor.id, (f) => ({
      ...f,
      points: next ? (f.points.some((x) => x.id === next.id) ? f.points.map((x) => (x.id === next.id ? next : x)) : [...f.points, next]) : f.points.filter((x) => x.id !== p.id),
      attachments: [...f.attachments.filter((a) => a.id !== old?.id), ...(added ? [added] : [])],
    }));
    if (old) await blobStore.remove(old.thumbId ? [old.blobId, old.thumbId] : [old.blobId]);
    onClose();
  };
  const save = async () => {
    setBusy(true);
    try {
      const [added] = file ? await storeFiles([file.file], { kind: 'other', origin: file.origin, fallbackName: t('Φωτογραφία') }) : [];
      await write({ ...p, name: p.name.trim(), note: p.note.trim(), photo: added?.id ?? p.photo }, added);
    } catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={point ? t('Σημείο') : t('Νέο σημείο')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy || !p.name.trim()} onClick={() => void save()}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      <div className="space-y-3.5">
        <div>
          <label className="label" htmlFor="pt-name">{t('Τι')}</label>
          <input id="pt-name" className="input" maxLength={300} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
          {!p.name && <div className="mt-2 flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} type="button" className="chip" onClick={() => setP({ ...p, name: s })}>{s}</button>)}</div>}
        </div>
        <div>
          <label className="label" htmlFor="pt-room">{t('Χώρος')}</label>
          <select id="pt-room" className="input" value={roomLabeler(rooms)(p.room)} onChange={(e) => setP({ ...p, room: e.target.value })}>
            <option value="">—</option>
            {rooms.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="pt-note">{t('Πού ακριβώς')}</label>
          <textarea id="pt-note" className="input" rows={2} maxLength={2000} value={p.note} placeholder={t('π.χ. κάτω από τον νεροχύτη, δεξιά')} onChange={(e) => setP({ ...p, note: e.target.value })} />
        </div>
        <div>
          <p className="label">{t('Φωτογραφία (προαιρετικά)')}</p>
          {file ? <p className="mb-2.5 truncate rounded-2xl bg-surface-2 p-3 text-[14px] font-semibold">{file.file.name || t('Φωτογραφία')}</p>
            : saved && (
              <ul className="mb-2.5"><FileRow a={saved} title={saved.name} onOpen={() => void open(saved, { title: p.name })}>
                <ConfirmDelete label={t('Αφαίρεση φωτογραφίας')} onConfirm={() => setP({ ...p, photo: undefined })} />
              </FileRow></ul>
            )}
          <div className="grid grid-cols-2 gap-2.5">
            <FilePick accept={IMAGE_TYPES} capture disabled={busy} className="btn btn-plain" onFiles={(f) => setFile({ file: f[0]!, origin: 'scan' })}><IconCamera className="text-xl" />{t('Κάμερα')}</FilePick>
            <FilePick accept={IMAGE_TYPES} disabled={busy} className="btn btn-plain" onFiles={(f) => setFile({ file: f[0]!, origin: 'import' })}><IconImage className="text-xl" />{t('Φωτογραφίες')}</FilePick>
          </div>
        </div>
        {point && <div className="flex justify-end"><ConfirmDelete label={t('Διαγραφή σημείου')} onConfirm={() => void write(null)} /></div>}
      </div>
      {viewer}
    </Sheet>
  );
}
