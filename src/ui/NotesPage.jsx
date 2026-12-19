import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Swipeable } from "./ItemRow";
import { Sheet } from "./Sheet";
import { TopBar, NetStatus, FamilyToggle, MoreButton, SkeletonRows, firstName } from "./ListPage";
import { isUrgent } from "../kinds";
import { intlLocale } from "../langs";

// ─── date helpers ────────────────────────────────────────────────────────────
const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a, b) => sod(a).getTime() === sod(b).getTime();


function useFmt() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  return useMemo(() => {
    const f = (opts) => new Intl.DateTimeFormat(intlLocale(lang), opts);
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

// ─── notes as a checklist ────────────────────────────────────────────────────
// A note is a title (item.name) and an optional description (item.note).
// Older notes kept everything in one text: its first line becomes the title.
export function splitNote(n) {
  const [first, ...rest] = String(n?.name || "").split("\n");
  return { title: first.trim(), description: (n?.note ?? rest.join("\n")).trim() };
}

function NoteCard({ note, onOpen, onToggle, onDelete, removing, isNew, family }) {
  const { t } = useTranslation();
  const fmt = useFmt();
  const { title, description } = splitNote(note);
  const remind = note.remind_at && new Date(note.remind_at) > new Date() && !note.done;
  const who = family && note.added_by && note.added_by !== "Someone" ? firstName(note.added_by) : null;
  return (
    <Swipeable
      onTap={() => onOpen(note)}
      onDelete={() => onDelete(note.id)}
      deleteLabel={t("list.delete")}
      removing={removing} isNew={isNew}
      wrapClass="note-wrap"
      className={"note-card" + (note.done ? " done" : "") + (isUrgent(note) ? " urgent" : "")}
      role="button"
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(note); }}
    >
      <button type="button" className="row-x note-x" aria-label={t("notes.deleteNamed", { title })}
        onClick={(e) => { e.stopPropagation(); onDelete(note.id); }}>
        <Icon.X />
      </button>
      <div className="note-title">{isUrgent(note) && <UrgentMark />}{title}</div>
      {description && <div className="note-desc">{description}</div>}
      <div className="note-foot">
        <button type="button" className={"check" + (note.done ? " on" : "")} role="checkbox" aria-checked={!!note.done}
          aria-label={note.done ? t("notes.markOpen", { title }) : t("notes.markDone", { title })}
          onClick={(e) => { e.stopPropagation(); onToggle(note.id); if (navigator.vibrate) navigator.vibrate(8); }}>
          <Icon.Check />
        </button>
        <span className="note-meta">
          {remind
            ? <span className="note-bell"><Icon.Bell style={{ width: 13, height: 13 }} />{fmt.remind(note.remind_at)}</span>
            : fmt.dayLabel(note.created_at)}
          {who && ", " + who}
        </span>
      </div>
    </Swipeable>
  );
}

// Red "!" before an urgent note's title
function UrgentMark() {
  const { t } = useTranslation();
  return <span className="urgent-mark" role="img" aria-label={t("notes.urgent")} title={t("notes.urgent")}>!</span>;
}

// List view: one note per row, title and the first line of the description
function NoteRow({ note, onOpen, onToggle, onDelete, removing, isNew, family }) {
  const { t } = useTranslation();
  const fmt = useFmt();
  const { title, description } = splitNote(note);
  const remind = note.remind_at && new Date(note.remind_at) > new Date() && !note.done;
  const who = family && note.added_by && note.added_by !== "Someone" ? firstName(note.added_by) : null;
  return (
    <Swipeable
      onTap={() => onOpen(note)}
      onDelete={() => onDelete(note.id)}
      deleteLabel={t("list.delete")}
      removing={removing} isNew={isNew}
      className={"row note-row" + (note.done ? " done" : "") + (isUrgent(note) ? " urgent" : "")}
      role="button"
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(note); }}
    >
      <button type="button" className={"check" + (note.done ? " on" : "")} role="checkbox" aria-checked={!!note.done}
        aria-label={note.done ? t("notes.markOpen", { title }) : t("notes.markDone", { title })}
        onClick={(e) => { e.stopPropagation(); onToggle(note.id); if (navigator.vibrate) navigator.vibrate(8); }}>
        <Icon.Check />
      </button>
      <span className="row-text">
        <span className="row-name">{isUrgent(note) && <UrgentMark />}{title}</span>
        {description && <span className="note-row-desc">{description.split("\n")[0]}</span>}
        <span className="row-meta">
          {remind ? <span className="note-bell"><Icon.Bell style={{ width: 13, height: 13 }} />{fmt.remind(note.remind_at)}</span> : fmt.dayLabel(note.created_at)}
          {who && ", " + who}
        </span>
      </span>
      <button type="button" className="row-x" aria-label={t("notes.deleteNamed", { title })}
        onClick={(e) => { e.stopPropagation(); onDelete(note.id); }}>
        <Icon.X />
      </button>
    </Swipeable>
  );
}

