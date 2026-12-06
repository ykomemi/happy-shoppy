import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Swipeable } from "./ItemRow";
import { Segmented } from "./Segmented";
import { Sheet } from "./Sheet";
import { TopBar, NetStatus, FamilyToggle, MoreButton, SkeletonRows, firstName } from "./ListPage";
import {
  CATEGORIES, categoryOf, fmtMoney, spentAt, monthKey, monthTotal, toNumber, guessCategory, guessType,
} from "../expenses";

// ─── helpers ─────────────────────────────────────────────────────────────────
const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const sameDay = (a, b) => sod(a).getTime() === sod(b).getTime();
export const localDateInput = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
// A chosen calendar day → timestamp (now if it's today, else midday local)
export function dayToISO(yyyyMmDd) {
  if (!yyyyMmDd) return new Date().toISOString();
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const now = new Date();
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (sameDay(dt, now)) return now.toISOString();
  return dt.toISOString();
}

export function useMoney() {
  const { i18n } = useTranslation();
  const lang = i18n.language || "en";
  return (amount, currency) => fmtMoney(amount, currency, lang);
}

function useDayLabel() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  return useMemo(() => {
    const long = new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long" });
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    return (d) => {
      const today = new Date();
      if (sameDay(d, today)) return t("notes.today");
      const y = new Date(today); y.setDate(y.getDate() - 1);
      if (sameDay(d, y)) return t("notes.yesterday");
      return cap(long.format(new Date(d)));
    };
  }, [lang, t]);
}

export const typeLabel = (t, type) => (type === "online" ? t("expenses.online") : type === "instore" ? t("expenses.instore") : null);

// ─── summary card ────────────────────────────────────────────────────────────
function MonthSummary({ items, currency }) {
  const { t } = useTranslation();
  const money = useMoney();
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const thisMonth = monthTotal(items, currency, now);
  const lastMonth = monthTotal(items, currency, last);
  const count = items.filter((it) => monthKey(spentAt(it)) === monthKey(now)).length;
  let vs = null;
  if (lastMonth > 0) {
    const pct = Math.round(((thisMonth - lastMonth) / lastMonth) * 100);
    vs = pct === 0 ? t("expenses.vsSame") : pct > 0 ? t("expenses.vsMore", { pct }) : t("expenses.vsLess", { pct: -pct });
  }
  return (
    <div className="spend-card" aria-live="polite">
      <div className="spend-label">{t("expenses.spentThisMonth")}</div>
      <div className="spend-total">{money(thisMonth, currency)}</div>
      <div className="spend-meta">
        <span>{t("expenses.count", { count })}</span>
        {vs && <span className={"spend-vs" + (thisMonth > lastMonth ? " up" : "")}>{vs}</span>}
      </div>
    </div>
  );
}

// ─── row ─────────────────────────────────────────────────────────────────────
function ExpenseRow({ item, onOpen, onDelete, removing, isNew, family }) {
  const { t } = useTranslation();
  const money = useMoney();
  const cat = categoryOf(item.category);
  const sub = typeLabel(t, item.expense_type) || t("cat." + cat.id);
  const who = family && item.added_by && item.added_by !== "Someone" ? firstName(item.added_by) : null;
  return (
    <Swipeable
      className="row exp-row"
      onTap={() => onOpen(item)}
      onDelete={() => onDelete(item.id)}
      deleteLabel={t("list.delete")}
      removing={removing} isNew={isNew}
      role="button"
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(item); }}
    >
      <span className="exp-icon" style={{ background: cat.soft }} aria-hidden>{cat.emoji}</span>
      <span className="row-text">
        <div className="row-name">{item.name}</div>
        <div className="row-meta">{who ? `${sub}, ${who}` : sub}</div>
      </span>
      <span className="exp-amount">−{money(item.amount, item.currency || "EUR")}</span>
    </Swipeable>
  );
}

