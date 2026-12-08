import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Swipeable } from "./ItemRow";
import { Sheet } from "./Sheet";
import { TopBar, NetStatus, FamilyToggle, MoreButton, SkeletonRows, firstName } from "./ListPage";
import { IDEA_TAGS, tagOf } from "../ideas";

// ─── row ─────────────────────────────────────────────────────────────────────
function IdeaRow({ idea, votes, onOpen, onVote, onDelete, removing, isNew, family }) {
  const { t } = useTranslation();
  const tag = tagOf(idea.category);
  const count = votes.countFor(idea.id), mine = votes.mineFor(idea.id);
  const meta = [
    idea.stage === "doing" ? t("ideas.stage.doing") : null,
    idea.category ? t(`ideas.tag.${tag.id}`) : null,
    family && idea.added_by && idea.added_by !== "Someone" ? firstName(idea.added_by) : null,
  ].filter(Boolean).join(", ");
  return (
    <Swipeable
      onTap={() => onOpen(idea)}
      onDelete={() => onDelete(idea.id)}
      deleteLabel={t("list.delete")}
      removing={removing} isNew={isNew}
      className={"row idea-row" + (idea.stage === "doing" ? " doing" : "") + (idea.done ? " done" : "")}
      role="button"
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(idea); }}
    >
      <span className="emoji-tile idea-tile" aria-hidden>{tag.emoji}</span>
      <span className="row-text">
        <div className="row-name">{idea.name}</div>
        {idea.note && <div className="note-desc">{idea.note}</div>}
        {meta && <div className="row-meta">{meta}</div>}
      </span>
      {family && !idea.done && (
        <button type="button" className={"vote" + (mine ? " on" : "")} aria-pressed={mine}
          aria-label={mine ? t("ideas.unvote", { title: idea.name }) : t("ideas.vote", { title: idea.name })}
          onClick={(e) => { e.stopPropagation(); onVote(idea.id); }}>
          <span aria-hidden>👍</span>{count > 0 && <b>{count}</b>}
        </button>
      )}
    </Swipeable>
  );
}

// ─── page: Doing first, then ideas by votes ─────────────────────────────────
export function IdeasPage({ activeList, onToggleScope, items, booting, votes, onBack, onMore, onOpen, onVote, onDelete, removingId, newItemId }) {
  const { t } = useTranslation();
  const family = activeList === "family";
  const [tag, setTag] = useState(null);
  const open = items.filter((i) => !i.done && (!tag || (i.category || "other") === tag));
  const byVotes = (a, b) => votes.countFor(b.id) - votes.countFor(a.id) || new Date(b.created_at) - new Date(a.created_at);
  const doing = open.filter((i) => i.stage === "doing").sort(byVotes);
  const ideas = open.filter((i) => i.stage !== "doing").sort(byVotes);
  const usedTags = IDEA_TAGS.filter((tg) => items.some((i) => !i.done && (i.category || "other") === tg.id));
  const rowProps = (i) => ({ idea: i, votes, onOpen, onVote, onDelete, family, removing: i.id === removingId, isNew: i.id === newItemId });
  const total = items.filter((i) => !i.done).length;

  return (
    <div className="page">
      <TopBar
        title={t("kinds.ideas.name")}
        onBack={onBack}
        actions={<>
          <FamilyToggle scope={activeList} onToggle={onToggleScope} />
          <MoreButton onClick={onMore} />
        </>}
      />
      <NetStatus scope={activeList} />
      {usedTags.length > 1 && (
        <div className="chips filter-chips" role="group" aria-label={t("ideas.filter")}>
          <button className={"chip" + (!tag ? " on" : "")} aria-pressed={!tag} onClick={() => setTag(null)}>{t("ideas.all")}</button>
          {usedTags.map((tg) => (
            <button key={tg.id} className={"chip" + (tag === tg.id ? " on" : "")} aria-pressed={tag === tg.id} onClick={() => setTag(tag === tg.id ? null : tg.id)}>
              {tg.emoji} {t(`ideas.tag.${tg.id}`)}
            </button>
          ))}
        </div>
      )}
      {booting ? <SkeletonRows /> : total === 0 ? (
        <div className="empty">
          <div className="big">💡</div>
          <h2>{t("kinds.ideas.emptyTitle")}</h2>
          <p>{family ? t("kinds.ideas.emptyFamilySub") : t("kinds.ideas.emptyMySub")}</p>
        </div>
      ) : (
        <>
          {doing.length > 0 && <>
            <div className="section-head hl"><span>{t("ideas.stage.doing")}<span className="count">{doing.length}</span></span></div>
            <div className="group">{doing.map((i) => <IdeaRow key={i.id} {...rowProps(i)} />)}</div>
          </>}
          {ideas.length > 0 && <>
            <div className="section-head"><span>{family ? t("ideas.byVotes") : t("ideas.stage.idea")}<span className="count">{ideas.length}</span></span></div>
            <div className="group">{ideas.map((i) => <IdeaRow key={i.id} {...rowProps(i)} />)}</div>
          </>}
        </>
      )}
    </div>
  );
}

