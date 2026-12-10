import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Swipeable } from "./ItemRow";
import { Sheet } from "./Sheet";
import { TopBar, NetStatus, FamilyToggle, MoreButton, SkeletonRows, firstName } from "./ListPage";
import {
  CATEGORIES, categoryOf, fmtMoney, spentAt, monthKey, monthTotal, toNumber, guessCategory,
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
const keyDate = (k) => new Date(Math.floor(k / 12), k % 12, 15);

// The month card: ‹ month › to move between months (or swipe the card: right = back), this month by default
function MonthSummary({ items, currency, onStats, month, onMonth, first }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const nowKey = monthKey(new Date());
  const k = month ?? nowKey;
  const total = monthTotal(items, currency, keyDate(k));
  const before = monthTotal(items, currency, keyDate(k - 1));
  const count = items.filter((it) => monthKey(spentAt(it)) === k).length;
  const name = (() => { const s = new Intl.DateTimeFormat(i18n.language || "en", { month: "long", year: "numeric" }).format(keyDate(k)); return s.charAt(0).toUpperCase() + s.slice(1); })();
  const canBack = onMonth && first != null && k > first, canFwd = onMonth && k < nowKey;
  let vs = null;
  if (before > 0 && total > 0) {
    const pct = Math.round(((total - before) / before) * 100);
    const sfx = k === nowKey ? "" : "Prev"; // "than last month" vs "than the month before"
    vs = pct === 0 ? t("expenses.vsSame" + sfx) : pct > 0 ? t("expenses.vsMore" + sfx, { pct }) : t("expenses.vsLess" + sfx, { pct: -pct });
  }
  // swipe: the card follows the finger sideways; past 60px it changes month
  const drag = useRef(null);
  const [dx, setDx] = useState(0);
  const [enter, setEnter] = useState("");
  const go = (to, dir) => { if (!onMonth) return; setEnter(dir); onMonth(to); };
  const handlers = onMonth ? {
    onPointerDown: (e) => { if (e.target.closest("button")) return; drag.current = { x: e.clientX, y: e.clientY, on: false }; },
    onPointerMove: (e) => {
      const d = drag.current; if (!d) return;
      const mx = e.clientX - d.x, my = e.clientY - d.y;
      if (!d.on) { if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.3) { d.on = true; e.currentTarget.setPointerCapture?.(e.pointerId); } else if (Math.abs(my) > 10) { drag.current = null; return; } else return; }
      const blocked = (mx > 0 && !canBack) || (mx < 0 && !canFwd);
      setDx(blocked ? mx * 0.2 : mx * 0.7);
    },
    onPointerUp: (e) => {
      const d = drag.current; drag.current = null; if (!d?.on) return;
      const mx = e.clientX - d.x;
      setDx(0);
      if (mx > 60 && canBack) go(k - 1, "from-left");
      else if (mx < -60 && canFwd) go(k + 1, "from-right");
    },
    onPointerCancel: () => { drag.current = null; setDx(0); },
  } : {};
  return (
    <div className={"spend-card" + (onMonth ? " swipeable" : "") + (dx ? " dragging" : "")} aria-live="polite" {...handlers}
      style={dx ? { transform: `translateX(${dx}px)` } : undefined}>
      {onStats && (
        <button type="button" className="spend-stats" onClick={onStats} aria-label={t("expenses.openStats")}>
          <Icon.Stats />
        </button>
      )}
      <div key={k} className={"spend-body " + enter} onAnimationEnd={() => setEnter("")}>
        {onMonth ? (
          <div className="month-nav">
            <button type="button" className="month-step" onClick={() => go(k - 1, "from-left")} disabled={!canBack} aria-label={t("expenses.prevMonth")}><Icon.Back /></button>
            <span className="month-name">{name}</span>
            <button type="button" className="month-step" onClick={() => go(k + 1, "from-right")} disabled={!canFwd} aria-label={t("expenses.nextMonth")}><Icon.Next /></button>
          </div>
        ) : <div className="spend-label">{t("expenses.spentThisMonth")}</div>}
        <div className="spend-total">{money(total, currency)}</div>
        <div className="spend-meta">
          <span>{t("expenses.count", { count })}</span>
          {vs && <span className={"spend-vs" + (total > before ? " up" : "")}>{vs}</span>}
          {onMonth && k !== nowKey && <button type="button" className="month-today" onClick={() => go(nowKey, "from-right")}>{t("expenses.thisMonth")}</button>}
        </div>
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
export function ExpensesPage({ activeList, onToggleScope, items, booting, onBack, onMore, onOpen, onDelete, onStats, currency, removingId, newItemId }) {
  const { t, i18n } = useTranslation();
  const dayLabel = useDayLabel();
  const family = activeList === "family";
  const nowKey = monthKey(new Date());
  const [month, setMonth] = useState(nowKey); // the month on the card; the list shows the same month
  const first = useMemo(() => (items.length ? Math.min(nowKey, ...items.map((it) => monthKey(spentAt(it)))) : nowKey), [items, nowKey]);
  // a new expense (added today) brings you back to this month
  useEffect(() => { if (newItemId) setMonth(nowKey); }, [newItemId]); // eslint-disable-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => items.filter((it) => monthKey(spentAt(it)) === month).sort((a, b) => spentAt(b) - spentAt(a)), [items, month]);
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
          <MoreButton onClick={onMore} />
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
          <MonthSummary items={items} currency={currency} onStats={onStats} month={month} onMonth={setMonth} first={first} />
          {groups.length === 0 && <p className="month-empty">{t("expenses.noneInMonth", { month: new Intl.DateTimeFormat(i18n.language || "en", { month: "long", year: "numeric" }).format(keyDate(month)) })}</p>}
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

// ─── stats: one bar per month, tap a bar to see that month ──────────────────
const keyToDate = (k) => new Date(Math.floor(k / 12), k % 12, 1);

export function ExpenseStats({ items, currency, onBack, onOpen }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const money = useMoney();
  const nowKey = monthKey(new Date());
  const mine = useMemo(() => items.filter((it) => (it.currency || "EUR") === currency), [items, currency]);

  // Every month from the first expense (at least the last 12) up to this month
  const months = useMemo(() => {
    const totals = new Map();
    for (const it of mine) { const k = monthKey(spentAt(it)); totals.set(k, (totals.get(k) || 0) + (Number(it.amount) || 0)); }
    const first = Math.min(nowKey - 11, ...totals.keys());
    const out = [];
    for (let k = first; k <= nowKey; k++) out.push({ k, total: totals.get(k) || 0 });
    return out;
  }, [mine, nowKey]);
  const max = Math.max(1, ...months.map((m) => m.total));

  const [sel, setSel] = useState(nowKey);
  const selTotal = months.find((m) => m.k === sel)?.total || 0;
  const list = useMemo(() => mine.filter((it) => monthKey(spentAt(it)) === sel)
    .sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0)), [mine, sel]);
  // One card per tag with its sum; spendings without a tag add up under Other
  const groups = useMemo(() => {
    const byTag = new Map();
    for (const it of list) {
      const cat = categoryOf(it.category);
      let g = byTag.get(cat.id);
      if (!g) { g = { id: "tag:" + cat.id, cat, items: [], total: 0 }; byTag.set(cat.id, g); }
      g.items.push(it); g.total += Number(it.amount) || 0;
    }
    return [...byTag.values()].sort((a, b) => b.total - a.total);
  }, [list]);

  const fmt = useMemo(() => {
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const short = new Intl.DateTimeFormat(lang, { month: "short" });
    const long = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric" });
    const compact = new Intl.NumberFormat(lang, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 });
    return {
      short: (k) => cap(short.format(keyToDate(k)).replace(".", "")),
      long: (k) => cap(long.format(keyToDate(k))),
      compact: (n) => compact.format(n),
    };
  }, [lang, currency]);

  const scroller = useRef();
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = el.scrollWidth; }, []);

  // Average of the months before the selected one, from the first month with a spending (up to 12 months)
  const avg = useMemo(() => {
    const firstSpent = months.find((m) => m.total > 0)?.k;
    const prev = firstSpent == null ? [] : months.filter((m) => m.k < sel && m.k >= firstSpent && m.k >= sel - 12);
    return prev.length ? { value: prev.reduce((a, m) => a + m.total, 0) / prev.length, count: prev.length } : null;
  }, [months, sel]);

  const pct = (n) => {
    if (!selTotal) return "0%";
    const p = (n / selTotal) * 100;
    return p > 0 && p < 1 ? "<1%" : Math.round(p) + "%";
  };

  return (
    <div className="page">
      <TopBar title={t("expenses.stats")} onBack={onBack} />

      <div className="spend-card stats-hero" aria-live="polite">
        <div className="spend-label">{sel === nowKey ? t("expenses.spentThisMonth") : t("expenses.spentIn", { month: fmt.long(sel) })}</div>
        <div className="spend-total">{money(selTotal, currency)}</div>
        <div className="spend-meta"><span>{t("expenses.count", { count: list.length })}</span></div>
      </div>

      <div className="month-bars" ref={scroller} role="radiogroup" aria-label={t("expenses.perMonth")}>
        {months.map((m) => {
          const on = m.k === sel;
          const newYear = m.k % 12 === 0 || m.k === months[0].k;
          return (
            <button key={m.k} type="button" role="radio" aria-checked={on}
              className={"month-bar" + (on ? " on" : "") + (m.total ? "" : " zero")}
              aria-label={fmt.long(m.k) + ", " + money(m.total, currency)}
              onClick={() => setSel(m.k)}>
              <span className="mb-value">{m.total ? fmt.compact(m.total) : ""}</span>
              <span className="mb-track">
                <span className="mb-fill" style={{ height: m.total ? Math.max(4, (m.total / max) * 100) + "%" : 0 }} />
              </span>
              <span className="mb-month">{fmt.short(m.k)}</span>
              <span className="mb-year">{newYear ? Math.floor(m.k / 12) : ""}</span>
            </button>
          );
        })}
      </div>

      <AverageCompare
        label={sel === nowKey ? t("expenses.thisMonth") : fmt.long(sel)}
        total={selTotal} avg={avg} money={(n) => money(n, currency)} />

      <div className="section-head"><span>{fmt.long(sel)}</span></div>
      {list.length === 0 ? (
        <div className="stats-empty">{t("expenses.noneInMonth", { month: fmt.long(sel) })}</div>
      ) : (
        <div className="stat-cards">
          {groups.map((g) => {
            const one = g.items.length === 1;
            const names = g.items.map((it) => it.name).join(", ");
            const Tag = one ? "button" : "div";
            return (
              <Tag key={g.id} {...(one ? { type: "button", onClick: () => onOpen(g.items[0]) } : {})} className={"stat-card" + (one ? "" : " tag-sum")}>
                <span className="exp-icon" style={{ background: g.cat.soft }} aria-hidden>{g.cat.emoji}</span>
                <span className="row-text">
                  <span className="stat-tag">{t("cat." + g.cat.id)}{!one && <span className="stat-count">{g.items.length}</span>}</span>
                  <span className="stat-name">{names}</span>
                </span>
                <span className="stat-right">
                  <span className="exp-amount">{money(g.total, currency)}</span>
                  <span className="stat-pct" aria-label={t("expenses.pctOfMonth", { pct: pct(g.total) })}>{pct(g.total)}</span>
                </span>
              </Tag>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AverageCompare({ label, total, avg, money }) {
  const { t } = useTranslation();
  const a = avg?.value || 0;
  const top = Math.max(total, a, 1);
  const diff = a ? Math.round(((total - a) / a) * 100) : null;
  const verdict = !avg ? t("expenses.avgNone")
    : a === 0 ? (total > 0 ? t("expenses.avgFromZero", { count: avg.count }) : t("expenses.avgSame", { count: avg.count }))
    : diff > 0 ? t("expenses.avgAbove", { pct: diff, count: avg.count })
    : diff < 0 ? t("expenses.avgBelow", { pct: -diff, count: avg.count })
    : t("expenses.avgSame", { count: avg.count });
  return (
    <section className="avg-card" aria-label={t("expenses.avgTitle")}>
      <h3 className="avg-title">{t("expenses.avgTitle")}</h3>
      <div className="avg-row">
        <span className="avg-label">{label}</span>
        <span className="avg-track"><i className="now" style={{ width: (total / top) * 100 + "%" }} /></span>
        <span className="avg-value">{money(total)}</span>
      </div>
      <div className="avg-row">
        <span className="avg-label">{t("expenses.avgMonthly")}</span>
        <span className="avg-track"><i style={{ width: (a / top) * 100 + "%" }} /></span>
        <span className="avg-value">{avg ? money(a) : "–"}</span>
      </div>
      <p className={"avg-verdict" + (diff > 0 || (a === 0 && total > 0 && avg) ? " up" : diff < 0 ? " down" : "")}>{verdict}</p>
    </section>
  );
}

// ─── detail sheet ────────────────────────────────────────────────────────────
export function ExpenseDetail({ item, onClose, onEdit, onDelete, onMove, scope }) {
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
            {onMove && (
              <button className="btn plain" onClick={() => close(() => onMove(item))}>
                {scope === "my" ? <Icon.People style={{ width: 19, height: 19 }} /> : <Icon.Person style={{ width: 19, height: 19 }} />}
                {scope === "my" ? t("list.moveToFamily") : t("list.copyToMine")}
              </button>
            )}
            <button className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(item.id))}>
              <Icon.Trash style={{ width: 19, height: 19 }} />{t("expenses.delete")}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// ─── delete many: a month or everything, then confirm ───────────────────────
export function BulkDeleteSheet({ items, scope, currency, onClose, onConfirm }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const money = useMoney();
  const [pick, setPick] = useState(null); // { label, ids, total }
  const monthName = (k) => { const s = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric" }).format(new Date(Math.floor(k / 12), k % 12, 1)); return s.charAt(0).toUpperCase() + s.slice(1); };
  const sum = (list) => list.filter((i) => (i.currency || "EUR") === currency).reduce((a, i) => a + (Number(i.amount) || 0), 0);
  const months = useMemo(() => {
    const by = new Map();
    for (const it of items) { const k = monthKey(spentAt(it)); if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
    return [...by.entries()].sort((a, b) => b[0] - a[0]).map(([k, list]) => ({ k, label: monthName(k), ids: list.map((i) => i.id), total: sum(list) }));
  }, [items, lang, currency]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = { label: t("expenses.bulkAll"), ids: items.map((i) => i.id), total: sum(items), all: true };
  return (
    <Sheet onClose={onClose} label={t("expenses.bulkTitle")}>
      {(close) => !pick ? (
        <div className="bulk-sheet">
          <h2 className="import-title">{t("expenses.bulkTitle")}</h2>
          <p className="import-sub">{t("expenses.bulkPick")}</p>
          <div className="group bulk-list">
            {months.map((m) => (
              <button key={m.k} className="cell" onClick={() => setPick(m)}>
                <span className="cell-label">{m.label}</span>
                <span className="cell-value">{t("expenses.count", { count: m.ids.length })}, {money(m.total, currency)}</span>
              </button>
            ))}
          </div>
          <div className="group bulk-list">
            <button className="cell bulk-all" onClick={() => setPick(all)}>
              <Icon.Trash style={{ width: 19, height: 19 }} />
              <span className="cell-label">{all.label}</span>
              <span className="cell-value">{t("expenses.count", { count: all.ids.length })}</span>
            </button>
          </div>
          <div className="sheet-actions"><button className="btn plain" onClick={() => close()}>{t("clear.cancel")}</button></div>
        </div>
      ) : (
        <div className="bulk-sheet confirm">
          <div className="big" aria-hidden>🗑️</div>
          <h2>{pick.all ? t("expenses.bulkConfirmAll", { count: pick.ids.length }) : t("expenses.bulkConfirmMonth", { count: pick.ids.length, month: pick.label })}</h2>
          <p>{t("expenses.bulkTotal", { amount: money(pick.total, currency) })} {t("expenses.bulkNoUndo")}{scope === "family" ? " " + t("expenses.bulkFamily") : ""}</p>
          <div className="sheet-actions">
            <button className="btn danger" onClick={() => close(() => onConfirm(pick.ids))}>{t("expenses.bulkDelete", { count: pick.ids.length })}</button>
            <button className="btn plain" onClick={() => setPick(null)}>{t("expenses.bulkBack")}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

// ─── import from a spreadsheet: reading → (sorting) → preview → add ─────────
// Which column is the name, the amount and the date: shown in the preview, changeable
function ColumnPickers({ state, onColumns }) {
  const { t } = useTranslation();
  if (!state.columns?.length || !onColumns) return null;
  const cols = state.cols || {};
  const pick = (k, v) => onColumns({ name: cols.name ?? null, amount: cols.amount ?? cols.debit ?? null, date: cols.date ?? null, [k]: Number(v) });
  const row = (k, label, value) => (
    <label className="col-pick" key={k}>
      <span>{label}</span>
      <select value={value ?? -1} onChange={(e) => pick(k, e.target.value)} aria-label={label}>
        {k === "date" && <option value={-1}>{t("expenses.importColToday")}</option>}
        {value == null && k !== "date" && <option value={-1}>{t("expenses.importColNone")}</option>}
        {state.columns.map((c) => <option key={c.index} value={c.index}>{c.title}{c.sample ? " (" + c.sample + ")" : ""}</option>)}
      </select>
    </label>
  );
  return (
    <details className="col-picks" open={state.step !== "preview" || undefined}>
      <summary>{t("expenses.importColumns")}</summary>
      {row("name", t("expenses.importColName"), cols.name)}
      {row("amount", t("expenses.importColAmount"), cols.amount ?? cols.debit)}
      {row("date", t("expenses.importColDate"), cols.date)}
    </details>
  );
}

export function ImportSheet({ state, scope, onClose, onConfirm, onPickAgain, onPickSheet, onColumns }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const money = useMoney();
  const short = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" });
  const full = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric" });
  const rows = state.rows || [];
  const totals = rows.reduce((m, r) => { m[r.currency] = (m[r.currency] || 0) + r.amount; return m; }, {});
  const first = rows.length ? new Date(rows[rows.length - 1].spent_at) : null, last = rows.length ? new Date(rows[0].spent_at) : null;
  const sk = state.skipped || {};
  const skippedLines = [
    sk.income > 0 && t("expenses.importSkipIncome", { count: sk.income }),
    sk.duplicates > 0 && t("expenses.importSkipDup", { count: sk.duplicates }),
    sk.unreadable > 0 && t("expenses.importSkipBad", { count: sk.unreadable }),
    sk.overLimit > 0 && t("expenses.importSkipLimit", { count: sk.overLimit }),
  ].filter(Boolean);
  const SHOW = 8;
  return (
    <Sheet onClose={onClose} label={t("expenses.importTitle")}>
      {(close) => (
        <div className="import-sheet" aria-live="polite">
          {(state.step === "reading" || state.step === "sorting" || state.step === "adding") && (
            <div className="import-busy">
              <span className="spinner" aria-hidden />
              <p>{t(state.step === "reading" ? "expenses.importReading" : state.step === "sorting" ? "expenses.importSorting" : "expenses.importAdding")}</p>
              {state.step === "sorting" && state.of > 1 && (
                <div className="import-progress" role="progressbar" aria-valuemin={0} aria-valuemax={state.of} aria-valuenow={state.done}>
                  <i style={{ width: ((state.done + 0.5) / state.of) * 100 + "%" }} />
                </div>
              )}
            </div>
          )}
          {state.step === "pickSheet" && (
            <>
              <h2 className="import-title">{t("expenses.importWhichTab")}</h2>
              <p className="import-sub">{t("expenses.importTabsSub", { count: state.sheets.length })}</p>
              <div className="group import-tabs">
                {state.sheets.map((sh) => (
                  <button key={sh.name} className="cell" onClick={() => onPickSheet(sh)}>
                    <Icon.Table style={{ width: 20, height: 20, color: "var(--accent-text)" }} />
                    <span className="cell-label">{sh.name}</span>
                    <span className="cell-value">{t("expenses.importRows", { count: Math.max(0, sh.rows.length - 1) })}</span>
                  </button>
                ))}
              </div>
              <div className="sheet-actions">
                <button className="btn plain" onClick={() => close()}>{t("clear.cancel")}</button>
              </div>
            </>
          )}
          {state.step === "error" && (
            <div className="import-empty">
              <div className="big" aria-hidden>📄</div>
              <h2>{t("expenses.importCant")}</h2>
              <p>{t("expenses.importErr." + (state.code || "columns"))}</p>
              {state.columns?.length > 0 && state.code !== "format" && state.code !== "size" && (
                <div className="import-fix"><p className="import-hint">{t("expenses.importPickHint")}</p><ColumnPickers state={state} onColumns={onColumns} /></div>
              )}
              <div className="sheet-actions">
                <button className="btn primary" onClick={() => close(onPickAgain)}><Icon.Table style={{ width: 19, height: 19 }} />{t("expenses.importAnother")}</button>
                <button className="btn plain" onClick={() => close()}>{t("clear.cancel")}</button>
              </div>
            </div>
          )}
          {state.step === "preview" && (
            <>
              <h2 className="import-title">{t("expenses.importFound", { count: rows.length })}</h2>
              <p className="import-sub">
                {first && (first.toDateString() === last.toDateString() ? full.format(first) : short.format(first) + " – " + full.format(last))}
                {Object.entries(totals).map(([cur, n]) => <span key={cur}>{t("expenses.importTotal", { amount: money(n, cur) })}</span>)}
              </p>
              {skippedLines.length > 0 && <p className="import-skipped">{skippedLines.join(". ")}.</p>}
              <ColumnPickers state={state} onColumns={onColumns} />
              <div className="import-list">
                {rows.slice(0, SHOW).map((r, i) => {
                  const cat = categoryOf(r.category);
                  return (
                    <div className="import-row" key={i}>
                      <span className="exp-icon" style={{ background: cat.soft }} aria-hidden>{cat.emoji}</span>
                      <span className="row-text"><span className="import-name">{r.name}</span><span className="import-meta">{short.format(new Date(r.spent_at))}, {t("cat." + cat.id)}</span></span>
                      <span className="exp-amount">{money(r.amount, r.currency)}</span>
                    </div>
                  );
                })}
                {rows.length > SHOW && <p className="import-more">{t("expenses.importMore", { count: rows.length - SHOW })}</p>}
              </div>
              <p className="import-where">{scope === "family" ? t("expenses.importToFamily") : t("expenses.importToMine")}</p>
              <div className="sheet-actions">
                <button className="btn primary" onClick={() => close(onConfirm)}>{t("expenses.importAdd", { count: rows.length })}</button>
                <button className="btn plain" onClick={() => close()}>{t("clear.cancel")}</button>
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

// ─── expense form: new, edit, or review what the mic/camera read ────────────
// Required: amount, name, type. Optional: tag (guessed from the name if left
// empty), comment. `draft.source` = { kind: "voice", heard } | { kind: "photo" }.
export function ExpenseEditor({ draft, defaultCurrency, onClose, onSave, onDelete, progress }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(draft.amount != null ? String(draft.amount).replace(".", ",") : "");
  const [name, setName] = useState(draft.name || "");
  const [type, setType] = useState(draft.expense_type || null);
  const [category, setCategory] = useState(draft.id || draft.source ? (draft.category || null) : null);
  const [date, setDate] = useState(localDateInput(draft.spent_at || new Date()));
  const [note, setNote] = useState(draft.note || "");
  const [currency, setCurrency] = useState(draft.currency || defaultCurrency);
  const amountRef = useRef();
  const nameRef = useRef();
  const value = toNumber(amount);
  const missing = [];
  if (!(Number.isFinite(value) && value > 0)) missing.push(t("expenses.amount"));
  if (!name.trim()) missing.push(t("expenses.name"));
  if (!type) missing.push(t("expenses.type"));
  const valid = missing.length === 0;
  const isNew = !draft.id;
  const { i18n } = useTranslation();
  const sym = useMemo(() => {
    try {
      const parts = new Intl.NumberFormat(i18n.language || "en", { style: "currency", currency }).formatToParts(1);
      const ci = parts.findIndex((x) => x.type === "currency"), ii = parts.findIndex((x) => x.type === "integer");
      return { text: parts[ci].value, first: ci < ii };
    } catch { return { text: currency === "USD" ? "$" : "€", first: true }; }
  }, [currency, i18n.language]);

  // focus the first missing field (amount for a fresh form)
  useEffect(() => {
    const target = !draft.amount ? amountRef : !draft.name ? nameRef : null;
    if (target) setTimeout(() => target.current?.focus(), 350);
  }, []);

  function save(close) {
    if (!valid) return;
    close(() => onSave({
      id: draft.id, name: name.trim(), amount: value, currency,
      category: category || guessCategory(name),
      expense_type: type,
      spent_at: draft.id && localDateInput(draft.spent_at) === date ? draft.spent_at : dayToISO(date),
      note: note.trim() || null,
    }));
  }

  const title = draft.id ? t("expenses.editTitle") : draft.source ? t("expenses.reviewTitle") : t("expenses.newExpense");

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
          {draft.source?.kind === "photo" && (
            <div className="heard"><Icon.Camera style={{ width: 16, height: 16 }} />{t("expenses.fromPhoto")}</div>
          )}

          {/* Same presentation as the list total: plain symbol, left-aligned,
              symbol before or after the number as the language writes it */}
          <div className={"amount-field" + (sym.first ? "" : " suffix")}>
            <button type="button" className="cur-toggle" onClick={() => setCurrency((c) => (c === "EUR" ? "USD" : "EUR"))}
              aria-label={t("expenses.currency")} title={t("expenses.currency")}>
              {sym.text}
            </button>
            {/* the hidden mirror gives the input the exact width of its text */}
            <span className="amount-wrap">
              <span className="amount-mirror" aria-hidden="true">{amount || "0,00"}</span>
              <input ref={amountRef} className="amount-input" size={1} inputMode="decimal" placeholder="0,00" value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} aria-label={t("expenses.amount")} aria-required="true" />
            </span>
          </div>

          <label className="f-label"><span className="f-head">{t("expenses.name")} <span className="req">*</span></span>
            <input ref={nameRef} className="f-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("expenses.namePlaceholder")} aria-required="true" />
          </label>

          <div className="f-label"><span className="f-head">{t("expenses.type")} <span className="req">*</span></span></div>
          <div className="type-choice" role="radiogroup" aria-label={t("expenses.type")}>
            {[["online", t("expenses.online"), "🌐"], ["instore", t("expenses.instore"), "🏪"]].map(([v, label, em]) => (
              <button type="button" key={v} role="radio" aria-checked={type === v} className={"type-btn" + (type === v ? " on" : "")} onClick={() => setType(v)}>
                <span aria-hidden>{em}</span>{label}
              </button>
            ))}
          </div>

          <div className="f-label"><span className="f-head">{t("expenses.tag")} <span className="opt">{t("expenses.optional")}</span></span></div>
          <div className="tag-picker" role="radiogroup" aria-label={t("expenses.tag")}>
            {CATEGORIES.map((c) => (
              <button type="button" key={c.id} role="radio" aria-checked={category === c.id}
                className={"tag-chip" + (category === c.id ? " on" : "")}
                style={category === c.id ? { background: c.soft, boxShadow: `inset 0 0 0 1.5px ${c.color}` } : undefined}
                onClick={() => setCategory((cur) => (cur === c.id ? null : c.id))}>
                <span aria-hidden>{c.emoji}</span>{t("cat." + c.id)}
              </button>
            ))}
          </div>

          <label className="f-label"><span className="f-head">{t("expenses.comment")} <span className="opt">{t("expenses.optional")}</span></span>
            <input className="f-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("expenses.commentPlaceholder")} />
          </label>
          <label className="f-label"><span className="f-head">{t("expenses.date")}</span>
            <input className="f-input" type="date" value={date} max={localDateInput(new Date())} onChange={(e) => setDate(e.target.value)} />
          </label>

          {!valid && <div className="form-hint">{t("expenses.required", { fields: missing.join(", ") })}</div>}
          <div className="sheet-actions" style={{ marginTop: 6 }}>
            <button type="submit" className="btn primary" disabled={!valid}>{isNew ? t("expenses.add") : t("expenses.save")}</button>
            {isNew
              ? <button type="button" className="btn plain" onClick={() => close()}>{draft.source ? t("expenses.discard") : t("settings.cancel")}</button>
              : <button type="button" className="btn plain" style={{ color: "var(--danger)" }} onClick={() => close(() => onDelete(draft.id))}><Icon.Trash style={{ width: 19, height: 19 }} />{t("expenses.delete")}</button>}
          </div>
        </form>
      )}
    </Sheet>
  );
}
