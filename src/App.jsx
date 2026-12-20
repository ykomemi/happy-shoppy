import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useShoppingList, useListSummaries, OfflineError, looksLikePile } from './useShoppingList';
import { isOffline } from "./offline";
import { THEMES, applyTheme } from "./theme";
import { getEmojiFor } from "./emoji";
import { KINDS, myItemsKey, voicePrompt, photoPrompt, noteVoicePrompt, notePhotoPrompt, parseNote, localNote, KIND_ORDER } from "./kinds";
import { Icon, LogoMark } from "./ui/icons";
import { ListPage, Composer, TemplateChips } from "./ui/ListPage";
import { HomePage, KIND_ICON } from "./ui/HomePage"; // KIND_ICON: one icon per list, shared with Home and Today
import { canRecord, startRecorder, blobToBase64, transcribePrompt } from "./voice";
import { OverviewPage, LAST_LIST_KEY } from "./ui/OverviewPage";
import { NotesPage, NoteEditor, NotesHistory, splitNote, loadNotesView, saveNotesView } from "./ui/NotesPage";
import { ExpensesPage, ExpenseDetail, ExpenseEditor, ExpenseStats, ImportSheet, BulkDeleteSheet } from "./ui/ExpensesPage";
import { readSheets, toExpenses, categoryPrompt, parseCategoryReply, alreadyAdded, SORT_BATCH, SORT_MAX } from "./importExpenses";
import {
  guessCategory, guessType, categoryOf, parseTypedExpense, toNumber, fmtMoney, spentAt, monthKey,
  expenseVoicePrompt, receiptPrompt, CATEGORY_BY_ID, EXPENSE_TYPES,
} from "./expenses";
import { BirthdaysPage, BirthdayDetail, BirthdayEditor } from "./ui/BirthdaysPage";
import { birthdayVoicePrompt, parseSpokenBirthday, sortUpcoming, addToCalendar } from "./birthdays";
import { HolidaysPage, HolidayDetail, DayEditor, PlacesSheet } from "./ui/HolidaysPage";
import { loadPlaces, savePlaces, loadHolidayOptions, useHolidayEntries, holidayICS, saveICS } from "./holidays";
import { scheduleSync, NOTIFY_KINDS } from "./notify";
import { useFamily, getFamilyId, captureInvite, pendingInvite, dropInvite } from "./family";
import { FamilySetup, JoinPrompt } from "./ui/FamilyPages";
import { AuthScreen, NewPasswordScreen } from "./ui/AuthScreen";
import { supabase, openedFromRecovery } from "./supabase";
import { IdeasPage, IdeasHistory, IdeaDetail, IdeaEditor, PlanSheet } from "./ui/IdeasPage";
import { ideaVoicePrompt, ideaPhotoPrompt, planPrompt, parseIdea, localIdea, addToList, useIdeaVotes, tagOf } from "./ideas";
import { listMembers } from "./family";
import { HistoryPage } from "./ui/HistoryPage";
import { TripCard, TripSheet, TripPlanSheet } from "./ui/Trips";
import { useTrips, NO_TRIP, loadCurrentTrip, saveCurrentTrip, tripPrompt, parseTripReply, TripOfflineError, copyTrips, clearMyTrips, essentialsFor, tripWhen, tripDates, flagOf } from "./trips";
import { tripWeather } from "./weather";
import { sumIn } from "./rates";
import { LolaButton, LolaPanel, assistantName } from "./ui/Lola";
import { setAssistantName } from "./i18n";
import { startLola, canTalk, unlockSpeaker } from "./lola/voice";
import { makeActions, readList } from "./lola/actions";
import { pickLang, speechLocale, intlLocale } from "./langs";
import { RecipesPage, RecipeSearch, RecipeView, RecipeEditor } from "./ui/RecipesPage";
import { findUrl, importRecipe, recipeOf, dataOf, missingForShopping, recipePhotoPrompt, recipeVoicePrompt, parseRecipeReply, RECIPE_EMOJI, estimateNutrition, nutritionStale } from "./recipes";
import { SettingsPage } from "./ui/SettingsPage";
import { Sheet, ConfirmSheet } from "./ui/Sheet";
import "./styles.css";
import { ensureThumbs } from "./thumbs";

function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.onerror = () => rej(new Error("Read failed"));
    r.readAsDataURL(file);
  });
}

function load(key, def) {
  try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
}
function persist(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// Voice and photo reading goes through our server (/api/ai), which holds the
// OpenAI key and limits how much each person can use.
// effort: "low" for quick spoken lists, "medium" for notes, receipts and photos
// Recorded voice → text, on the server (see api/transcribe.js)
async function transcribeAudio(blob, mime, prompt) {
  const { data: { session } } = await supabase.auth.getSession();
  const audio = await blobToBase64(blob);
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session?.access_token || "") },
    body: JSON.stringify({ audio, mime, prompt }),
  });
  if (response.status === 429) {
    window.dispatchEvent(new Event("ai-quota"));
    const e = new Error("quota"); e.code = "quota"; throw e;
  }
  if (!response.ok) throw new Error("transcribe " + response.status);
  return ((await response.json()).text || "").trim();
}

async function askOpenAI(content, maxTokens, effort = "medium") {
  const { data: { session } } = await supabase.auth.getSession();
  const response = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session?.access_token || "") },
    body: JSON.stringify({ content, maxTokens, effort }),
  });
  if (response.status === 429) {
    window.dispatchEvent(new Event("ai-quota"));
    const e = new Error("quota"); e.code = "quota"; throw e;
  }
  if (!response.ok) throw new Error("ai " + response.status);
  const data = await response.json();
  return data.text || "";
}

// Photos are shrunk on the phone first: faster to send, and well under the server's size limit
async function imageToDataUrl(file, maxSide = 1600) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return "data:" + (file.type || "image/jpeg") + ";base64," + (await fileToBase64(file));
  }
}

function parseItems(text) {
  try {
    const clean = (text || "[]").replace(/```json|```/g, "").trim();
    const match = clean.match(/\[.*\]/s);
    const parsed = JSON.parse(match ? match[0] : clean);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    console.error("Parse error:", text);
    return [];
  }
}

// First launch only: the phone's language if the app has it, otherwise English
function deviceLanguage() {
  return pickLang((navigator.languages && navigator.languages[0]) || navigator.language || "en");
}

const cleanNote = (text) => (text || "").replace(/```[a-z]*|```/g, "").trim().replace(/^"(.*)"$/s, "$1").trim();

const LOGIN_PRODUCE = [
  { e: "🍅", top: "9%", left: "8%", d: 0.05, r: -12 },
  { e: "✈️", top: "6%", left: "58%", d: 0.15, r: 18 },
  { e: "📝", top: "20%", left: "34%", d: 0.25, r: -6 },
  { e: "🥑", top: "24%", left: "76%", d: 0.35, r: 10 },
  { e: "🧳", top: "34%", left: "12%", d: 0.45, r: 8 },
  { e: "🥖", top: "38%", left: "54%", d: 0.55, r: -14 },
];


