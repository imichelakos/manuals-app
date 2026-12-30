/**
 * Σύρσιμο από την αριστερή άκρη της οθόνης → πίσω, όπως στο iOS. Κάνει ό,τι ακριβώς και το κουμπί «πίσω» της σελίδας, άρα από
 * ένα προϊόν γυρνά πάντα στη Βιβλιοθήκη, όπως κι αν άνοιξε. (Το allowsBackForwardNavigationGestures του WKWebView ακολουθεί
 * το ιστορικό: από τη Βιβλιοθήκη θα ξαναγυρνούσε στο προϊόν.)
 */
import { useEffect, type RefObject } from 'react';
import { useLatest } from './useLatest';

const EDGE = 24;      // px από την άκρη όπου ξεκινά η κίνηση
const LOCK = 8;       // px πριν αποφασιστεί αν είναι οριζόντια
const DISTANCE = 90;  // px για να μετρήσει

/** `anchor`: στοιχείο μέσα στη σελίδα· κινείται ολόκληρη η σελίδα που το περιέχει. */
export function useEdgeBack(anchor: RefObject<HTMLElement | null>, onBack: () => void): void {
  const back = useLatest(onBack);
  useEffect(() => {
    let from: { x: number; y: number } | null = null, locked = false, dx = 0;
    const page = () => anchor.current?.closest<HTMLElement>('main > *') ?? null;
    const move = (x: number, animate: boolean) => {
      const el = page();
      if (!el) return;
      el.style.transition = animate ? 'transform 180ms ease-out' : 'none';
      el.style.transform = x ? `translateX(${x}px)` : '';
    };
    const start = (e: TouchEvent) => {
      const p = e.touches[0]!;
      // ανοιχτό φύλλο: η κίνηση ανήκει σε εκείνο
      from = e.touches.length === 1 && p.clientX <= EDGE && !document.querySelector('[role="dialog"]') ? { x: p.clientX, y: p.clientY } : null;
      locked = false; dx = 0;
    };
    const drag = (e: TouchEvent) => {
      if (!from) return;
      const p = e.touches[0]!, x = p.clientX - from.x, y = Math.abs(p.clientY - from.y);
      if (!locked) {
        if (Math.max(Math.abs(x), y) < LOCK) return;
        if (x < y) { from = null; return; }
        locked = true;
      }
      e.preventDefault(); // όχι κάθετη κύλιση στη μέση της κίνησης
      dx = Math.max(0, x);
      move(dx, false);
    };
    const end = (e: TouchEvent) => {
      if (!from || !locked) { from = null; return; }
      from = null;
      const go = e.type === 'touchend' && dx > DISTANCE;
      move(0, !go);
      if (go) back.current();
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', drag, { passive: false });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', end);
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', drag);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', end);
    };
  }, [anchor, back]);
}
