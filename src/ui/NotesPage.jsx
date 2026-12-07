import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Swipeable } from "./ItemRow";
import { Segmented } from "./Segmented";
import { Sheet } from "./Sheet";
import { TopBar, NetStatus, FamilyToggle, MoreButton, SkeletonRows, firstName } from "./ListPage";

// ─── date helpers ────────────────────────────────────────────────────────────
const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a, b) => sod(a).getTime() === sod(b).getTime();
const startOfWeek = (d) => { const x = sod(d); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); }; // Monday
const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };

function partOfDay(date) {
  const h = new Date(date).getHours();
  if (h < 5) return "night";
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}
const PARTS = ["night", "morning", "afternoon", "evening"];

function useFmt() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  return useMemo(() => {
    const f = (opts) => new Intl.DateTimeFormat(lang, opts);
    const time = f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const long = f({ weekday: "long", day: "numeric", month: "long" });
    const monthYear = f({ month: "long", year: "numeric" });
    const wdNarrow = f({ weekday: "narrow" });
    const wdShort = f({ weekday: "short" });
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const dayLabel = (d) => {
      const today = new Date();
      if (sameDay(d, today)) return t("notes.today");
      if (sameDay(d, addDays(today, -1))) return t("notes.yesterday");
      return cap(long.format(new Date(d)));
    };
    return {
      time: (d) => time.format(new Date(d)),
      // "Tomorrow 09:00" / "Mon 9 Dec 09:00"
      remind: (d) => {
        const x = new Date(d), today = new Date();
        const day = sameDay(x, today) ? t("notes.today") : sameDay(x, addDays(today, 1)) ? t("birthdays.tomorrow")
          : cap(f({ weekday: "short", day: "numeric", month: "short" }).format(x));
        return day + " " + time.format(x);
      },
      dayLabel,
      monthYear: (d) => cap(monthYear.format(d)),
      wdNarrow: (d) => wdNarrow.format(d).toUpperCase(),
      wdShort: (d) => cap(wdShort.format(d).replace(".", "")),
      stamp: (d) => dayLabel(d) + ", " + time.format(new Date(d)),
    };
  }, [lang, t]);
}

// ─── note card ───────────────────────────────────────────────────────────────
function NoteCard({ note, onOpen, onDelete, removing, isNew, showDay, family }) {
  const { t } = useTranslation();
  const fmt = useFmt();
  return (
    <Swipeable
      wrapClass="note-wrap"
      className="note-card"
      onTap={() => onOpen(note)}
      onDelete={() => onDelete(note.id)}
      deleteLabel={t("list.delete")}
      removing={removing} isNew={isNew}
      role="button"
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(note); }}
    >
      <div className="note-text">{note.name}</div>
      <div className="note-foot">
        {note.remind_at && new Date(note.remind_at) > new Date() && (
          <span className="note-bell"><Icon.Bell style={{ width: 14, height: 14 }} />{fmt.remind(note.remind_at)}</span>
        )}
        <span>{showDay ? fmt.stamp(note.created_at) : fmt.time(note.created_at)}</span>
        {family && note.added_by && note.added_by !== "Someone" && <span>{firstName(note.added_by)}</span>}
      </div>
    </Swipeable>
  );
}

function NotesGroup({ title, notes, cardProps, highlight }) {
  if (!notes.length) return null;
  return (
    <>
      <div className={"section-head" + (highlight ? " hl" : "")}><span>{title}<span className="count">{notes.length}</span></span></div>
      <div className="notes-stack">
        {notes.map((n) => <NoteCard key={n.id} note={n} {...cardProps(n)} />)}
      </div>
    </>
  );
}

