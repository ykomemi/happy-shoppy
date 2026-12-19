import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { PageHeader, NetStatus, FamilyToggle } from "./ListPage";
import { KINDS, KIND_ORDER } from "../kinds";
import { monthTotal, fmtMoney } from "../expenses";
import { useRates } from "../rates";
import { sortUpcoming } from "../birthdays";
import { cachedUpcoming, cacheIsStale, refreshCache, daysFrom } from "../holidays";
import { thumbUrl } from "../thumbs";

export const KIND_ICON = { shopping: Icon.Cart, travel: Icon.Plane, notes: Icon.Pencil, expenses: Icon.Wallet, birthdays: Icon.Cake, holidays: Icon.Flag, ideas: Icon.Bulb, recipes: Icon.Pot };

// What a list's card says: the count chip and the one-line preview
export function kindInfo(kind, s, { t, lang, currency, hdays }) {
  s = s || { total: 0, open: 0, preview: [] };
  const isExp = kind === "expenses", isBday = kind === "birthdays", isHday = kind === "holidays";
  const spent = isExp ? monthTotal(s.rows || [], currency) : 0;
  // Birthdays: the next one(s) coming up; the chip counts today's
  const upcoming = isBday ? sortUpcoming(s.rows || []) : [];
  const todays = upcoming.filter((e) => e.days === 0).length;
  // Holidays: the next public holiday (or your own day), from the last computed list
  const nextH = isHday ? hdays[0] : null;
  const hDays = nextH ? daysFrom(nextH.date) : null;
  const count = kind === "notes" ? s.open : isExp ? (s.total ? 1 : 0) : isBday ? todays : isHday ? (hDays === 0 ? 1 : 0) : s.open;
  const countText = count > 0 ? (isExp ? t("kinds.expenses.homeCount", { amount: fmtMoney(spent, currency, lang) }) : t(`kinds.${kind}.homeCount`, { count })) : null;
  let preview = kind === "notes"
    ? String(s.preview[0]?.name || "").split("\n")[0]
    : kind === "ideas" || kind === "recipes" ? String(s.preview[0]?.name || "")
    : s.preview.map((p) => p.name).join(", ");
  if (isBday) {
    const first = upcoming[0];
    const same = first ? upcoming.filter((e) => e.days === first.days).map((e) => e.item.name).join(", ") : "";
    preview = !first ? "" : first.days === 0 ? t("birthdays.homeToday", { names: same })
      : first.days === 1 ? t("birthdays.homeTomorrow", { names: same })
      : t("birthdays.homeNext", { names: same, count: first.days });
  }
  if (isHday && nextH) {
    preview = hDays === 0 ? t("birthdays.homeToday", { names: nextH.name })
      : hDays === 1 ? t("birthdays.homeTomorrow", { names: nextH.name })
      : t("birthdays.homeNext", { names: nextH.name, count: hDays });
  }
  return { count, countText, preview };
}

// Holidays card reads a small cache; refresh it quietly when old or in another language
export function useHolidayCache() {
  const { i18n } = useTranslation();
  const [hdays, setHdays] = useState(cachedUpcoming);
  useEffect(() => {
    if (!cacheIsStale(i18n.language)) return;
    const id = setTimeout(() => refreshCache(i18n.language).then(() => setHdays(cachedUpcoming())).catch(() => {}), 1200);
    return () => clearTimeout(id);
  }, [i18n.language]);
  return hdays;
}

// ─── list order: press and hold a card, then drag it ────────────────────────
const ORDER_KEY = "listOrder";
function loadOrder() {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY));
    if (Array.isArray(saved)) {
      const known = saved.filter((k) => KIND_ORDER.includes(k));
      return [...known, ...KIND_ORDER.filter((k) => !known.includes(k))];
    }
  } catch { /* fall back to the default order */ }
  return KIND_ORDER;
}
const HOLD_MS = 380, SLOP = 8, GAP = 12, EDGE = 90;

