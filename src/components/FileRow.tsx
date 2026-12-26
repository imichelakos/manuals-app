/** Αρχεία μέσα σε οθόνες: η γραμμή ενός συνημμένου, και η αποθήκευση νέων με μήνυμα στον χρήστη όταν κάτι δεν μπαίνει. */
import type { ReactNode } from 'react';
import type { Attachment, AttachmentKind } from '@/domain/model';
import { FileError, prettySize, storeFile } from '@/services/files';
import { useBlobUrl } from '@/hooks/useBlobUrl';
import { t } from '@/i18n';
import { toast } from './Toast';
import { IconFile } from './icons';

const fileErrorText = (e: unknown) =>
  e instanceof FileError && e.code === 'too-big' ? t('Το αρχείο είναι πολύ μεγάλο (όριο 200 MB).')
    : e instanceof FileError && e.code === 'unsupported' ? t('Δεκτά είναι αρχεία PDF και εικόνες.')
    : t('Το αρχείο δεν αποθηκεύτηκε. Ίσως δεν υπάρχει ελεύθερος χώρος.');

/** Αποθηκεύει αρχεία στη συσκευή και επιστρέφει τα στοιχεία όσων μπήκαν· ο καλών τα βάζει στην εγγραφή του. */
export async function storeFiles(files: File[], o: { kind: AttachmentKind; origin: Attachment['origin']; sourceUrl?: string; fallbackName: string }): Promise<Attachment[]> {
  const added: Attachment[] = [];
  for (const f of files) {
    try { added.push(await storeFile(f, { kind: o.kind, origin: o.origin, sourceUrl: o.sourceUrl, name: f.name || o.fallbackName })); }
    catch (e) { toast(fileErrorText(e), 'error'); }
  }
  return added;
}

/** Πάτημα στη γραμμή → άνοιγμα· `children`: τα κουμπιά δεξιά. Κενός τίτλος: «Χωρίς τίτλο». */
export function FileRow({ a, title, onOpen, children }: { a: Attachment; title: string; onOpen: () => void; children?: ReactNode }) {
  const thumb = useBlobUrl(a.thumbId);
  return (
    <li className="flex items-center gap-1 rounded-2xl bg-surface-2 p-2">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={onOpen}
        aria-label={t('Άνοιγμα {name}', { name: title || t('Έγγραφο') })}>
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface text-2xl text-accent">
          {thumb ? <img src={thumb} alt="" className="size-full object-cover" /> : <IconFile />}
        </span>
        <span className="min-w-0">
          <span className={`line-clamp-2 break-words text-[15px] font-semibold leading-snug ${title ? '' : 'text-ink-3'}`}>{title || t('Χωρίς τίτλο')}</span>
          <span className="block text-[13px] text-ink-2">{a.mime === 'application/pdf' ? 'PDF' : t('Εικόνα')} · {prettySize(a.size)}</span>
          {a.note && <span className="mt-0.5 line-clamp-2 block break-words text-[13px] text-ink-2">{a.note}</span>}
        </span>
      </button>
      {children}
    </li>
  );
}
