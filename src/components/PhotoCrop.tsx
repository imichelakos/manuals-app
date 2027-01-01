/** Όρια φωτογραφίας: σύρσιμο γωνιών ή όλου του πλαισίου, περιστροφή. Με πληκτρολόγιο, βελάκια πάνω σε κάθε γωνία. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dragCorner, moveCrop, turnRight, WHOLE, type Corner, type Crop } from '@/domain/crop';
import { drawTurned } from '@/services/image';
import { t } from '@/i18n';
import { Sheet } from './Sheet';

const STEP = 0.02;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const pct = (n: number) => `${n * 100}%`;

export function PhotoCrop({ photo, crop: initial, busy, onSave, onClose }: {
  /** ολόκληρη η φωτογραφία */ photo: Blob; crop?: Crop; busy: boolean; onSave: (c: Crop) => void; onClose: () => void;
}) {
  const [crop, setCrop] = useState<Crop>(initial ?? WHOLE);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number; from: Crop; corner: Corner | null } | null>(null);
  const { turn } = crop;
  useEffect(() => {
    let on = true;
    drawTurned(photo, turn, 1200).then((c) => {
      const view = canvas.current;
      if (!on || !view) return;
      view.width = c.width; view.height = c.height;
      view.getContext('2d')!.drawImage(c, 0, 0);
    }, () => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [photo, turn]);

  const down = (e: PointerEvent, corner: Corner | null) => {
    if (!e.isPrimary) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, from: crop, corner };
  };
  const move = (e: PointerEvent) => {
    const s = start.current, box = canvas.current?.getBoundingClientRect();
    if (!s || !box?.width) return;
    const dx = (e.clientX - s.x) / box.width, dy = (e.clientY - s.y) / box.height;
    setCrop(s.corner ? dragCorner(s.from, s.corner, dx, dy) : moveCrop(s.from, dx, dy));
  };
  const up = () => { start.current = null; };
  const keys = (e: KeyboardEvent, corner: Corner) => {
    const d = ARROWS[e.key];
    if (d) { e.preventDefault(); setCrop((c) => dragCorner(c, corner, d[0], d[1])); }
  };
  const corners: [Corner, string, string][] = [
    ['nw', t('Πάνω αριστερή γωνία'), 'left-0 top-0 -translate-x-1/2 -translate-y-1/2'], ['ne', t('Πάνω δεξιά γωνία'), 'right-0 top-0 translate-x-1/2 -translate-y-1/2'],
    ['sw', t('Κάτω αριστερή γωνία'), 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2'], ['se', t('Κάτω δεξιά γωνία'), 'bottom-0 right-0 translate-x-1/2 translate-y-1/2'],
  ];
  return (
    <Sheet title={t('Όρια φωτογραφίας')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy || failed} onClick={() => onSave(crop)}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      {failed ? <p className="py-6 text-center text-ink-2">{t('Η φωτογραφία δεν άνοιξε.')}</p> : (
        <>
          <p className="text-[14px] leading-snug text-ink-2">{t('Σύρε τις γωνίες. Η αρχική φωτογραφία μένει, για να μπορείς να αλλάξεις τα όρια και αργότερα.')}</p>
          {/* περιθώριο όσο μισή λαβή: οι γωνίες στην άκρη της εικόνας πιάνονται ολόκληρες */}
          <div className="flex justify-center px-5 py-6">
            <div className="relative select-none">
              <canvas ref={canvas} className="block max-h-[50dvh] max-w-full" />
              <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
                <div className="absolute shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }} />
              </div>
              <div className="absolute touch-none cursor-move border-2 border-white" style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }}
                onPointerDown={(e) => down(e, null)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                {corners.map(([c, label, at]) => (
                  <button key={c} type="button" aria-label={label} className={`absolute flex size-11 touch-none items-center justify-center ${at} ${c === 'nw' || c === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`}
                    onPointerDown={(e) => down(e, c)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => keys(e, c)}>
                    <span className="size-5 rounded-full border-2 border-white bg-accent shadow-card" />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" className="btn btn-plain" onClick={() => setCrop(turnRight)}>{t('Περιστροφή')}</button>
            <button type="button" className="btn btn-plain" onClick={() => setCrop(WHOLE)}>{t('Ολόκληρη')}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