function useCardReorder() {
  const [order, setOrder] = useState(loadOrder);
  const [settled, setSettled] = useState(false);
  const [moved, setMoved] = useState(() => localStorage.getItem(ORDER_KEY) != null);
  const listRef = useRef(null);
  const g = useRef(null);
  const swallowClick = useRef(false);
  const flip = useRef(null);

  // Entry animation done → cards can be moved by transforms
  useEffect(() => { const id = setTimeout(() => setSettled(true), 900); return () => clearTimeout(id); }, []);

  const save = (next) => {
    setOrder(next); setMoved(true);
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(next)); } catch { /* storage full or blocked */ }
  };

  const cards = () => [...listRef.current.querySelectorAll(".kind-card")];

  function place(clientY) {
    const s = g.current;
    s.lastY = clientY;
    const dy = clientY - s.startY + (window.scrollY - s.startScroll);
    s.dy = dy;
    s.el.style.transform = `translateY(${dy}px) scale(1.03)`;
    const center = s.rects[s.from].top + s.rects[s.from].height / 2 + dy;
    let to = 0;
    s.rects.forEach((r, j) => { if (j !== s.from && r.top + r.height / 2 < center) to++; });
    s.to = to;
    const shift = s.rects[s.from].height + GAP;
    s.els.forEach((el, j) => {
      if (j === s.from) return;
      const y = s.from < to && j > s.from && j <= to ? -shift : to < s.from && j >= to && j < s.from ? shift : 0;
      el.style.transform = y ? `translateY(${y}px)` : "";
    });
  }

  function autoScroll() {
    const s = g.current;
    if (!s?.active) return;
    const y = s.lastY;
    const speed = y < EDGE ? -Math.ceil((EDGE - y) / 6) : y > innerHeight - EDGE ? Math.ceil((y - (innerHeight - EDGE)) / 6) : 0;
    if (speed) { window.scrollBy(0, speed); place(y); }
    s.raf = requestAnimationFrame(autoScroll);
  }

  function begin() {
    const s = g.current;
    s.active = true;
    swallowClick.current = true;
    setSettled(true);
    s.els = cards();
    s.from = s.els.indexOf(s.el);
    s.to = s.from;
    s.startScroll = window.scrollY;
    s.rects = s.els.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top + window.scrollY, height: r.height }; });
    listRef.current.classList.add("dragging");
    s.el.classList.add("lifted");
    if (navigator.vibrate) navigator.vibrate(12);
    place(s.lastY);
    s.raf = requestAnimationFrame(autoScroll);
  }

  function finish(commit) {
    const s = g.current;
    g.current = null;
    clearTimeout(s.timer);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    if (!s.active) return;
    cancelAnimationFrame(s.raf);
    setTimeout(() => { swallowClick.current = false; }, 400);
    const visualTop = s.rects[s.from].top + s.dy;
    listRef.current.classList.remove("dragging");
    s.el.classList.remove("lifted");
    s.els.forEach((el) => { el.style.transition = "none"; el.style.transform = ""; });
    if (commit && s.to !== s.from) {
      const next = order.slice();
      const [k] = next.splice(s.from, 1);
      next.splice(s.to, 0, k);
      flip.current = { kind: k, visualTop };
      save(next);
    } else {
      flip.current = { kind: s.kind, visualTop };
      setOrder((o) => o.slice());
    }
  }
  function onMove(e) {
    const s = g.current;
    if (!s || e.pointerId !== s.pointerId) return;
    if (!s.active) {
      if (Math.hypot(e.clientX - s.startX, e.clientY - s.startY) > SLOP) finish(false);
      else s.lastY = e.clientY;
      return;
    }
    place(e.clientY);
  }
  function onUp(e) { if (g.current && e.pointerId === g.current.pointerId) finish(true); }
  function onCancel(e) { if (g.current && e.pointerId === g.current.pointerId) finish(false); }

  // While a card is lifted, the finger moves the card, not the page
  useEffect(() => {
    const stop = (e) => { if (g.current?.active) e.preventDefault(); };
    window.addEventListener("touchmove", stop, { passive: false });
    return () => window.removeEventListener("touchmove", stop);
  }, []);

  // Dropped card glides from where the finger left it into its new place
  useLayoutEffect(() => {
    const f = flip.current;
    if (!f || !listRef.current) return;
    flip.current = null;
    const els = cards();
    const el = listRef.current.querySelector(`[data-kind="${f.kind}"]`);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    el.style.transform = `translateY(${f.visualTop - top}px)`;
    el.getBoundingClientRect();
    els.forEach((c) => { c.style.transition = ""; });
    el.style.transform = "";
  }, [order]);

  const bind = (kind) => ({
    "data-kind": kind,
    onPointerDown: (e) => {
      if (e.button !== 0 || g.current) return;
      g.current = { kind, el: e.currentTarget, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, lastY: e.clientY, active: false };
      g.current.timer = setTimeout(() => g.current && begin(), HOLD_MS);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    },
    onContextMenu: (e) => e.preventDefault(),
    onClickCapture: (e) => { if (swallowClick.current) { swallowClick.current = false; e.stopPropagation(); e.preventDefault(); } },
    // Keyboard: Alt + ↑ / ↓ moves the focused list
    onKeyDown: (e) => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const i = order.indexOf(kind), j = i + (e.key === "ArrowUp" ? -1 : 1);
      if (j < 0 || j >= order.length) return;
      const next = order.slice(); next.splice(i, 1); next.splice(j, 0, kind);
      save(next);
      requestAnimationFrame(() => listRef.current?.querySelector(`[data-kind="${kind}"]`)?.focus());
    },
  });

  return { order, listRef, bind, settled, moved };
}