// ─── page ────────────────────────────────────────────────────────────────────
export function ExpensesPage({ activeList, onToggleScope, items, booting, onBack, onMore, onOpen, onDelete, currency, removingId, newItemId }) {
  const { t } = useTranslation();
  const dayLabel = useDayLabel();
  const family = activeList === "family";
  const sorted = useMemo(() => [...items].sort((a, b) => spentAt(b) - spentAt(a)), [items]);
  const groups = useMemo(() => {
    const out = [];
    for (const it of sorted) {
      const d = sod(spentAt(it)).getTime();
      const g = out[out.length - 1];
      if (g && g.d === d) g.items.push(it); else out.push({ d, items: [it] });
    }
    return out;
  }, [sorted]);
  const money = useMoney();

  return (
    <div className="page">
      <TopBar
        title={t("kinds.expenses.name")}
        onBack={onBack}
        actions={<>
          <FamilyToggle scope={activeList} onToggle={onToggleScope} />
          {items.length > 0 && <MoreButton onClick={onMore} />}
        </>}
      />
      <NetStatus scope={activeList} />

      {booting ? <SkeletonRows /> : items.length === 0 ? (
        <>
          <MonthSummary items={[]} currency={currency} />
          <div className="empty">
            <div className="big">🧾</div>
            <h2>{family ? t("kinds.expenses.emptyFamilyTitle") : t("kinds.expenses.emptyMyTitle")}</h2>
            <p>{family ? t("kinds.expenses.emptyFamilySub") : t("kinds.expenses.emptyMySub")}</p>
          </div>
        </>
      ) : (
        <>
          <MonthSummary items={items} currency={currency} />
          {groups.map((g) => {
            const dayTotal = g.items.filter((i) => (i.currency || "EUR") === currency).reduce((s, i) => s + (Number(i.amount) || 0), 0);
            return (
              <div key={g.d}>
                <div className="section-head">
                  <span>{dayLabel(g.d)}</span>
                  <span className="day-total">{money(dayTotal, currency)}</span>
                </div>
                <div className="group">
                  {g.items.map((it) => (
                    <ExpenseRow key={it.id} item={it} onOpen={onOpen} onDelete={onDelete}
                      removing={it.id === removingId} isNew={it.id === newItemId} family={family} />
                  ))}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

// ─── detail sheet ────────────────────────────────────────────────────────────
export function ExpenseDetail({ item, onClose, onEdit, onDelete }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const cat = categoryOf(item.category);
  const when = new Intl.DateTimeFormat(i18n.language || "en", { weekday: "short", day: "numeric", month: "long", year: "numeric" }).format(spentAt(item));
  const rows = [
    [t("expenses.date"), when],
    [t("expenses.type"), typeLabel(t, item.expense_type) || t("expenses.typeNone")],
    item.added_by && item.added_by !== "Someone" ? [t("expenses.addedBy"), item.added_by] : null,
    item.note ? [t("expenses.note"), item.note] : null,
  ].filter(Boolean);
  return (
    <Sheet onClose={onClose} label={item.name}>
      {(close) => (
        <>
          <div className="exp-hero">
            <span className="exp-hero-icon" style={{ background: cat.soft }} aria-hidden>{cat.emoji}</span>
            <div className="exp-hero-amount">{money(item.amount, item.currency || "EUR")}</div>
            <div className="exp-hero-name">{item.name}</div>
            <span className="exp-pill" style={{ background: cat.soft }}>{cat.emoji} {t("cat." + cat.id)}</span>
          </div>
          <div className="section-head" style={{ padding: "8px 4px 8px" }}><span>{t("expenses.detailsTitle")}</span></div>
          <div className="detail-list">
            {rows.map(([k, v]) => (
              <div className="detail-row" key={k}><span>{k}</span><span>{v}</span></div>
            ))}
          </div>
          <div className="sheet-actions" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => close(() => onEdit(item))}><Icon.Pencil style={{ width: 19, height: 19 }} />{t("expenses.edit")}</button>
            <button className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(item.id))}>
              <Icon.Trash style={{ width: 19, height: 19 }} />{t("expenses.delete")}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// ─── editor sheet (new, edit, or confirm an AI draft) ───────────────────────
export function ExpenseEditor({ draft, defaultCurrency, onClose, onSave, onDelete }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(draft.amount != null ? String(draft.amount).replace(".", ",") : "");
  const [name, setName] = useState(draft.name || "");
  const [category, setCategory] = useState(draft.category || (draft.name ? guessCategory(draft.name) : "other"));
  const [type, setType] = useState(draft.expense_type ?? (draft.name ? guessType(draft.name, draft.category) : null) ?? "none");
  const [date, setDate] = useState(localDateInput(draft.spent_at || new Date()));
  const [note, setNote] = useState(draft.note || "");
  const [currency, setCurrency] = useState(draft.currency || defaultCurrency);
  const touchedCat = useRef(!!draft.category);
  const amountRef = useRef();
  const value = toNumber(amount);
  const valid = name.trim() && Number.isFinite(value) && value > 0;

  // focus the amount when it's the missing piece
  useEffect(() => { if (!draft.amount) setTimeout(() => amountRef.current?.focus(), 350); }, []);
  // keep guessing the tag from the name until the user picks one
  useEffect(() => { if (!touchedCat.current && name) setCategory(guessCategory(name)); }, [name]);

  function save(close) {
    if (!valid) return;
    close(() => onSave({
      id: draft.id, name: name.trim(), amount: value, currency, category,
      expense_type: type === "none" ? null : type, spent_at: draft.id && localDateInput(draft.spent_at) === date ? draft.spent_at : dayToISO(date),
      note: note.trim() || null,
    }));
  }

  return (
    <Sheet onClose={onClose} label={draft.id ? t("expenses.edit") : t("expenses.newExpense")}>
      {(close) => (
        <form className="exp-form" onSubmit={(e) => { e.preventDefault(); save(close); }}>
          <div className="amount-field">
            <button type="button" className="cur-toggle" onClick={() => setCurrency((c) => (c === "EUR" ? "USD" : "EUR"))} aria-label={t("expenses.currency")}>
              {currency === "USD" ? "$" : "€"}
            </button>
            <input ref={amountRef} className="amount-input" inputMode="decimal" placeholder="0,00" value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} aria-label={t("expenses.amount")} />
          </div>
          <label className="f-label">{t("expenses.name")}
            <input className="f-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("expenses.namePlaceholder")} />
          </label>
          <div className="f-label">{t("expenses.tag")}</div>
          <div className="tag-picker" role="radiogroup" aria-label={t("expenses.tag")}>
            {CATEGORIES.map((c) => (
              <button type="button" key={c.id} role="radio" aria-checked={category === c.id}
                className={"tag-chip" + (category === c.id ? " on" : "")}
                style={category === c.id ? { background: c.soft, boxShadow: `inset 0 0 0 1.5px ${c.color}` } : undefined}
                onClick={() => { touchedCat.current = true; setCategory(c.id); }}>
                <span aria-hidden>{c.emoji}</span>{t("cat." + c.id)}
              </button>
            ))}
          </div>
          <div className="f-label">{t("expenses.type")}</div>
          <Segmented value={type} onChange={setType} options={[
            { value: "none", label: t("expenses.typeNone") },
            { value: "online", label: t("expenses.online") },
            { value: "instore", label: t("expenses.instore") },
          ]} />
          <div className="f-row">
            <label className="f-label">{t("expenses.date")}
              <input className="f-input" type="date" value={date} max={localDateInput(new Date())} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="f-label" style={{ flex: 1.4 }}>{t("expenses.note")}
              <input className="f-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("expenses.notePlaceholder")} />
            </label>
          </div>
          <div className="sheet-actions" style={{ marginTop: 14 }}>
            <button type="submit" className="btn primary" disabled={!valid}>{draft.id ? t("expenses.save") : t("expenses.add")}</button>
            {draft.id
              ? <button type="button" className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(draft.id))}><Icon.Trash style={{ width: 19, height: 19 }} />{t("expenses.delete")}</button>
              : <button type="button" className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>}
          </div>
        </form>
      )}
    </Sheet>
  );
}

// ─── confirm several expenses from one voice message ────────────────────────
export function ExpenseBatch({ drafts, onClose, onAddAll, onEditOne }) {
  const { t } = useTranslation();
  const money = useMoney();
  const [list, setList] = useState(drafts);
  return (
    <Sheet onClose={onClose} label={t("expenses.confirmTitle")}>
      {(close) => (
        <>
          <div className="sheet-hero" style={{ paddingBottom: 12 }}><h3>{t("expenses.confirmTitle")}</h3></div>
          <div className="detail-list">
            {list.map((d, i) => {
              const cat = categoryOf(d.category);
              return (
                <div className="detail-row batch-row" key={i}>
                  <button className="batch-main" onClick={() => close(() => onEditOne(d, list.filter((_, j) => j !== i)))}>
                    <span className="exp-icon sm" style={{ background: cat.soft }} aria-hidden>{cat.emoji}</span>
                    <span className="batch-name">{d.name}</span>
                    <span className="exp-amount">{money(d.amount, d.currency)}</span>
                  </button>
                  <button className="batch-x" aria-label={t("list.delete")} onClick={() => setList((l) => l.filter((_, j) => j !== i))}>✕</button>
                </div>
              );
            })}
          </div>
          <div className="sheet-actions" style={{ marginTop: 16 }}>
            <button className="btn primary" disabled={!list.length} onClick={() => close(() => onAddAll(list))}>{t("expenses.confirmAdd", { count: list.length })}</button>
            <button className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