// ─── History: done ideas ─────────────────────────────────────────────────────
export function IdeasHistory({ activeList, items, votes, onBack, onOpen, onDelete, removingId }) {
  const { t } = useTranslation();
  const done = items.filter((i) => i.done).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return (
    <div className="page">
      <TopBar title={t("kinds.ideas.historyTitle")} onBack={onBack} />
      {done.length === 0 ? (
        <div className="empty"><div className="big">🏁</div><h2>{t("kinds.ideas.historyEmpty")}</h2><p>{t("ideas.historyEmptySub")}</p></div>
      ) : (
        <div className="group">
          {done.map((i) => <IdeaRow key={i.id} idea={i} votes={votes} onOpen={onOpen} onVote={() => {}} onDelete={onDelete}
            family={activeList === "family"} removing={i.id === removingId} />)}
        </div>
      )}
    </div>
  );
}

// ─── detail: stage, votes, Make it happen ───────────────────────────────────
export function IdeaDetail({ idea, votes, members, family, onClose, onStage, onEdit, onDelete, onPlan }) {
  const { t } = useTranslation();
  const tag = tagOf(idea.category);
  const voters = votes.votedBy(idea.id).map((uid) => members.find((m) => m.user_id === uid)?.display_name).filter(Boolean).map(firstName);
  const stage = idea.done ? "done" : idea.stage === "doing" ? "doing" : "idea";
  return (
    <Sheet onClose={onClose} label={idea.name}>
      {(close) => (
        <>
          <div className="exp-hero">
            <span className="exp-hero-icon idea-hero" aria-hidden>{tag.emoji}</span>
            <div className="bday-hero-name">{idea.name}</div>
            {idea.note && <p className="idea-pitch">{idea.note}</p>}
          </div>
          <div className="stage-pick" role="radiogroup" aria-label={t("ideas.stageLabel")}>
            {["idea", "doing", "done"].map((s) => (
              <button key={s} role="radio" aria-checked={stage === s} className={"stage-btn" + (stage === s ? " on" : "")} onClick={() => onStage(idea, s)}>
                {t(`ideas.stage.${s}`)}
              </button>
            ))}
          </div>
          {family && (
            <div className="detail-list">
              <div className="detail-row"><span>👍 {t("ideas.votes")}</span><span>{voters.length ? voters.join(", ") : t("ideas.noVotes")}</span></div>
            </div>
          )}
          <div className="sheet-actions" style={{ marginTop: 14 }}>
            {!idea.done && <button className="btn primary" onClick={() => close(() => onPlan(idea))}>✨ {t("ideas.makeItHappen")}</button>}
            <button className="btn plain" onClick={() => close(() => onEdit(idea))}><Icon.Pencil style={{ width: 19, height: 19 }} />{t("expenses.edit")}</button>
            <button className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(idea.id))}>
              <Icon.Trash style={{ width: 19, height: 19 }} />{t("ideas.delete")}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// ─── form: new, edit, or review what Luna made of a voice note / photo ──────
export function IdeaEditor({ draft, onClose, onSave, onDelete }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(draft.name || draft.title || "");
  const [pitch, setPitch] = useState(draft.note ?? draft.pitch ?? "");
  const [tag, setTag] = useState(draft.category || draft.tag || null);
  const titleRef = useRef();
  const isNew = !draft.id;
  useEffect(() => { if (isNew && !title) setTimeout(() => titleRef.current?.focus(), 300); }, []);
  const heading = isNew ? (draft.source ? t("ideas.reviewTitle") : t("ideas.newTitle")) : t("ideas.editTitle");
  return (
    <Sheet onClose={onClose} label={heading}>
      {(close) => (
        <form className="exp-form" onSubmit={(e) => { e.preventDefault(); if (title.trim()) close(() => onSave({ id: draft.id, name: title.trim(), note: pitch.trim() || null, category: tag })); }}>
          <div className="form-head"><h3>{heading}</h3></div>
          {draft.source?.kind === "voice" && draft.source.heard && <div className="heard"><Icon.Mic style={{ width: 16, height: 16 }} />{t("expenses.heard", { text: draft.source.heard })}</div>}
          {draft.source?.kind === "photo" && <div className="heard"><Icon.Camera style={{ width: 16, height: 16 }} />{t("notes.fromPhoto")}</div>}
          <label className="f-label"><span className="f-head">{t("ideas.titleLabel")} <span className="req">*</span></span>
            <input ref={titleRef} className="f-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t("ideas.titlePlaceholder")} aria-required="true" autoComplete="off" />
          </label>
          <label className="f-label"><span className="f-head">{t("ideas.pitchLabel")} <span className="opt">{t("expenses.optional")}</span></span>
            <textarea className="f-input note-desc-input" value={pitch} rows={3} onChange={(e) => setPitch(e.target.value)} placeholder={t("ideas.pitchPlaceholder")} />
          </label>
          <div className="f-label"><span className="f-head">{t("ideas.tagLabel")} <span className="opt">{t("expenses.optional")}</span></span></div>
          <div className="tag-grid" role="radiogroup" aria-label={t("ideas.tagLabel")}>
            {IDEA_TAGS.map((tg) => (
              <button type="button" key={tg.id} role="radio" aria-checked={tag === tg.id} className={"tag-btn" + (tag === tg.id ? " on" : "")}
                onClick={() => setTag(tag === tg.id ? null : tg.id)}>
                <span aria-hidden>{tg.emoji}</span>{t(`ideas.tag.${tg.id}`)}
              </button>
            ))}
          </div>
          {!title.trim() && <div className="form-hint">{t("expenses.required", { fields: t("ideas.titleLabel") })}</div>}
          <div className="sheet-actions">
            <button type="submit" className="btn primary" disabled={!title.trim()}>{isNew ? t("ideas.add") : t("expenses.save")}</button>
            {isNew
              ? <button type="button" className="btn plain" onClick={() => close()}>{draft.source ? t("expenses.discard") : t("settings.cancel")}</button>
              : <button type="button" className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(draft.id))}><Icon.Trash style={{ width: 19, height: 19 }} />{t("ideas.delete")}</button>}
          </div>
        </form>
      )}
    </Sheet>
  );
}

