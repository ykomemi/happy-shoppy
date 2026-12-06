import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Swipeable } from "./ItemRow";
import { Sheet } from "./Sheet";
import { TopBar, NetStatus, FamilyToggle, MoreButton, SkeletonRows } from "./ListPage";
import { sortUpcoming, nextBirthday, monthNames, daysInMonth } from "../birthdays";

const initials = (name) =>
  (name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function useBdayText() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  return useMemo(() => {
    const short = new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short" });
    const long = new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long" });
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    return {
      when: (days) => (days === 0 ? t("birthdays.today") : days === 1 ? t("birthdays.tomorrow") : t("birthdays.inDays", { count: days })),
      short: (d) => cap(short.format(d)),
      long: (d) => cap(long.format(d)),
      month: (d) => cap(new Intl.DateTimeFormat(lang, { month: "long" }).format(d)),
    };
  }, [lang, t]);
}

// ─── row ─────────────────────────────────────────────────────────────────────
function BirthdayRow({ entry, onOpen, onDelete, removing, isNew }) {
  const { t } = useTranslation();
  const tx = useBdayText();
  const { item, date, days, age } = entry;
  const today = days === 0;
  const meta = age != null
    ? (today ? t("birthdays.turnsToday", { age }) : t("birthdays.turnsOn", { age, date: tx.short(date) }))
    : tx.short(date);
  return (
    <Swipeable
      className={"row bday-row" + (today ? " today" : "")}
      onTap={() => onOpen(item)}
      onDelete={() => onDelete(item.id)}
      deleteLabel={t("list.delete")}
      removing={removing} isNew={isNew}
      role="button"
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(item); }}
    >
      <span className="bday-avatar" aria-hidden>{today ? "🎂" : initials(item.name)}</span>
      <span className="row-text">
        <div className="row-name">{item.name}</div>
        <div className="row-meta">{meta}</div>
      </span>
      <span className={"bday-when" + (days <= 7 ? " soon" : "")}>{tx.when(days)}</span>
    </Swipeable>
  );
}

