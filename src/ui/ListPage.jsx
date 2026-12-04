import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { ItemRow } from "./ItemRow";
import { Segmented } from "./Segmented";
import { getEmojiFor } from "../emoji";
import { TRAVEL_TEMPLATES } from "../kinds";
import { useNet } from "../offline";

export function firstName(full) {
  return (full || "").trim().split(/\s+/)[0] || "";
}

// Shared page header: "‹ Lists" back link, large title, subtitle, actions
export function PageHeader({ title, sub, actions, onBack }) {
  const { t } = useTranslation();
  return (
    <header className="page-header">
      {onBack && (
        <button className="back-link" onClick={onBack}><Icon.Back />{t("home.back")}</button>
      )}
      <div className="title-row">
        <div style={{ minWidth: 0 }}>
          <h1 className="large-title">{title}</h1>
          {sub && <div className="header-sub">{sub}</div>}
        </div>
        {actions && <div className="header-actions">{actions}</div>}
      </div>
    </header>
  );
}

export function ScopeSub({ scope }) {
  const { t } = useTranslation();
  const { offline, pending } = useNet();
  if (scope !== "family") return t("list.onlyYou");
  if (offline) return <span className="net-pill off" role="status"><span className="off-dot" />{t("offline.status")}</span>;
  if (pending) return <span className="net-pill sync" role="status"><span className="sync-dot" />{t("offline.syncing")}</span>;
  return <><span className="live-dot" />{t("list.liveFamily")}</>;
}

export function ScopeSwitch({ scope, onChange }) {
  const { t } = useTranslation();
  return (
    <div style={{ padding: "8px 16px 0" }}>
      <Segmented
        value={scope}
        onChange={onChange}
        options={[
          { value: "my", label: t("list.myList"), icon: <Icon.Person /> },
          { value: "family", label: t("list.family"), icon: <Icon.People /> },
        ]}
      />
    </div>
  );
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

function Basket({ kind, items, done }) {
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
          {shown.length === 0 && <span className="empty" />}
          {shown.map((it) => <span key={it.id} className="e">{it.emoji || "🛒"}</span>)}
        </div>
      </div>
      <div className="track"><div style={{ width: (total ? (done.length / total) * 100 : 0) + "%" }} /></div>
    </div>
  );
}

export function ListPage({
  kind, activeList, switchList, items, todo, done, booting,
  toggle, deleteItem, newItemId, removingId, doneOpen, setDoneOpen,
  onShare, onMore, onBack, onTemplate,
}) {
  const { t } = useTranslation();
  const isFamily = activeList === "family";
  const meta = (item) => (isFamily && item.added_by && item.added_by !== "Someone")
    ? t("list.addedBy", { name: firstName(item.added_by) }) : null;
  const rowProps = { onToggle: toggle, onDelete: deleteItem, deleteLabel: t("list.delete") };
  const k = (key) => t(`kinds.${kind}.${key}`);

  return (
    <div className="page">
      <PageHeader
        onBack={onBack}
        title={k("name")}
        sub={<ScopeSub scope={activeList} />}
        actions={items.length > 0 && (
          <>
            <button className="icon-btn" onClick={onShare} aria-label={t("list.share")}><Icon.Share /></button>
            <button className="icon-btn" onClick={onMore} aria-label={t("list.more")}><Icon.More /></button>
          </>
        )}
      />

      <ScopeSwitch scope={activeList} onChange={switchList} />

      {booting ? (
        <SkeletonRows />
      ) : items.length === 0 ? (
        <div className="empty">
          <div className="big">{kind === "travel" ? "🧳" : isFamily ? "🧺" : "📝"}</div>
          <h2>{isFamily ? k("emptyFamilyTitle") : k("emptyMyTitle")}</h2>
          <p>{isFamily ? k("emptyFamilySub") : k("emptyMySub")}</p>
          {kind === "travel" && (
            <>
              <div className="templates-label">{t("travel.templates")}</div>
              <TemplateChips onPick={onTemplate} />
            </>
          )}
        </div>
      ) : (
        <>
          <Basket kind={kind} items={items} done={done} />

          {todo.length > 0 && (
            <>
              <div className="section-head"><span>{k("toDo")}<span className="count">{todo.length}</span></span></div>
              <div className="group">
                {todo.map((item) => (
                  <ItemRow key={item.id} item={item} meta={meta(item)} isNew={item.id === newItemId} removing={item.id === removingId} {...rowProps} />
                ))}
              </div>
            </>
          )}

          {done.length > 0 && (
            <>
              <div className="section-head">
                <button aria-expanded={doneOpen} onClick={() => setDoneOpen((o) => !o)}>
                  {k("doneSection")}<span className="count">{done.length}</span><Icon.Chevron />
                </button>
              </div>
              {doneOpen && (
                <div className="group" style={{ animation: "fadeIn .2s ease" }}>
                  {done.map((item) => (
                    <ItemRow key={item.id} item={item} meta={meta(item)} isNew={false} removing={item.id === removingId} {...rowProps} />
                  ))}
                </div>
              )}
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

export function Composer({
  kind, input, setInput, onSubmit, onVoice, listening, onCamera, busyText,
  suggestions, onPickSuggestion, onFocusChange, kbOpen,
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
          {multiline
            ? <textarea ref={ta} rows={1} {...fieldProps} />
            : <input enterKeyHint="done" {...fieldProps} />}
          {hasText ? (
            <button type="submit" className="in-btn send" onPointerDown={(e) => e.preventDefault()} aria-label={t("list.addButton")}><Icon.ArrowUp /></button>
          ) : (
            <button type="button" className="in-btn" onClick={onCamera} aria-label={t("list.scanPhoto")}><Icon.Camera /></button>
          )}
        </div>
        <button
          type="button"
          className={"mic" + (listening ? " listening" : "")}
          onClick={onVoice}
          disabled={!!busyText}
          aria-label={t("list.voice")}
          aria-pressed={listening}
        ><Icon.Mic /></button>
      </form>
    </div>
  );
}
