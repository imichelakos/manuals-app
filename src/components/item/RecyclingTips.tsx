/**
 * «Όταν δεν θα το χρειάζεσαι»: γενικές συμβουλές ανακύκλωσης της ίδιας της συσκευής (domain/recyclingTips).
 * Μία γραμμή που ανοίγει φύλλο: είναι χρήσιμο στο τέλος της ζωής του προϊόντος, όχι κάθε φορά που ανοίγει η καρτέλα.
 */
import { useState } from 'react';
import type { Item } from '@/domain/model';
import { groupOf } from '@/domain/groups';
import { recyclingTips, sourceUrl, type SourceId, type TipId } from '@/domain/recyclingTips';
import { getLang, t } from '@/i18n';
import { ExternalLink } from '@/components/ExternalLink';
import { IconRecycle } from '@/components/icons';
import { Sheet } from '@/components/Sheet';

const text = (id: TipId): string => ({
  reuse: t('Αν λειτουργεί ακόμη, σκέψου επισκευή ή δωρεά πριν την ανακύκλωση.'),
  symbol: t('Μην την πετάξεις στα κοινά σκουπίδια: ο διαγραμμένος κάδος με ρόδες πάνω στη συσκευή σημαίνει χωριστή συλλογή.'),
  cooling: t('Οι συσκευές ψύξης έχουν ψυκτικά αέρια (π.χ. HFC ή υδρογονάνθρακες) που αφαιρούνται υποχρεωτικά κατά την επεξεργασία. Παράδωσέ τη ολόκληρη σε σημείο συλλογής και μην ανοίξεις το κύκλωμα ψύξης.'),
  lamps: t('Λαμπτήρες εκκένωσης αερίου (π.χ. φθορισμού) και εξαρτήματα με υδράργυρο αφαιρούνται χωριστά κατά την επεξεργασία: οι λαμπτήρες πάνε σε σημείο συλλογής, όχι στα σκουπίδια.'),
  data: t('Πριν τη δώσεις, σβήσε όλα τα προσωπικά δεδομένα (π.χ. επαναφορά εργοστασιακών ρυθμίσεων).'),
  batteries: t('Βγάλε τις μπαταρίες, αν αφαιρούνται: ανακυκλώνονται χωριστά.'),
  lithium: t('Μπαταρίες λιθίου, και συσκευές που τις έχουν, δεν πάνε στα οικιακά σκουπίδια ούτε στον κάδο ανακύκλωσης.'),
  takeBack: t('Πολλοί κατασκευαστές και καταστήματα έχουν προγράμματα επιστροφής· αλλιώς ψάξε πιστοποιημένο ανακυκλωτή ηλεκτρονικών στην περιοχή σου.'),
  unpowered: t('Δεν είναι ηλεκτρική συσκευή: για ογκώδη αντικείμενα ρώτα τον δήμο σου, ή δώσ’ το για να ξαναχρησιμοποιηθεί.'),
})[id];

const sourceLabel = (id: SourceId): string => ({
  annex7: t('Οδηγία 2012/19/ΕΕ, Παράρτημα VII'),
  annex9: t('Οδηγία 2012/19/ΕΕ, άρθρο 14 και Παράρτημα IX'),
  epa: 'U.S. EPA',
})[id];

export function RecyclingTipsSection({ item }: { item: Item }) {
  const tips = recyclingTips({ name: item.name, group: groupOf(item) });
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="card flex w-full items-center gap-3 px-5 py-4 text-left" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <IconRecycle className="shrink-0 text-2xl text-ok" />
        <span className="min-w-0 flex-1 text-[15px] font-bold">{t('Όταν δεν θα το χρειάζεσαι')}</span>
        <span className="text-ink-3" aria-hidden="true">›</span>
      </button>
      {open && (
        <Sheet title={t('Όταν δεν θα το χρειάζεσαι')} onClose={() => setOpen(false)}>
          <ul className="space-y-2.5">
            {tips.map((tip) => (
              <li key={tip.id} className="rounded-2xl bg-surface-2 p-3.5 text-[15px] leading-relaxed">
                {text(tip.id)}
                {tip.source && <ExternalLink href={sourceUrl(tip.source, getLang())} className="mt-1 block text-[12px] font-semibold text-accent">{t('Πηγή: {s}', { s: sourceLabel(tip.source) })}</ExternalLink>}
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