// ─── calendar ────────────────────────────────────────────────────────────────
function Calendar({ notes, mode, setMode, cursor, setCursor, cardProps }) {
  const { t } = useTranslation();
  const fmt = useFmt();
  const today = new Date();

  const byDay = useMemo(() => {
    const m = new Map();
    for (const n of notes) {
      const k = dayKey(n.created_at);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(n);
    }
    return m;
  }, [notes]);
  const notesOn = (d) => byDay.get(dayKey(d)) || [];

  const step = (dir) => {
    if (mode === "month") { const x = new Date(cursor); x.setDate(1); x.setMonth(x.getMonth() + dir); setCursor(x); }
    else setCursor(addDays(cursor, dir * (mode === "week" ? 7 : 1)));
  };

  const weekStart = startOfWeek(cursor);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  let title;
  if (mode === "month") title = fmt.monthYear(cursor);
  else if (mode === "week") title = fmt.monthYear(weekStart);
  else title = fmt.dayLabel(cursor);

  // month grid: Monday-first weeks covering the month
  const monthCells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = startOfWeek(first);
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const end = addDays(startOfWeek(last), 6);
    const cells = [];
    for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
    return cells;
  }, [cursor.getFullYear(), cursor.getMonth()]);

  const DayCell = ({ d, out, big }) => {
    const n = notesOn(d).length;
    const sel = sameDay(d, cursor);
    const isToday = sameDay(d, today);
    return (
      <button
        className={"cal-day" + (sel ? " sel" : "") + (isToday ? " today" : "") + (out ? " out" : "") + (big ? " big" : "")}
        onClick={() => { setCursor(d); if (mode === "week") setMode("day"); }}
        aria-label={fmt.dayLabel(d) + (n ? ", " + t("notes.notesCount", { count: n }) : "")}
        aria-pressed={sel}
      >
        {big && <span className="cal-wd">{fmt.wdShort(d)}</span>}
        <span className="cal-num">{d.getDate()}</span>
        <span className="cal-dots" aria-hidden>{n > 0 && (n > 3 ? <i className="n">{n}</i> : Array.from({ length: n }, (_, i) => <i key={i} />))}</span>
      </button>
    );
  };

  return (
    <>
      <div style={{ padding: "12px 16px 0" }}>
        <Segmented value={mode} onChange={setMode} options={[
          { value: "day", label: t("notes.day") },
          { value: "week", label: t("notes.week") },
          { value: "month", label: t("notes.month") },
        ]} />
      </div>

      <div className="cal">
        <div className="cal-nav">
          <span className="cal-title">{title}</span>
          <div className="cal-actions">
            {!sameDay(cursor, today) && <button className="pill" onClick={() => setCursor(new Date())}>{t("notes.goToday")}</button>}
            <button className="icon-btn" onClick={() => step(-1)} aria-label={t("notes.prev")}><Icon.Back /></button>
            <button className="icon-btn" onClick={() => step(1)} aria-label={t("notes.next")}><Icon.Next /></button>
          </div>
        </div>

        {mode === "month" && (
          <div className="cal-grid">
            {weekDays.map((d) => <span key={"h" + d.getDay()} className="cal-head">{fmt.wdNarrow(d)}</span>)}
            {monthCells.map((d) => <DayCell key={dayKey(d)} d={d} out={d.getMonth() !== cursor.getMonth()} />)}
          </div>
        )}
        {mode === "week" && (
          <div className="cal-grid week">
            {weekDays.map((d) => <DayCell key={dayKey(d)} d={d} big />)}
          </div>
        )}
      </div>

      {mode === "month" && (
        notesOn(cursor).length
          ? <NotesGroup title={fmt.dayLabel(cursor)} notes={notesOn(cursor)} cardProps={cardProps} />
          : <div className="cal-empty">{t("notes.noNotesDay")}</div>
      )}

      {mode === "week" && (
        weekDays.some((d) => notesOn(d).length)
          ? weekDays.slice().reverse().map((d) => (
              <NotesGroup key={dayKey(d)} title={fmt.dayLabel(d)} notes={notesOn(d)} cardProps={cardProps} highlight={sameDay(d, today)} />
            ))
          : <div className="cal-empty">{t("notes.noNotesWeek")}</div>
      )}

      {mode === "day" && (
        notesOn(cursor).length
          ? PARTS.map((p) => (
              <NotesGroup key={p} title={t("notes." + p)} notes={notesOn(cursor).filter((n) => partOfDay(n.created_at) === p)} cardProps={cardProps} />
            ))
          : <div className="cal-empty">{t("notes.noNotesDay")}</div>
      )}
    </>
  );
}

