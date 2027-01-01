/**
 * Κατάσταση των λιστών (αναζήτηση, φίλτρα, ταξινόμηση): μένει όταν ανοίγεις μια εγγραφή και γυρνάς. Η αναζήτηση και τα φίλτρα
 * ισχύουν όσο είναι ανοιχτή η εφαρμογή· η ταξινόμηση θυμάται την τελευταία επιλογή σε αυτή τη συσκευή.
 */
import { useSyncExternalStore } from 'react';
import { NO_FILTERS, sorts, type Filters, type Sort } from '@/domain/search';
import { NO_TASK_FILTERS, taskSorts, type TaskFilters, type TaskSort } from '@/domain/taskSearch';

function listView<F, S extends string>(key: string, filters: F, allowed: readonly S[], fallback: S) {
  type State = { query: string; filters: F; sort: S };
  const saved = (): S => { try { const v = localStorage.getItem(key); return allowed.find((s) => s === v) ?? fallback; } catch { return fallback; } };
  let state: State = { query: '', filters, sort: saved() };
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
  return {
    use: (): State => useSyncExternalStore(subscribe, () => state),
    set(patch: Partial<State>) {
      state = { ...state, ...patch };
      if (patch.sort) try { localStorage.setItem(key, patch.sort); } catch { /* ισχύει για αυτή τη συνεδρία */ }
      listeners.forEach((l) => l());
    },
  };
}

const library = listView<Filters, Sort>('manuals-sort-library', NO_FILTERS, sorts, 'relevance');
export const useViewState = library.use;
export const setViewState = library.set;

const tasks = listView<TaskFilters, TaskSort>('manuals-sort-tasks', NO_TASK_FILTERS, taskSorts, 'date');
export const useTaskView = tasks.use;
export const setTaskView = tasks.set;

export const statTabs = ['value', 'spend', 'warranty', 'missing'] as const;
export type StatTab = (typeof statTabs)[number];
/** «ταξινόμηση» εδώ είναι η καρτέλα: ο ίδιος μηχανισμός, θυμάται την τελευταία */
const stats = listView<null, StatTab>('manuals-stats-tab', null, statTabs, 'value');
export const useStatTab = (): StatTab => stats.use().sort;
export const setStatTab = (sort: StatTab): void => stats.set({ sort });