// The card's tile: the list's icon, or its photo when photos are on (the icon stays if the photo won't load)
function KindTile({ kind, Glyph, photos, ver, onMissing }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [ver]);
  const photo = photos && !broken;
  return (
    <span className={"kind-tile" + (photo ? " has-photo" : "")} aria-hidden>
      {photo ? <img className="kind-photo" src={thumbUrl(kind) + (ver ? "?r=" + ver : "")} alt="" loading="lazy" decoding="async" onError={() => { setBroken(true); onMissing?.(kind); }} /> : <Glyph />}
    </span>
  );
}

export function HomePage({ scope, onToggleScope, summary, onOpen, onSettings, onOverview, currency = "EUR", photos = false, photosVer = 0, onPhotoMissing }) {
  useRates(currency);
  const { t, i18n } = useTranslation();
  const { order, listRef, bind, settled, moved } = useCardReorder();
  const hdays = useHolidayCache();
  return (
    <div className="page">
      <PageHeader
        title={t("home.title")}
        actions={<>
          {onOverview && <button className="nav-btn round" onClick={onOverview} aria-label={t("overview.title")}><Icon.Today /></button>}
          <FamilyToggle scope={scope} onToggle={onToggleScope} />
          <button className="nav-btn round" onClick={onSettings} aria-label={t("home.settings")}><Icon.Sliders /></button>
        </>}
      />
      <NetStatus scope={scope} />

      <div className={"kind-cards" + (settled ? " settled" : "")} ref={listRef}>
        {order.map((kind, i) => {
          const s = summary[kind] || { total: 0, open: 0, preview: [] };
          const Glyph = KIND_ICON[kind];
          const isExp = kind === "expenses";
          const isBday = kind === "birthdays";
          const isHday = kind === "holidays";
          const { count, countText, preview } = kindInfo(kind, s, { t, lang: i18n.language, currency, hdays });
          return (
            <button key={kind} {...bind(kind)} className="kind-card" style={{ "--k": KINDS[kind].color, "--k-soft": KINDS[kind].soft, animationDelay: i * 60 + "ms" }} onClick={() => onOpen(kind)}>
              <KindTile kind={kind} Glyph={Glyph} photos={photos} ver={photosVer} onMissing={onPhotoMissing} />
              <span className="kind-body">
                <span className="kind-top">
                  <span className="kind-name">{t(`kinds.${kind}.name`)}</span>
                  {count > 0 && <span className="kind-count">{countText}</span>}
                </span>
                <span className={"kind-preview" + (preview ? "" : " muted")}>
                  {preview || t(`kinds.${kind}.homeEmpty`)}
                </span>
                {kind !== "notes" && !isExp && !isBday && !isHday && s.total > 0 && (
                  <span className="kind-track"><i style={{ width: ((s.total - s.open) / s.total) * 100 + "%" }} /></span>
                )}
              </span>
              <Icon.Next className="kind-chevron" />
            </button>
          );
        })}
      </div>
      {!moved && <p className="kind-hint">{t("home.reorderHint")}</p>}
    </div>
  );
}
