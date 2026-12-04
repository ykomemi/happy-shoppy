import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useShoppingList } from './useShoppingList';
import { THEMES, applyTheme } from "./theme";
import { getEmoji } from "./emoji";
import { Icon } from "./ui/icons";
import { ListPage, Composer } from "./ui/ListPage";
import { HistoryPage } from "./ui/HistoryPage";
import { SettingsPage } from "./ui/SettingsPage";
import { Sheet, ConfirmSheet } from "./ui/Sheet";
import "./styles.css";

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

const LOGIN_PRODUCE = [
  { e: "🍅", top: "9%", left: "8%", d: 0.05, r: -12 },
  { e: "🥖", top: "6%", left: "58%", d: 0.15, r: 18 },
  { e: "🍋", top: "20%", left: "34%", d: 0.25, r: -6 },
  { e: "🥑", top: "24%", left: "76%", d: 0.35, r: 10 },
  { e: "🧀", top: "34%", left: "12%", d: 0.45, r: 8 },
  { e: "🥛", top: "38%", left: "54%", d: 0.55, r: -14 },
];

// ─── APP ─────────────────────────────────────────────────────────────────────
export default function App() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState("list");
  const [activeList, setActiveList] = useState(() => load("activeList", "family"));
  const [settings, setSettings] = useState(() => load("shopSettings", { theme: "default", historyLimit: 3, language: "en" }));
  const [memory, setMemory] = useState(() => load("shopMemory", []));
  const [input, setInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const {
    user, authReady, loading, items, history,
    addItem: dbAddItem, toggleItem, deleteItem: dbDeleteItem,
    clearItems, clearHistory, restoreHistory, addItemToFamily, login, logout
  } = useShoppingList(activeList);
  const [listening, setListening] = useState(false);
  const [toast, setToast] = useState(null);
  const [newItemId, setNewItemId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const [confetti, setConfetti] = useState([]);
  const [sheet, setSheet] = useState(null); // "more" | "clear" | "move" | "clearHistory"
  const [interpreting, setInterpreting] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const fileRef = useRef();
  const toastTimer = useRef();
  const voiceRef = useRef(null);
  const voiceTimer = useRef(null);

  const T = THEMES[settings.theme] || THEMES.default;

  useEffect(() => { applyTheme(T); }, [settings.theme]);
  useEffect(() => { persist("shopSettings", settings); }, [settings]);
  useEffect(() => { persist("shopMemory", memory); }, [memory]);

  useEffect(() => {
    if (settings.language) i18n.changeLanguage(settings.language);
    document.documentElement.lang = settings.language || "en";
  }, [settings.language]);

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

  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  const prevAllDone = useRef(false);
  useEffect(() => {
    const total = items.length;
    const doneCount = items.filter(i => i.done).length;
    const allDone = total > 0 && doneCount === total;
    if (allDone && !prevAllDone.current) triggerConfetti();
    prevAllDone.current = allDone;
  }, [items]);

  const suggestions = input.length >= 2
    ? memory.filter(m => m.toLowerCase().includes(input.toLowerCase())).slice(0, 15)
    : [];

  function showToast(msg) {
    setToast({ msg, key: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  }

  function triggerConfetti() {
    const colors = [T.accent, T.accent2, T.tag, "#34C759", "#FF9F0A"];
    const pieces = Array.from({ length: 60 }, (_, i) => ({
      id: i, color: colors[i % colors.length],
      left: Math.random() * 100, delay: Math.random() * 0.6,
      dur: 1.8 + Math.random() * 1.5, round: Math.random() > 0.5,
    }));
    setConfetti(pieces);
    showToast(t('completion'));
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
    const emoji = getEmoji(trimmed);
    const data = await dbAddItem(trimmed, qty, emoji);
    setMemory(prev => [trimmed, ...prev.filter(m => m.toLowerCase() !== trimmed.toLowerCase())].slice(0, 100));
    if (data?.id) {
      setNewItemId(data.id);
      setTimeout(() => setNewItemId(null), 600);
    }
    playPop("add");
  }

  function addManual() {
    if (!input.trim()) return;
    addItem(input);
    setInput("");
  }

  function pickSuggestion(s) {
    addItem(s);
    setInput("");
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

  async function clearAll() {
    await clearItems(settings.historyLimit);
    showToast(t('clear.savedToHistory'));
  }

  async function restoreList(entry) {
    await restoreHistory(entry);
    setPage("list");
    showToast(t('history.restored'));
  }

  function switchList(list) {
    setActiveList(list);
    persist("activeList", list);
  }

  async function handleMoveToFamily() {
    const snapshot = [...items];
    await Promise.all(snapshot.map(item =>
      addItemToFamily(item.name, item.qty || '', item.emoji || '🛒')
    ));
    persist("myListItems", []);
    switchList("family");
    showToast(t('list.moved'));
  }

  function handleCopyToMyList() {
    const copy = items.map((item, i) => ({
      id: `my-${Date.now()}-${i}`,
      name: item.name,
      qty: item.qty || '',
      emoji: item.emoji || '🛒',
      done: false,
      added_by: item.added_by || 'Someone',
      created_at: new Date().toISOString(),
    }));
    persist("myListItems", copy);
    switchList("my");
    showToast(t('list.copiedToMine'));
  }

  async function handleClearHistory() {
    await clearHistory();
    showToast(t('settings.historyCleared'));
  }

  function shareList() {
    const todo = items.filter(i => !i.done);
    const done = items.filter(i => i.done);
    const title = activeList === "family" ? t('list.family') : t('list.myList');
    let text = T.icon + " " + title + "\n\n";
    if (todo.length) text += todo.map(i => i.emoji + " " + i.name + (i.qty ? " – " + i.qty : "")).join("\n");
    if (done.length) text += "\n\n✅ " + t('list.inCart') + ":\n" + done.map(i => "✓ " + i.name).join("\n");
    if (navigator.share) {
      navigator.share({ title, text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text).then(() => showToast(t('list.copied'))).catch(() => showToast(t('list.couldntCopy')));
    }
  }

  async function interpretVoice(transcript) {
    setInterpreting(true);
    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + import.meta.env.VITE_OPENAI_API_KEY,
        },
        body: JSON.stringify({
          model: "gpt-4o",
          max_tokens: 500,
          messages: [{ role: "user", content:
            "You are a multilingual shopping list assistant working in Barcelona, Spain. The user just spoke and the speech recognition captured: \"" + transcript + "\"\n\n" +
            "The user may have spoken in English, Spanish, Catalan, or a natural mix of all three (very common in Barcelona).\n\n" +
            "Your job:\n" +
            "- Extract ALL items that could be bought in a supermarket\n" +
            "- Understand quantities in any language (dos, two, dues, 2)\n" +
            "- Handle brand names (Cola Cao, Fairy, Mercadona brand, etc)\n" +
            "- If a word sounds like a product even if misspelled by speech recognition, include it\n\n" +
            "IMPORTANT: Return item names in the SAME language the user spoke them. Do not translate. If they said 'llet' keep 'llet', if they said 'leche' keep 'leche', if they said 'milk' keep 'milk'. The app will handle display.\n\n" +
            "Return ONLY valid JSON, no markdown, no explanation:\n" +
            "[{\"name\":\"item name\",\"qty\":\"quantity or empty string\"}]\n\n" +
            "If nothing shopping-related was detected return: []"
          }],
        }),
      });
      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || "[]";
      let parsed = [];
      try {
        const clean = text.replace(/```json|```/g, "").trim();
        const match = clean.match(/\[.*\]/s);
        parsed = JSON.parse(match ? match[0] : clean);
      } catch(e) {
        console.error("Parse error:", text);
        parsed = [];
      }
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsed.forEach(item => addItem(item.name, item.qty || ""));
        showToast(t('list.addedItems', { count: parsed.length }));
      } else {
        showToast(t('list.noItemsFound'));
      }
    } catch (err) {
      console.error(err);
      showToast(t('list.couldntRead'));
    } finally {
      setInterpreting(false);
    }
  }

  function startVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { showToast(t('list.voiceNotSupported')); return; }
    if (listening) { try { voiceRef.current?.stop(); } catch {} return; }
    const recognition = new SR();
    voiceRef.current = recognition;
    recognition.lang = "es-ES";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onstart = () => { setListening(true); if (navigator.vibrate) navigator.vibrate(10); };
    recognition.onend = () => { setListening(false); clearTimeout(voiceTimer.current); };
    recognition.onerror = () => { setListening(false); showToast(t('list.voiceNotSupported')); };
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim();
      interpretVoice(transcript);
    };
    try {
      recognition.start();
      voiceTimer.current = setTimeout(() => { try { recognition.stop(); } catch {} }, 5000);
    } catch { showToast(t('list.voiceNotSupported')); }
  }

  async function handleImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    setScanning(true);
    try {
      const base64 = await fileToBase64(file);
      const mediaType = file.type || "image/jpeg";
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + import.meta.env.VITE_OPENAI_API_KEY,
        },
        body: JSON.stringify({
          model: "gpt-4o", max_tokens: 1000,
          messages: [{ role: "user", content: [
            { type: "image_url", image_url: { url: "data:" + mediaType + ";base64," + base64 } },
            { type: "text", text: 'Extract any shopping list items from this image. Return ONLY a JSON array, no markdown, no explanation. Each object: {"name":"item name","qty":"quantity if visible else empty string"}. Example: [{"name":"Milk","qty":"2L"},{"name":"Bread","qty":""}]. If nothing found return [].' }
          ]}]
        })
      });
      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || "[]";
      const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
      if (!Array.isArray(parsed) || parsed.length === 0) {
        showToast(t('list.noItemsFound'));
      } else {
        parsed.forEach(item => addItem(item.name, item.qty || ""));
        showToast(t('list.addedItems', { count: parsed.length }));
      }
    } catch (err) {
      console.error(err);
      showToast(t('list.couldntRead'));
    } finally {
      setScanning(false);
    }
  }

  const todo = items.filter(i => !i.done);
  const done = items.filter(i => i.done);
  const listTitle = activeList === "family" ? t('list.family') : t('list.myList');
  const pageTitles = { list: listTitle, history: t('history.title'), settings: t('settings.title') };
  const booting = loading && items.length === 0;

  const toastEl = toast ? <div className="toast" key={toast.key} role="status">{toast.msg}</div> : null;

  if (!authReady) return (
    <div className="splash">{toastEl}<span>{T.icon}</span></div>
  );

  if (!user) return (
    <div className="login">
      <div className="login-produce" aria-hidden>
        {LOGIN_PRODUCE.map((p, i) => (
          <span key={i} style={{ top: p.top, left: p.left, animationDelay: p.d + "s", rotate: p.r + "deg" }}>{p.e}</span>
        ))}
      </div>
      <div className="login-copy">
        <h1>{t('appTitle')}</h1>
        <p>{t('login.tagline')}</p>
      </div>
      <div>
        <button className="google-btn" onClick={login}>
          <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
          </svg>
          {t('login.continue')}
        </button>
        <small>{t('login.footnote')}</small>
      </div>
    </div>
  );

  const busyText = scanning || interpreting ? t('list.aiReading') : null;

  return (
    <div className={"app" + (page === "list" ? " has-composer" : "")}>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleImage} />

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

      <div className={"compact-bar" + (scrolled ? " show" : "")} aria-hidden={!scrolled}>
        <span className="title">{pageTitles[page]}</span>
      </div>

      <main key={page}>
        {page === "list" && (
          <ListPage
            activeList={activeList} switchList={switchList}
            items={items} todo={todo} done={done} booting={booting}
            toggle={toggle} deleteItem={deleteItem}
            newItemId={newItemId} removingId={removingId}
            doneOpen={doneOpen} setDoneOpen={setDoneOpen}
            onShare={shareList} onMore={() => setSheet("more")}
          />
        )}
        {page === "history" && <HistoryPage history={history} restoreList={restoreList} />}
        {page === "settings" && (
          <SettingsPage
            settings={settings} setSettings={setSettings}
            history={history} memory={memory}
            onClearHistory={() => setSheet("clearHistory")}
            onClearMemory={() => { setMemory([]); showToast(t('settings.memoryCleared')); }}
            user={user} logout={logout} activeList={activeList}
          />
        )}
      </main>

      {page === "list" && (
        <Composer
          input={input} setInput={setInput} onSubmit={addManual}
          onVoice={startVoice} listening={listening}
          onCamera={() => fileRef.current.click()}
          busyText={busyText}
          suggestions={suggestions} onPickSuggestion={pickSuggestion}
          onFocusChange={setInputFocused} kbOpen={inputFocused}
        />
      )}

      <nav className={"tabbar" + (inputFocused ? " hidden" : "")}>
        {[
          { id: "list", icon: <Icon.List />, label: t('nav.list') },
          { id: "history", icon: <Icon.Clock />, label: t('nav.history') },
          { id: "settings", icon: <Icon.Sliders />, label: t('nav.settings') },
        ].map(tab => (
          <button key={tab.id} onClick={() => setPage(tab.id)} aria-current={page === tab.id ? "page" : undefined}>
            {tab.icon}{tab.label}
          </button>
        ))}
      </nav>

      {sheet === "more" && (
        <Sheet onClose={() => setSheet(null)} label={t('list.more')}>
          {(close) => (
            <>
              <div className="sheet-menu">
                <button className="menu-item" onClick={() => close(shareList)}><Icon.Share />{t('list.share')}</button>
                <button className="menu-item" onClick={() => close(() => setSheet("move"))}>
                  {activeList === "my" ? <Icon.People /> : <Icon.Person />}
                  {activeList === "my" ? t('list.moveToFamily') : t('list.copyToMine')}
                </button>
                <button className="menu-item destructive" onClick={() => close(() => setSheet("clear"))}><Icon.Broom />{t('list.clearAndSave')}</button>
              </div>
              <button className="btn plain" onClick={() => close()}>{t('clear.cancel')}</button>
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
          emoji="🧾"
          title={t('clear.title')}
          body={activeList === "my" ? t('clear.subtitleMy') : t('clear.subtitleFamily')}
          confirmLabel={t('clear.confirm')}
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
    </div>
  );
}
