/**
 * Όρια φωτογραφίας: τέσσερις γωνίες που σέρνονται ανεξάρτητα, σύρσιμο όλου του σχήματος, περιστροφή. Το περιεχόμενο ισιώνει σε
 * ορθογώνιο (domain/crop). Στο iPhone οι γωνίες βρίσκονται μόνες τους την πρώτη φορά. Με πληκτρολόγιο, βελάκια σε κάθε γωνία.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dragCorner, moveCrop, turnRight, WHOLE, type Crop } from '@/domain/crop';
import { drawTurned, pixelsOf, type Pixels } from '@/services/image';
import { useLatest } from '@/hooks/useLatest';
import { findCorners, photoCornersAvailable } from '@/services/photoCorners';
import { t } from '@/i18n';
import { CropLoupe } from './CropLoupe';
import { CropResult } from './CropResult';
import { Sheet } from './Sheet';
import { toast } from './Toast';

const STEP = 0.02;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const pct = (n: number) => `${n * 100}%`;
const CORNER_LABELS = () => [t('Πάνω αριστερή γωνία'), t('Πάνω δεξιά γωνία'), t('Κάτω δεξιά γωνία'), t('Κάτω αριστερή γωνία')];

export function PhotoCrop({ photo, crop: initial, busy, onSave, onClose }: {
  /** ολόκληρη η φωτογραφία */ photo: Blob; crop?: Crop; busy: boolean; onSave: (c: Crop) => void; onClose: () => void;
}) {
  const [crop, setCrop] = useState<Crop>(initial ?? WHOLE);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  // η φωτογραφία όπως φαίνεται (γυρισμένη), για τον φακό και το αποτέλεσμα
  const [shown, setShown] = useState<{ turn: number; photo: Pixels } | null>(null);
  const [drag, setDrag] = useState<{ corner: number; width: number } | null>(null);
  const start = useRef<{ x: number; y: number; from: Crop; corner: number | null } | null>(null);
  // μόλις ο χρήστης αγγίξει κάτι, μια αργοπορημένη αυτόματη εύρεση δεν του αλλάζει τις γωνίες
  const touched = useRef(!!initial);
  const [auto, setAuto] = useState(false);
  const { turn } = crop;
  useEffect(() => {
    let on = true;
    drawTurned(photo, turn, 1200).then((c) => {
      const view = canvas.current;
      if (!on || !view) return;
      view.width = c.width; view.height = c.height;
      view.getContext('2d')!.drawImage(c, 0, 0);
      setShown({ turn, photo: pixelsOf(c) });
    }, () => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [photo, turn]);

  /** Γωνίες που βρέθηκαν μόνες τους. Με το δάχτυλο κάτω περιμένουν: μπαίνουν αν σηκωθεί χωρίς να σύρει, αλλιώς ισχύει η κίνησή του. */
  const waiting = useRef<Crop | null>(null);
  const place = (found: Crop) => { if (start.current) waiting.current = found; else { setCrop(found); setAuto(true); } };
  const onFound = useLatest(place);
  useEffect(() => {
    if (touched.current) return;
    let on = true;
    findCorners(photo, 0).then((corners) => { if (on && corners && !touched.current) onFound.current({ turn: 0, corners }); }, () => {});
    return () => { on = false; };
  }, [photo, onFound]);
  /** αυξάνεται με κάθε κίνηση του χρήστη: μια εύρεση που ξεκίνησε πριν από αυτήν δεν ισχύει πια */
  const edits = useRef(0);
  const edit = (fn: (c: Crop) => Crop) => { touched.current = true; edits.current++; waiting.current = null; setAuto(false); setCrop(fn); };
  const findAgain = async () => {
    touched.current = true;
    const asked = ++edits.current;
    const corners = await findCorners(photo, turn).catch(() => null);
    if (edits.current !== asked) return;
    if (corners) place({ turn, corners }); else toast(t('Δεν βρήκα καθαρές γωνίες. Βάλε τες με το χέρι.'), 'error');
  };

  const down = (e: PointerEvent, corner: number | null) => {
    if (!e.isPrimary) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, from: crop, corner };
    if (corner !== null) setDrag({ corner, width: canvas.current?.getBoundingClientRect().width ?? 0 });
  };
  const move = (e: PointerEvent) => {
    const s = start.current, box = canvas.current?.getBoundingClientRect();
    if (!s || !box?.width) return;
    const dx = (e.clientX - s.x) / box.width, dy = (e.clientY - s.y) / box.height;
    // null: το σχήμα θα διπλωνόταν — μένει η τελευταία σωστή θέση
    edit((c) => (s.corner === null ? moveCrop(s.from, dx, dy) : dragCorner(s.from, s.corner, dx, dy) ?? c));
  };
  const up = (e: PointerEvent) => {
    if (!e.isPrimary) return; // δεύτερο δάχτυλο: η κίνηση του πρώτου συνεχίζεται
    start.current = null; setDrag(null);
    if (waiting.current) { place(waiting.current); waiting.current = null; }
  };
  const keys = (e: KeyboardEvent, corner: number) => {
    const d = ARROWS[e.key];
    if (d) { e.preventDefault(); edit((c) => dragCorner(c, corner, d[0], d[1]) ?? c); }
  };
  const ready = shown?.turn === turn ? shown.photo : null; // μέχρι να γυρίσει η εικόνα, οι γωνίες δεν της ταιριάζουν
  const points = crop.corners.map((p) => `${p.x * 100},${p.y * 100}`).join(' '), labels = CORNER_LABELS();
  return (
    <Sheet title={t('Όρια φωτογραφίας')} onClose={onClose}
      footer={<button type="button" className="btn btn-primary w-full" disabled={busy || failed} onClick={() => onSave(crop)}>{busy ? t('Αποθήκευση…') : t('Αποθήκευση')}</button>}>
      {failed ? <p className="py-6 text-center text-ink-2">{t('Η φωτογραφία δεν άνοιξε.')}</p> : (
        <>
          <p className="text-[14px] leading-snug text-ink-2">{auto ? t('Βρήκα τις γωνίες. Διόρθωσέ τες αν χρειάζεται: ό,τι είναι μέσα θα ισιώσει.') : t('Βάλε κάθε γωνία πάνω στο αντικείμενο: ό,τι είναι μέσα θα ισιώσει. Η αρχική φωτογραφία μένει.')}</p>
          {/* περιθώριο όσο μισή λαβή: οι γωνίες στην άκρη της εικόνας πιάνονται ολόκληρες */}
          <div className="flex justify-center px-5 pb-5 pt-4">
            <div className="relative select-none">
              <canvas ref={canvas} className="block max-h-[38dvh] max-w-full" />
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
                <path d={`M0 0H100V100H0Z M${points.replaceAll(' ', 'L')}Z`} fillRule="evenodd" fill="rgb(0 0 0 / 0.55)" />
                <polygon points={points} fill="transparent" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" className="touch-none cursor-move"
                  onPointerDown={(e) => down(e, null)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
              </svg>
              {crop.corners.map((p, c) => (
                <button key={c} type="button" aria-label={labels[c]} className="absolute flex size-11 -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab items-center justify-center" style={{ left: pct(p.x), top: pct(p.y) }}
                  onPointerDown={(e) => down(e, c)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => keys(e, c)}>
                  <span className="size-5 rounded-full border-2 border-white bg-accent shadow-card" />
                </button>
              ))}
              {drag && ready && <CropLoupe photo={ready.canvas} corners={crop.corners} corner={drag.corner} shownWidth={drag.width} />}
            </div>
          </div>
          {ready && <CropResult photo={ready} corners={crop.corners} />}
          <div className="flex gap-2.5">
            <button type="button" className="btn btn-plain flex-1 px-2" onClick={() => edit(turnRight)}>{t('Περιστροφή')}</button>
            <button type="button" className="btn btn-plain flex-1 px-2" onClick={() => edit(() => WHOLE)}>{t('Ολόκληρη')}</button>
            {photoCornersAvailable && <button type="button" className="btn btn-plain flex-1 px-2" onClick={() => void findAgain()}>{t('Αυτόματα')}</button>}
          </div>
        </>
      )}
    </Sheet>
  );
}
