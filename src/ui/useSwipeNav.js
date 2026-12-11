import { useRef, useState } from "react";

// A card that follows the finger sideways; past 60px it moves to the previous
// (swipe right) or next (swipe left) page. Used by the expenses month card and the trip card.
export function useSwipeNav({ enabled, canBack, canFwd, onBack, onFwd }) {
  const drag = useRef(null);
  const [dx, setDx] = useState(0);
  const [enter, setEnter] = useState("");
  const back = () => { if (!canBack) return; setEnter("from-left"); onBack(); };
  const fwd = () => { if (!canFwd) return; setEnter("from-right"); onFwd(); };
  const handlers = enabled ? {
    onPointerDown: (e) => { if (e.target.closest("button, a, input")) return; drag.current = { x: e.clientX, y: e.clientY, on: false }; },
    onPointerMove: (e) => {
      const d = drag.current; if (!d) return;
      const mx = e.clientX - d.x, my = e.clientY - d.y;
      if (!d.on) { if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.3) { d.on = true; e.currentTarget.setPointerCapture?.(e.pointerId); } else if (Math.abs(my) > 10) { drag.current = null; return; } else return; }
      const blocked = (mx > 0 && !canBack) || (mx < 0 && !canFwd);
      setDx(blocked ? mx * 0.2 : mx * 0.7);
    },
    onPointerUp: (e) => {
      const d = drag.current; drag.current = null; if (!d?.on) return;
      const mx = e.clientX - d.x;
      setDx(0);
      if (mx > 60) back(); else if (mx < -60) fwd();
    },
    onPointerCancel: () => { drag.current = null; setDx(0); },
  } : {};
  return { dx, enter, setEnter, handlers, back, fwd };
}
