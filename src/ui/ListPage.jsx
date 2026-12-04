import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { ItemRow } from "./ItemRow";
import { Segmented } from "./Segmented";
import { getEmoji } from "../emoji";

function firstName(full) {
  return (full || "").trim().split(/\s+/)[0] || "";
}

function Basket({ items, done }) {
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
            <span className="num" style={{ fontSize: 22, whiteSpace: "nowrap" }}>{t("list.allInCart")}</span>
          ) : (
            <>
              <span className="num">{done.length}</span>
              <span className="of">{t("list.progress", { total })}</span>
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
  activeList, switchList, items, todo, done, booting,
  toggle, deleteItem, newItemId, removingId, doneOpen, setDoneOpen,
  onShare, onMore,
}) {
  const { t } = useTranslation();
  const isFamily = activeList === "family";
  const meta = (item) => (isFamily && item.added_by && item.added_by !== "Someone")
    ? t("list.addedBy", { name: firstName(item.added_by) }) : null;
  const rowProps = { onToggle: toggle, onDelete: deleteItem, deleteLabel: t("list.delete") };

  return (
    <div className="page">
      <header className="page-header">
        <div className="title-row">
          <div>
            <h1 className="large-title">{isFamily ? t("list.family") : t("list.myList")}</h1>
            <div className="header-sub">
              {isFamily ? <><span className="live-dot" />{t("list.liveFamily")}</> : t("list.onlyYou")}
            </div>
          </div>
          {items.length > 0 && (
            <div className="header-actions">
              <button className="icon-btn" onClick={onShare} aria-label={t("list.share")}><Icon.Share /></button>
              <button className="icon-btn" onClick={onMore} aria-label={t("list.more")}><Icon.More /></button>
            </div>
          )}
        </div>
      </header>

      <div style={{ padding: "8px 16px 0" }}>
        <Segmented
          value={activeList}
          onChange={switchList}
          options={[
            { value: "my", label: t("list.myList"), icon: <Icon.Person /> },
            { value: "family", label: t("list.family"), icon: <Icon.People /> },
          ]}
        />
      </div>

      {booting ? (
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
      ) : items.length === 0 ? (
        <div className="empty">
          <div className="big">{isFamily ? "🧺" : "📝"}</div>
          <h2>{isFamily ? t("list.emptyFamilyTitle") : t("list.emptyMyTitle")}</h2>
          <p>{isFamily ? t("list.emptyFamilySub") : t("list.emptyMySub")}</p>
        </div>
      ) : (
        <>
          <Basket items={items} done={done} />

          {todo.length > 0 && (
            <>
              <div className="section-head"><span>{t("list.toBuy")}<span className="count">{todo.length}</span></span></div>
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
                  {t("list.inCart")}<span className="count">{done.length}</span><Icon.Chevron />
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

export function Composer({
  input, setInput, onSubmit, onVoice, listening, onCamera, busyText,
  suggestions, onPickSuggestion, onFocusChange, kbOpen,
}) {
  const { t } = useTranslation();
  const hasText = input.trim().length > 0;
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
              {getEmoji(s)} {s}
            </button>
          ))}
        </div>
      )}
      <form className="composer-row" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <div className="field">
          <input
            className="add-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={() => onFocusChange(true)}
            onBlur={() => onFocusChange(false)}
            placeholder={listening ? t("list.listening") : t("list.addPlaceholder")}
            enterKeyHint="done"
            autoComplete="off"
            aria-label={t("list.addPlaceholder")}
          />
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