// ─── Make it happen: Luna turns the idea into steps for another list ────────
export function PlanSheet({ idea, onClose, onAsk, onAdd }) {
  const { t } = useTranslation();
  const [target, setTarget] = useState(null);
  const [steps, setSteps] = useState(null);     // null = not asked yet; [] = nothing useful
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  async function ask(kind) {
    setTarget(kind); setBusy(true); setErr(false); setSteps(null);
    try { const s = await onAsk(idea, kind); setSteps(s); setPicked(s.map((_, i) => i)); }
    catch { setErr(true); }
    setBusy(false);
  }
  const label = (s) => s.title || s.name;
  return (
    <Sheet onClose={onClose} label={t("ideas.makeItHappen")}>
      {(close) => (
        <>
          <div className="form-head"><h3>✨ {t("ideas.makeItHappen")}</h3></div>
          <p className="plan-sub">{t("ideas.planSub", { title: idea.name })}</p>
          <div className="plan-targets" role="radiogroup" aria-label={t("ideas.planInto")}>
            {[["notes", "📝"], ["shopping", "🛒"], ["travel", "✈️"]].map(([k, e]) => (
              <button key={k} role="radio" aria-checked={target === k} className={"tag-btn" + (target === k ? " on" : "")} disabled={busy} onClick={() => ask(k)}>
                <span aria-hidden>{e}</span>{t(`kinds.${k}.name`)}
              </button>
            ))}
          </div>
          {busy && <div className="plan-busy" role="status"><span className="spinner" aria-hidden />{t("ideas.thinking")}</div>}
          {err && <div className="auth-err" role="alert">{t("list.couldntRead")}</div>}
          {steps && steps.length === 0 && <div className="cal-empty">{t("ideas.noSteps")}</div>}
          {steps && steps.length > 0 && (
            <div className="plan-steps">
              {steps.map((s, i) => {
                const on = picked.includes(i);
                return (
                  <button key={i} type="button" role="checkbox" aria-checked={on} className={"plan-step" + (on ? " on" : "")}
                    onClick={() => setPicked(on ? picked.filter((x) => x !== i) : [...picked, i])}>
                    <span className={"check" + (on ? " on" : "")} aria-hidden><Icon.Check /></span>
                    <span className="row-text">
                      <div className="row-name">{label(s)}{s.qty ? <span className="tag">{s.qty}</span> : null}</div>
                      {s.description && <div className="note-desc">{s.description}</div>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="sheet-actions" style={{ marginTop: 12 }}>
            {steps && steps.length > 0 && (
              <button className="btn primary" disabled={!picked.length} onClick={() => close(() => onAdd(idea, target, steps.filter((_, i) => picked.includes(i))))}>
                {t("ideas.addSteps", { count: picked.length, list: t(`kinds.${target}.name`) })}
              </button>
            )}
            <button className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
