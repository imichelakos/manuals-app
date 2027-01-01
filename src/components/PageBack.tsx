/** Κουμπί «πίσω» μιας σελίδας, μαζί με το σύρσιμο από την άκρη που κάνει το ίδιο. */
import { useRef } from 'react';
import { useEdgeBack } from '@/hooks/useEdgeBack';
import { IconBack } from './icons';

export function PageBack({ label, onBack }: { label: string; onBack: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEdgeBack(ref, onBack);
  return <button ref={ref} type="button" className="icon-btn -ml-2" onClick={onBack} aria-label={label}><IconBack className="text-2xl" /></button>;
}
