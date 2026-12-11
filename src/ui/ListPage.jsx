import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { ItemRow } from "./ItemRow";
import { getEmojiFor } from "../emoji";
import { TRAVEL_TEMPLATES } from "../kinds";
import { useNet } from "../offline";

export function firstName(full) {
  return (full || "").trim().split(/\s+/)[0] || "";
}

// Home only: large left-aligned title with actions on the right
export function PageHeader({ title, actions }) {
  return (
    <header className="page-header">
      <div className="title-row">
        <h1 className="large-title">{title}</h1>
        {actions && <div className="header-actions">{actions}</div>}
      </div>
    </header>
  );
}

// Inner pages: iOS-style navigation bar — back chevron, centred title, actions
export function TopBar({ title, onBack, actions }) {
  const { t } = useTranslation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={"topbar" + (scrolled ? " scrolled" : "")}>
      <div className="topbar-side">
        {onBack && <button className="nav-btn back" onClick={onBack} aria-label={t("home.back")}><Icon.Back /></button>}
      </div>
      <h1 className="topbar-title">{title}</h1>
      <div className="topbar-side right">{actions}</div>
    </header>
  );
}

// Shown under the bar only while the family list is offline or syncing
export function NetStatus({ scope }) {
  const { t } = useTranslation();
  const { offline, pending } = useNet();
  if (scope !== "family" || (!offline && !pending)) return null;
  return (
    <div className="net-row">
      {offline
        ? <span className="net-pill off" role="status"><span className="off-dot" />{t("offline.status")}</span>
        : <span className="net-pill sync" role="status"><span className="sync-dot" />{t("offline.syncing")}</span>}
    </div>
  );
}

// One button replaces the My list / Family switch: filled when on the family list
export function FamilyToggle({ scope, onToggle }) {
  const { t } = useTranslation();
  const on = scope === "family";
  return (
    <button
      className={"nav-btn round family" + (on ? " on" : "")}
      onClick={onToggle}
      aria-pressed={on}
      aria-label={t("list.family")}
      title={on ? t("list.family") : t("list.myList")}
    >
      <Icon.People />
    </button>
  );
}

export function MoreButton({ onClick }) {
  const { t } = useTranslation();
  return <button className="nav-btn round" onClick={onClick} aria-label={t("list.more")}><Icon.More /></button>;
}

export function TemplateChips({ onPick }) {
  const { t } = useTranslation();
  return (
    <div className="templates">
      {TRAVEL_TEMPLATES.map((tpl) => (
        <button key={tpl.id} className="tpl" onClick={() => onPick(tpl)}>
          <span className="tpl-emoji" aria-hidden>{tpl.emoji}</span>
          <span>{t("travel.tpl." + tpl.id)}</span>
        </button>
      ))}
    </div>
  );
}

function Basket({ kind, items, done, onNewList }) {
  const { t } = useTranslation();
  const total = items.length;
  const complete = total > 0 && done.length === total;
  const shown = done.slice(0, complete ? 8 : 6);
  const extra = done.length - shown.length;
  return (
    <div className={"basket" + (complete ? " complete" : "")} aria-live="polite">
      <div className="basket-top">
        <div className="basket-count">
          {complete ? (
            <span className="num" style={{ fontSize: 22, whiteSpace: "nowrap" }}>{t(`kinds.${kind}.allDone`)}</span>
          ) : (
            <>
              <span className="num">{done.length}</span>
              <span className="of">{t(`kinds.${kind}.progress`, { total })}</span>
            </>
          )}
        </div>
        <div className="basket-emojis" aria-hidden>
          {extra > 0 && <span className="e more">+{extra}</span>}
          {shown.length === 0 && <span className="slot" />}
          {shown.map((it) => <span key={it.id} className="e">{it.emoji || "🛒"}</span>)}
        </div>
      </div>
      <div className="track"><div style={{ width: (total ? (done.length / total) * 100 : 0) + "%" }} /></div>
      {complete && (
        <div className="basket-done">
          <span>{t("list.savedWhenReopened")}</span>
          <button className="basket-new" onClick={onNewList}><Icon.Restore style={{ transform: "scaleX(-1)" }} />{t("list.startNew")}</button>
        </div>
      )}
    </div>
  );
}