// ─── page ────────────────────────────────────────────────────────────────────
export function NotesPage({ activeList, onToggleScope, items, booting, onBack, onMore, onOpen, onDelete, removingId, newItemId }) {
  const { t } = useTranslation();
  const fmt = useFmt();
  const [view, setView] = useState(() => localStorage.getItem("notesView") || "list");
  const [mode, setMode] = useState(() => localStorage.getItem("notesCalMode") || "month");
  const [cursor, setCursor] = useState(() => new Date());
  useEffect(() => { try { localStorage.setItem("notesView", view); localStorage.setItem("notesCalMode", mode); } catch {} }, [view, mode]);

  const notes = useMemo(() => [...items].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)), [items]);
  const family = activeList === "family";
  const cardProps = (n) => ({ onOpen, onDelete, removing: n.id === removingId, isNew: n.id === newItemId, family });

  // list view: group by day
  const groups = useMemo(() => {
    const out = [];
    for (const n of notes) {
      const k = dayKey(n.created_at);
      const g = out[out.length - 1];
      if (g && g.k === k) g.notes.push(n); else out.push({ k, date: n.created_at, notes: [n] });
    }
    return out;
  }, [notes]);

  return (
    <div className="page">
      <TopBar
        title={t("kinds.notes.name")}
        onBack={onBack}
        actions={<>
          <FamilyToggle scope={activeList} onToggle={onToggleScope} />
          <MoreButton onClick={onMore} />
        </>}
      />
      <NetStatus scope={activeList} />

      <div className="view-switch">
        <button aria-pressed={view === "list"} onClick={() => setView("list")}><Icon.Cards />{t("notes.list")}</button>
        <button aria-pressed={view === "calendar"} onClick={() => setView("calendar")}><Icon.Calendar />{t("notes.calendar")}</button>
      </div>

      {booting ? <SkeletonRows /> : view === "calendar" ? (
        <Calendar notes={notes} mode={mode} setMode={setMode} cursor={cursor} setCursor={setCursor} cardProps={cardProps} />
      ) : notes.length === 0 ? (
        <div className="empty">
          <div className="big">🗒️</div>
          <h2>{family ? t("kinds.notes.emptyFamilyTitle") : t("kinds.notes.emptyMyTitle")}</h2>
          <p>{family ? t("kinds.notes.emptyFamilySub") : t("kinds.notes.emptyMySub")}</p>
        </div>
      ) : (
        groups.map((g) => <NotesGroup key={g.k} title={fmt.dayLabel(g.date)} notes={g.notes} cardProps={cardProps} />)
      )}
    </div>
  );
}

// ─── editor sheet ────────────────────────────────────────────────────────────
const pad2 = (n) => String(n).padStart(2, "0");
const toLocalInput = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const tomorrowNine = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; };

export function NoteEditor({ note, onClose, onSave, onDelete }) {
  const { t } = useTranslation();
  const fmt = useFmt();
  const [text, setText] = useState(note.name);
  const future = note.remind_at && new Date(note.remind_at) > new Date();
  const [remind, setRemind] = useState(future ? toLocalInput(new Date(note.remind_at)) : "");
  const ta = useRef();
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, window.innerHeight * 0.45) + "px";
  }, [text]);

  return (
    <Sheet onClose={onClose} label={t("notes.edit")}>
      {(close) => (
        <>
          <div className="editor-meta">{fmt.stamp(note.created_at)}{note.added_by && note.added_by !== "Someone" ? ", " + firstName(note.added_by) : ""}</div>
          <textarea
            ref={ta}
            className="editor"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={t("notes.edit")}
            rows={4}
          />
          <div className="remind-row">
            <Icon.Bell style={{ width: 20, height: 20 }} />
            {remind ? <>
              <input type="datetime-local" className="f-input remind-input" value={remind} min={toLocalInput(new Date())}
                onChange={(e) => setRemind(e.target.value)} aria-label={t("notes.remindAt")} />
              <button type="button" className="place-x" onClick={() => setRemind("")} aria-label={t("notes.remindRemove")}><Icon.X /></button>
            </> : (
              <button type="button" className="remind-add" onClick={() => setRemind(toLocalInput(tomorrowNine()))}>{t("notes.remindMe")}</button>
            )}
          </div>
          <div className="sheet-actions">
            <button className="btn primary" disabled={!text.trim()} onClick={() => close(() => onSave(note.id, text.trim(), remind ? new Date(remind).toISOString() : null))}>{t("notes.save")}</button>
            <button className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(note.id))}>
              <Icon.Trash style={{ width: 20, height: 20 }} />{t("notes.delete")}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
