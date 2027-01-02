/** Μεγεθυντικός φακός όσο σέρνεται μια γωνία: το δάχτυλο κρύβει ακριβώς το σημείο που πρέπει να φανεί. Στέκεται στην απέναντι πλευρά. */
import { useEffect, useRef } from 'react';
import type { Corners } from '@/domain/crop';

const SIZE = 128, ZOOM = 3;

export function CropLoupe({ photo, corners, corner, shownWidth }: {
  photo: HTMLCanvasElement; corners: Corners; corner: number; /** πλάτος της φωτογραφίας στην οθόνη */ shownWidth: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const p = corners[corner]!;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1), side = Math.round(SIZE * dpr), ctx = c.getContext('2d')!;
    c.width = side; c.height = side;                         // αδειάζει και τον καμβά: έξω από τη φωτογραφία μένει σκούρο
    const k = (shownWidth / photo.width) * ZOOM * dpr;       // pixel φωτογραφίας → pixel φακού
    const at = (q: { x: number; y: number }) => [(q.x - p.x) * photo.width * k + side / 2, (q.y - p.y) * photo.height * k + side / 2] as const;
    ctx.drawImage(photo, ...at({ x: 0, y: 0 }), photo.width * k, photo.height * k);
    // οι δύο πλευρές που ξεκινούν από τη γωνία: φαίνεται αν πέφτουν πάνω στις άκρες του αντικειμένου
    ctx.beginPath();
    ctx.moveTo(...at(corners[(corner + 3) % 4]!)); ctx.lineTo(side / 2, side / 2); ctx.lineTo(...at(corners[(corner + 1) % 4]!));
    ctx.lineWidth = 4 * dpr; ctx.strokeStyle = 'rgb(0 0 0 / 0.45)'; ctx.stroke();
    ctx.lineWidth = 2 * dpr; ctx.strokeStyle = '#fff'; ctx.stroke();
  }, [photo, corners, corner, p, shownWidth]);
  return (
    <div aria-hidden="true" data-loupe className={`pointer-events-none absolute -top-3 z-10 overflow-hidden rounded-full border-4 border-white bg-black shadow-card ${p.x < 0.5 ? '-right-3' : '-left-3'}`} style={{ width: SIZE, height: SIZE }}>
      <canvas ref={ref} className="block size-full" />
      <span className="absolute left-1/2 top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent" />
    </div>
  );
}
