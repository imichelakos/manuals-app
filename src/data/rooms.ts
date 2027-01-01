/** Η μία λίστα χώρων της εφαρμογής: από τον χάρτη, τα προϊόντα και τις εργασίες (domain/rooms). */
import { useMemo } from 'react';
import { roomLabeler, roomNames } from '@/domain/rooms';
import { compareText } from '@/i18n';
import { useFloors } from './floors';
import { useItems } from './library';
import { useTasks } from './tasks';

export function useRooms(): { names: string[]; label: (name: string) => string } {
  const floors = useFloors(), items = useItems(), tasks = useTasks();
  return useMemo(() => {
    const sources = [floors.flatMap((f) => f.rooms.map((r) => r.name)), items.map((i) => i.room), tasks.map((x) => x.room)];
    return { names: roomNames(...sources).sort(compareText), label: roomLabeler(...sources) };
  }, [floors, items, tasks]);
}