export function ListPage({
  kind, activeList, onToggleScope, items, todo, done, booting,
  toggle, deleteItem, newItemId, removingId,
  onMore, onBack, onTemplate, onNewList,
  tripHeader, onNewTrip, onSuggest,
}) {
  const { t } = useTranslation();
  const isFamily = activeList === "family";
  const meta = (item) => (isFamily && item.added_by && item.added_by !== "Someone")
    ? t("list.addedBy", { name: firstName(item.added_by) }) : null;
  const rowProps = { onToggle: toggle, onDelete: deleteItem, deleteLabel: t("list.delete") };
  const k = (key) => t(`kinds.${kind}.${key}`);

  return (
    <div className="page">
      <TopBar
        title={k("name")}
        onBack={onBack}
        actions={<>
          {onNewTrip && <button className="nav-btn" onClick={onNewTrip} aria-label={t("trips.newTrip")} data-testid="new-trip"><Icon.Plus /></button>}
          <FamilyToggle scope={activeList} onToggle={onToggleScope} />
          <MoreButton onClick={onMore} />
        </>}
      />
      <NetStatus scope={activeList} />

      {booting ? (
        <SkeletonRows />
      ) : (
        <>
          {tripHeader}
          {items.length === 0 ? (
            tripHeader && onSuggest ? (
              <div className="empty trip-empty">
                <h2>{t("trips.emptyTitle")}</h2>
                <p>{t("trips.emptySub")}</p>
                <button className="btn primary trip-suggest" onClick={onSuggest}>✨ {t("trips.suggest")}</button>
                <div className="templates-label">{t("travel.templates")}</div>
                <TemplateChips onPick={onTemplate} />
              </div>
            ) : (
              <div className="empty">
                <div className="big">{kind === "travel" ? "🧳" : isFamily ? "🧺" : "📝"}</div>
                <h2>{isFamily ? k("emptyFamilyTitle") : k("emptyMyTitle")}</h2>
                <p>{isFamily ? k("emptyFamilySub") : k("emptyMySub")}</p>
                {kind === "travel" && onNewTrip && (
                  <button className="btn primary trip-suggest" onClick={onNewTrip}>{t("trips.planTrip")}</button>
                )}
                {kind === "travel" && (
                  <>
                    <div className="templates-label">{t("travel.templates")}</div>
                    <TemplateChips onPick={onTemplate} />
                  </>
                )}
              </div>
            )
          ) : (
            <>
              {!tripHeader && <Basket kind={kind} items={items} done={done} onNewList={onNewList} />}

              {/* One list: ticked items stay where they are, struck through */}
              <div className="section-head">
                {todo.length > 0
                  ? <span>{k("toDo")}<span className="count">{todo.length}</span></span>
                  : <span>{k("doneSection")}<span className="count">{done.length}</span></span>}
              </div>
              <div className="group">
                {items.map((item) => (
                  <ItemRow key={item.id} item={item} meta={meta(item)} isNew={item.id === newItemId} removing={item.id === removingId} {...rowProps} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

export function SkeletonRows() {
  return (
    <>
      <div className="section-head"><span style={{ width: 70, height: 14, borderRadius: 7, background: "var(--hairline)" }} /></div>
      <div className="group">
        {[0, 1, 2, 3].map((i) => (
          <div className="skeleton" key={i}>
            <i style={{ width: 26, height: 26, borderRadius: 13 }} />
            <i style={{ width: 40, height: 40, borderRadius: 12 }} />
            <i style={{ flex: 1, height: 14, maxWidth: 140 + i * 20 }} />
          </div>
        ))}
      </div>
    </>
  );
}

const FORM_KINDS = { expenses: "expenses.addPrompt", birthdays: "birthdays.addPrompt", holidays: "holidays.addPrompt", notes: "notes.addPrompt", ideas: "ideas.addPrompt" };

export function Composer({
  kind, input, setInput, onSubmit, onVoice, listening, onCamera, busyText,
  suggestions, onPickSuggestion, onFocusChange, kbOpen, onOpenForm,
}) {
  const { t } = useTranslation();
  const hasText = input.trim().length > 0;
  const multiline = kind === "notes";
  const ta = useRef();

  // auto-grow the notes textarea (max ~6 lines)
  useEffect(() => {
    if (!multiline || !ta.current) return;
    ta.current.style.height = "auto";
    ta.current.style.height = Math.min(ta.current.scrollHeight, 150) + "px";
  }, [input, multiline]);

  const fieldProps = {
    className: "add-input",
    value: input,
    onChange: (e) => setInput(e.target.value),
    onFocus: () => onFocusChange(true),
    onBlur: () => onFocusChange(false),
    placeholder: listening ? t("list.listening") : t(`kinds.${kind}.placeholder`),
    autoComplete: "off",
    "aria-label": t(`kinds.${kind}.placeholder`),
  };

  return (
    <div className={"composer" + (kbOpen ? " kb-open" : "")}>
      {busyText && (
        <div className="status-pill" role="status">
          <Icon.Sparkle style={{ width: 18, height: 18 }} />{busyText}
          <span className="dots"><span /><span /><span /></span>
        </div>
      )}
      {!busyText && suggestions.length > 0 && (
        <div className="chips">
          {suggestions.map((s) => (
            <button key={s} className="chip" onPointerDown={(e) => e.preventDefault()} onClick={() => onPickSuggestion(s)}>
              {getEmojiFor(s, kind)} {s}
            </button>
          ))}
        </div>
      )}
      <form className="composer-row" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <div className={"field" + (multiline ? " multiline" : "")}>
          {FORM_KINDS[kind]
            // Expenses, birthdays and holidays: the bar opens the full form
            ? <button type="button" className="add-input field-open" onClick={onOpenForm}>
                {listening ? t("list.listening") : t(FORM_KINDS[kind])}
              </button>
            : multiline
              ? <textarea ref={ta} rows={1} {...fieldProps} />
              : <input enterKeyHint="done" {...fieldProps} />}
          {hasText ? (
            <button type="submit" className="in-btn send" onPointerDown={(e) => e.preventDefault()} aria-label={t("list.addButton")}><Icon.ArrowUp /></button>
          ) : kind !== "birthdays" && kind !== "holidays" && (
            <button type="button" className="in-btn" onClick={onCamera} aria-label={t("list.scanPhoto")}><Icon.Camera /></button>
          )}
        </div>
        {kind !== "holidays" && <button
          type="button"
          className={"mic" + (listening ? " listening" : "")}
          onClick={onVoice}
          disabled={!!busyText}
          aria-label={t("list.voice")}
          aria-pressed={listening}
        ><Icon.Mic /></button>}
      </form>
    </div>
  );
}
