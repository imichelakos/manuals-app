/** «Το σπίτι μου»: κάτοψη ανά όροφο. Πάτημα σε χώρο → τα προϊόντα, οι εργασίες και τα σημεία του. */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { addFloor, useFloors } from '@/data/floors';
import { useItems } from '@/data/library';
import { useTasks } from '@/data/tasks';
import { today } from '@/domain/dates';
import { addRooms, unplacedRooms, type Floor, type HomePoint } from '@/domain/floor';
import { displayName } from '@/domain/model';
import { dueIn, openTasks } from '@/domain/task';
import { useWide } from '@/hooks/useWide';
import { fmtMoney, t, tn } from '@/i18n';
import { Thumb } from '@/components/Thumb';
import { useBlobUrl } from '@/hooks/useBlobUrl';
import { FloorMap, type RoomInfo } from '@/components/home/FloorMap';
import { MapEditor } from '@/components/home/MapEditor';
import { PointSheet } from '@/components/home/PointSheet';
import { useCoverage } from '@/components/insurance/CoverageCard';
import { OpenTaskRow } from '@/components/tasks/TaskRows';
import { placeText } from '@/components/tasks/taskText';
import { IconBack, IconHome, IconPin, IconPlus } from '@/components/icons';

const floorName = (f: Floor) => f.name || t('Όροφος');

