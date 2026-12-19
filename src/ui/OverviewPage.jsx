import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { PageHeader, NetStatus, FamilyToggle } from "./ListPage";
import { KIND_ICON, kindInfo, useHolidayCache } from "./HomePage";
import { KINDS } from "../kinds";
import { monthKey, monthTotals, averageBefore, fmtMoney } from "../expenses";
import { useRates } from "../rates";
import { sortUpcoming } from "../birthdays";
import { daysFrom } from "../holidays";
import { intlLocale } from "../langs";

const DAY = 86400000;
const AHEAD = 14; // "Coming up" looks two weeks ahead
const SHOW = 5;
export const LAST_LIST_KEY = "lastList";

const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Birthdays, holidays and note reminders in the next two weeks, soonest first
function comingUp(summary, hdays, now = new Date()) {
  const out = [];
  for (const e of sortUpcoming(summary.birthdays?.rows || [], now)) {
    if (e.days > AHEAD) break;
    out.push({ kind: "birthdays", id: "b" + e.item.id, title: e.item.name, date: e.date, days: e.days, age: e.age });
  }
  for (const h of hdays) {
    const days = daysFrom(h.date, now);
    if (days > AHEAD) break;
    out.push({ kind: "holidays", id: "h" + h.name + days, title: h.name, date: h.date, days, label: h.dayOff === false ? "celebration" : null });
  }
  const end = sod(now).getTime() + (AHEAD + 1) * DAY;
  for (const n of summary.notes?.rows || []) {
    if (n.done || !n.remind_at) continue;
    const at = new Date(n.remind_at);
    if (at < now || at.getTime() >= end) continue;
    out.push({ kind: "notes", id: "n" + n.id, title: String(n.name || "").split("\n")[0], date: at, days: daysFrom(at, now), time: at });
  }
  return out.sort((a, b) => a.date - b.date);
}

