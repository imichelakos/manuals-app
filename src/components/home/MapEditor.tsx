/** Αλλαγή κάτοψης: όνομα ορόφου, προσθήκη και αφαίρεση χώρων, θέση και μέγεθος με σύρσιμο ή με κουμπιά. */
import { useState } from 'react';
import { deleteFloor, updateFloor } from '@/data/floors';
import { addRooms, canPlace, placeRoom, type Floor, type PlacedRoom, type Rect } from '@/domain/floor';
import { useRooms } from '@/data/rooms';
import { sameRoom } from '@/domain/rooms';
import { t } from '@/i18n';
import { AutoField, ConfirmDelete } from '@/components/controls';
import { toast } from '@/components/Toast';
import { toastDeleted } from '@/components/undoDelete';
import { IconPlus } from '@/components/icons';
import { FloorMap, type RoomInfo } from './FloorMap';

export function MapEditor({ floor, unplaced, info, onDone }: { floor: Floor; unplaced: string[]; info: (name: string) => RoomInfo; onDone: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState('');
  const { label } = useRooms();
  const room = floor.rooms.find((r) => r.name === selected);
  const change = (rooms: (cur: PlacedRoom[]) => PlacedRoom[]) => void updateFloor(floor.id, (f) => ({ ...f, rooms: rooms(f.rooms) }));
  const add = (value: string) => {
    const v = label(value).slice(0, 300);
    if (!v) return;
    if (floor.rooms.some((r) => sameRoom(r.name, v))) toast(t('Ο χώρος υπάρχει ήδη στον όροφο.'), 'error');
    else if (addRooms(floor.rooms, [v]).length === floor.rooms.length) toast(t('Δεν υπάρχει ελεύθερη θέση στον χάρτη.'), 'error');
    else { change((c) => addRooms(c, [v])); setName(''); }
    setSelected(floor.rooms.find((r) => sameRoom(r.name, v))?.name ?? v);
  };
  const step = (label: string, sign: string, d: Partial<Rect>) => {
    if (!room) return null;
    const r: Rect = { x: room.x + (d.x ?? 0), y: room.y + (d.y ?? 0), w: room.w + (d.w ?? 0), h: room.h + (d.h ?? 0) };
    return <button type="button" className="btn min-h-11 bg-surface px-0 text-lg" aria-label={label} disabled={!canPlace(floor.rooms, room.name, r)} onClick={() => change((c) => placeRoom(c, room.name, r))}><span aria-hidden="true">{sign}</span></button>;
  };
  return (
    <section className="card space-y-4 p-5" aria-label={t('Αλλαγή κάτοψης')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-title">{t('Αλλαγή κάτοψης')}</h2>
        <button type="button" className="btn btn-ghost -my-2 -mr-3 min-h-9 px-3 text-sm" onClick={onDone}>{t('Τέλος')}</button>
      </div>
      <div>
        <label className="label" htmlFor="fl-name">{t('Όροφος')}</label>
        <AutoField id="fl-name" value={floor.name} maxLength={300} placeholder={t('π.χ. Ισόγειο')} onCommit={(v) => void updateFloor(floor.id, (f) => ({ ...f, name: v.trim() }))} />
      </div>
      {floor.rooms.length > 0 && (
        <div>
          <p className="mb-2 text-[13px] leading-snug text-ink-2">{t('Σύρε έναν χώρο για να τον μετακινήσεις, και τη γωνία του για να αλλάξει μέγεθος.')}</p>
          <FloorMap rooms={floor.rooms} info={info} selected={selected} onSelect={setSelected} onMove={(n, r) => change((c) => placeRoom(c, n, r))} />
        </div>
      )}
      {room && (
        <div className="space-y-2.5 rounded-2xl bg-surface-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 break-words text-[15px] font-bold">{room.name}</p>
            <ConfirmDelete label={t('Αφαίρεση από τον χάρτη: {name}', { name: room.name })} onConfirm={() => { change((c) => c.filter((r) => r.name !== room.name)); setSelected(null); }} />
          </div>
          <div className="grid grid-cols-[4.5rem_repeat(4,1fr)] items-center gap-2 text-[13px] text-ink-2">
            <span>{t('Θέση')}</span>{step(t('Αριστερά'), '←', { x: -1 })}{step(t('Δεξιά'), '→', { x: 1 })}{step(t('Πάνω'), '↑', { y: -1 })}{step(t('Κάτω'), '↓', { y: 1 })}
            <span>{t('Μέγεθος')}</span>{step(t('Στενότερος'), '↔−', { w: -1 })}{step(t('Φαρδύτερος'), '↔+', { w: 1 })}{step(t('Κοντύτερος'), '↕−', { h: -1 })}{step(t('Ψηλότερος'), '↕+', { h: 1 })}
          </div>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); add(name); }}>
        <label className="label" htmlFor="fl-room">{t('Νέος χώρος')}</label>
        <div className="flex gap-2">
          <input id="fl-room" className="input" maxLength={300} value={name} placeholder={t('π.χ. Μπαλκόνι')} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn btn-plain shrink-0" disabled={!name.trim()}><IconPlus className="text-xl" />{t('Προσθήκη')}</button>
        </div>
        {unplaced.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {unplaced.map((r) => <button key={r} type="button" className="chip" onClick={() => add(r)}><IconPlus className="text-base" />{r}</button>)}
          </div>
        )}
      </form>
      <div className="flex items-center justify-between border-t border-line pt-3 text-[14px] text-ink-2"><span aria-hidden="true">{t('Διαγραφή ορόφου')}</span><ConfirmDelete label={t('Διαγραφή ορόφου')} onConfirm={() => void deleteFloor(floor.id).then(() => { toastDeleted(t('Ο όροφος διαγράφηκε'), floor.id); onDone(); })} /></div>
    </section>
  );
}
