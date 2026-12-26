/**
 * Η κάτοψη ενός ορόφου. Προβολή: πάτημα σε χώρο → επιλογή. Αλλαγή (`onMove`): σύρσιμο για μετακίνηση, σύρσιμο της κάτω
 * δεξιάς γωνίας για μέγεθος. Όσο ο χώρος πέφτει πάνω σε άλλον φαίνεται κόκκινος και με το άφημα γυρίζει στη θέση του.
 * Για πληκτρολόγιο και VoiceOver υπάρχουν τα κουμπιά στο MapEditor.
 */
import { useRef, useState, type PointerEvent } from 'react';
import { canPlace, COLS, rowsOf, type PlacedRoom, type Rect } from '@/domain/floor';
import { t } from '@/i18n';

export interface RoomInfo { sub: string; warn?: boolean }
const MIN_ROWS = 4;
const pct = (n: number, of: number) => `${(n / of) * 100}%`;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function FloorMap({ rooms, info, selected, onSelect, onMove }: {
  rooms: PlacedRoom[]; info: (name: string) => RoomInfo; selected: string | null; onSelect: (name: string) => void; onMove?: (name: string, r: Rect) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ px: number; py: number; from: PlacedRoom; resize: boolean } | null>(null);
  const [drag, setDrag] = useState<PlacedRoom | null>(null);
  // στην αλλαγή μένουν δύο γραμμές ελεύθερες κάτω, για να έχει πού να πάει ένας χώρος
  const rows = Math.max(MIN_ROWS, rowsOf(rooms) + (onMove ? 2 : 0));

  const down = (e: PointerEvent, from: PlacedRoom, resize: boolean) => {
    if (!onMove || !e.isPrimary) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { px: e.clientX, py: e.clientY, from, resize };
    onSelect(from.name);
  };
  const move = (e: PointerEvent) => {
    const s = start.current, width = box.current?.clientWidth;
    if (!s || !width) return;
    const cell = width / COLS, dx = Math.round((e.clientX - s.px) / cell), dy = Math.round((e.clientY - s.py) / cell), f = s.from;
    setDrag(s.resize ? { ...f, w: clamp(f.w + dx, 1, COLS - f.x), h: clamp(f.h + dy, 1, rows - f.y) } : { ...f, x: clamp(f.x + dx, 0, COLS - f.w), y: clamp(f.y + dy, 0, rows - f.h) });
  };
  const end = (commit: boolean) => {
    const s = start.current;
    start.current = null;
    setDrag(null);
    if (!commit || !s || !drag) return;
    const { name, ...r } = drag;
    if (canPlace(rooms, name, r)) onMove?.(name, r);
  };

  return (
    <div ref={box} role="group" aria-label={t('Κάτοψη')} className="relative w-full overflow-hidden rounded-2xl bg-surface-2" style={{ aspectRatio: `${COLS} / ${rows}` }}>
      {rooms.map((room) => {
        const r = drag?.name === room.name ? drag : room;
        const { sub, warn } = info(room.name);
        const on = selected === room.name, bad = r === drag && !canPlace(rooms, room.name, r);
        const tone = bad ? 'bg-bad-soft text-bad' : on ? 'bg-accent-soft' : warn ? 'bg-warn-soft' : 'bg-surface';
        return (
          <div key={room.name} className={`absolute p-1 ${r === drag ? 'z-10' : ''}`} style={{ left: pct(r.x, COLS), top: pct(r.y, rows), width: pct(r.w, COLS), height: pct(r.h, rows) }}>
            <button type="button" aria-pressed={on} onClick={() => onSelect(room.name)}
              onPointerDown={(e) => down(e, room, false)} onPointerMove={move} onPointerUp={() => end(true)} onPointerCancel={() => end(false)}
              className={`flex size-full flex-col items-start overflow-hidden rounded-xl p-2 text-left shadow-card ${tone} ${on ? 'ring-2 ring-accent' : ''} ${onMove ? 'touch-none cursor-move select-none' : ''}`}>
              <span className="line-clamp-2 w-full break-words text-[14px] font-bold leading-tight">{room.name}</span>
              {sub && <span className="mt-0.5 line-clamp-2 w-full text-[12px] leading-tight text-ink-2">{sub}</span>}
            </button>
            {onMove && on && (
              <span aria-hidden="true" onPointerDown={(e) => down(e, room, true)} onPointerMove={move} onPointerUp={() => end(true)} onPointerCancel={() => end(false)}
                className="absolute bottom-0 right-0 flex size-9 touch-none cursor-nwse-resize items-end justify-end p-1"><span className="size-4 rounded-full border-2 border-surface bg-accent shadow-card" /></span>
            )}
          </div>
        );
      })}
    </div>
  );
}