export default function HomePage() {
  const floors = useFloors(), items = useItems(), tasks = useTasks(), coverage = useCoverage();
  const nav = useNavigate();
  const wide = useWide();
  const [floorId, setFloorId] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState<{ floor: Floor; point?: HomePoint; room?: string } | null>(null);
  const floor = floors.find((f) => f.id === floorId) ?? floors[0];
  const now = today();

  const unplaced = useMemo(() => unplacedRooms(items.map((i) => i.room), floors), [items, floors]);
  const open = openTasks(tasks);
  const itemsIn = (r: string) => items.filter((i) => i.room.trim() === r);
  // η εργασία ενός προϊόντος φαίνεται εκεί όπου βρίσκεται το προϊόν
  const tasksIn = (r: string) => open.filter((x) => (x.itemId ? items.find((i) => i.id === x.itemId)?.room.trim() : x.room) === r);
  const info = (r: string): RoomInfo => {
    const n = itemsIn(r).length, late = tasksIn(r).filter((x) => (dueIn(x, now) ?? 1) <= 0).length;
    return late ? { sub: tn(late, '{n} εργασία', '{n} εργασίες'), warn: true } : { sub: n ? tn(n, '{n} προϊόν', '{n} προϊόντα') : '' };
  };
  const newFloor = async () => {
    // ο πρώτος όροφος ξεκινά με όσους χώρους έχουν ήδη τα προϊόντα, ώστε να μην είναι άδειος
    const f = await addFloor({ name: floors.length ? '' : t('Ισόγειο'), rooms: floors.length ? [] : addRooms([], unplaced) });
    setFloorId(f.id); setRoom(null); setEditing(true);
  };
  const points = floors.flatMap((f) => f.points.map((point) => ({ floor: f, point })));
  const picked = floor?.rooms.some((r) => r.name === room) ? room! : null;
  const amount = picked ? coverage.rooms.find((r) => r.room === picked)?.amount ?? 0 : 0;

  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      {!wide && <button type="button" className="icon-btn -ml-2" onClick={() => void nav('/')} aria-label={t('Πίσω στη βιβλιοθήκη')}><IconBack className="text-2xl" /></button>}
      <h1 className="pb-4 pt-1 text-[28px] font-extrabold leading-tight">{t('Το σπίτι μου')}</h1>
      <div className="flex flex-col gap-4">
        {!floor ? (
          <div className="card p-6 text-center">
            <IconHome className="mx-auto text-5xl text-accent" />
            <p className="mt-3 text-[17px] font-bold">{t('Πού είναι το κάθε τι')}</p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{t('Μια απλή κάτοψη με τα προϊόντα κάθε χώρου, και σημεία όπως ο διακόπτης του νερού.')}</p>
            <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => void newFloor()}>{t('Φτιάξε τον χάρτη')}</button>
          </div>
        ) : editing ? <MapEditor key={floor.id} floor={floor} unplaced={unplaced} info={info} onDone={() => setEditing(false)} /> : (
          <>
            {floors.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Όροφοι')}>
                {floors.map((f) => <button key={f.id} type="button" aria-pressed={f === floor} className={`chip ${f === floor ? 'chip-on' : ''}`} onClick={() => { setFloorId(f.id); setRoom(null); }}>{floorName(f)}</button>)}
              </div>
            )}
            <section className="card p-4" aria-label={floorName(floor)}>
              {floors.length === 1 && <h2 className="section-title mb-3">{floorName(floor)}</h2>}
              {floor.rooms.length ? <FloorMap rooms={floor.rooms} info={info} selected={picked} onSelect={(r) => setRoom(r === room ? null : r)} /> : <p className="py-4 text-center text-[15px] text-ink-2">{t('Δεν υπάρχουν ακόμη χώροι σε αυτόν τον όροφο.')}</p>}
              {unplaced.length > 0 && <p className="mt-3 text-[13px] leading-snug text-ink-2">{t('Εκτός χάρτη: {list}', { list: unplaced.join(', ') })}</p>}
            </section>
            {picked && (
              <section className="card p-5" aria-label={picked}>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="min-w-0 break-words text-lg font-bold">{picked}</h2>
                  {amount > 0 && <span className="shrink-0 font-bold tabular-nums">{fmtMoney(amount, coverage.currency)}</span>}
                </div>
                <ul className="mt-1 divide-y divide-line">
                  {itemsIn(picked).map((i) => (
                    <li key={i.id}><Link to={`/item/${i.id}`} className="flex items-center gap-3 py-2.5"><Thumb item={i} className="size-11 text-xl" /><span className="min-w-0 flex-1 break-words text-[15px] font-semibold">{displayName(i) || t('Χωρίς όνομα')}</span><span className="text-ink-3" aria-hidden="true">›</span></Link></li>
                  ))}
                  {tasksIn(picked).map((x) => <OpenTaskRow key={x.id} task={x} place={placeText(x, items)} />)}
                  {floor.points.filter((p) => p.room === picked).map((p) => <PointRow key={p.id} floor={floor} point={p} onOpen={() => setSheet({ floor, point: p })} />)}
                </ul>
                <button type="button" className="btn btn-plain mt-3 w-full" onClick={() => setSheet({ floor, room: picked })}><IconPlus className="text-xl" />{t('Σημείο εδώ')}</button>
              </section>
            )}
            <section className="card p-5" aria-label={t('Σημεία')}>
              <h2 className="section-title">{t('Σημεία')}</h2>
              {points.length === 0 && <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t('Πού κλείνει το νερό; Πού είναι ο πίνακας; Γράψε το τώρα, για να το βρεις όταν βιάζεσαι.')}</p>}
              {points.length > 0 && <ul className="mt-1 divide-y divide-line">{points.map(({ floor: f, point }) => <PointRow key={point.id} floor={f} point={point} where={[floors.length > 1 && floorName(f), point.room].filter(Boolean).join(' · ')} onOpen={() => setSheet({ floor: f, point })} />)}</ul>}
              <button type="button" className="btn btn-plain mt-3 w-full" onClick={() => setSheet({ floor })}><IconPlus className="text-xl" />{t('Νέο σημείο')}</button>
            </section>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" className="btn btn-soft" onClick={() => setEditing(true)}>{t('Αλλαγή κάτοψης')}</button>
              <button type="button" className="btn btn-plain" onClick={() => void newFloor()}><IconPlus className="text-xl" />{t('Όροφος')}</button>
            </div>
          </>
        )}
      </div>
      {sheet && <PointSheet floor={sheet.floor} point={sheet.point} room={sheet.room} onClose={() => setSheet(null)} />}
    </div>
  );
}

function PointRow({ floor, point: p, where, onOpen }: { floor: Floor; point: HomePoint; where?: string; onOpen: () => void }) {
  const thumb = useBlobUrl(floor.attachments.find((a) => a.id === p.photo)?.thumbId);
  return (
    <li>
      <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={onOpen}>
        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-accent-soft text-xl text-accent">{thumb ? <img src={thumb} alt="" className="size-full object-cover" /> : <IconPin />}</span>
        <span className="min-w-0 flex-1"><span className="block break-words text-[15px] font-semibold">{p.name}</span><span className="block break-words text-[13px] leading-snug text-ink-2">{[where, p.note].filter(Boolean).join(' · ')}</span></span>
      </button>
    </li>
  );
}