// ─── page ────────────────────────────────────────────────────────────────────
export function BirthdaysPage({ activeList, onToggleScope, items, booting, onBack, onMore, onOpen, onDelete, removingId, newItemId }) {
  const { t } = useTranslation();
  const tx = useBdayText();
  const family = activeList === "family";
  const groups = useMemo(() => {
    const now = new Date();
    const out = [];
    for (const e of sortUpcoming(items, now)) {
      const key = e.days === 0 ? "today" : `${e.date.getFullYear()}-${e.date.getMonth()}`;
      const label = e.days === 0 ? t("birthdays.todaySection")
        : e.date.getMonth() === now.getMonth() && e.date.getFullYear() === now.getFullYear() ? t("birthdays.thisMonth")
        : tx.month(e.date) + (e.date.getFullYear() !== now.getFullYear() ? " " + e.date.getFullYear() : "");
      const g = out[out.length - 1];
      if (g && g.key === key) g.entries.push(e); else out.push({ key, label, entries: [e] });
    }
    return out;
  }, [items, t, tx]);

  return (
    <div className="page">
      <TopBar
        title={t("kinds.birthdays.name")}
        onBack={onBack}
        actions={<>
          <FamilyToggle scope={activeList} onToggle={onToggleScope} />
          <MoreButton onClick={onMore} />
        </>}
      />
      <NetStatus scope={activeList} />

      {booting ? <SkeletonRows /> : groups.length === 0 ? (
        <div className="empty">
          <div className="big">🎂</div>
          <h2>{family ? t("kinds.birthdays.emptyFamilyTitle") : t("kinds.birthdays.emptyMyTitle")}</h2>
          <p>{family ? t("kinds.birthdays.emptyFamilySub") : t("kinds.birthdays.emptyMySub")}</p>
        </div>
      ) : groups.map((g) => (
        <div key={g.key}>
          <div className={"section-head" + (g.key === "today" ? " hl" : "")}><span>{g.label}</span></div>
          <div className="group">
            {g.entries.map((e) => (
              <BirthdayRow key={e.item.id} entry={e} onOpen={onOpen} onDelete={onDelete}
                removing={e.item.id === removingId} isNew={e.item.id === newItemId} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── detail sheet ────────────────────────────────────────────────────────────
export function BirthdayDetail({ item, onClose, onEdit, onDelete, onCalendar }) {
  const { t } = useTranslation();
  const tx = useBdayText();
  const { date, days, age } = nextBirthday(item);
  const line = age != null
    ? (days === 0 ? t("birthdays.turnsToday", { age }) : t("birthdays.turnsIn", { age, when: tx.when(days).toLowerCase() }))
    : tx.when(days);
  const rows = [
    [t("birthdays.next"), tx.long(date)],
    item.bday_year ? [t("birthdays.born"), String(item.bday_year)] : null,
    item.added_by && item.added_by !== "Someone" ? [t("expenses.addedBy"), item.added_by] : null,
    item.note ? [t("birthdays.note"), item.note] : null,
  ].filter(Boolean);
  return (
    <Sheet onClose={onClose} label={item.name}>
      {(close) => (
        <>
          <div className="exp-hero">
            <span className="exp-hero-icon bday-hero-avatar" aria-hidden>{days === 0 ? "🎂" : initials(item.name)}</span>
            <div className="bday-hero-name">{item.name}</div>
            <div className="bday-hero-line">{line}</div>
          </div>
          <div className="detail-list">
            {rows.map(([k, v]) => (
              <div className="detail-row" key={k}><span>{k}</span><span>{v}</span></div>
            ))}
          </div>
          <div className="sheet-actions" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => onCalendar(item)}><Icon.Calendar style={{ width: 19, height: 19 }} />{t("birthdays.addToCalendar")}</button>
            <button className="btn plain" onClick={() => close(() => onEdit(item))}><Icon.Pencil style={{ width: 19, height: 19 }} />{t("expenses.edit")}</button>
            <button className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(item.id))}>
              <Icon.Trash style={{ width: 19, height: 19 }} />{t("birthdays.delete")}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// ─── form: new, edit, or review what the mic heard ──────────────────────────
// Required: name, day, month. Optional: year (shows the age), note.
export function BirthdayEditor({ draft, onClose, onSave, onDelete, progress }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const months = useMemo(() => monthNames(lang), [lang]);
  const thisYear = new Date().getFullYear();
  const [name, setName] = useState(draft.name || "");
  const [day, setDay] = useState(draft.bday_day ? String(draft.bday_day) : "");
  const [month, setMonth] = useState(draft.bday_month ? String(draft.bday_month) : "");
  const [year, setYear] = useState(draft.bday_year ? String(draft.bday_year) : "");
  const [note, setNote] = useState(draft.note || "");
  const nameRef = useRef();

  const y = year.trim() ? Number(year) : null;
  const yearOk = y === null || (Number.isInteger(y) && y >= 1900 && y <= thisYear);
  const maxDay = month ? daysInMonth(Number(month), y && yearOk ? y : 2024) : 31;
  const dayOk = day && Number(day) <= maxDay;
  const missing = [];
  if (!name.trim()) missing.push(t("birthdays.name"));
  if (!dayOk || !month) missing.push(t("birthdays.date"));
  if (!yearOk) missing.push(t("birthdays.validYear"));
  const valid = missing.length === 0;
  const isNew = !draft.id;

  useEffect(() => { if (!draft.name) setTimeout(() => nameRef.current?.focus(), 350); }, []);
  // a shorter month trims an impossible day (31 → 30)
  useEffect(() => { if (day && Number(day) > maxDay) setDay(String(maxDay)); }, [maxDay]);

  function save(close) {
    if (!valid) return;
    close(() => onSave({
      id: draft.id, name: name.trim(),
      bday_day: Number(day), bday_month: Number(month), bday_year: y,
      note: note.trim() || null,
    }));
  }

  const title = draft.id ? t("birthdays.editTitle") : draft.source ? t("birthdays.reviewTitle") : t("birthdays.newTitle");

  return (
    <Sheet onClose={onClose} label={title}>
      {(close) => (
        <form className="exp-form" onSubmit={(e) => { e.preventDefault(); save(close); }}>
          <div className="form-head">
            <h3>{title}</h3>
            {progress && <span className="form-progress">{t("expenses.progress", progress)}</span>}
          </div>
          {draft.source?.kind === "voice" && draft.source.heard && (
            <div className="heard"><Icon.Mic style={{ width: 16, height: 16 }} />{t("expenses.heard", { text: draft.source.heard })}</div>
          )}

          <label className="f-label"><span className="f-head">{t("birthdays.name")} <span className="req">*</span></span>
            <input ref={nameRef} className="f-input" value={name} onChange={(e) => setName(e.target.value)}
              placeholder={t("birthdays.namePlaceholder")} aria-required="true" autoComplete="off" />
          </label>

          <div className="f-label"><span className="f-head">{t("birthdays.date")} <span className="req">*</span></span></div>
          <div className="bday-date">
            <select className="f-input bday-day" value={day} onChange={(e) => setDay(e.target.value)} aria-label={t("birthdays.day")} aria-required="true">
              <option value="" disabled>{t("birthdays.day")}</option>
              {Array.from({ length: maxDay }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
            </select>
            <select className="f-input bday-month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t("birthdays.month")} aria-required="true">
              <option value="" disabled>{t("birthdays.month")}</option>
              {months.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
            </select>
          </div>

          <label className="f-label"><span className="f-head">{t("birthdays.year")} <span className="opt">{t("expenses.optional")}</span></span>
            <input className="f-input" inputMode="numeric" maxLength={4} value={year}
              onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} placeholder={t("birthdays.yearPlaceholder")} />
          </label>

          <label className="f-label"><span className="f-head">{t("birthdays.note")} <span className="opt">{t("expenses.optional")}</span></span>
            <input className="f-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("birthdays.notePlaceholder")} />
          </label>

          {!valid && <div className="form-hint">{t("expenses.required", { fields: missing.join(", ") })}</div>}
          <div className="sheet-actions" style={{ marginTop: 6 }}>
            <button type="submit" className="btn primary" disabled={!valid}>{isNew ? t("birthdays.add") : t("expenses.save")}</button>
            {isNew
              ? <button type="button" className="btn plain" onClick={() => close()}>{draft.source ? t("expenses.discard") : t("settings.cancel")}</button>
              : <button type="button" className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(draft.id))}><Icon.Trash style={{ width: 19, height: 19 }} />{t("birthdays.delete")}</button>}
          </div>
        </form>
      )}
    </Sheet>
  );
}
