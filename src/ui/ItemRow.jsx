import { useRef, useState } from "react";
import { Icon } from "./icons";
import { rtlSign } from "../langs";

const OPEN_X = -88;

// Generic swipe-left-to-delete container. `onTap` fires on a clean tap.
export function Swipeable({ onTap, onDelete, deleteLabel, isNew, removing, className = "", wrapClass = "", role, ariaChecked, onKeyDown, children }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const st = useRef(null);
  const moved = useRef(false);
  const rowRef = useRef();

  function down(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    moved.current = false;
    st.current = { x: e.clientX, y: e.clientY, base: dx, axis: null, id: e.pointerId };
  }
  function move(e) {
    const s = st.current;
    if (!s) return;
    // dx is kept in reading direction: negative = towards the row's end (left in LTR, right in RTL)
    const mx = (e.clientX - s.x) * rtlSign(), my = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      s.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (s.axis === "x") { try { rowRef.current.setPointerCapture(s.id); } catch {} setDragging(true); }
    }
    if (s.axis !== "x") { st.current = null; return; }
    moved.current = true;
    let nx = s.base + mx;
    if (nx > 0) nx = nx * 0.2; // rubber-band to the right
    setDx(nx);
  }
  function up() {
    const s = st.current;
    st.current = null;
    if (!s || s.axis !== "x") return;
    setDragging(false);
    const w = rowRef.current?.offsetWidth || 360;
    if (dx < -w * 0.5) { setDx(-w); onDelete(); }
    else if (dx < -44) setDx(OPEN_X);
    else setDx(0);
  }
  function click() {
    if (moved.current) { moved.current = false; return; }
    if (dx !== 0) { setDx(0); return; }
    onTap();
  }

  return (
    <div className={"row-wrap " + wrapClass + (removing ? " collapsing" : "") + (isNew ? " entering" : "")}>
      <button className="row-delete" tabIndex={-1} onClick={() => { setDx(-(rowRef.current?.offsetWidth || 360)); onDelete(); }}>
        <Icon.Trash />{deleteLabel}
      </button>
      <div
        ref={rowRef}
        className={"no-select " + className + (dragging ? " dragging" : "")}
        style={{ transform: dx ? `translateX(${dx * rtlSign()}px)` : undefined }}
        role={role} aria-checked={ariaChecked} tabIndex={0}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={click} onKeyDown={onKeyDown}
      >
        {children}
      </div>
    </div>
  );
}

// A checklist row: tap anywhere to tick it off, swipe left to delete.
export function ItemRow({ item, onToggle, onDelete, isNew, removing, meta, deleteLabel }) {
  function key(e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(item.id); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onDelete(item.id); }
  }
  return (
    <Swipeable
      onTap={() => { onToggle(item.id); if (navigator.vibrate) navigator.vibrate(8); }}
      onDelete={() => onDelete(item.id)}
      deleteLabel={deleteLabel} isNew={isNew} removing={removing}
      className={"row" + (item.done ? " done" : "")}
      role="checkbox" ariaChecked={!!item.done} onKeyDown={key}
    >
      <span className={"check" + (item.done ? " on" : "")} aria-hidden><Icon.Check /></span>
      <span className="emoji-tile" aria-hidden>{item.emoji || "🛒"}</span>
      <span className="row-text">
        <div className="row-name">{item.name}</div>
        {meta && <div className="row-meta">{meta}</div>}
      </span>
      {item.qty && <span className="tag">{item.qty}</span>}
    </Swipeable>
  );
}
