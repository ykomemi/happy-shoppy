import { useRef, useState } from "react";
import { Icon } from "./icons";

const OPEN_X = -88;

// A list row: tap anywhere to tick it off, swipe left to delete.
export function ItemRow({ item, onToggle, onDelete, isNew, removing, meta, deleteLabel }) {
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
    const mx = e.clientX - s.x, my = e.clientY - s.y;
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
    if (dx < -w * 0.5) { setDx(-w); onDelete(item.id); }
    else if (dx < -44) setDx(OPEN_X);
    else setDx(0);
  }
  function click(e) {
    if (moved.current) { moved.current = false; return; }
    if (dx !== 0) { setDx(0); return; }
    onToggle(item.id);
    if (navigator.vibrate) navigator.vibrate(8);
  }
  function key(e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(item.id); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onDelete(item.id); }
  }

  return (
    <div className={"row-wrap" + (removing ? " collapsing" : "") + (isNew ? " entering" : "")}>
      <button className="row-delete" tabIndex={-1} onClick={() => { setDx(-(rowRef.current?.offsetWidth || 360)); onDelete(item.id); }}>
        <Icon.Trash />{deleteLabel}
      </button>
      <div
        ref={rowRef}
        className={"row no-select" + (item.done ? " done" : "") + (dragging ? " dragging" : "")}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        role="checkbox" aria-checked={!!item.done} tabIndex={0}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={click} onKeyDown={key}
      >
        <span className={"check" + (item.done ? " on" : "")} aria-hidden><Icon.Check /></span>
        <span className="emoji-tile" aria-hidden>{item.emoji || "🛒"}</span>
        <span className="row-text">
          <div className="row-name">{item.name}</div>
          {meta && <div className="row-meta">{meta}</div>}
        </span>
        {item.qty && <span className="tag">{item.qty}</span>}
      </div>
    </div>
  );
}
