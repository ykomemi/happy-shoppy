import { useEffect, useRef, useState } from "react";

// Bottom sheet with grabber, drag-to-dismiss and exit animation.
// children may be a function receiving `close` so actions can dismiss it.
export function Sheet({ onClose, children, label }) {
  const [closing, setClosing] = useState(false);
  const [dy, setDy] = useState(0);
  const drag = useRef(null);
  const sheetRef = useRef();

  const close = (after) => {
    if (closing) return;
    setClosing(true);
    setTimeout(() => { onClose(); if (typeof after === "function") after(); }, 220);
  };

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const down = (e) => { drag.current = { y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { if (drag.current) setDy(Math.max(0, e.clientY - drag.current.y)); };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    if (dy > 90) close(); else setDy(0);
  };

  return (
    <>
      <div className={"backdrop" + (closing ? " closing" : "")} onClick={() => close()} />
      <div
        ref={sheetRef}
        className={"sheet" + (closing ? " closing" : "")}
        role="dialog" aria-modal="true" aria-label={label}
        style={dy ? { transform: `translate(-50%, ${dy}px)`, transition: "none", animation: "none" } : undefined}
      >
        <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ padding: "4px 0 2px", cursor: "grab", touchAction: "none" }}>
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