// ─── APP ─────────────────────────────────────────────────────────────────────
export default function App() {
  const { t, i18n } = useTranslation();
  // Start page (Settings → Start with): Today overview, all lists, or the last list used
  const [start] = useState(() => {
    const pref = load("shopSettings", {}).startPage || "overview";
    let last = null;
    try { last = JSON.parse(localStorage.getItem(LAST_LIST_KEY)); } catch { /* none yet */ }
    return { root: pref === "overview" ? "overview" : "list", last: pref === "last" && KINDS[last] ? last : null };
  });
  const [kind, setKind] = useState(start.last); // null = a home screen (overview or all lists)
  const [page, setPage] = useState(start.last ? "list" : start.root);
  const [activeList, setActiveList] = useState(() => load("activeList", "family"));
  const [settings, setSettings] = useState(() => load("shopSettings", { theme: "default", historyLimit: 3, language: deviceLanguage() }));
  // Photo thumbnails on the Home cards: the stored photos load straight away; if one is missing,
  // the server makes it (once, for everyone) and the cards try again.
  const photos = settings.cardThumbs === "photos";
  const [thumbsState, setThumbsState] = useState(null); // null | making | ready | setup | offline | error
  const [photosVer, setPhotosVer] = useState(0);
  const thumbsAsked = useRef(false);
  const fillThumbs = useCallback(async () => {
    if (thumbsAsked.current) return;
    thumbsAsked.current = true;
    setThumbsState("making");
    const state = await ensureThumbs(KIND_ORDER);
    setThumbsState(state);
    if (state === "ready") setPhotosVer(Date.now());
    else thumbsAsked.current = false; // try again next time a photo is missing
  }, []);
  // switched on just now (not on every start: then a missing photo is noticed by the card itself)
  const photosWas = useRef(photos);
  useEffect(() => { if (photos && !photosWas.current) fillThumbs(); photosWas.current = photos; }, [photos, fillThumbs]);
  const [memories, setMemories] = useState(() => ({
    shopping: load(KINDS.shopping.memoryKey, []),
    travel: load(KINDS.travel.memoryKey, []),
    expenses: load(KINDS.expenses.memoryKey, []),
  }));
  const [input, setInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [familyId, setFamilyId] = useState(getFamilyId);
  const stampRef = useRef({}); // travel: new items go into the open trip
  const [recovering, setRecovering] = useState(openedFromRecovery);
  useEffect(() => {
    const onQuota = () => showToast(t('list.aiLimit'));
    window.addEventListener("ai-quota", onQuota);
    return () => window.removeEventListener("ai-quota", onQuota);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (openedFromRecovery && window.location.search.includes("reset")) window.history.replaceState(window.history.state, "", "/");
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setRecovering(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  const [invite, setInvite] = useState(() => captureInvite());   // from a /?join=CODE link
  const {
    user, authReady, loading, items, history, freshFor,
    addItem: dbAddItem, updateItem, toggleItem, deleteItem: dbDeleteItem, addMany,
    clearItems, clearAllHistory, restoreHistory, addItemToFamily, addManyToFamily, deleteMany, login, logout
  } = useShoppingList(kind && KINDS[kind].privateOnly ? "my" : activeList, kind, familyId, stampRef);
  const summary = useListSummaries(user, activeList, kind === null, familyId);
  const fam = useFamily(user);
  useEffect(() => { setFamilyId(fam.family?.id || null); }, [fam.family?.id]);

  // ── trips: the travel list is one list per trip, swiped like the expense months ──
  const isTravel = kind === "travel";
  const { trips, createTrip, updateTrip, deleteTrip } = useTrips(user, activeList, familyId, isTravel);
  const [tripSel, setTripSel] = useState(() => loadCurrentTrip(activeList));
  useEffect(() => { setTripSel(loadCurrentTrip(activeList)); }, [activeList]);
  const [tripEdit, setTripEdit] = useState(null);   // {} new trip | trip to edit | { assign: true } name the untitled one
  const [tripPlan, setTripPlan] = useState(null);   // trip Lola is suggesting for
  const [tripDel, setTripDel] = useState(null);     // trip waiting for "delete" confirmation
  const tripIds = new Set(trips.map((tr) => tr.id));
  const unassigned = isTravel ? items.filter((i) => !i.trip_id || !tripIds.has(i.trip_id)) : [];
  const tripPages = isTravel ? [...(unassigned.length || !trips.length ? [NO_TRIP] : []), ...trips.map((tr) => tr.id)] : [];
  const defaultTrip = () => (trips.find((tr) => tripWhen(tr)?.key !== "ended") || trips[trips.length - 1])?.id || NO_TRIP;
  const curTrip = !isTravel ? null : tripPages.includes(tripSel) ? tripSel : tripPages.includes(defaultTrip()) ? defaultTrip() : tripPages[0];
  const curTripObj = trips.find((tr) => tr.id === curTrip) || null;
  const listItems = !isTravel ? items : curTrip === NO_TRIP ? unassigned : items.filter((i) => i.trip_id === curTrip);
  stampRef.current = isTravel && curTripObj ? { trip_id: curTripObj.id } : {};
  const pickTrip = (id) => { setTripSel(id); saveCurrentTrip(activeList, id); };
  const [listening, setListening] = useState(false);
  const [toast, setToast] = useState(null);
  const [newItemId, setNewItemId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [confetti, setConfetti] = useState([]);
  const [sheet, setSheet] = useState(null); // "more" | "clear" | "move" | "clearHistory" | "templates"
  const [editingNote, setEditingNote] = useState(null);
  const [expenseDetail, setExpenseDetail] = useState(null);   // item shown in the detail sheet
  const [notesView, setNotesView] = useState(loadNotesView);  // "cards" | "list", switched from the ⋯ menu
  const [importState, setImportState] = useState(null);      // spreadsheet import: { step, rows, skipped, code }
  const sheetFileRef = useRef();
  const [expenseDraft, setExpenseDraft] = useState(null);     // new / edited / AI-read expense
  const [expenseQueue, setExpenseQueue] = useState([]);       // several expenses from one voice message, reviewed one by one
  const [queueTotal, setQueueTotal] = useState(0);
  const [bdayDetail, setBdayDetail] = useState(null);
  const [bdayDraft, setBdayDraft] = useState(null);
  const [bdayQueue, setBdayQueue] = useState([]);
  const [hdayPlaces, setHdayPlaces] = useState(loadPlaces);   // countries/regions the holidays list follows
  const [hdayOpts, setHdayOpts] = useState(loadHolidayOptions); // { observances }
  const [hdayDetail, setHdayDetail] = useState(null);
  const [dayDraft, setDayDraft] = useState(null);              // your own day (new / edit)
  const [ideaDetail, setIdeaDetail] = useState(null);
  const [ideaDraft, setIdeaDraft] = useState(null);
  // recipes: web search layer, the recipe on screen (preview or saved), the form, a page being read
  const [recipeSearch, setRecipeSearch] = useState(null);   // null | the query
  const [recipeView, setRecipeView] = useState(null);       // null | { recipe, item? }
  const [recipeDraft, setRecipeDraft] = useState(null);
  const [estimating, setEstimating] = useState(null);       // id of the recipe whose nutrition Lola is working out
  const [recipeReading, setRecipeReading] = useState(false);
  const [planIdea, setPlanIdea] = useState(null);
  const [members, setMembers] = useState([]);
  const ideaVotes = useIdeaVotes(kind === "ideas" && activeList === "family" && !!user, user?.id);
  useEffect(() => {
    if (kind === "ideas" && activeList === "family" && user) listMembers().then(setMembers).catch(() => {});
  }, [kind, activeList, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hday = useHolidayEntries(hdayPlaces, kind === "holidays" ? items : [], i18n.language, kind === "holidays" && !loading, hdayOpts);
  const [interpreting, setInterpreting] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const fileRef = useRef();      // camera (opens the camera directly)
  const galleryRef = useRef();   // gallery / files
  const toastTimer = useRef();
  const voiceRef = useRef(null);
  const useBrowserVoice = useRef(false); // set once recording or the voice server fails
  const voiceTimer = useRef(null);

  const T = THEMES[settings.theme] || THEMES.default;
  const K = kind ? KINDS[kind] : null;
  const memory = (kind && memories[kind]) || [];

  // before paint, so a page never shows in the previous list's colours
  useLayoutEffect(() => { applyTheme(T, kind); }, [settings.theme, kind]);
  useEffect(() => { persist("shopSettings", settings); }, [settings]);
  useEffect(() => {
    persist(KINDS.shopping.memoryKey, memories.shopping);
    persist(KINDS.travel.memoryKey, memories.travel);
    persist(KINDS.expenses.memoryKey, memories.expenses || []);
  }, [memories]);

  useEffect(() => {
    if (settings.language) i18n.changeLanguage(settings.language);
    document.documentElement.lang = settings.language || "en";
  }, [settings.language]);

  // ── navigation (hardware/browser back returns to the home screen) ─────────
  useEffect(() => {
    window.history.replaceState({ k: null, page: start.root }, "");
    // Opened from a notification: /?open=birthdays
    const openParam = new URLSearchParams(window.location.search).get("open");
    if (openParam && KINDS[openParam]) {
      window.history.replaceState({ k: null, page: start.root }, "", "/");
      window.history.pushState({ k: openParam, page: "list" }, "");
      setKind(openParam); setPage("list");
    } else if (start.last) {
      window.history.pushState({ k: start.last, page: "list" }, "");
    }
    const onSw = (e) => {
      if (e.data?.type !== "open-url") return;
      const k = new URL(e.data.url).searchParams.get("open");
      if (k && KINDS[k]) { window.history.pushState({ k, page: "list" }, ""); setKind(k); setPage("list"); setSheet(null); }
    };
    navigator.serviceWorker?.addEventListener("message", onSw);
    const onPop = (e) => {
      const st = e.state || {};
      setKind(st.k || null);
      setPage(st.page || "list");
      setSheet(null);
      setEditingNote(null);
    };
    window.addEventListener("popstate", onPop);
    return () => { window.removeEventListener("popstate", onPop); navigator.serviceWorker?.removeEventListener("message", onSw); };
  }, []);

  // ── reminders: keep the server's copy in step with birthdays, holidays and note reminders
  useEffect(() => {
    if (!user) return;
    const go = () => scheduleSync({ user, t, lang: i18n.language }, 3000);
    go();
    const onVis = () => { if (document.visibilityState === "visible") go(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [user?.id, i18n.language]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (user && NOTIFY_KINDS.includes(kind) && !loading) scheduleSync({ user, t, lang: i18n.language });
  }, [items, hdayPlaces]); // eslint-disable-line react-hooks/exhaustive-deps

  function openKind(k) {
    window.history.pushState({ k, page: "list" }, "");
    setKind(k); setPage("list"); setInput("");
    try { localStorage.setItem(LAST_LIST_KEY, JSON.stringify(k)); } catch { /* storage blocked */ }
  }
  // Today ⇄ all lists: go back if we came from there, otherwise open it on top
  function switchHome(to) {
    const st = window.history.state || {};
    if (st.from === to) { window.history.back(); return; }
    window.history.pushState({ k: null, page: to, from: page }, "");
    setPage(to);
    window.scrollTo(0, 0);
  }
  function openStatsFromToday() {
    window.history.pushState({ k: "expenses", page: "stats", from: "overview" }, "");
    setKind("expenses"); setPage("stats");
    window.scrollTo(0, 0);
  }
  function openHomeSettings() {
    window.history.pushState({ k: null, page: "settings" }, "");
    setPage("settings");
  }
  function goBack() {
    const st = window.history.state || {};
    if (st.k || st.page === "settings" || st.from) window.history.back();
    else { setKind(null); setPage(start.root); }
  }
  function openStats() {
    window.history.pushState({ k: kind, page: "stats" }, "");
    setPage("stats");
    window.scrollTo(0, 0);
  }
  function goTab(p) {
    if (page === "stats" && p === "list" && !(window.history.state || {}).from) { window.history.back(); return; }
    window.history.replaceState({ k: kind, page: p }, "");
    setPage(p);
  }

  // Large title → compact bar on scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Keep the composer above the on-screen keyboard (iOS keeps fixed elements behind it)
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty("--kb", kb + "px");
    };
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", onResize);
    return () => { vv.removeEventListener("resize", onResize); vv.removeEventListener("scroll", onResize); };
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [page, kind]);

  // Confetti when a checklist is completed (not when merely switching lists)
  const prevAllDone = useRef(false);
  const prevCtx = useRef("");
  useEffect(() => {
    const total = listItems.length;
    const allDone = total > 0 && listItems.every(i => i.done);
    // Only celebrate a tick that completes the list, not opening a list
    // that was already complete (items arrive in more than one step).
    const ctx = freshFor === activeList + ":" + kind ? freshFor + ":" + (curTrip || "") : null;
    if (!ctx || ctx !== prevCtx.current) { prevCtx.current = ctx; prevAllDone.current = allDone; return; }
    if (K?.checklist && allDone && !prevAllDone.current) triggerConfetti();
    prevAllDone.current = allDone;
  }, [listItems, freshFor, curTrip]);

  // A list completed on an earlier visit moves to History when it's opened
  // again (keeps the last N, as set in Settings). While you're still on the
  // list it stays visible, so a mistaken tick can be undone.
  const archiveCheck = useRef(null);
  useEffect(() => {
    if (!kind) { archiveCheck.current = null; return; }
    if (!K?.checklist || page !== "list") return;
    const ctx = activeList + ":" + kind;
    if (freshFor !== ctx || archiveCheck.current === ctx) return;
    archiveCheck.current = ctx;
    // a packed trip stays until its trip is over; only the old single travel list is archived
    if (kind === "travel" && items.some(i => i.trip_id)) return;
    if (items.length > 0 && items.every(i => i.done)) {
      if (activeList === "family" && isOffline()) return;
      // One-time cleanup: a long-accumulated pile becomes one list per day
      const splitKey = "pileSplit:" + ctx;
      const split = !localStorage.getItem(splitKey) && looksLikePile(items);
      clearItems(settings.historyLimit, { splitByDay: split })
        .then(() => {
          if (split) { try { localStorage.setItem(splitKey, "1"); } catch {} }
          showToast(t(split ? 'list.pastListsArchived' : 'list.autoArchived'));
        })
        .catch((e) => console.warn("Auto-archive skipped", e));
    }
  }, [kind, activeList, page, freshFor]);

  const suggestions = K?.memoryKey && input.length >= 2
    ? memory.filter(m => m.toLowerCase().includes(input.toLowerCase())).slice(0, 15)
    : [];

  function showToast(msg) {
    setToast({ msg, key: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  }

  function triggerConfetti() {
    const colors = [KINDS.shopping.color, KINDS.travel.color, KINDS.notes.color, T.tag, "#34C759"];
    const pieces = Array.from({ length: 60 }, (_, i) => ({
      id: i, color: colors[i % colors.length],
      left: Math.random() * 100, delay: Math.random() * 0.6,
      dur: 1.8 + Math.random() * 1.5, round: Math.random() > 0.5,
    }));
    setConfetti(pieces);
    showToast(t(`kinds.${kind}.completion`));
    if (navigator.vibrate) navigator.vibrate([12, 60, 12]);
    setTimeout(() => setConfetti([]), 4500);
  }

  function playPop(type = "add") {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.type = "sine";
      o.frequency.setValueAtTime(type === "add" ? 600 : 400, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(type === "add" ? 900 : 200, ctx.currentTime + 0.08);
      g.gain.setValueAtTime(0.3, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      o.start(ctx.currentTime);
      o.stop(ctx.currentTime + 0.15);
    } catch(e) {}
  }

  async function addItem(name, qty = "") {
    if (!name.trim()) return;
    const trimmed = name.trim();
    const emoji = getEmojiFor(trimmed, kind);
    const data = await dbAddItem(trimmed, qty, emoji);
    if (K?.memoryKey) {
      setMemories(prev => ({
        ...prev,
        [kind]: [trimmed, ...(prev[kind] || []).filter(m => m.toLowerCase() !== trimmed.toLowerCase())].slice(0, 100),
      }));
    }
    if (data?.id) {
      setNewItemId(data.id);
      setTimeout(() => setNewItemId(null), 600);
    }
    playPop("add");
  }

  const currency = settings.currency || "EUR";
  const lang = settings.language || "en";

  // ── Lola: talk to the app ──
  const lolaRef = useRef(null);
  const assistant = settings.assistant === "butler" ? "butler" : "lola";
  const aiName = assistantName(assistant);
  setAssistantName(aiName); // "Arthur is thinking…" when Arthur is the one picked
  const [lola, setLola] = useState(null); // null | { status, hearing, lines, muted }
  const lolaLevel = useRef(0); // the mic's loudness, read by the meter without re-rendering the app
  async function talkToLola() {
    if (lola) return;
    if (!canTalk()) { showToast(t('lola.err.unsupported', { name: aiName })); return; }
    if (isOffline()) { showToast(t('lola.err.offline', { name: aiName })); return; }
    const speaker = unlockSpeaker(); // now, while the tap still counts
    const today = new Date().toDateString();
    let brief = false;
    try { brief = localStorage.getItem("lola:briefDay") !== today; } catch { /* storage blocked */ }
    setLola({ status: "connecting", hearing: false, lines: [], muted: false });
    const actions = makeActions({
      scope: activeList, currency, lang: lang.slice(0, 2),
      by: user?.user_metadata?.full_name || user?.email || "Someone",
      open: lolaOpen, end: () => lolaRef.current?.finish(),
    });
    try {
      lolaRef.current = await startLola({
        lang: lang.slice(0, 2), scope: activeList, persona: assistant, brief, actions, audio: speaker,
        onState: (status, detail) => {
          if (status === "ended") {
            lolaRef.current = null; setLola(null);
            if (["idle", "time", "lost"].includes(detail)) showToast(t('lola.ended.' + detail, { name: aiName }));
            else if (detail === "failed") showToast(t('lola.err.connect', { name: aiName }));
            return;
          }
          setLola((l) => l && { ...l, status, hearing: detail === "hearing" });
        },
        onLine: (line) => setLola((l) => l && { ...l, lines: [...l.lines, line].slice(-6) }),
        onLevel: (v) => { lolaLevel.current = v; },
      });
      if (brief) try { localStorage.setItem("lola:briefDay", today); } catch { /* storage blocked */ }
    } catch (e) {
      lolaRef.current = null; setLola(null);
      showToast(t('lola.err.' + (e?.code || "connect"), { name: aiName }));
    }
  }
  function lolaMute() {
    setLola((l) => { if (!l) return l; lolaRef.current?.mute(!l.muted); return { ...l, muted: !l.muted }; });
  }
  function lolaOpen(p) {
    if (["shopping", "travel", "notes", "ideas", "birthdays", "holidays", "expenses"].includes(p)) { openKind(p); return; }
    if (p === "stats") { window.history.pushState({ k: "expenses", page: "stats" }, ""); setKind("expenses"); setPage("stats"); return; }
    if (p === "settings") { openHomeSettings(); return; }
    window.history.pushState({ k: null, page: p === "today" ? "overview" : "list" }, "");
    setKind(null); setPage(p === "today" ? "overview" : "list");
  }
  // leaving the app or switching family/private ends the call
  useEffect(() => {
    const off = () => { if (document.hidden) lolaRef.current?.end(); };
    document.addEventListener("visibilitychange", off);
    return () => document.removeEventListener("visibilitychange", off);
  }, []);
  useEffect(() => { lolaRef.current?.end(); }, [activeList]);

  function rememberName(name) {
    if (!K?.memoryKey) return;
    setMemories(prev => ({
      ...prev,
      [kind]: [name, ...(prev[kind] || []).filter(m => m.toLowerCase() !== name.toLowerCase())].slice(0, 100),
    }));
  }

  // Normalises an expense from typing, the editor or the AI into stored fields
  function expenseFields(f) {
    const name = (f.name || "").trim();
    const category = CATEGORY_BY_ID[f.category] ? f.category : guessCategory(name);
    const type = EXPENSE_TYPES.includes(f.expense_type) ? f.expense_type : (f.expense_type === null ? null : guessType(name, category));
    return {
      name,
      fields: {
        amount: Math.round(Number(f.amount) * 100) / 100,
        currency: f.currency === "USD" || f.currency === "EUR" ? f.currency : currency,
        spent_at: f.spent_at || new Date().toISOString(),
        category, expense_type: type, note: f.note || null,
      },
      emoji: categoryOf(category).emoji,
    };
  }

  async function addExpense(f, { toast = true } = {}) {
    const { name, fields, emoji } = expenseFields(f);
    if (!name || !(fields.amount > 0)) return;
    const data = await dbAddItem(name, "", emoji, fields);
    rememberName(name);
    if (data?.id) { setNewItemId(data.id); setTimeout(() => setNewItemId(null), 600); }
    playPop("add");
    if (toast) showToast(t('expenses.added', { name, amount: fmtMoney(fields.amount, fields.currency, lang) }));
  }

  async function saveExpense(f) {
    if (!f.id) return addExpense(f);
    const { name, fields, emoji } = expenseFields(f);
    await updateItem(f.id, { name, emoji, ...fields });
    showToast(t('expenses.saved'));
  }

  // ── birthdays ──────────────────────────────────────────────────────────────
  const bdayFields = (f) => ({
    bday_day: Number(f.bday_day), bday_month: Number(f.bday_month),
    bday_year: f.bday_year ? Number(f.bday_year) : null, note: f.note || null,
  });
  async function saveBirthday(f) {
    const name = (f.name || "").trim();
    if (!name || !f.bday_day || !f.bday_month) return;
    if (f.id) {
      await updateItem(f.id, { name, ...bdayFields(f) });
      showToast(t('birthdays.saved'));
      return;
    }
    const data = await dbAddItem(name, "", "🎂", bdayFields(f));
    if (data?.id) { setNewItemId(data.id); setTimeout(() => setNewItemId(null), 600); }
    playPop("add");
    showToast(t('birthdays.added', { name }));
  }
  // AI or local parse → a draft the user confirms (keeps whatever was understood)
  function toBdayDraft(x, source) {
    if (!x) return null;
    const name = x.name ? String(x.name).trim() : "";
    const day = Number(x.day), month = Number(x.month), year = Number(x.year);
    const okDay = day >= 1 && day <= 31, okMonth = month >= 1 && month <= 12;
    if (!name && !okDay && !okMonth) return null;
    return {
      name, bday_day: okDay ? day : null, bday_month: okMonth ? month : null,
      bday_year: year >= 1900 && year <= new Date().getFullYear() ? year : null,
      note: x.note ? String(x.note).trim() : null, source,
    };
  }
  async function calendarFor(item) {
    const how = await addToCalendar(item, {
      title: t('birthdays.calendarTitle', { name: item.name }),
      reminder: t('birthdays.calendarReminder', { name: item.name }),
    });
    if (how === "downloaded") showToast(t('birthdays.calendarSaved'));
  }

  function addManual() {
    if (!input.trim()) return;
    if (kind === "recipes") {
      // a link → read that recipe; anything else → search the web for it
      const text = input.trim(); setInput("");
      const url = findUrl(text);
      if (url) importFromUrl(url); else setRecipeSearch(text);
      return;
    }
    if (kind === "expenses") {
      const { name, amount } = parseTypedExpense(input);
      setInput("");
      if (amount) addExpense({ name, amount });
      else setExpenseDraft({ name });       // no amount typed: ask for it
      return;
    }
    addItem(input);
    setInput("");
    if (kind === "notes") showToast(t('notes.added'));
  }

  function pickSuggestion(s) {
    setInput("");
    if (kind === "expenses") { setExpenseDraft({ name: s }); return; }
    addItem(s);
  }

  // AI output → clean drafts the user confirms
  // Keeps anything usable (a name or an amount): the form asks for the rest
  function toDraft(x, source) {
    if (!x) return null;
    const amount = toNumber(x.amount);
    const nm = x.name ? String(x.name).trim() : "";
    if (!nm && !(amount > 0)) return null;
    let spent_at;
    if (x.date && /^\d{4}-\d{2}-\d{2}$/.test(x.date)) {
      const [y, m, d] = x.date.split("-").map(Number);
      const dt = new Date(y, m - 1, d, 12);
      if (!isNaN(dt) && dt <= new Date()) spent_at = dt.toISOString();
    }
    return {
      name: nm, amount: amount > 0 ? amount : null,
      currency: x.currency === "USD" ? "USD" : x.currency === "EUR" ? "EUR" : currency,
      category: CATEGORY_BY_ID[x.category] ? x.category : (nm ? guessCategory(nm) : null),
      expense_type: EXPENSE_TYPES.includes(x.type) ? x.type : null,
      spent_at, source,
    };
  }

  // Opens the review form for one or several expenses (one after another)
  function reviewExpenses(drafts) {
    if (!drafts.length) return;
    if (drafts.length === 1) { setExpenseDraft(drafts[0]); return; }
    setQueueTotal(drafts.length);
    setExpenseQueue(drafts);
  }
  function nextInQueue() {
    setExpenseQueue((q) => q.slice(1));
  }

  function toggle(id) {
    const item = items.find(i => i.id === id);
    if (item) toggleItem(id, item.done);
  }

  function deleteItem(id) {
    setRemovingId(id);
    playPop("remove");
    if (navigator.vibrate) navigator.vibrate(10);
    setTimeout(() => {
      dbDeleteItem(id);
      setRemovingId(null);
    }, 320);
  }

  async function handleTemplate(tpl) {
    const lang = (settings.language || "en").slice(0, 2);
    const names = tpl.items[lang] || tpl.items.en;
    await addMany(names.map(n => ({ name: n, emoji: getEmojiFor(n, "travel") })));
    showToast(t('travel.templateAdded', { count: names.length }));
    playPop("add");
  }

  // Notes: title in name, description in note
  async function saveNote(f) {
    // "urgent" lives in the note's tag field (category), which notes don't otherwise use
    const fields = { note: f.description || null, remind_at: f.remind_at || null, category: f.urgent ? "urgent" : null };
    if (f.id) { await updateItem(f.id, { name: f.title, ...fields }); showToast(t('notes.saved')); return; }
    const data = await dbAddItem(f.title, "", "📝", fields);
    if (data?.id) { setNewItemId(data.id); setTimeout(() => setNewItemId(null), 600); }
    playPop("add");
    showToast(t('notes.added'));
  }
  function toggleNote(id) {
    const n = items.find(i => i.id === id);
    if (!n) return;
    toggleItem(id, n.done);
    showToast(n.done ? t('notes.backInList') : t('notes.movedToHistory'));
  }
  async function clearDoneNotes() {
    const done = items.filter(i => i.done);
    for (const n of done) await dbDeleteItem(n.id);
    showToast(t('notes.cleared', { count: done.length }));
  }

  // Runs an action that needs the server; explains instead of failing offline
  async function online(fn) {
    if (activeList === "family" && isOffline()) { showToast(t('offline.needsConnection')); return false; }
    try { await fn(); return true; }
    catch (e) {
      if (e instanceof OfflineError) { showToast(t('offline.needsConnection')); return false; }
      console.error(e); showToast(t('list.couldntRead')); return false;
    }
  }

  async function clearAll() {
    const opts = isTravel ? { only: listItems } : {};
    if (await online(() => clearItems(settings.historyLimit, opts))) showToast(t('clear.savedToHistory'));
  }

  // ── trips ──
  async function saveTrip(edit, fields) {
    try {
      if (edit?.id) { await updateTrip(edit.id, fields); showToast(t('trips.saved')); return; }
      const trip = await createTrip(fields);
      if (edit?.assign) unassigned.forEach((it) => updateItem(it.id, { trip_id: trip.id }));
      pickTrip(trip.id);
      showToast(t('trips.created'));
      setTripPlan(trip);
    } catch (e) {
      console.error(e);
      showToast(e instanceof TripOfflineError ? t('trips.offline') : t('trips.couldntSave'));
    }
  }
  async function tripAsk(trip) {
    const l = lang.slice(0, 2);
    let w = null;
    try { w = await tripWeather(trip); } catch { /* no weather: Lola goes by the dates */ }
    const home = loadPlaces()[0]?.country || "ES";
    const text = await askOpenAI(tripPrompt(trip, w, l, essentialsFor(l), home), 900, "low");
    return parseTripReply(text);
  }
  async function tripAdd(trip, picked) {
    await addMany(picked.map((x) => ({ name: x.name, emoji: x.emoji || getEmojiFor(x.name, "travel"), fields: { trip_id: trip.id } })));
    playPop("add");
    showToast(t('travel.templateAdded', { count: picked.length }));
  }
  async function removeTrip(trip) {
    try {
      const ids = items.filter((i) => i.trip_id === trip.id).map((i) => i.id);
      await deleteTrip(trip.id);
      if (ids.length) await deleteMany(ids);
      pickTrip("");
      showToast(t('trips.deleted'));
    } catch (e) {
      console.error(e);
      showToast(e instanceof TripOfflineError ? t('trips.offline') : t('trips.couldntSave'));
    }
  }

  async function restoreList(entry) {
    await restoreHistory(entry);
    goTab("list");
    showToast(t('history.restored'));
  }

  function switchList(list) {
    setActiveList(list);
    persist("activeList", list);
  }

  // The family button in the top bar: one tap flips My list ↔ Family
  function toggleScope() {
    const next = activeList === "family" ? "my" : "family";
    switchList(next);
    showToast(next === "family" ? t('list.showingFamily') : t('list.showingMine'));
    if (navigator.vibrate) navigator.vibrate(6);
  }

  async function handleMoveToFamily() {
    const snapshot = [...items];
    let tripMap = {};
    if (kind === "travel" && trips.length) {
      try { tripMap = await copyTrips(trips, "family", familyId, user?.user_metadata?.full_name); }
      catch (e) { showToast(e instanceof TripOfflineError ? t('trips.offline') : t('trips.couldntSave')); return; }
    }
    // 100 per request: moving a few hundred imported expenses takes seconds, not minutes
    await addManyToFamily(snapshot.map(item => ({
      name: item.name, qty: item.qty || '', emoji: item.emoji || K.emoji,
      fields: {
        ...fieldsOf(item),
        ...(tripMap[item.trip_id] ? { trip_id: tripMap[item.trip_id] } : {}),
      },
    })));
    persist(myItemsKey(kind), []);
    if (kind === "travel") clearMyTrips();
    switchList("family");
    showToast(t('list.moved'));
  }

  async function handleCopyToMyList() {
    const tripMap = kind === "travel" ? await copyTrips(trips, "my", null, user?.user_metadata?.full_name, { replace: true }) : {};
    const copy = items.map((item, i) => ({
      id: `my-${Date.now()}-${i}`,
      name: item.name,
      qty: item.qty || '',
      emoji: item.emoji || K.emoji,
      done: false,
      list_type: kind,
      added_by: item.added_by || 'Someone',
      created_at: new Date().toISOString(),
      ...fieldsOf(item),
      ...(tripMap[item.trip_id] ? { trip_id: tripMap[item.trip_id] } : {}),
    }));
    persist(myItemsKey(kind), copy);
    switchList("my");
    showToast(t('list.copiedToMine'));
  }

  const pickExpense = (it) => ({
    amount: it.amount, currency: it.currency, spent_at: it.spent_at || it.created_at,
    category: it.category, expense_type: it.expense_type, note: it.note,
  });
  // a note's text, reminder, urgent flag, and whether it's done (in History)
  const pickNote = (it) => ({
    note: it.note ?? null, remind_at: it.remind_at ?? null, category: it.category ?? null,
    done: !!it.done, done_by: it.done ? it.done_by ?? null : null, ...(it.created_at ? { created_at: it.created_at } : {}),
  });
  // everything an item of this kind carries besides name/qty/emoji, for moving or copying it
  const fieldsOf = (item) => ({
    ...(kind === "expenses" ? pickExpense(item) : {}),
    ...(kind === "notes" ? pickNote(item) : {}),
    ...(kind === "birthdays" ? pickBirthday(item) : {}),
    ...(kind === "ideas" ? pickIdea(item) : {}),
    ...(kind === "recipes" ? { data: item.data ?? null } : {}),
  });

  // One item: from my list to the family's (moved), or from the family's to mine (copied)
  function moveOne(item, emoji = item.emoji || K.emoji) {
    const fields = fieldsOf(item);
    if (activeList === "my") {
      addItemToFamily(item.name, item.qty || "", emoji, fields);
      dbDeleteItem(item.id);
      showToast(t(kind === "expenses" ? 'expenses.movedOne' : 'list.movedOne', { name: item.name }));
    } else {
      const mine = load(myItemsKey(kind), []);
      persist(myItemsKey(kind), [{
        id: `my-${Date.now()}-0`, name: item.name, qty: item.qty || "", emoji, done: false,
        list_type: kind, added_by: item.added_by || "Someone", created_at: new Date().toISOString(), ...fields,
      }, ...mine]);
      showToast(t(kind === "expenses" ? 'expenses.copiedOne' : 'list.copiedOne', { name: item.name }));
    }
  }

  // ── holidays ───────────────────────────────────────────────────────────────
  function setPlaces(places, opts = hdayOpts) {
    savePlaces(places, opts); setHdayPlaces(places); setHdayOpts({ observances: !!opts.observances });
  }
  async function saveDay(f) {
    const fields = { hday_date: f.hday_date, hday_yearly: !!f.hday_yearly };
    if (f.id) { await updateItem(f.id, { name: f.name, ...fields }); showToast(t('holidays.saved')); return; }
    await dbAddItem(f.name, "", "🎉", fields);
    playPop("add");
    showToast(t('holidays.added', { name: f.name }));
  }
  async function holidayCalendar(entry) {
    const ics = holidayICS(entry, {
      title: "🎉 " + entry.name,
      reminder: t('holidays.calendarReminder', { name: entry.name }),
    });
    const how = await saveICS(ics, entry.name, entry.name);
    if (how === "downloaded") showToast(t('birthdays.calendarSaved'));
  }

  // ── ideas ──────────────────────────────────────────────────────────────────
  // ── recipes ──
  // Share → Listas from another app: the link arrives in the address; open Recipes and read it
  const sharedRef = useRef((() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const url = findUrl(q.get("share_url")) || findUrl(q.get("share_text")) || findUrl(q.get("share_title"));
      if (q.has("share_url") || q.has("share_text") || q.has("share_title")) window.history.replaceState(window.history.state, "", "/");
      return url;
    } catch { return null; }
  })());
  useEffect(() => {
    if (!user || !sharedRef.current) return;
    const url = sharedRef.current; sharedRef.current = null;
    openKind("recipes");
    importFromUrl(url);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  async function importFromUrl(url) {
    if (isOffline()) { showToast(t('offline.needsConnection')); return; }
    setRecipeReading(true);
    try {
      const recipe = await importRecipe(url, lang.slice(0, 2));
      setRecipeView({ recipe });
    } catch (e) {
      showToast(t('recipes.err.' + (["quota", "offline", "norecipe", "blocked", "unreachable"].includes(e?.code) ? e.code : "import")));
    } finally { setRecipeReading(false); }
  }
  // Calories and macros per serving. Sites that publish them are read as they are; for the rest Lola
  // estimates them (that's what recipe sites do too) as soon as the recipe is shown or saved.
  const nutriTried = useRef(new Set());
  const viewKey = (v) => v.item?.id || v.recipe.source?.url || v.recipe.title;
  const hasIngredients = (r) => (r.ingredients || []).some((l) => !l.startsWith("§ "));
  async function fillNutrition(id, r) {
    if (!hasIngredients(r) || isOffline()) return;
    nutriTried.current.add(id);
    setEstimating(id);
    try {
      const nutrition = await estimateNutrition(r);
      if (!nutrition) return;
      const data = dataOf({ ...r, nutrition });
      await updateItem(id, { data });
      setRecipeView((v) => (v?.item?.id === id ? { recipe: { ...v.recipe, nutrition }, item: { ...v.item, data } } : v));
    } catch { /* no numbers this time; tried again next time it's opened */ nutriTried.current.delete(id); }
    finally { setEstimating((x) => (x === id ? null : x)); }
  }
  useEffect(() => {
    const v = recipeView;
    if (!v || v.recipe.nutrition || !hasIngredients(v.recipe) || isOffline()) return;
    const key = viewKey(v);
    if (nutriTried.current.has(key)) return;
    if (v.item) { fillNutrition(v.item.id, v.recipe); return; }
    // a recipe from the web, not saved yet: estimate it for the view; saving keeps the numbers
    nutriTried.current.add(key);
    setEstimating(key);
    estimateNutrition(v.recipe)
      .then((nutrition) => nutrition && setRecipeView((x) => (x && !x.item && viewKey(x) === key ? { ...x, recipe: { ...x.recipe, nutrition } } : x)))
      .catch(() => nutriTried.current.delete(key))
      .finally(() => setEstimating((x) => (x === key ? null : x)));
  }, [recipeView]); // eslint-disable-line react-hooks/exhaustive-deps
  async function saveRecipe(r, item) {
    const title = String(r.title || "").trim();
    if (!title) return null;
    const before = item ? recipeOf(item) : null;
    const stale = nutritionStale(before, r);
    // estimates for old ingredients would be wrong: drop them until the new ones arrive
    if (stale && r.nutrition?.estimated) r = { ...r, nutrition: null };
    if (item?.id) {
      await updateItem(item.id, { name: title, data: dataOf(r) });
      showToast(t('recipes.saved'));
      if (stale) fillNutrition(item.id, r);
      return { ...item, name: title, data: dataOf(r) };
    }
    const row = await dbAddItem(title, "", RECIPE_EMOJI, { data: dataOf(r) });
    if (row?.id) { setNewItemId(row.id); setTimeout(() => setNewItemId(null), 600); }
    playPop("add");
    showToast(t('recipes.added'));
    if (row?.id && stale) fillNutrition(row.id, r);
    return row;
  }
  async function recipeToShopping(r, factor) {
    const shopping = readList(activeList, "shopping").filter((i) => !i.done);
    const rows = missingForShopping(r, factor, shopping);
    if (!rows.length) { showToast(t('recipes.allOnList')); return; }
    addToList(activeList, "shopping", rows.map((x) => ({ ...x, emoji: getEmojiFor(x.name, "shopping") })), user?.user_metadata?.full_name || "Someone");
    window.dispatchEvent(new CustomEvent("lists:changed", { detail: { scope: activeList, kind: "shopping" } }));
    playPop("add");
    showToast(t('recipes.addedToShopping', { count: rows.length }));
  }

  async function saveIdea(f) {
    const fields = { note: f.note || null, category: f.category || null };
    if (f.id) { await updateItem(f.id, { name: f.name, ...fields }); showToast(t('ideas.saved')); return; }
    const data = await dbAddItem(f.name, "", tagOf(f.category).emoji, { ...fields, stage: "idea" });
    if (data?.id) { setNewItemId(data.id); setTimeout(() => setNewItemId(null), 600); }
    playPop("add");
    showToast(t('ideas.added'));
  }
  async function setIdeaStage(idea, stage) {
    if (stage === "done") { if (!idea.done) toggleItem(idea.id, false); showToast(t('ideas.doneToast')); }
    else {
      await updateItem(idea.id, { stage, ...(idea.done ? { done: false, done_by: null } : {}) });
      showToast(t(stage === "doing" ? 'ideas.doingToast' : 'ideas.ideaToast'));
    }
    setIdeaDetail(null);
  }
  async function voteIdea(id) {
    try { await ideaVotes.toggle(id); if (navigator.vibrate) navigator.vibrate(8); }
    catch (e) { showToast(e?.code === "offline" ? t('offline.needsConnection') : t('family.err.failed')); }
  }
  async function planAsk(idea, target) {
    const text = await askOpenAI(planPrompt(idea, target, lang), 900, "medium");
    return parseItems(text)
      .map((s) => target === "notes"
        ? { title: String(s.title || s.name || "").trim(), description: String(s.description || "").trim() }
        : { name: String(s.name || s.title || "").trim(), qty: String(s.qty || "").trim() })
      .filter((s) => s.title || s.name)
      .slice(0, 12);
  }
  function planAdd(idea, target, steps) {
    const who = user?.user_metadata?.full_name || user?.email || "Someone";
    addToList(activeList, target, steps.map((s) => target === "notes"
      ? { name: s.title, emoji: "📝", extra: { note: s.description || null } }
      : { name: s.name, qty: s.qty, emoji: getEmojiFor(s.name, target) }), who);
    if (idea.stage !== "doing") updateItem(idea.id, { stage: "doing" });
    playPop("add");
    showToast(t('ideas.stepsAdded', { count: steps.length, list: t(`kinds.${target}.name`) }));
  }
  const pickIdea = (it) => ({ note: it.note ?? null, category: it.category ?? null, stage: it.stage ?? "idea" });

  const pickBirthday = (it) => ({ bday_day: it.bday_day, bday_month: it.bday_month, bday_year: it.bday_year ?? null, note: it.note ?? null });

  async function handleClearHistory() {
    if (await online(() => clearAllHistory())) showToast(t('settings.historyCleared'));
  }

  function shareList() {
    const title = t(`kinds.${kind}.name`);
    let text;
    if (kind === "notes") {
      text = "📝 " + title + "\n\n" + items.filter(i => !i.done).map(i => {
        const { title: tt, description } = splitNote(i);
        return "• " + tt + (description ? "\n  " + description.replace(/\n/g, "\n  ") : "");
      }).join("\n\n");
    } else if (kind === "expenses") {
      const now = monthKey(new Date());
      const month = items.filter(i => monthKey(spentAt(i)) === now).sort((a, b) => spentAt(b) - spentAt(a));
      const total = sumIn(month, currency).total;
      text = "💳 " + title + ", " + new Intl.DateTimeFormat(intlLocale(lang), { month: "long", year: "numeric" }).format(new Date()) + "\n\n" +
        month.map(i => categoryOf(i.category).emoji + " " + i.name + " – " + fmtMoney(i.amount, i.currency || "EUR", lang)).join("\n") +
        "\n\n" + t('expenses.total') + ": " + fmtMoney(total, currency, lang);
    } else if (kind === "birthdays") {
      const fmt = new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "long" });
      text = "🎂 " + title + "\n\n" + sortUpcoming(items).map(({ item, date, age }) =>
        fmt.format(date) + " – " + item.name + (age != null ? " (" + age + ")" : "")).join("\n");
    } else if (kind === "ideas") {
      const open = items.filter(i => !i.done);
      const line = (i) => tagOf(i.category).emoji + " " + i.name + (ideaVotes.countFor(i.id) ? " (👍 " + ideaVotes.countFor(i.id) + ")" : "") + (i.note ? "\n   " + i.note : "");
      text = "💡 " + title + "\n\n" + open.filter(i => i.stage === "doing").map(line).concat(open.filter(i => i.stage !== "doing").map(line)).join("\n\n");
    } else if (kind === "holidays") {
      const fmt = new Intl.DateTimeFormat(intlLocale(lang), { weekday: "short", day: "numeric", month: "long" });
      text = "🎉 " + title + "\n\n" + hday.entries.map((e) => fmt.format(e.date) + " – " + e.name).join("\n");
    } else {
      const todo = listItems.filter(i => !i.done);
      const done = listItems.filter(i => i.done);
      text = K.emoji + " " + title + "\n\n";
      if (isTravel && curTripObj) text = flagOf(curTripObj.country_code) + " " + curTripObj.destination + (curTripObj.start_date ? " · " + tripDates(curTripObj, lang) : "") + "\n\n";
      if (todo.length) text += todo.map(i => i.emoji + " " + i.name + (i.qty ? " – " + i.qty : "")).join("\n");
      if (done.length) text += "\n\n✅ " + t(`kinds.${kind}.doneSection`) + ":\n" + done.map(i => "✓ " + i.name).join("\n");
    }
    if (navigator.share) {
      navigator.share({ title, text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text).then(() => showToast(t('list.copied'))).catch(() => showToast(t('list.couldntCopy')));
    }
  }

  async function interpretVoice(transcript) {
    setInterpreting(true);
    try {
      if (kind === "expenses") {
        const source = { kind: "voice", heard: transcript };
        let drafts = [];
        try {
          const text = await askOpenAI(expenseVoicePrompt(transcript, currency), 600, "low");
          drafts = parseItems(text).map((x) => toDraft(x, source)).filter(Boolean);
        } catch (e) { console.warn("AI unavailable, using what was heard", e); }
        // Fallback: read "supermercado 50 euros" ourselves, or open the form with what was heard
        if (!drafts.length) {
          const local = parseTypedExpense(transcript);
          drafts = [{ name: local.name, amount: local.amount, category: local.name ? guessCategory(local.name) : null, expense_type: null, source }];
        }
        reviewExpenses(drafts);
        return;
      }
      if (kind === "birthdays") {
        const source = { kind: "voice", heard: transcript };
        let drafts = [];
        try {
          const text = await askOpenAI(birthdayVoicePrompt(transcript), 500, "low");
          drafts = parseItems(text).map((x) => toBdayDraft(x, source)).filter(Boolean);
        } catch (e) { console.warn("AI unavailable, using what was heard", e); }
        if (!drafts.length) drafts = [toBdayDraft(parseSpokenBirthday(transcript), source) || { source }];
        if (drafts.length === 1) setBdayDraft(drafts[0]);
        else { setQueueTotal(drafts.length); setBdayQueue(drafts); }
        return;
      }
      if (kind === "recipes") {
        let r = null;
        try { r = parseRecipeReply(await askOpenAI(recipeVoicePrompt(transcript, lang.slice(0, 2)), 1600, "medium")); }
        catch (e) { console.warn("AI unavailable, using what was heard", e); }
        setRecipeDraft({ ...(r || { title: transcript.slice(0, 60), steps: [transcript] }), from: "voice" });
        return;
      }
      if (kind === "ideas") {
        let idea = null;
        try { idea = parseIdea(await askOpenAI(ideaVoicePrompt(transcript), 600, transcript.length > 140 ? "medium" : "low")); }
        catch (e) { console.warn("AI unavailable, using what was heard", e); }
        setIdeaDraft({ ...(idea || localIdea(transcript)), source: { kind: "voice", heard: transcript } });
        return;
      }
      if (kind === "notes") {
        // Lola picks a title and cleans up the text; the form opens for a check
        let note = null;
        try { note = parseNote(await askOpenAI(noteVoicePrompt(transcript), 1000, transcript.length > 140 ? "medium" : "low")); }
        catch (e) { console.warn("AI unavailable, using what was heard", e); }
        setEditingNote({ ...(note || localNote(transcript)), source: { kind: "voice", heard: transcript } });
        return;
      }
      const text = await askOpenAI(voicePrompt(kind, transcript), 500, "low");
      const parsed = parseItems(text);
      if (parsed.length > 0) {
        parsed.forEach(item => addItem(item.name, item.qty || ""));
        showToast(t('list.addedItems', { count: parsed.length }));
      } else {
        showToast(t('list.noItemsFound'));
      }
    } catch (err) {
      console.error(err);
      if (err?.code !== "quota") showToast(t('list.couldntRead'));
    } finally {
      setInterpreting(false);
    }
  }

  // Voice: record the mic ourselves (gain + noise filtering, stops when you stop talking) and
  // transcribe on the server. The phone's own speech recognition is the fallback.
  function startVoice() {
    if (isOffline()) { showToast(t('offline.needsConnection')); return; }
    if (listening) { try { voiceRef.current?.stop(); } catch {} return; }
    if (canRecord() && !useBrowserVoice.current) recordVoice();
    else startBrowserVoice();
  }

  async function recordVoice() {
    const long = kind === "notes" || kind === "ideas" || kind === "recipes";
    const ctl = startRecorder({
      maxMs: long ? 60000 : 15000,
      silenceMs: long ? 2500 : 1500,
      noSpeechMs: 7000,
      onLevel: (v) => document.documentElement.style.setProperty("--mic-level", v.toFixed(3)),
    });
    voiceRef.current = ctl;
    setListening(true);
    document.documentElement.classList.add("mic-metered");
    if (navigator.vibrate) navigator.vibrate(10);
    let rec;
    try {
      rec = await ctl.done;
    } catch (e) {
      setListening(false); document.documentElement.classList.remove("mic-metered");
      if (e?.name === "NotAllowedError" || e?.name === "SecurityError") { showToast(t('voice.notAllowed')); return; }
      // no usable mic recorder here: use the phone's speech recognition instead
      useBrowserVoice.current = true;
      startBrowserVoice();
      return;
    }
    setListening(false);
    document.documentElement.classList.remove("mic-metered");
    if (!rec.heard || !rec.blob.size) { showToast(t('voice.noSpeech')); return; }
    setInterpreting(true);
    let text = "";
    try {
      const words = [...items.map((i) => i.name), ...((memories[kind] || []).map((m) => m?.name || m))].filter((w) => typeof w === "string" && w.length < 40);
      text = await transcribeAudio(rec.blob, rec.mime, transcribePrompt(kind, words));
    } catch (e) {
      setInterpreting(false);
      if (e?.code === "quota") return;
      // server can't take voice right now: next tap uses the phone's speech recognition
      useBrowserVoice.current = true;
      showToast(t('voice.serverDown'));
      return;
    }
    setInterpreting(false);
    if (!text) { showToast(t('voice.noSpeech')); return; }
    interpretVoice(text);
  }

  function startBrowserVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { showToast(t('list.voiceNotSupported')); return; }
    const recognition = new SR();
    voiceRef.current = recognition;
    recognition.lang = speechLocale(i18n.language);
    recognition.interimResults = false;
    recognition.continuous = kind === "notes"; // let people talk longer for notes
    recognition.onstart = () => { setListening(true); if (navigator.vibrate) navigator.vibrate(10); };
    recognition.onend = () => { setListening(false); clearTimeout(voiceTimer.current); };
    recognition.onerror = (e) => {
      setListening(false);
      const reason = e?.error;
      showToast(
        reason === "no-speech" ? t('voice.noSpeech') :
        reason === "not-allowed" || reason === "service-not-allowed" ? t('voice.notAllowed') :
        reason === "network" ? t('voice.network') :
        reason === "aborted" ? t('voice.aborted') :
        t('list.voiceNotSupported')
      );
    };
    recognition.onresult = (event) => {
      if (kind === "notes") {
        // continuous: wait for the session to end, then use everything said
        voiceRef.current._transcript = Array.from(event.results).map(r => r[0].transcript).join(" ").trim();
        return;
      }
      const transcript = event.results[0][0].transcript.trim();
      interpretVoice(transcript);
    };
    if (kind === "notes") {
      recognition.onend = () => {
        setListening(false);
        clearTimeout(voiceTimer.current);
        const said = recognition._transcript;
        if (said) interpretVoice(said);
      };
    }
    try {
      recognition.start();
      voiceTimer.current = setTimeout(() => { try { recognition.stop(); } catch {} }, kind === "notes" ? 30000 : kind === "expenses" || kind === "birthdays" ? 8000 : 5000);
    } catch { showToast(t('list.voiceNotSupported')); }
  }

  // Camera button: take a photo now, or pick one already in the gallery
  function choosePhoto() {
    if (isOffline()) { showToast(t('offline.needsConnection')); return; }
    setSheet("photo");
  }
  function pickPhoto() {
    if (isOffline()) { showToast(t('offline.needsConnection')); return; }
    fileRef.current.click();
  }
  // ── expenses: one to the other list; import from a spreadsheet ────────────
  const moveExpense = (item) => moveOne(item, item.emoji || categoryOf(item.category).emoji);

  function pickSpreadsheet() { sheetFileRef.current.value = ""; sheetFileRef.current.click(); }
  async function handleSpreadsheet(e) {
    const file = e.target.files[0];
    if (!file) return;
    setImportState({ step: "reading" });
    try {
      const sheets = await readSheets(file);
      if (!sheets.length) { setImportState({ step: "error", code: "empty" }); return; }
      // An Excel file with several tabs ("Me", "Family"): ask which one
      if (sheets.length > 1) { setImportState({ step: "pickSheet", sheets }); return; }
      await importRows(sheets[0].rows);
    } catch (err) {
      setImportState({ step: "error", code: err?.code === "size" || err?.code === "format" ? err.code : "read" });
    }
  }
  // override: the columns the person picked in the preview ({ name, amount, date })
  async function importRows(rows, override = null) {
    setImportState({ step: "reading" });
    const labels = Object.fromEntries(Object.keys(CATEGORY_BY_ID).map((id) => [id, t("cat." + id)]));
    const res = toExpenses(rows, { existing: items, defaultCurrency: currency, labels, override });
    const mapping = { raw: rows, columns: res.columns || [], cols: res.cols || {} };
    if (res.error) { setImportState({ step: "error", code: res.error, ...mapping }); return; }
    if (!res.rows.length) { setImportState({ step: "error", code: res.skipped.duplicates ? "allThere" : "empty", ...mapping }); return; }
    // Spendings we couldn't place: Lola, in batches of SORT_BATCH names
    const unknown = [...new Set(res.rows.filter((r) => !r.category).map((r) => r.name))].slice(0, SORT_MAX);
    if (unknown.length && !isOffline()) {
      const batches = [];
      for (let i = 0; i < unknown.length; i += SORT_BATCH) batches.push(unknown.slice(i, i + SORT_BATCH));
      const map = {};
      for (let i = 0; i < batches.length; i++) {
        setImportState({ step: "sorting", done: i, of: batches.length });
        try {
          Object.assign(map, parseCategoryReply(await askOpenAI(categoryPrompt(batches[i]), 30 * batches[i].length + 200, "low")));
        } catch (err) {
          if (err?.code === "quota") break; // over the hourly limit: the rest stay Other
        }
      }
      res.rows.forEach((r) => { if (!r.category && map[r.name]) r.category = map[r.name]; });
    }
    res.rows.forEach((r) => { if (!r.category) r.category = "other"; });
    setImportState({ step: "preview", rows: res.rows, skipped: res.skipped, ...mapping });
  }
  // Several expenses read from one photo: the import list, ticked, already-added ones unticked
  function reviewPhotoExpenses(drafts) {
    const now = new Date().toISOString();
    const rows = drafts.map((d) => ({
      name: d.name, amount: d.amount, currency: d.currency, spent_at: d.spent_at || now,
      category: d.category || guessCategory(d.name), expense_type: d.expense_type,
    })).sort((a, b) => new Date(b.spent_at) - new Date(a.spent_at));
    const known = alreadyAdded(items);
    rows.forEach((r) => { r.dup = known(r); });
    setImportState({ step: "preview", source: "photo", rows, skipped: {} });
  }
  async function confirmImport(picked) {
    const rows = picked || importState?.rows || [];
    setImportState(null);
    if (!rows.length) return;
    await addMany(rows.map((r) => ({
      name: r.name, emoji: categoryOf(r.category).emoji,
      fields: { amount: r.amount, currency: r.currency, spent_at: r.spent_at, category: r.category, expense_type: r.expense_type || guessType(r.name, r.category), note: null },
    })));
    playPop("add");
    showToast(t('expenses.imported', { count: rows.length }));
  }

  function pickFromGallery() {
    if (isOffline()) { showToast(t('offline.needsConnection')); return; }
    galleryRef.current.click();
  }

  async function handleImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    setScanning(true);
    try {
      const url = await imageToDataUrl(file);
      const text = await askOpenAI([
        { type: "image_url", image_url: { url } },
        { type: "text", text: kind === "expenses" ? receiptPrompt(currency) : kind === "notes" ? notePhotoPrompt() : kind === "ideas" ? ideaPhotoPrompt() : kind === "recipes" ? recipePhotoPrompt() : photoPrompt(kind) },
      ], kind === "recipes" ? 2400 : 1000);
      if (kind === "recipes") {
        const r = parseRecipeReply(text);
        if (r) setRecipeDraft({ ...r, from: "photo" });
        else showToast(t('recipes.noneInPhoto'));
        return;
      }
      if (kind === "expenses") {
        // one receipt → the form; a screenshot with several lines → the list to tick and add
        let list = [];
        try {
          const clean = (text || "").replace(/```json|```/g, "");
          const arr = clean.match(/\[.*\]/s), obj = clean.match(/\{.*\}/s);
          list = arr ? JSON.parse(arr[0]) : obj ? [JSON.parse(obj[0])] : [];
          if (!Array.isArray(list)) list = [];
        } catch { list = []; }
        const drafts = list.map((x) => toDraft(x, { kind: "photo" })).filter((d) => d && d.amount > 0 && d.name);
        if (drafts.length > 1) { reviewPhotoExpenses(drafts); return; }
        const draft = drafts[0] || toDraft(list[0], { kind: "photo" });
        if (draft) setExpenseDraft(draft);
        else { showToast(t('expenses.photoNoAmount')); setExpenseDraft({ source: { kind: "photo" } }); }
        return;
      }
      if (kind === "ideas") {
        const idea = parseIdea(text);
        if (idea) setIdeaDraft({ ...idea, source: { kind: "photo" } });
        else showToast(t('list.noItemsFound'));
        return;
      }
      if (kind === "notes") {
        const note = parseNote(text);
        if (note) setEditingNote({ ...note, source: { kind: "photo" } });
        else showToast(t('list.noItemsFound'));
        return;
      }
      const parsed = parseItems(text);
      if (parsed.length === 0) {
        showToast(t('list.noItemsFound'));
      } else {
        parsed.forEach(item => addItem(item.name, item.qty || ""));
        showToast(t('list.addedItems', { count: parsed.length }));
      }
    } catch (err) {
      console.error(err);
      if (err.code !== "quota") showToast(t('list.couldntRead'));
    } finally {
      setScanning(false);
    }
  }

  const todo = listItems.filter(i => !i.done);
  const done = listItems.filter(i => i.done);
  const booting = loading && items.length === 0;
  const compactTitle = !kind
    ? (page === "settings" ? t('settings.title') : page === "overview" ? t('overview.title') : t('home.title'))
    : { list: t(`kinds.${kind}.name`), history: t(`kinds.${kind}.historyTitle`), settings: t('settings.title') }[page];

  const toastEl = toast ? <div className="toast" key={toast.key} role="status">{toast.msg}</div> : null;

  if (!authReady) return (
    <div className="splash">{toastEl}<span className="splash-mark" aria-label="Listas"><LogoMark size={88} /></span></div>
  );

  if (!user) return <>{toastEl}<AuthScreen produce={LOGIN_PRODUCE} onOAuth={login} /></>;

  // Opened a "reset your password" link: choose the new one first
  if (recovering) return <>{toastEl}<NewPasswordScreen showToast={showToast} onDone={() => setRecovering(false)} /></>;

  // Signed in but not in a family yet: start one or join one (an invite link lands here too)
  if (fam.status === "loading" && !fam.family) return <div className="splash" />;
  if (fam.status === "none" || fam.status === "none-offline") return (
    <div className="app no-tabs">
      {toastEl}
      <FamilySetup user={user} fam={fam} invite={invite}
        onDropInvite={() => { dropInvite(); setInvite(null); }} showToast={showToast} />
    </div>
  );

  const busyText = scanning || interpreting ? t('list.aiReading') : null;
  const showComposer = kind && page === "list" && !(kind === "holidays" && !hdayPlaces.length);
  const KindGlyph = kind ? KIND_ICON[kind] : null;

  return (
    <div className={"app" + (showComposer ? " has-composer" : "") + (!kind ? " no-tabs" : "")}>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={handleImage} />
      <input ref={galleryRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleImage} />
      <input ref={sheetFileRef} type="file" accept=".csv,.tsv,.txt,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style={{ display: "none" }} onChange={handleSpreadsheet} data-testid="sheet-file" />

      <div className="confetti" aria-hidden>
        {confetti.map(c => (
          <i key={c.id} style={{
            width: 9, height: 9, background: c.color, left: c.left + "vw",
            borderRadius: c.round ? "50%" : 2,
            animationDuration: c.dur + "s", animationDelay: c.delay + "s",
          }} />
        ))}
      </div>

      {toastEl}

      <div className={"compact-bar" + (scrolled && !kind && page !== "settings" ? " show" : "")} aria-hidden={!scrolled || !!kind}>
        <span className="title">{compactTitle}</span>
      </div>

      <main key={(kind || "home") + page}>
        {!kind && page === "overview" && (
          <OverviewPage scope={activeList} onToggleScope={toggleScope} summary={summary} onOpen={openKind}
            onLists={() => switchHome("list")} onStats={openStatsFromToday} currency={currency} />
        )}
        {!kind && page === "list" && (
          <HomePage scope={activeList} onToggleScope={toggleScope} summary={summary} onOpen={openKind} onSettings={openHomeSettings}
            onOverview={() => switchHome("overview")} currency={currency}
            photos={photos} photosVer={photosVer} onPhotoMissing={fillThumbs} />
        )}
        {kind && page === "list" && !["notes", "expenses", "birthdays", "holidays", "ideas", "recipes"].includes(kind) && (
          <ListPage
            kind={kind}
            activeList={activeList} onToggleScope={toggleScope}
            items={listItems} todo={todo} done={done} booting={booting}
            toggle={toggle} deleteItem={deleteItem}
            newItemId={newItemId} removingId={removingId}
            onMore={() => setSheet("more")} onBack={goBack}
            onTemplate={handleTemplate}
            onNewList={clearAll}
            onNewTrip={isTravel ? () => setTripEdit({}) : undefined}
            onSuggest={curTripObj ? () => setTripPlan(curTripObj) : undefined}
            tripHeader={isTravel && (curTripObj || listItems.length > 0 || trips.length > 0) ? (
              <TripCard trip={curTripObj} index={tripPages.indexOf(curTrip)} count={tripPages.length}
                onPrev={() => pickTrip(tripPages[tripPages.indexOf(curTrip) - 1])}
                onNext={() => pickTrip(tripPages[tripPages.indexOf(curTrip) + 1])}
                items={listItems} done={done}
                onEdit={() => setTripEdit(curTripObj)} onAddDestination={() => setTripEdit({ assign: true })}
                onNewList={clearAll} />
            ) : null}
          />
        )}
        {kind === "notes" && page === "list" && (
          <NotesPage
            view={notesView}
            activeList={activeList} onToggleScope={toggleScope}
            items={items} booting={booting}
            onBack={goBack} onMore={() => setSheet("more")}
            onOpen={setEditingNote} onToggle={toggleNote} onDelete={deleteItem}
            removingId={removingId} newItemId={newItemId}
          />
        )}
        {kind === "expenses" && page === "list" && (
          <ExpensesPage
            activeList={activeList} onToggleScope={toggleScope}
            items={items} booting={booting} currency={currency}
            onBack={goBack} onMore={() => setSheet("more")}
            onOpen={setExpenseDetail} onDelete={deleteItem} onStats={openStats}
            removingId={removingId} newItemId={newItemId}
          />
        )}
        {kind === "expenses" && page === "stats" && (
          <ExpenseStats items={items} currency={currency} onBack={goBack} onOpen={setExpenseDetail} />
        )}
        {kind === "birthdays" && page === "list" && (
          <BirthdaysPage
            items={items} booting={booting}
            onBack={goBack} onMore={() => setSheet("more")}
            onOpen={setBdayDetail} onDelete={deleteItem}
            removingId={removingId} newItemId={newItemId}
          />
        )}
        {kind === "holidays" && page === "list" && (
          <HolidaysPage
            places={hdayPlaces} entries={hday.entries} loading={booting || hday.loading}
            onBack={goBack} onMore={() => setSheet("more")}
            onOpen={setHdayDetail} onSetup={setPlaces}
          />
        )}
        {kind === "recipes" && page === "list" && (
          <RecipesPage
            activeList={activeList} onToggleScope={toggleScope}
            items={items} booting={booting}
            onBack={goBack} onMore={() => setSheet("more")}
            onOpen={(it) => setRecipeView({ recipe: recipeOf(it), item: it })}
            onFind={(q) => setRecipeSearch(q || "")} newItemId={newItemId}
          />
        )}
        {kind === "ideas" && page === "list" && (
          <IdeasPage
            activeList={activeList} onToggleScope={toggleScope}
            items={items} booting={booting} votes={ideaVotes}
            onBack={goBack} onMore={() => setSheet("more")}
            onOpen={setIdeaDetail} onVote={voteIdea} onDelete={deleteItem}
            removingId={removingId} newItemId={newItemId}
          />
        )}
        {kind === "ideas" && page === "history" && (
          <IdeasHistory activeList={activeList} items={items} votes={ideaVotes} onBack={goBack}
            onOpen={setIdeaDetail} onDelete={deleteItem} removingId={removingId} />
        )}
        {kind === "notes" && page === "history" && (
          <NotesHistory activeList={activeList} items={items} onBack={goBack}
            onOpen={setEditingNote} onToggle={toggleNote} onDelete={deleteItem}
            onClearDone={() => setSheet("clearDoneNotes")} removingId={removingId} view={notesView} />
        )}
        {kind && kind !== "notes" && kind !== "ideas" && page === "history" && <HistoryPage kind={kind} history={history} restoreList={restoreList} onBack={goBack} scope={activeList} onToggleScope={toggleScope} />}
        {page === "settings" && (
          <SettingsPage
            settings={settings} setSettings={setSettings} thumbsState={thumbsState}
            memory={[...memories.shopping, ...memories.travel, ...(memories.expenses || [])]}
            onClearHistory={() => setSheet("clearHistory")}
            onClearMemory={() => { setMemories({ shopping: [], travel: [], expenses: [] }); showToast(t('settings.memoryCleared')); }}
            user={user} logout={logout} activeList={activeList} showToast={showToast} fam={fam}
            onBack={goBack}
          />
        )}
      </main>

      {settings.lola && user && (lola
        ? <LolaPanel {...lola} who={assistant} levelRef={lolaLevel} onMute={lolaMute} onEnd={() => lolaRef.current?.end()} raised={!!showComposer} low={!kind} />
        : (page === "list" || page === "overview" || page === "stats") && !inputFocused &&
          <LolaButton onClick={talkToLola} who={assistant} raised={!!showComposer} low={!kind} />)}

      {showComposer && (
        <Composer
          kind={kind}
          input={input} setInput={setInput} onSubmit={addManual}
          onVoice={startVoice} listening={listening}
          onCamera={choosePhoto}
          busyText={busyText}
          suggestions={suggestions} onPickSuggestion={pickSuggestion}
          onFocusChange={setInputFocused} kbOpen={inputFocused}
          onOpenForm={() => (kind === "birthdays" ? setBdayDraft({}) : kind === "holidays" ? setDayDraft({}) : kind === "notes" ? setEditingNote({}) : kind === "ideas" ? setIdeaDraft({}) : setExpenseDraft({}))}
        />
      )}

      {kind && (
        <nav className={"tabbar" + (inputFocused ? " hidden" : "")}>
          {[
            { id: "list", icon: <KindGlyph />, label: t(`kinds.${kind}.name`) },
            // Expenses gets a Stats tab in the next milestone instead of History
            !["expenses", "birthdays", "holidays", "recipes"].includes(kind) && { id: "history", icon: kind === "notes" || kind === "ideas" ? <Icon.Archive /> : <Icon.Clock />, label: t(`kinds.${kind}.historyTitle`) },
            { id: "settings", icon: <Icon.Sliders />, label: t('nav.settings') },
          ].filter(Boolean).map(tab => (
            <button key={tab.id} onClick={() => goTab(tab.id)} aria-current={page === tab.id || (page === "stats" && tab.id === "list") ? "page" : undefined}>
              {tab.icon}{tab.label}
            </button>
          ))}
        </nav>
      )}

      {sheet === "more" && (
        <Sheet onClose={() => setSheet(null)} label={t('list.more')}>
          {(close) => (
            <>
              <div className="sheet-menu">
                {kind === "holidays" && <button className="menu-item" onClick={() => close(() => setSheet("places"))}><Icon.Flag />{t('holidays.places')}</button>}
                {kind !== "birthdays" && kind !== "holidays" && <button className="menu-item" onClick={() => close(pickFromGallery)}><Icon.Image />{kind === "expenses" ? t('expenses.fromGallery') : t('list.fromGallery')}</button>}
                {kind === "expenses" && <button className="menu-item" onClick={() => close(pickSpreadsheet)}><Icon.Table />{t('expenses.importMenu')}</button>}
                {kind === "notes" && (
                  <button className="menu-item" onClick={() => close(() => { const v = notesView === "list" ? "cards" : "list"; setNotesView(v); saveNotesView(v); })}>
                    {notesView === "list" ? <Icon.Today /> : <Icon.List />}{notesView === "list" ? t('notes.viewCards') : t('notes.viewList')}
                  </button>
                )}
                {(kind === "holidays" ? hday.entries.length > 0 : items.length > 0) && <button className="menu-item" onClick={() => close(shareList)}><Icon.Share />{t('list.share')}</button>}
                {kind === "travel" && (
                  <>
                    <button className="menu-item" onClick={() => close(() => setTripEdit({}))}><Icon.Plus />{t('trips.newTrip')}</button>
                    {curTripObj && <button className="menu-item" onClick={() => close(() => setTripEdit(curTripObj))}><Icon.Pencil />{t('trips.editTrip')}</button>}
                    {curTripObj && <button className="menu-item" onClick={() => close(() => setTripPlan(curTripObj))}><Icon.Sparkle />{t('trips.suggest')}</button>}
                    <button className="menu-item" onClick={() => close(() => setSheet("templates"))}><Icon.Template />{t('travel.addTemplate')}</button>
                  </>
                )}
                {items.length > 0 && !K?.privateOnly && <button className="menu-item" onClick={() => close(() => setSheet("move"))}>
                  {activeList === "my" ? <Icon.People /> : <Icon.Person />}
                  {activeList === "my" ? t('list.moveToFamily') : t('list.copyToMine')}
                </button>}
                {!["expenses", "birthdays", "holidays", "notes", "ideas", "recipes"].includes(kind) && listItems.length > 0 && !curTripObj && (
                  <button className="menu-item destructive" onClick={() => close(() => setSheet("clear"))}>
                    {kind === "notes" ? <Icon.Archive /> : <Icon.Broom />}{t(`kinds.${kind}.clearAction`)}
                  </button>
                )}
                {/* destructive, so always the last item */}
                {kind === "expenses" && items.length > 0 && <button className="menu-item danger" onClick={() => close(() => setSheet("bulkDelete"))}><Icon.Trash />{t('expenses.bulkMenu')}</button>}
                {kind === "recipes" && items.length > 0 && <button className="menu-item danger" onClick={() => close(() => setSheet("deleteRecipes"))}><Icon.Trash />{t('recipes.deleteAll')}</button>}
                {curTripObj && <button className="menu-item danger" onClick={() => close(() => setTripDel(curTripObj))}><Icon.Trash />{t('trips.deleteTrip')}</button>}
              </div>
              <button className="btn plain" onClick={() => close()}>{t('clear.cancel')}</button>
            </>
          )}
        </Sheet>
      )}

      {tripEdit && (() => {
        const edit = tripEdit;
        return <TripSheet trip={edit.id ? edit : null} onClose={() => setTripEdit(null)}
          onSave={(f) => saveTrip(edit, f)} onDelete={edit.id ? () => setTripDel(edit) : undefined} />;
      })()}
      {tripPlan && (
        <TripPlanSheet trip={tripPlan} have={items.filter((i) => i.trip_id === tripPlan.id).map((i) => i.name)}
          onClose={() => setTripPlan(null)} onAsk={tripAsk} onAdd={tripAdd} />
      )}
      {tripDel && (
        <ConfirmSheet
          onClose={() => setTripDel(null)}
          emoji="🗑️"
          title={t('trips.deleteTitle', { place: tripDel.destination })}
          body={t('trips.deleteSub')}
          confirmLabel={t('trips.deleteConfirm')}
          cancelLabel={t('clear.cancel')}
          tone="danger"
          onConfirm={() => removeTrip(tripDel)}
        />
      )}

      {sheet === "photo" && (
        <Sheet onClose={() => setSheet(null)} label={t('list.photoTitle')}>
          {(close) => (
            <>
              <div className="sheet-menu">
                <button className="menu-item" onClick={() => close(pickPhoto)}><Icon.Camera />{t('list.takePhoto')}</button>
                <button className="menu-item" onClick={() => close(pickFromGallery)}><Icon.Image />{t('list.chooseGallery')}</button>
              </div>
              <button className="btn plain" onClick={() => close()}>{t('clear.cancel')}</button>
            </>
          )}
        </Sheet>
      )}

      {sheet === "templates" && (
        <Sheet onClose={() => setSheet(null)} label={t('travel.addTemplate')}>
          {(close) => (
            <>
              <div className="sheet-hero" style={{ paddingBottom: 12 }}><h3>{t('travel.addTemplate')}</h3></div>
              <TemplateChips onPick={(tpl) => close(() => handleTemplate(tpl))} />
              <button className="btn plain" style={{ marginTop: 16 }} onClick={() => close()}>{t('clear.cancel')}</button>
            </>
          )}
        </Sheet>
      )}

      {sheet === "move" && (
        <ConfirmSheet
          onClose={() => setSheet(null)}
          emoji={activeList === "my" ? "👨‍👩‍👧" : "👤"}
          title={activeList === "my" ? t('list.moveTitle') : t('list.copyTitle')}
          body={activeList === "my" ? t('list.moveSub') : t('list.copySub')}
          confirmLabel={activeList === "my" ? t('list.moveConfirm') : t('list.copyConfirm')}
          cancelLabel={t('clear.cancel')}
          onConfirm={activeList === "my" ? handleMoveToFamily : handleCopyToMyList}
        />
      )}

      {sheet === "clear" && (
        <ConfirmSheet
          onClose={() => setSheet(null)}
          emoji={kind === "notes" ? "🗃️" : "🧾"}
          title={t(`kinds.${kind}.clearTitle`)}
          body={activeList === "my" ? t('clear.subtitleMy') : t('clear.subtitleFamily')}
          confirmLabel={kind === "notes" ? t(`kinds.notes.clearAction`) : t('clear.confirm')}
          cancelLabel={t('clear.cancel')}
          onConfirm={clearAll}
        />
      )}

      {sheet === "clearHistory" && (
        <ConfirmSheet
          onClose={() => setSheet(null)}
          emoji="🗑️"
          title={t('settings.clearHistoryConfirm')}
          body={t('settings.clearHistorySub')}
          confirmLabel={t('settings.clearHistoryAction')}
          cancelLabel={t('settings.cancel')}
          onConfirm={handleClearHistory}
          tone="danger"
        />
      )}

      {expenseDetail && (
        <ExpenseDetail
          item={items.find(i => i.id === expenseDetail.id) || expenseDetail}
          onClose={() => setExpenseDetail(null)}
          onEdit={(it) => setExpenseDraft(it)}
          onDelete={deleteItem}
          onMove={moveExpense}
          scope={activeList}
        />
      )}
      {sheet === "deleteRecipes" && (
        <ConfirmSheet onClose={() => setSheet(null)} emoji="🗑️" tone="danger"
          title={t('recipes.deleteAllTitle', { count: items.length })}
          body={activeList === "family" ? t('recipes.deleteAllFamily') : t('recipes.deleteAllMine')}
          confirmLabel={t('recipes.deleteAll')} cancelLabel={t('settings.cancel')}
          onConfirm={() => { const ids = items.map((i) => i.id); deleteMany(ids); showToast(t('recipes.deletedAll', { count: ids.length })); }} />
      )}
      {sheet === "bulkDelete" && (
        <BulkDeleteSheet items={items} scope={activeList} currency={currency} onClose={() => setSheet(null)}
          onConfirm={(ids) => { deleteMany(ids); showToast(t('expenses.bulkDone', { count: ids.length })); }} />
      )}
      {importState && (
        <ImportSheet state={importState} scope={activeList} onClose={() => setImportState(null)}
          onConfirm={confirmImport} onPickAgain={pickSpreadsheet}
          onPickSheet={(sheet) => importRows(sheet.rows).catch(() => setImportState({ step: "error", code: "read" }))}
          onColumns={(override) => importRows(importState.raw, override).catch(() => setImportState({ step: "error", code: "read" }))} />
      )}
      {(expenseDraft || expenseQueue.length > 0) && (() => {
        const d = expenseDraft || expenseQueue[0];
        const inQueue = !expenseDraft && expenseQueue.length > 0;
        return (
          <ExpenseEditor
            key={(d.id || "") + JSON.stringify(d) + expenseQueue.length}
            draft={d}
            defaultCurrency={currency}
            progress={inQueue && queueTotal > 1 ? { n: queueTotal - expenseQueue.length + 1, total: queueTotal } : null}
            onClose={() => { if (inQueue) setTimeout(nextInQueue, 240); else setExpenseDraft(null); }}
            onSave={saveExpense}
            onDelete={deleteItem}
          />
        );
      })()}
      {invite && fam.family && (
        <JoinPrompt code={invite} fam={fam} showToast={showToast}
          onClose={() => { dropInvite(); setInvite(null); }} />
      )}
      {sheet === "places" && (
        <PlacesSheet places={hdayPlaces} opts={hdayOpts} onClose={() => setSheet(null)} onSave={(p, o) => { setPlaces(p, o); showToast(t('holidays.placesSaved')); }} />
      )}
      {hdayDetail && (
        <HolidayDetail
          entry={hdayDetail} places={hdayPlaces}
          onClose={() => setHdayDetail(null)}
          onCalendar={holidayCalendar}
          onEdit={(it) => setDayDraft(it)}
          onDelete={deleteItem}
          onAsk={isOffline() ? null : askOpenAI}
        />
      )}
      {dayDraft && (
        <DayEditor key={dayDraft.id || "new"} draft={dayDraft} onClose={() => setDayDraft(null)} onSave={saveDay} onDelete={deleteItem} />
      )}
      {bdayDetail && (
        <BirthdayDetail
          item={items.find(i => i.id === bdayDetail.id) || bdayDetail}
          onClose={() => setBdayDetail(null)}
          onEdit={(it) => setBdayDraft(it)}
          onDelete={deleteItem}
          onCalendar={calendarFor}
        />
      )}
      {(bdayDraft || bdayQueue.length > 0) && (() => {
        const d = bdayDraft || bdayQueue[0];
        const inQueue = !bdayDraft && bdayQueue.length > 0;
        return (
          <BirthdayEditor
            key={(d.id || "") + JSON.stringify(d) + bdayQueue.length}
            draft={d}
            progress={inQueue && queueTotal > 1 ? { n: queueTotal - bdayQueue.length + 1, total: queueTotal } : null}
            onClose={() => { if (inQueue) setTimeout(() => setBdayQueue((q) => q.slice(1)), 240); else setBdayDraft(null); }}
            onSave={saveBirthday}
            onDelete={deleteItem}
          />
        );
      })()}
      {ideaDetail && (
        <IdeaDetail
          idea={items.find(i => i.id === ideaDetail.id) || ideaDetail}
          votes={ideaVotes} members={members} family={activeList === "family"}
          onClose={() => setIdeaDetail(null)}
          onStage={setIdeaStage}
          onEdit={(it) => setIdeaDraft(it)}
          onDelete={deleteItem}
          onPlan={(it) => setPlanIdea(it)}
        />
      )}
      {recipeSearch !== null && (
        <RecipeSearch initial={recipeSearch} lang={lang.slice(0, 2)} onClose={() => setRecipeSearch(null)}
          onPick={(r) => (r.recipe ? setRecipeView({ recipe: r.recipe }) : importFromUrl(r.url))}
          onImportUrl={importFromUrl}
          onWriteOwn={(q) => setRecipeDraft({ title: q && !findUrl(q) ? q.charAt(0).toUpperCase() + q.slice(1) : "" })} />
      )}
      {recipeView && (
        <RecipeView key={"view-" + (recipeView.item?.id || recipeView.recipe.source?.url || recipeView.recipe.title)}
          recipe={recipeView.recipe} saved={!!recipeView.item}
          onClose={() => setRecipeView(null)}
          estimating={estimating === viewKey(recipeView)}
          onSave={async (r) => { const row = await saveRecipe(r); if (row) { setRecipeView({ recipe: recipeOf(row), item: row }); setRecipeSearch(null); } }}
          onEdit={() => setRecipeDraft({ ...recipeView.recipe, id: recipeView.item.id, item: recipeView.item })}
          onDelete={() => { const id = recipeView.item.id; setRecipeView(null); deleteItem(id); }}

          onShopping={recipeToShopping} />
      )}
      {recipeDraft && (
        <RecipeEditor key={"edit-" + (recipeDraft.id || "new")} draft={recipeDraft} onClose={() => setRecipeDraft(null)}
          scope={activeList}
          onMove={recipeDraft.id && !K?.privateOnly ? () => {
            const it = items.find((i) => i.id === recipeDraft.id) || recipeDraft.item;
            if (activeList === "my") setRecipeView(null);
            moveOne(it);
          } : null}
          onSave={async (r) => {
            const { item, from, id, ...rest } = r; // eslint-disable-line no-unused-vars
            const merged = { ...(item ? recipeOf(item) : {}), ...rest };
            const row = await saveRecipe(merged, item);
            if (row) setRecipeView({ recipe: recipeOf(row), item: row });
            setRecipeSearch(null);
          }} />
      )}
      {recipeReading && <div className="recipe-reading" role="status"><span className="spinner" aria-hidden />{t('recipes.reading')}</div>}
      {ideaDraft && (
        <IdeaEditor key={ideaDraft.id || JSON.stringify(ideaDraft)} draft={ideaDraft}
          onClose={() => setIdeaDraft(null)} onSave={saveIdea} onDelete={deleteItem} />
      )}
      {planIdea && (
        <PlanSheet idea={planIdea} onClose={() => setPlanIdea(null)} onAsk={planAsk} onAdd={planAdd} />
      )}
      {sheet === "clearDoneNotes" && (
        <ConfirmSheet onClose={() => setSheet(null)} emoji="🗃️"
          title={t('notes.clearDoneTitle')} body={t('notes.clearDoneSub')}
          cancelLabel={t('clear.cancel')} confirmLabel={t('notes.clearDone')} tone="danger"
          onConfirm={clearDoneNotes} />
      )}
      {editingNote && (
        <NoteEditor
          key={editingNote.id || JSON.stringify(editingNote)}
          note={editingNote}
          onClose={() => setEditingNote(null)}
          onSave={saveNote}
          onDelete={deleteItem}
          onMove={editingNote.id && !K?.privateOnly ? moveOne : null}
          scope={activeList}
        />
      )}
    </div>
  );
}