// Cards or list, remembered on the phone; switched from the ⋯ menu, both pages follow it
const VIEW_KEY = "notesView";
export function loadNotesView() { try { return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "cards"; } catch { return "cards"; } }
export function saveNotesView(v) { try { localStorage.setItem(VIEW_KEY, v); } catch { /* storage blocked */ } }
// Urgent notes first, then newest
const byUrgency = (a, b) => (isUrgent(b) - isUrgent(a)) || (new Date(b.created_at) - new Date(a.created_at));

function NoteList({ notes, ...rest }) {
  return (
    <div className="group note-list">
      {notes.map((n) => <NoteRow key={n.id} note={n} {...rest} removing={n.id === rest.removingId} isNew={n.id === rest.newItemId} />)}
    </div>
  );
}

// Two columns, like notes on a board. Each card goes to the shorter column so they stay level;
// newest first reads left to right, top to bottom.
const weight = (n) => {
  const { title, description } = splitNote(n);
  const descLines = description ? Math.min(6, description.split("\n").reduce((s, l) => s + Math.max(1, Math.ceil(l.length / 20)), 0)) : 0;
  return 2.4 + Math.min(3, Math.ceil(title.length / 16)) + descLines * 0.85;
};
function NoteBoard({ notes, ...rest }) {
  const cols = [[], []], h = [0, 0];
  for (const n of notes) { const c = h[0] <= h[1] ? 0 : 1; cols[c].push(n); h[c] += weight(n); }
  return (
    <div className="note-board">
      {cols.map((col, i) => (
        <div className="note-col" key={i}>
          {col.map((n) => <NoteCard key={n.id} note={n} {...rest} removing={n.id === rest.removingId} isNew={n.id === rest.newItemId} />)}
        </div>
      ))}
    </div>
  );
}

// ─── page: open notes (checked ones live in History) ────────────────────────
export function NotesPage({ activeList, onToggleScope, items, booting, onBack, onMore, onOpen, onToggle, onDelete, removingId, newItemId, view = "cards" }) {
  const { t } = useTranslation();
  const family = activeList === "family";
  const open = useMemo(() => items.filter((n) => !n.done).sort(byUrgency), [items]);
  const doneCount = items.length - open.length;
  const Notes = view === "list" ? NoteList : NoteBoard;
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
      {booting ? <SkeletonRows /> : open.length === 0 ? (
        <div className="empty">
          <div className="big">{doneCount ? "✅" : "🗒️"}</div>
          <h2>{doneCount ? t("notes.allDoneTitle") : family ? t("kinds.notes.emptyFamilyTitle") : t("kinds.notes.emptyMyTitle")}</h2>
          <p>{doneCount ? t("notes.allDoneSub") : family ? t("kinds.notes.emptyFamilySub") : t("kinds.notes.emptyMySub")}</p>
        </div>
      ) : (
        <Notes notes={open} family={family} onOpen={onOpen} onToggle={onToggle} onDelete={onDelete}
          removingId={removingId} newItemId={newItemId} />
      )}
    </div>
  );
}

// ─── History tab: checked notes; uncheck to bring one back ──────────────────
export function NotesHistory({ activeList, items, onBack, onOpen, onToggle, onDelete, onClearDone, removingId, view = "cards" }) {
  const { t } = useTranslation();
  const done = useMemo(() => items.filter((n) => n.done)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)), [items]);
  const Notes = view === "list" ? NoteList : NoteBoard;
  return (
    <div className="page">
      <TopBar title={t("kinds.notes.historyTitle")} onBack={onBack} />
      {done.length === 0 ? (
        <div className="empty">
          <div className="big">🗃️</div>
          <h2>{t("kinds.notes.historyEmpty")}</h2>
          <p>{t("notes.historyEmptySub")}</p>
        </div>
      ) : (
        <>
          <div className="section-head"><span>{t("notes.doneCount", { count: done.length })}</span>
            <button className="link-btn danger-link" onClick={onClearDone}>{t("notes.clearDone")}</button>
          </div>
          <Notes notes={done} family={activeList === "family"} onOpen={onOpen} onToggle={onToggle} onDelete={onDelete}
            removingId={removingId} />
        </>
      )}
    </div>
  );
}

