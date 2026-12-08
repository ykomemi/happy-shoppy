import { useEffect, useRef, useState } from "react";

// Bottom sheet with grabber, drag-to-dismiss and exit animation.
// children may be a function receiving `close` so actions can dismiss it.
export function Sheet({ onClose, children, label }) {
  const [closing, setClosing] = useState(false);
  const drag = useRef(null);
  const sheetRef = useRef();
  const closingRef = useRef(false);

  const close = (after) => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setTimeout(() => { onClose(); if (typeof after === "function") after(); }, 200);
  };

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector("button")?.focus({ preventScroll: true });
    // the page behind stays put while a sheet is open
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); html.style.overflow = prev; };
  }, []);

  // Dragging the grabber moves the sheet directly (no re-render per pixel)
  const setY = (y) => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.transition = y ? "none" : "";
    el.style.animation = "none";
    el.style.transform = `translate3d(-50%, ${y}px, 0)`;
  };
  const down = (e) => { drag.current = { y: e.clientY, dy: 0 }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { if (!drag.current) return; drag.current.dy = Math.max(0, e.clientY - drag.current.y); setY(drag.current.dy); };
  const up = () => {
    if (!drag.current) return;
    const { dy } = drag.current;
    drag.current = null;
    if (dy > 90) { const el = sheetRef.current; if (el) { el.style.transition = "transform .2s ease-in"; el.style.transform = "translate3d(-50%, 100%, 0)"; } close(); }
    else { const el = sheetRef.current; if (el) { el.style.transition = "transform .2s var(--ease-out)"; el.style.transform = "translate3d(-50%, 0, 0)"; } }
  };

  return (
    <>
      <div className={"backdrop" + (closing ? " closing" : "")} onClick={() => close()} />
      <div
        ref={sheetRef}
        className={"sheet" + (closing ? " closing" : "")}
        role="dialog" aria-modal="true" aria-label={label}
      >
        <div className="sheet-grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="grabber" />
        </div>
        {typeof children === "function" ? children(close) : children}
      </div>
    </>
  );
}

export function ConfirmSheet({ onClose, emoji, title, body, cancelLabel, confirmLabel, onConfirm, tone = "primary" }) {
  return (
    <Sheet onClose={onClose} label={title}>
      {(close) => (
        <>
          <div className="sheet-hero">
            <div className="big">{emoji}</div>
            <h3>{title}</h3>
            {body && <p>{body}</p>}
          </div>
          <div className="sheet-actions">
            <button className={"btn " + tone} onClick={() => close(onConfirm)}>{confirmLabel}</button>
            <button className="btn plain" onClick={() => close()}>{cancelLabel}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
