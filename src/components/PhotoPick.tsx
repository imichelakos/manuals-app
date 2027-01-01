/** Φωτογραφίες που χρειάζονται μόνο για ένα έγγραφο ή μια αποστολή: μικραίνουν στη συσκευή (χωρίς τα στοιχεία τοποθεσίας της
 *  κάμερας) και δεν αποθηκεύονται. Οι προσωρινές διευθύνσεις απελευθερώνονται όταν κλείσει η οθόνη. */
import { useEffect, useState } from 'react';
import { useLatest } from '@/hooks/useLatest';
import { t } from '@/i18n';
import { prepareImage } from '@/services/image';
import { FilePick, IMAGE_TYPES } from './controls';
import { IconCamera, IconClose, IconImage } from './icons';
import { toast } from './Toast';

export interface Photo { url: string; blob: Blob }

export function usePhotos(max: number) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const add = async (files: Blob[]) => {
    const room = max - photos.length;
    if (files.length > room) toast(t('Έως {n} φωτογραφίες.', { n: max }), 'error');
    for (const f of files.slice(0, room)) {
      try {
        const { full } = await prepareImage(f);
        setPhotos((p) => [...p, { blob: full, url: URL.createObjectURL(full) }]);
      } catch { toast(t('Η φωτογραφία δεν μπόρεσε να διαβαστεί.'), 'error'); }
    }
  };
  const openUrls = useLatest(photos);
  useEffect(() => () => { for (const p of openUrls.current) URL.revokeObjectURL(p.url); }, [openUrls]);
  const remove = (p: Photo) => { URL.revokeObjectURL(p.url); setPhotos((all) => all.filter((x) => x !== p)); };
  return { photos, add, remove };
}

export function PhotoPick({ photos, add, remove, alt }: ReturnType<typeof usePhotos> & { alt: (n: number) => string }) {
  return (
    <>
      {photos.length > 0 && (
        <ul className="mb-2.5 grid grid-cols-4 gap-2">
          {photos.map((p, i) => (
            <li key={p.url} className="relative aspect-square overflow-hidden rounded-xl bg-surface-2">
              <img src={p.url} alt={alt(i + 1)} className="size-full object-cover" />
              <button type="button" className="icon-btn absolute right-0 top-0 size-9 bg-surface" onClick={() => remove(p)} aria-label={t('Αφαίρεση φωτογραφίας {n}', { n: i + 1 })}><IconClose className="text-base" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <FilePick accept={IMAGE_TYPES} capture className="btn btn-plain" onFiles={(f) => void add(f)}><IconCamera className="text-xl" />{t('Κάμερα')}</FilePick>
        <FilePick accept={IMAGE_TYPES} multiple className="btn btn-plain" onFiles={(f) => void add(f)}><IconImage className="text-xl" />{t('Φωτογραφίες')}</FilePick>
      </div>
    </>
  );
}