// ─── form: new note, edit, or review what the mic / camera picked up ────────
const pad2 = (n) => String(n).padStart(2, "0");
const toLocalInput = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const tomorrowNine = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; };

export function NoteEditor({ note, onClose, onSave, onDelete, onMove, scope }) {
  const { t } = useTranslation();
  const fmt = useFmt();
  const init = note.id ? splitNote(note) : { title: note.title || "", description: note.description || "" };
  const [title, setTitle] = useState(init.title);
  const [description, setDescription] = useState(init.description);
  const future = note.remind_at && new Date(note.remind_at) > new Date();
  const [remind, setRemind] = useState(future ? toLocalInput(new Date(note.remind_at)) : "");
  const [urgent, setUrgent] = useState(note.id ? isUrgent(note) : !!note.urgent);
  const ta = useRef();
  const titleRef = useRef();
  const isNew = !note.id;
  useEffect(() => { if (isNew && !init.title) setTimeout(() => titleRef.current?.focus(), 300); }, []);
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(Math.max(el.scrollHeight, 84), window.innerHeight * 0.4) + "px";
  }, [description]);

  const heading = isNew ? (note.source ? t("notes.reviewTitle") : t("notes.newTitle")) : t("notes.edit");
  const save = (close) => close(() => onSave({
    id: note.id, title: title.trim(), description: description.trim(),
    remind_at: remind ? new Date(remind).toISOString() : null,
    urgent,
  }));

  return (
    <Sheet onClose={onClose} label={heading}>
      {(close) => (
        <form className="exp-form" onSubmit={(e) => { e.preventDefault(); if (title.trim()) save(close); }}>
          <div className="form-head"><h3>{heading}</h3></div>
          {!isNew && <div className="editor-meta">{fmt.stamp(note.created_at)}{note.added_by && note.added_by !== "Someone" ? ", " + firstName(note.added_by) : ""}</div>}
          {note.source?.kind === "voice" && note.source.heard && (
            <div className="heard"><Icon.Mic style={{ width: 16, height: 16 }} />{t("expenses.heard", { text: note.source.heard })}</div>
          )}
          {note.source?.kind === "photo" && <div className="heard"><Icon.Camera style={{ width: 16, height: 16 }} />{t("notes.fromPhoto")}</div>}
          <label className="f-label"><span className="f-head">{t("notes.titleLabel")} <span className="req">*</span></span>
            <input ref={titleRef} className="f-input" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)}
              placeholder={t("notes.titlePlaceholder")} aria-required="true" autoComplete="off" />
          </label>
          <label className="f-label"><span className="f-head">{t("notes.descLabel")} <span className="opt">{t("expenses.optional")}</span></span>
            <textarea ref={ta} className="f-input note-desc-input" value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder={t("notes.descPlaceholder")} rows={3} />
          </label>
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
          <label className="switch-row urgent-row">
            <span className="urgent-label"><span className="urgent-mark" aria-hidden>!</span>{t("notes.urgent")}</span>
            <input type="checkbox" className="switch danger" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
          </label>
          {!title.trim() && <div className="form-hint">{t("expenses.required", { fields: t("notes.titleLabel") })}</div>}
          <div className="sheet-actions">
            <button type="submit" className="btn primary" disabled={!title.trim()}>{isNew ? t("notes.add") : t("notes.save")}</button>
            {!isNew && onMove && (
              <button type="button" className="btn plain" onClick={() => close(() => onMove(note))}>
                {scope === "my" ? <Icon.People style={{ width: 19, height: 19 }} /> : <Icon.Person style={{ width: 19, height: 19 }} />}
                {scope === "my" ? t("list.moveToFamily") : t("list.copyToMine")}
              </button>
            )}
            {isNew
              ? <button type="button" className="btn plain" onClick={() => close()}>{note.source ? t("expenses.discard") : t("settings.cancel")}</button>
              : <button type="button" className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(note.id))}>
                  <Icon.Trash style={{ width: 20, height: 20 }} />{t("notes.delete")}
                </button>}
          </div>
        </form>
      )}
    </Sheet>
  );
}
