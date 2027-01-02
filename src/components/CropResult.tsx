/** Το ισιωμένο αποτέλεσμα, ζωντανά κάτω από τη φωτογραφία: ο χρήστης βλέπει τι θα αποθηκευτεί πριν το αποθηκεύσει. */
import { useEffect, useRef } from 'react';
import type { Corners } from '@/domain/crop';
import { flatten, type Pixels } from '@/services/image';
import { t } from '@/i18n';

export function CropResult({ photo, corners }: { photo: Pixels; corners: Corners }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const c = ref.current;
      if (!c) return;
      const flat = flatten(photo, corners, 420);
      c.width = flat.width; c.height = flat.height;
      c.getContext('2d')?.drawImage(flat, 0, 0); // χωρίς καμβά (π.χ. έλλειψη μνήμης) απλώς δεν φαίνεται
    });
    return () => cancelAnimationFrame(frame);
  }, [photo, corners]);
  return (
    <figure className="mb-3 flex h-28 items-center gap-3 rounded-2xl bg-surface-2 p-3" aria-label={t('Ισιωμένη φωτογραφία')}>
      <figcaption className="flex-1 text-[14px] font-semibold text-ink-2">{t('Έτσι θα αποθηκευτεί')}</figcaption>
      <canvas ref={ref} className="block max-h-full max-w-[60%] rounded-lg" />
    </figure>
  );
}
