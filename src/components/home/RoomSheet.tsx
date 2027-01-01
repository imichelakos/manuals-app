/** Πάτημα σε χώρο του χάρτη: τα προϊόντα, οι εργασίες και τα σημεία του, πάνω από την κάτοψη. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { updateItem } from '@/data/library';
import { displayName, type Item } from '@/domain/model';
import { sameRoom } from '@/domain/rooms';
import { compareText, t, tn } from '@/i18n';
import { IconPlus } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { Thumb } from '@/components/Thumb';
import { toast } from '@/components/Toast';

export function RoomSheet({ room, value, items, others, tasks, points, onPoint, onClose }: {
  room: string; /** αξία των προϊόντων του, έτοιμη για την οθόνη */ value?: string; items: Item[]; /** προϊόντα αλλού ή χωρίς χώρο */ others: Item[];
  tasks: ReactNode; points: ReactNode; onPoint: () => void; onClose: () => void;
}) {
  const [picking, setPicking] = useState(false);
  if (picking) return <PickForRoom room={room} items={others} onClose={() => setPicking(false)} />;
  return (
    <Sheet title={room} onClose={onClose}>
      <p className="text-[15px] text-ink-2">{[tn(items.length, '{n} προϊόν', '{n} προϊόντα'), value].filter(Boolean).join(' · ')}</p>
      <ul className="mt-1 divide-y divide-line">
        {items.map((i) => (
          <li key={i.id}><Link to={`/item/${i.id}`} className="flex items-center gap-3 py-2.5"><Thumb item={i} className="size-11 text-xl" /><span className="min-w-0 flex-1 break-words text-[15px] font-semibold">{displayName(i) || t('Χωρίς όνομα')}</span></Link></li>
        ))}
        {tasks}
        {points}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button type="button" className="btn btn-plain" disabled={!others.length} onClick={() => setPicking(true)}><IconPlus className="text-xl" />{t('Προϊόν εδώ')}</button>
        <button type="button" className="btn btn-plain" onClick={onPoint}><IconPlus className="text-xl" />{t('Σημείο εδώ')}</button>
      </div>
    </Sheet>
  );
}

/** Προϊόντα που μπαίνουν σε αυτόν τον χώρο· πρώτα όσα δεν έχουν κανέναν. */
function PickForRoom({ room, items, onClose }: { room: string; items: Item[]; onClose: () => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const list = [...items].sort((a, b) => Number(!sameRoom(a.room, '')) - Number(!sameRoom(b.room, '')) || compareText(displayName(a), displayName(b)));
  const save = async () => {
    setBusy(true);
    try { for (const id of picked) await updateItem(id, (c) => ({ ...c, room })); onClose(); }
    catch { toast(t('Η αποθήκευση απέτυχε.'), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={t('Τι υπάρχει εδώ: {room}', { room })} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy || picked.size === 0} onClick={() => void save()}>{picked.size ? tn(picked.size, 'Προσθήκη {n} προϊόντος', 'Προσθήκη {n} προϊόντων') : t('Προσθήκη')}</button>}>
      {list.map((i) => (
        <label key={i.id} className="flex min-h-12 items-center gap-3 border-b border-line py-2 text-[15px]">
          <input type="checkbox" className="size-5 shrink-0 accent-[var(--accent)]" checked={picked.has(i.id)} onChange={() => toggle(i.id)} />
          <span className="min-w-0 break-words"><span className="font-semibold">{displayName(i) || t('Χωρίς όνομα')}</span><span className="block text-[13px] text-ink-2">{i.room.trim() ? t('Τώρα: {x}', { x: i.room }) : t('Χωρίς χώρο')}</span></span>
        </label>
      ))}
    </Sheet>
  );
}