export function OverviewPage({ scope, onToggleScope, summary, onOpen, onLists, onStats, currency = "EUR" }) {
  const ratesDate = useRates(currency); // other currencies are converted once the rates arrive
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const hdays = useHolidayCache();
  const now = new Date();

  const upcoming = useMemo(() => comingUp(summary, hdays), [summary, hdays]);

  // Lists with something left to do
  const todo = [
    { kind: "shopping", count: summary.shopping?.open || 0 },
    { kind: "travel", count: summary.travel?.open || 0 },
    { kind: "notes", count: summary.notes?.open || 0 },
    { kind: "ideas", count: (summary.ideas?.rows || []).filter((r) => !r.done && r.stage === "doing").length, label: "overview.ideasDoing" },
  ].filter((x) => x.count > 0);

  // Money: this month, the average before it, the last six months
  const money = useMemo(() => {
    const totals = monthTotals(summary.expenses?.rows || [], currency);
    const key = monthKey(now);
    const total = totals.get(key) || 0;
    const avg = averageBefore(totals, key);
    const months = Array.from({ length: 6 }, (_, i) => ({ k: key - 5 + i, total: totals.get(key - 5 + i) || 0 }));
    return { total, avg, months, max: Math.max(1, ...months.map((m) => m.total)) };
  }, [summary, currency, ratesDate]); // eslint-disable-line react-hooks/exhaustive-deps

  let last = null;
  try { last = JSON.parse(localStorage.getItem(LAST_LIST_KEY)); } catch { /* none yet */ }
  if (!KINDS[last]) last = null;
  const lastInfo = last ? kindInfo(last, summary[last], { t, lang, currency, hdays }) : null;

  const dateLine = cap(new Intl.DateTimeFormat(intlLocale(lang), { weekday: "long", day: "numeric", month: "long" }).format(now));
  const when = (e) => {
    const day = e.days === 0 ? t("overview.today") : e.days === 1 ? t("overview.tomorrow") : t("overview.inDays", { count: e.days });
    return e.time ? day + ", " + new Intl.DateTimeFormat(intlLocale(lang), { hour: "numeric", minute: "2-digit" }).format(e.time) : day;
  };
  const shortMonth = new Intl.DateTimeFormat(intlLocale(lang), { month: "short" });
  const fmt = (n) => fmtMoney(n, currency, lang);

  const diff = money.avg?.value ? Math.round(((money.total - money.avg.value) / money.avg.value) * 100) : null;
  const avgLine = !money.avg ? t("overview.noAverage")
    : diff == null ? t("overview.avgIs", { amount: fmt(0) })
    : diff > 0 ? t("overview.aboveAvg", { pct: diff }) : diff < 0 ? t("overview.belowAvg", { pct: -diff }) : t("overview.onAvg");

  return (
    <div className="page overview">
      <PageHeader
        title={t("overview.title")}
        actions={<>
          <FamilyToggle scope={scope} onToggle={onToggleScope} />
          <button className="nav-btn round" onClick={onLists} aria-label={t("overview.lists")}><Icon.Cards /></button>
        </>}
      />
      <p className="ov-date">{dateLine}</p>
      <NetStatus scope={scope} />

      {lastInfo && (
        <section className="ov-section">
          <h2 className="ov-head">{t("overview.continue")}</h2>
          <button className="kind-card ov-continue" style={{ "--k": KINDS[last].color, "--k-soft": KINDS[last].soft }} onClick={() => onOpen(last)}>
            <span className="kind-tile" aria-hidden>{(() => { const G = KIND_ICON[last]; return <G />; })()}</span>
            <span className="kind-body">
              <span className="kind-top">
                <span className="kind-name">{t(`kinds.${last}.name`)}</span>
                {lastInfo.countText && <span className="kind-count">{lastInfo.countText}</span>}
              </span>
              <span className={"kind-preview" + (lastInfo.preview ? "" : " muted")}>{lastInfo.preview || t(`kinds.${last}.homeEmpty`)}</span>
            </span>
            <Icon.Next className="kind-chevron" />
          </button>
        </section>
      )}

      <section className="ov-section">
        <h2 className="ov-head">{t("overview.comingUp")}</h2>
        {upcoming.length === 0 ? (
          <p className="ov-empty">{t("overview.nothingSoon")}</p>
        ) : (
          <div className="ov-card ov-events">
            {upcoming.slice(0, SHOW).map((e) => {
              const k = KINDS[e.kind];
              return (
                <button key={e.id} className="ov-event" onClick={() => onOpen(e.kind)} style={{ "--k": k.color, "--k-soft": k.soft }}>
                  <span className="ov-day" aria-hidden>
                    <b>{e.date.getDate()}</b>
                    <small>{shortMonth.format(e.date).replace(".", "")}</small>
                  </span>
                  <span className="ov-event-text">
                    <span className="ov-event-title">{e.title}</span>
                    <span className="ov-event-sub">
                      {[t(`overview.kind.${e.label || e.kind}`), e.age != null && t("overview.turns", { count: e.age }), (e.days !== 0 || e.time) && when(e)].filter(Boolean).join(", ")}
                    </span>
                  </span>
                  {e.days === 0 && <span className="ov-today">{t("overview.today")}</span>}
                </button>
              );
            })}
            {upcoming.length > SHOW && <p className="ov-more">{t("overview.more", { count: upcoming.length - SHOW })}</p>}
          </div>
        )}
      </section>

      <section className="ov-section">
        <h2 className="ov-head">{t("overview.toDo")}</h2>
        {todo.length === 0 ? (
          <p className="ov-empty">{t("overview.allDone")}</p>
        ) : (
          <div className="ov-todo">
            {todo.map(({ kind, count, label }) => {
              const G = KIND_ICON[kind];
              return (
                <button key={kind} className="ov-todo-tile" onClick={() => onOpen(kind)} style={{ "--k": KINDS[kind].color, "--k-soft": KINDS[kind].soft }}>
                  <span className="ov-todo-icon" aria-hidden><G /></span>
                  <span className="ov-todo-count">{count}</span>
                  <span className="ov-todo-label">{label ? t(label, { count }) : t(`kinds.${kind}.homeCount`, { count }).replace(/^\d+\s*/, "")}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="ov-section">
        <h2 className="ov-head">{t("overview.money")}</h2>
        <button className="ov-card ov-money" onClick={onStats} style={{ "--k": KINDS.expenses.color, "--k-soft": KINDS.expenses.soft }}>
          <span className="ov-money-text">
            <span className="ov-money-label">{t("expenses.spentThisMonth")}</span>
            <span className="ov-money-total">{fmt(money.total)}</span>
            <span className={"ov-money-avg" + (diff > 0 ? " up" : diff < 0 ? " down" : "")}>{avgLine}</span>
          </span>
          <span className="ov-spark" aria-hidden>
            {money.months.map((m, i) => (
              <span key={m.k} className={"ov-spark-col" + (i === 5 ? " now" : "")}>
                <i style={{ height: m.total ? Math.max(6, (m.total / money.max) * 100) + "%" : 0 }} />
                <small>{shortMonth.format(new Date(Math.floor(m.k / 12), m.k % 12, 1)).replace(".", "").slice(0, 1).toUpperCase()}</small>
              </span>
            ))}
          </span>
        </button>
      </section>
    </div>
  );
}
