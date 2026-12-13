import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";
import { TopBar, FamilyToggle, MoreButton, SkeletonRows, NetStatus } from "./ListPage";
import { scaleLine, cleanNutrition } from "../recipeParse";
import { recipeOf, minutesLabel, kcalLabel, isQuick, searchRecipes, RECIPE_EMOJI } from "../recipes";

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// A recipe photo; if it doesn't load, a calm tile with the pan emoji
function Photo({ src, className = "" }) {
  const [bad, setBad] = useState(!src);
  useEffect(() => setBad(!src), [src]);
  return bad
    ? <div className={"recipe-ph " + className} aria-hidden><span>{RECIPE_EMOJI}</span></div>
    : <img className={"recipe-img " + className} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />;
}

// ─── the list: a grid of photo cards, search and filter chips ────────────────
export function RecipesPage({ activeList, onToggleScope, items, booting, onBack, onMore, onOpen, onFind, newItemId }) {
  const { t } = useTranslation();
  const family = activeList === "family";
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState(null);
  const recipes = useMemo(() => items.map((it) => ({ it, r: recipeOf(it) })), [items]);
  const tags = useMemo(() => {
    const n = new Map();
    recipes.forEach(({ r }) => r.tags.forEach((x) => n.set(x, (n.get(x) || 0) + 1)));
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([x]) => x);
  }, [recipes]);
  const hasQuick = recipes.some(({ r }) => isQuick(r));
  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = recipes
    .filter(({ r }) => (tag === "quick" ? isQuick(r) : !tag || r.tags.includes(tag)))
    .filter(({ r }) => !words.length || words.every((w) => fold([r.title, r.tags.join(" "), r.ingredients.join(" "), r.source?.site].join(" ")).includes(w)))
    .sort((a, b) => new Date(b.it.created_at) - new Date(a.it.created_at));

  return (
    <div className="page">
      <TopBar title={t("kinds.recipes.name")} onBack={onBack}
        actions={<><FamilyToggle scope={activeList} onToggle={onToggleScope} /><MoreButton onClick={onMore} /></>} />
      <NetStatus scope={activeList} />
      {booting ? <SkeletonRows /> : items.length === 0 ? (
        <div className="empty recipes-empty">
          <div className="big">{RECIPE_EMOJI}</div>
          <h2>{t("kinds.recipes.emptyTitle")}</h2>
          <p>{family ? t("kinds.recipes.emptyFamilySub") : t("kinds.recipes.emptyMySub")}</p>
          <button className="btn primary recipes-find" onClick={() => onFind("")}><Icon.Search />{t("recipes.findOnWeb")}</button>
        </div>
      ) : (
        <>
          <div className="exp-filter">
            <label className="exp-search">
              <Icon.Search aria-hidden />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("recipes.searchMine")} aria-label={t("recipes.searchMine")} />
              {query && <button type="button" className="exp-search-x" onClick={() => setQuery("")} aria-label={t("expenses.clearSearch")}><Icon.X /></button>}
            </label>
            {(hasQuick || tags.length > 0) && (
              <div className="filter-chips" role="group" aria-label={t("recipes.filter")}>
                {hasQuick && <button type="button" className={"filter-chip" + (tag === "quick" ? " on" : "")} aria-pressed={tag === "quick"} onClick={() => setTag(tag === "quick" ? null : "quick")}>⏱ {t("recipes.quick")}</button>}
                {tags.filter((x) => x !== "quick").map((x) => (
                  <button key={x} type="button" className={"filter-chip" + (tag === x ? " on" : "")} aria-pressed={tag === x} onClick={() => setTag(tag === x ? null : x)}>{x}</button>
                ))}
              </div>
            )}
          </div>
          {shown.length === 0 && (
            <div className="month-empty">
              {t("recipes.noneMine")}
              {query && <button className="month-today" onClick={() => onFind(query)}>{t("recipes.searchWebFor", { q: query })}</button>}
            </div>
          )}
          <div className="recipe-grid">
            {shown.map(({ it, r }) => (
              <button key={it.id} className={"recipe-card" + (it.id === newItemId ? " is-new" : "")} onClick={() => onOpen(it)}>
                <Photo src={r.image} />
                <span className="recipe-card-text">
                  <span className="recipe-card-title">{r.title}</span>
                  <span className="recipe-card-meta">{[minutesLabel(r.totalMin), kcalLabel(r), r.source?.site].filter(Boolean).slice(0, 2).join(" · ")}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── searching the web, inside the app ───────────────────────────────────────
export function RecipeSearch({ initial, lang, onClose, onPick, onWriteOwn, onImportUrl }) {
  const { t } = useTranslation();
  const [q, setQ] = useState(initial || "");
  const [state, setState] = useState(initial ? "loading" : "idle"); // idle | loading | done | error
  const [results, setResults] = useState([]);
  const [err, setErr] = useState(null);
  const inputRef = useRef();
  const seq = useRef(0);

  async function run(query) {
    const text = query.trim();
    if (text.length < 2) return;
    if (/^https?:\/\//i.test(text)) { onImportUrl(text); return; }
    const n = ++seq.current;
    setState("loading"); setErr(null);
    try {
      const r = await searchRecipes(text, lang);
      if (n !== seq.current) return;
      setResults(r); setState("done");
    } catch (e) {
      if (n !== seq.current) return;
      setErr(e.code || "server"); setState("error");
    }
  }
  useEffect(() => { if (initial) run(initial); else setTimeout(() => inputRef.current?.focus(), 250); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);

  return (
    <div className="recipe-layer" role="dialog" aria-label={t("recipes.findOnWeb")} data-testid="recipe-search">
      <div className="recipe-layer-bar">
        <button className="nav-btn" onClick={onClose} aria-label={t("recipes.close")}><Icon.X /></button>
        <form className="exp-search recipe-search-field" onSubmit={(e) => { e.preventDefault(); run(q); }}>
          <Icon.Search aria-hidden />
          <input ref={inputRef} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t("recipes.searchWebPh")} aria-label={t("recipes.searchWebPh")} />
        </form>
      </div>
      <div className="recipe-layer-body">
        {state === "idle" && <p className="recipe-hint">{t("recipes.searchHint")}</p>}
        {state === "loading" && (
          <>
            <p className="recipe-hint" role="status"><span className="spinner" aria-hidden />{t("recipes.searching")}</p>
            {[0, 1, 2, 3].map((i) => <div key={i} className="recipe-result skeleton" aria-hidden><div className="recipe-ph" /><span /></div>)}
          </>
        )}
        {state === "error" && <p className="recipe-hint" role="alert">{t("recipes.err." + (["quota", "offline"].includes(err) ? err : "search"))}</p>}
        {state === "done" && results.length === 0 && <p className="recipe-hint">{t("recipes.noResults")}</p>}
        {state === "done" && results.map((r) => (
          <button key={r.url} className="recipe-result" onClick={() => onPick(r)}>
            <Photo src={r.image} />
            <span className="recipe-result-text">
              <span className="recipe-card-title">{r.title}</span>
              <span className="recipe-card-meta">{[r.site, minutesLabel(r.minutes), r.recipe && kcalLabel(r.recipe)].filter(Boolean).join(" · ")}</span>
              {r.recipe && <span className="recipe-ready">{t("recipes.ready", { count: r.recipe.ingredients.length })}</span>}
            </span>
          </button>
        ))}
        <button className="btn plain recipe-own" onClick={() => onWriteOwn(q)}><Icon.Pencil />{t("recipes.writeOwn")}</button>
      </div>
    </div>
  );
}

// ─── one recipe: a preview from the web, or a saved one ──────────────────────
// Calories and the three macros, per serving. Four numbers, nothing more.
const MACROS = [["kcal", ""], ["protein", " g"], ["carbs", " g"], ["fat", " g"]];
function Nutrition({ n, estimating, onEstimate }) {
  const { t } = useTranslation();
  if (!n && !estimating && !onEstimate) return null;
  return (
    <section className="recipe-nutri" aria-label={t("recipes.nutrition")} data-testid="recipe-nutrition">
      {n || estimating ? (
        <>
          <dl className={"recipe-nutri-grid" + (estimating ? " is-busy" : "")} aria-busy={estimating || undefined}>
            {MACROS.map(([k, unit]) => (
              <div key={k} className={"recipe-nutri-cell " + k}>
                <dt>{t("recipes.macro." + k)}</dt>
                <dd>{estimating ? <span className="recipe-nutri-skel" aria-hidden /> : n[k] != null ? n[k] + unit : "–"}</dd>
              </div>
            ))}
          </dl>
          <p className="recipe-nutri-note">
            {estimating ? t("recipes.estimating") : t("recipes.perServing") + (n.estimated ? " · " + t("recipes.estimated") : "")}
          </p>
        </>
      ) : (
        <button className="recipe-nutri-ask" onClick={onEstimate}>{t("recipes.estimate")}</button>
      )}
    </section>
  );
}

export function RecipeView({ recipe, saved, busy, estimating, scope, onClose, onSave, onEdit, onDelete, onShopping, onEstimate, onMove }) {
  const { t } = useTranslation();
  const r = recipe;
  const base = r.servings || null;
  const [servings, setServings] = useState(base || 0);
  const factor = base && servings ? servings / base : 1;
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  let n = 0;
  return (
    <div className="recipe-layer recipe-view" role="dialog" aria-label={r.title} data-testid="recipe-view">
      <div className="recipe-hero">
        <Photo src={r.image} className="hero" />
        <button className="nav-btn recipe-close" onClick={onClose} aria-label={t("recipes.close")}><Icon.X /></button>
        {saved && (
          <div className="recipe-hero-actions">
            <button className="nav-btn" onClick={onEdit} aria-label={t("recipes.edit")}><Icon.Pencil /></button>
            <button className="nav-btn" onClick={onDelete} aria-label={t("recipes.delete")}><Icon.Trash /></button>
          </div>
        )}
      </div>
      <div className="recipe-layer-body recipe-body">
        <h1 className="recipe-title">{r.title}</h1>
        {r.description && <p className="recipe-desc">{r.description}</p>}
        <div className="recipe-facts">
          {r.totalMin && <span className="recipe-fact"><Icon.Clock />{minutesLabel(r.totalMin)}</span>}
          {base ? (
            <span className="recipe-fact servings">
              <button onClick={() => setServings((s) => Math.max(1, s - 1))} aria-label={t("recipes.fewer")} disabled={servings <= 1}>−</button>
              <span aria-live="polite">{t("recipes.servings", { count: servings })}</span>
              <button onClick={() => setServings((s) => Math.min(40, s + 1))} aria-label={t("recipes.more")}>+</button>
            </span>
          ) : r.yieldText ? <span className="recipe-fact">{r.yieldText}</span> : null}
        </div>
        <div className="recipe-cta">
          {saved
            ? <button className="btn primary" onClick={() => onShopping(r, factor)} disabled={busy}><Icon.Cart />{t("recipes.toShopping")}</button>
            : <button className="btn primary" onClick={() => onSave(r)} disabled={busy} data-testid="recipe-save"><Icon.Check />{t("recipes.save")}</button>}
        </div>
        <Nutrition n={r.nutrition} estimating={estimating} onEstimate={saved && r.ingredients.length ? onEstimate : null} />

        {r.ingredients.length > 0 && (
          <section>
            <h2 className="recipe-h2">{t("recipes.ingredients")}</h2>
            <ul className="recipe-ings">
              {r.ingredients.map((line, i) => line.startsWith("§ ")
                ? <li key={i} className="recipe-sub">{line.slice(2)}</li>
                : <li key={i}>{scaleLine(line, factor)}</li>)}
            </ul>
          </section>
        )}
        {r.steps.length > 0 && (
          <section>
            <h2 className="recipe-h2">{t("recipes.steps")}</h2>
            <ol className="recipe-steps">
              {r.steps.map((s, i) => s.startsWith("§ ")
                ? <li key={i} className="recipe-sub">{s.slice(2)}</li>
                : <li key={i}><span className="recipe-step-n" aria-hidden>{++n}</span><span>{s}</span></li>)}
            </ol>
          </section>
        )}
        {r.source?.url && (
          <a className="recipe-source" href={r.source.url} target="_blank" rel="noopener noreferrer">
            {t("recipes.original", { site: r.source.site || r.source.url })}{r.source.author ? ` · ${r.source.author}` : ""}
          </a>
        )}
        {saved && onMove && (
          <button className="btn plain recipe-move" onClick={onMove}>
            {scope === "my" ? <Icon.People /> : <Icon.Person />}
            {scope === "my" ? t("list.moveToFamily") : t("list.copyToMine")}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── write or edit a recipe ──────────────────────────────────────────────────
export function RecipeEditor({ draft, onClose, onSave }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(draft.title || "");
  const [servings, setServings] = useState(draft.servings || "");
  const [minutes, setMinutes] = useState(draft.totalMin || "");
  const [ings, setIngs] = useState((draft.ingredients || []).join("\n"));
  const [steps, setSteps] = useState((draft.steps || []).join("\n"));
  const n0 = draft.nutrition || {};
  const [nutri, setNutri] = useState({ kcal: n0.kcal ?? "", protein: n0.protein ?? "", carbs: n0.carbs ?? "", fat: n0.fat ?? "" });
  const [nutriTouched, setNutriTouched] = useState(false);
  const valid = title.trim() && (ings.trim() || steps.trim());
  const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  return (
    <Sheet onClose={onClose} label={draft.id ? t("recipes.edit") : t("recipes.new")}>
      {(close) => (
        <form className="exp-form" onSubmit={(e) => { e.preventDefault(); if (!valid) return;
          close(() => onSave({ ...draft, title: title.trim().slice(0, 140), servings: parseInt(servings, 10) || null, totalMin: parseInt(minutes, 10) || null,
            ingredients: lines(ings).slice(0, 80), steps: lines(steps).slice(0, 60),
            // numbers typed here are the family's own; untouched ones keep where they came from
            nutrition: nutriTouched ? cleanNutrition({ ...nutri, estimated: false }) : draft.nutrition || null })); }}>
          <div className="form-head"><h3>{draft.id ? t("recipes.edit") : t("recipes.new")}</h3></div>
          {draft.from && <div className="form-hint">{t("recipes.checkLola")}</div>}
          <label className="f-label"><span className="f-head">{t("recipes.title")} <span className="req">*</span></span>
            <input className="f-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("recipes.titlePh")} autoFocus={!draft.title} />
          </label>
          <div className="trip-dates">
            <label className="f-label"><span className="f-head">{t("recipes.servingsLabel")}</span>
              <input className="f-input" type="number" inputMode="numeric" min="1" max="40" value={servings} onChange={(e) => setServings(e.target.value)} />
            </label>
            <label className="f-label"><span className="f-head">{t("recipes.minutesLabel")}</span>
              <input className="f-input" type="number" inputMode="numeric" min="1" max="2000" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
          </div>
          <label className="f-label"><span className="f-head">{t("recipes.ingredients")}</span>
            <textarea className="f-input f-area recipe-area" rows={6} value={ings} onChange={(e) => setIngs(e.target.value)} placeholder={t("recipes.ingredientsPh")} />
          </label>
          <label className="f-label"><span className="f-head">{t("recipes.steps")}</span>
            <textarea className="f-input f-area recipe-area" rows={6} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={t("recipes.stepsPh")} />
          </label>
          <fieldset className="recipe-nutri-edit">
            <legend className="f-head">{t("recipes.nutritionPer")}{!nutriTouched && n0.estimated && <span className="f-opt">{t("recipes.estimated")}</span>}</legend>
            <div className="recipe-nutri-inputs">
              {MACROS.map(([k, unit]) => (
                <label key={k} className="f-label">
                  <span className="f-sub">{t("recipes.macro." + k)}{unit && <span aria-hidden> (g)</span>}</span>
                  <input className="f-input" type="number" inputMode="numeric" min="0" max={k === "kcal" ? 5000 : 1000} value={nutri[k]}
                    placeholder="–" aria-label={t("recipes.macro." + k)} data-testid={"nutri-" + k}
                    onChange={(e) => { setNutri((x) => ({ ...x, [k]: e.target.value })); setNutriTouched(true); }} />
                </label>
              ))}
            </div>
            <p className="recipe-nutri-help">{t("recipes.nutritionHelp")}</p>
          </fieldset>
          <div className="sheet-actions">
            <button type="submit" className="btn primary" disabled={!valid}>{t("expenses.save")}</button>
            <button type="button" className="btn plain" onClick={() => close()}>{t("settings.cancel")}</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
