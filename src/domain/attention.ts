/**
 * «Θέλουν προσοχή»: ό,τι χρειάζεται μια κίνηση τώρα, από όλο το σπίτι. Εγγυήσεις που λήγουν, ασφαλιστήρια που λήγουν ή
 * έληξαν, εργασίες που άργησαν ή είναι κοντά. Σε αντίθεση με τις ειδοποιήσεις (data/inbox) δεν σβήνεται: φεύγει όταν λυθεί.
 * Εγγύηση που έληξε δεν μπαίνει, γιατί δεν μπορεί να γίνει κάτι.
 */
import { daysBetween, type IsoDate } from './dates';
import { POLICY_EXPIRING_DAYS } from './policy';
import { aboutOf, coverages, type Reminder, type ReminderSource } from './reminders';
import { EXPIRING_DAYS } from './warranty';

export type Attention = Pick<Reminder, 'about' | 'recordId' | 'name' | 'until' | 'daysLeft'> & { key: string };

const TASK_DAYS = 7;
const WINDOW: Record<Reminder['about'], number> = { warranty: EXPIRING_DAYS, policy: POLICY_EXPIRING_DAYS, task: TASK_DAYS };

/** Πιο επείγοντα (και όσα άργησαν) πρώτα. */
export function needsAttention(sources: ReminderSource[], today: IsoDate): Attention[] {
  const out: Attention[] = [];
  for (const s of sources) {
    if (s.deleted) continue;
    const about = aboutOf(s);
    for (const { until, name, partId } of coverages(s)) {
      const daysLeft = daysBetween(today, until);
      if (daysLeft === null || daysLeft > WINDOW[about] || (daysLeft < 0 && about === 'warranty')) continue;
      out.push({ key: `${s.id}:${partId ?? ''}`, about, recordId: s.id, name, until, daysLeft });
    }
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name));
}
