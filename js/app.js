import * as db from "./db.js";
import { md, esc, plain } from "./md.js";
import * as srs from "./srs.js";
import * as ai from "./ai.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const view = $("#view");

// ---------------------------------------------------------------- Icons
const svg = (p, extra = "") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
const ICON = {
  home: svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  notes: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>'),
  cards: svg('<rect x="3" y="7" width="14" height="14" rx="2.5"/><path d="M7 3h11a3 3 0 0 1 3 3v11"/>'),
  chat: svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.2A2.5 2.5 0 0 1 4 13.5z"/><path d="M12 6.5v5M9.5 9h5"/>'),
  more: svg('<circle cx="12" cy="8" r="3.2"/><path d="M5 20.5c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  send: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  stop: svg('<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  star: svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
  starFill: svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor"/>'),
  sparkle: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  dots: svg('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
  quiz: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
};

// ---------------------------------------------------------------- Hilfen
let cleanups = [];
const addCleanup = (fn) => cleanups.push(fn);
function runCleanups() {
  for (const fn of cleanups) { try { fn(); } catch { /* egal */ } }
  cleanups = [];
}

function objectURL(blob) {
  const url = URL.createObjectURL(blob);
  addCleanup(() => URL.revokeObjectURL(url));
  return url;
}

const mapBy = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function yesterdayKey() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }

function fmtDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (dayKey(d) === dayKey()) return "heute";
  if (dayKey(d) === yesterdayKey()) return "gestern";
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

function go(hash, replace = false) {
  if (replace) { history.replaceState(null, "", hash); route(); }
  else location.hash = hash;
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 2800);
}

function page({ title, back, actions = "", body, cls = "" }) {
  view.innerHTML = `
    <header class="topbar">
      ${back ? `<a class="icon-btn back" href="${back}" aria-label="Zurück">${ICON.back}</a>` : `<span class="topbar-spacer"></span>`}
      <h1>${esc(title)}</h1>
      <div class="topbar-actions">${actions}</div>
    </header>
    <div class="content ${cls}">${body}</div>`;
  window.scrollTo(0, 0);
}

function emptyState(title, text, href, label) {
  return `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${href ? `<a class="btn primary" href="${href}">${esc(label)}</a>` : ""}</div>`;
}

function spinner(text = "Einen Moment …") {
  return `<div class="loading"><div class="spin"></div><p>${esc(text)}</p></div>`;
}

// ---------------------------------------------------------------- Dialoge
function openSheet(html, { onMount, onClose } = {}) {
  const root = document.createElement("div");
  root.className = "sheet-backdrop";
  root.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add("open"));
  let closed = false;
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    root.classList.remove("open");
    setTimeout(() => root.remove(), 220);
    onClose?.();
  };
  root.addEventListener("click", (e) => {
    if (e.target === root || e.target.closest("[data-close]")) close();
  });
  addCleanup(close);
  onMount?.(root.querySelector(".sheet"), close);
  return close;
}

function confirmBox(text, okLabel = "OK", danger = false) {
  return new Promise((resolve) => {
    let answered = false;
    openSheet(
      `<p class="sheet-text">${esc(text)}</p>
       <div class="btn-row"><button class="btn" data-close>Abbrechen</button>
       <button class="btn ${danger ? "danger" : "primary"}" data-ok>${esc(okLabel)}</button></div>`,
      {
        onMount: (el, close) => { $("[data-ok]", el).onclick = () => { answered = true; resolve(true); close(); }; },
        onClose: () => { if (!answered) resolve(false); },
      },
    );
  });
}

function showImage(url) {
  const o = document.createElement("div");
  o.className = "viewer";
  o.innerHTML = `<img src="${url}" alt=""><button class="icon-btn viewer-close" aria-label="Schließen">${ICON.x}</button>`;
  o.onclick = () => o.remove();
  document.body.appendChild(o);
  addCleanup(() => o.remove());
}

// ---------------------------------------------------------------- Bilder
async function resizeImage(file, max = 1600) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { bmp = await createImageBitmap(file); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d").drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Bild konnte nicht verarbeitet werden."))), "image/jpeg", 0.85));
}

function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res({ mediaType: blob.type || "image/jpeg", data: String(r.result).split(",")[1] });
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

async function noteImagesBase64(note) {
  const out = [];
  for (const id of note.imageIds || []) {
    const img = await db.get("images", id);
    if (img) out.push(await blobToBase64(img.blob));
  }
  return out;
}

async function hydrateThumbs(root = view) {
  for (const el of $$("[data-thumb]", root)) {
    const img = await db.get("images", el.dataset.thumb);
    if (img) el.style.backgroundImage = `url(${objectURL(img.blob)})`;
  }
}

// ---------------------------------------------------------------- Profil & Statistik
const getProfile = () => db.getKV("profile", { name: "", grade: "", school: "" });

async function getSubjects() {
  return (await db.all("subjects")).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

async function getStats() {
  const s = await db.getKV("stats", { xp: 0, streak: 0, best: 0, lastDay: null, today: 0, todayKey: null });
  if (s.todayKey !== dayKey()) { s.today = 0; s.todayKey = dayKey(); }
  return s;
}

const currentStreak = (s) => (s.lastDay === dayKey() || s.lastDay === yesterdayKey() ? s.streak : 0);

async function addActivity(xp, reviews = 0) {
  const s = await getStats();
  const today = dayKey();
  if (s.lastDay !== today) {
    s.streak = s.lastDay === yesterdayKey() ? s.streak + 1 : 1;
    s.lastDay = today;
  }
  s.xp += xp;
  s.today += reviews;
  s.best = Math.max(s.best || 0, s.streak);
  await db.setKV("stats", s);
  return s;
}

const SUBJECT_COLORS = ["#3B82F6", "#EF4444", "#8B5CF6", "#10B981", "#F59E0B", "#06B6D4", "#EC4899", "#84CC16", "#F97316", "#64748B"];
const DEFAULT_SUBJECTS = [
  ["Mathe", "📐"], ["Deutsch", "📖"], ["Englisch", "💬"], ["Biologie", "🌿"],
  ["Geschichte", "🏛️"], ["Physik", "⚡"], ["Chemie", "🧪"], ["Erdkunde", "🌍"],
];

async function seed() {
  if (await db.getKV("seeded", false)) return;
  await db.putMany("subjects", DEFAULT_SUBJECTS.map(([name, emoji], i) => ({ id: db.uid(), name, emoji, color: SUBJECT_COLORS[i], order: i })));
  await db.setKV("seeded", true);
}

function subjectChip(s) {
  if (!s) return "";
  return `<span class="chip" style="--c:${esc(s.color)}">${esc(s.emoji)} ${esc(s.name)}</span>`;
}

function subjectOptions(subjects, selected) {
  return `<option value="">Kein Fach</option>` +
    subjects.map((s) => `<option value="${s.id}" ${s.id === selected ? "selected" : ""}>${esc(s.emoji)} ${esc(s.name)}</option>`).join("");
}

function noteRows(notes, smap) {
  return `<div class="list">${notes.map((n) => `
    <a class="row note-row" href="#/note/${n.id}">
      ${n.imageIds?.length ? `<span class="thumb" data-thumb="${n.imageIds[0]}"></span>` : `<span class="thumb doc" style="--c:${esc(smap[n.subjectId]?.color || "#94A3B8")}">${esc(smap[n.subjectId]?.emoji || "📝")}</span>`}
      <span class="row-main">
        <span class="row-title">${n.fav ? "★ " : ""}${esc(n.title || "Ohne Titel")}</span>
        <span class="row-sub">${esc(plain(n.body, 90) || (n.imageIds?.length ? `${n.imageIds.length} Foto(s)` : ""))}</span>
      </span>
      <span class="row-meta">${fmtDate(n.updatedAt)}</span>
    </a>`).join("")}</div>`;
}

// ---------------------------------------------------------------- Start
async function homeView() {
  const [profile, stats, subjects, notes, cards] = await Promise.all([
    getProfile(), getStats(), getSubjects(), db.all("notes"), db.all("cards"),
  ]);
  const goal = await db.getKV("dailyGoal", 20);
  const due = cards.filter(srs.isDue).length;
  const pct = Math.min(1, stats.today / goal);
  const smap = mapBy(subjects);
  const counts = {};
  for (const n of notes) counts[n.subjectId] = (counts[n.subjectId] || 0) + 1;
  const recent = [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4);
  const dateStr = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });

  page({
    title: "Start",
    body: `
      <section class="hero">
        <div>
          <div class="muted">${esc(dateStr)}</div>
          <h2>Hallo${profile.name ? `, ${esc(profile.name)}` : ""}!</h2>
          <div class="muted">${stats.today >= goal ? "Tagesziel geschafft 🎉" : `Noch ${goal - stats.today} Karten bis zum Tagesziel`}</div>
        </div>
        <div class="ring" style="--p:${pct}"><span>${stats.today}<small>/${goal}</small></span></div>
      </section>
      <section class="stat-row">
        <div class="stat"><div class="stat-num">🔥 ${currentStreak(stats)}</div><div class="stat-label">${currentStreak(stats) === 1 ? "Tag" : "Tage"} in Folge</div></div>
        <div class="stat"><div class="stat-num">⭐ ${stats.xp}</div><div class="stat-label">XP gesamt</div></div>
        <div class="stat"><div class="stat-num">🗂️ ${due}</div><div class="stat-label">Karten fällig</div></div>
      </section>
      ${due ? `<a class="cta" href="#/study/all">Jetzt ${due} ${due === 1 ? "Karte" : "Karten"} wiederholen</a>` :
        cards.length ? `<div class="cta done">Für heute alles wiederholt ✓</div>` : ""}
      <div class="quick">
        <a href="#/note/new" class="quick-btn">${ICON.notes}<span>Neuer Lernzettel</span></a>
        <a href="#/tutor/new" class="quick-btn">${ICON.sparkle}<span>KI-Tutor fragen</span></a>
        <a href="#/decks?new=1" class="quick-btn">${ICON.cards}<span>Neues Kartendeck</span></a>
      </div>
      <h3 class="section-title">Fächer <a class="section-link" href="#/subjects">Bearbeiten</a></h3>
      <div class="subject-grid">
        ${subjects.map((s) => `
          <a class="subject-tile" href="#/subject/${s.id}" style="--c:${esc(s.color)}">
            <span class="emoji">${esc(s.emoji)}</span>
            <span class="name">${esc(s.name)}</span>
            <span class="count">${counts[s.id] || 0} Zettel</span>
          </a>`).join("")}
      </div>
      <h3 class="section-title">Zuletzt bearbeitet</h3>
      ${recent.length ? noteRows(recent, smap) : emptyState("Noch keine Lernzettel", "Schreib deinen ersten Lernzettel oder fotografiere deine Mitschrift.", "#/note/new", "Lernzettel anlegen")}`,
  });
  hydrateThumbs();

  if (!profile.name && !(await db.getKV("onboarded", false))) onboarding();
}

function onboarding() {
  openSheet(`
    <h3>Willkommen bei Lernwerk 👋</h3>
    <p class="sheet-text">Damit der KI-Tutor passend erklärt, sag kurz, wer du bist. Alles bleibt auf deinem Gerät.</p>
    <label class="field"><span>Dein Vorname</span><input id="ob-name" autocomplete="given-name" placeholder="z. B. Mia"></label>
    <div class="field-row">
      <label class="field"><span>Klasse</span><select id="ob-grade">${gradeOptions("")}</select></label>
      <label class="field"><span>Schulform</span><select id="ob-school">${schoolOptions("")}</select></label>
    </div>
    <div class="btn-row"><button class="btn" data-close>Später</button><button class="btn primary" data-ok>Los geht's</button></div>`,
  {
    onMount: (el, close) => {
      $("[data-ok]", el).onclick = async () => {
        await db.setKV("profile", { name: $("#ob-name", el).value.trim(), grade: $("#ob-grade", el).value, school: $("#ob-school", el).value });
        await db.setKV("onboarded", true);
        close();
        route();
      };
    },
    onClose: () => db.setKV("onboarded", true),
  });
}

const GRADES = ["5", "6", "7", "8", "9", "10", "11", "12", "13"];
const SCHOOLS = ["Grundschule", "Hauptschule", "Realschule", "Gesamtschule", "Gymnasium", "Berufsschule", "Andere"];
const gradeOptions = (sel) => `<option value="">–</option>` + ["1", "2", "3", "4", ...GRADES].map((g) => `<option ${g === sel ? "selected" : ""}>${g}</option>`).join("");
const schoolOptions = (sel) => `<option value="">–</option>` + SCHOOLS.map((s) => `<option ${s === sel ? "selected" : ""}>${s}</option>`).join("");

// ---------------------------------------------------------------- Fach
async function subjectView([id], q) {
  const s = await db.get("subjects", id);
  if (!s) return notFound();
  const [notes, decks, cards] = await Promise.all([db.byIndex("notes", "subjectId", id), db.byIndex("decks", "subjectId", id), db.all("cards")]);
  const tab = q.tab === "cards" ? "cards" : "notes";
  notes.sort((a, b) => b.updatedAt - a.updatedAt);

  page({
    title: `${s.emoji} ${s.name}`,
    back: "#/",
    actions: `<a class="icon-btn" href="${tab === "notes" ? `#/note/new?subject=${id}` : `#/decks?new=1&subject=${id}`}" aria-label="Neu">${ICON.plus}</a>`,
    body: `
      <div class="segmented">
        <a href="#/subject/${id}" class="${tab === "notes" ? "on" : ""}">Lernzettel (${notes.length})</a>
        <a href="#/subject/${id}?tab=cards" class="${tab === "cards" ? "on" : ""}">Karteikarten (${decks.length})</a>
      </div>
      <a class="banner" href="#/tutor/new?subject=${id}" style="--c:${esc(s.color)}">${ICON.sparkle}<span>Frag den KI-Tutor zu ${esc(s.name)}</span></a>
      ${tab === "notes"
        ? (notes.length ? noteRows(notes, { [s.id]: s }) : emptyState("Noch nichts hier", `Leg deinen ersten Lernzettel für ${s.name} an.`, `#/note/new?subject=${id}`, "Lernzettel anlegen"))
        : (decks.length ? deckRows(decks, cards, { [s.id]: s }) : emptyState("Keine Karteikarten", "Erstell ein Deck oder lass die KI Karten aus einem Lernzettel machen.", `#/decks?new=1&subject=${id}`, "Deck anlegen"))}`,
  });
  hydrateThumbs();
}

// ---------------------------------------------------------------- Lernzettel
async function notesView(_, q) {
  const [notes, subjects] = await Promise.all([db.all("notes"), getSubjects()]);
  const smap = mapBy(subjects);
  let filter = q.subject || "";
  let term = "";

  page({
    title: "Lernzettel",
    actions: `<a class="icon-btn" href="#/note/new" aria-label="Neuer Lernzettel">${ICON.plus}</a>`,
    body: `
      <input type="search" class="search" id="q" placeholder="Lernzettel durchsuchen" autocomplete="off">
      <div class="chips scroll-x" id="chips"></div>
      <div id="list"></div>`,
  });

  const renderChips = () => {
    $("#chips").innerHTML = [
      `<button class="chip-btn ${filter === "" ? "on" : ""}" data-f="">Alle</button>`,
      `<button class="chip-btn ${filter === "fav" ? "on" : ""}" data-f="fav">★ Favoriten</button>`,
      ...subjects.map((s) => `<button class="chip-btn ${filter === s.id ? "on" : ""}" data-f="${s.id}" style="--c:${esc(s.color)}">${esc(s.emoji)} ${esc(s.name)}</button>`),
    ].join("");
  };
  const renderList = () => {
    const t = term.toLowerCase();
    const list = notes
      .filter((n) => !filter || (filter === "fav" ? n.fav : n.subjectId === filter))
      .filter((n) => !t || (n.title + " " + n.body).toLowerCase().includes(t))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    $("#list").innerHTML = list.length ? noteRows(list, smap)
      : notes.length ? `<p class="muted center">Nichts gefunden.</p>`
      : emptyState("Noch keine Lernzettel", "Tippe auf +, um zu starten. Du kannst auch Fotos deiner Hefte hinzufügen.", "#/note/new", "Lernzettel anlegen");
    hydrateThumbs($("#list"));
  };
  $("#chips").onclick = (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    filter = b.dataset.f;
    renderChips(); renderList();
  };
  $("#q").oninput = (e) => { term = e.target.value; renderList(); };
  renderChips(); renderList();
}

async function noteView([id]) {
  const n = await db.get("notes", id);
  if (!n) return notFound();
  const s = await db.get("subjects", n.subjectId);
  const imgs = (await Promise.all((n.imageIds || []).map((i) => db.get("images", i)))).filter(Boolean);
  const urls = imgs.map((i) => objectURL(i.blob));

  page({
    title: n.title || "Ohne Titel",
    back: s ? `#/subject/${s.id}` : "#/notes",
    actions: `
      <button class="icon-btn ${n.fav ? "fav" : ""}" id="fav" aria-label="Favorit">${n.fav ? ICON.starFill : ICON.star}</button>
      <a class="icon-btn" href="#/note/${id}/edit" aria-label="Bearbeiten">${ICON.edit}</a>`,
    body: `
      <div class="note-meta">${subjectChip(s)}<span class="muted">Geändert ${fmtDate(n.updatedAt)}</span></div>
      <div class="ai-actions">
        <button class="ai-btn" id="ai-cards">${ICON.cards}<span>Karteikarten erstellen</span></button>
        <a class="ai-btn" href="#/quiz/note/${id}">${ICON.quiz}<span>Quiz starten</span></a>
        <a class="ai-btn" href="#/tutor/new?note=${id}">${ICON.sparkle}<span>Mit Tutor lernen</span></a>
      </div>
      ${urls.length ? `<div class="gallery">${urls.map((u, i) => `<button class="gallery-img" data-i="${i}" style="background-image:url(${u})" aria-label="Foto ${i + 1} öffnen"></button>`).join("")}</div>` : ""}
      <article class="md">${n.body ? md(n.body) : `<p class="muted">Kein Text.</p>`}</article>
      <button class="btn danger ghost wide" id="del">${ICON.trash} Lernzettel löschen</button>`,
  });

  $$(".gallery-img").forEach((b) => (b.onclick = () => showImage(urls[+b.dataset.i])));
  $("#fav").onclick = async () => {
    n.fav = !n.fav;
    await db.put("notes", n);
    route();
  };
  $("#del").onclick = async () => {
    if (!(await confirmBox(`„${n.title || "Ohne Titel"}“ wirklich löschen?`, "Löschen", true))) return;
    await db.delMany("images", n.imageIds || []);
    await db.del("notes", n.id);
    toast("Lernzettel gelöscht");
    go(s ? `#/subject/${s.id}` : "#/notes", true);
  };
  $("#ai-cards").onclick = () => aiCardsSheet(n);
}

async function noteEditView([id], q) {
  const isNew = !id;
  const subjects = await getSubjects();
  const n = isNew
    ? { id: db.uid(), title: "", subjectId: q.subject || "", body: "", imageIds: [], fav: false, createdAt: Date.now() }
    : await db.get("notes", id);
  if (!n) return notFound();

  // Fotos: bestehende (ids) + neue (blobs), entfernte merken
  const photos = [];
  for (const imgId of n.imageIds || []) {
    const img = await db.get("images", imgId);
    if (img) photos.push({ id: img.id, blob: img.blob, url: objectURL(img.blob), isNew: false });
  }
  const removed = [];
  const backHref = isNew ? (q.subject ? `#/subject/${q.subject}` : "#/notes") : `#/note/${n.id}`;

  page({
    title: isNew ? "Neuer Lernzettel" : "Bearbeiten",
    back: backHref,
    actions: `<button class="btn primary small" id="save">Sichern</button>`,
    body: `
      <input class="title-input" id="title" placeholder="Titel, z. B. Photosynthese" value="${esc(n.title)}" autocomplete="off">
      <select class="select" id="subject">${subjectOptions(subjects, n.subjectId)}</select>
      <div class="editor">
        <div class="toolbar">
          <button data-fmt="h" title="Überschrift">H</button>
          <button data-fmt="b" title="Fett"><b>B</b></button>
          <button data-fmt="li" title="Liste">• Liste</button>
          <button data-fmt="mark" title="Markieren"><mark>Mark</mark></button>
        </div>
        <textarea id="body" placeholder="Schreib hier deine Notizen …&#10;&#10;Tipp: # Überschrift, **fett**, - Liste, ==markiert==">${esc(n.body)}</textarea>
      </div>
      <div class="photo-row" id="photos"></div>
      <label class="btn wide photo-add">${ICON.camera} Foto aufnehmen oder auswählen
        <input type="file" accept="image/*" multiple id="file" hidden>
      </label>`,
  });

  const body = $("#body");
  const renderPhotos = () => {
    $("#photos").innerHTML = photos.map((p, i) => `
      <div class="photo" style="background-image:url(${p.url})">
        <button class="photo-x" data-i="${i}" aria-label="Foto entfernen">${ICON.x}</button>
      </div>`).join("");
  };
  renderPhotos();

  $("#photos").onclick = (e) => {
    const b = e.target.closest(".photo-x");
    if (!b) return;
    const [p] = photos.splice(+b.dataset.i, 1);
    if (!p.isNew) removed.push(p.id);
    renderPhotos();
  };

  $("#file").onchange = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    for (const f of files) {
      try {
        const blob = await resizeImage(f);
        photos.push({ id: db.uid(), blob, url: objectURL(blob), isNew: true });
      } catch (err) { toast(err.message); }
    }
    renderPhotos();
  };

  $(".toolbar").onclick = (e) => {
    const b = e.target.closest("[data-fmt]");
    if (!b) return;
    e.preventDefault();
    const { selectionStart: s, selectionEnd: en, value } = body;
    const sel = value.slice(s, en);
    const lineStart = value.lastIndexOf("\n", s - 1) + 1;
    let next, cursor;
    switch (b.dataset.fmt) {
      case "b": next = value.slice(0, s) + `**${sel || "fett"}**` + value.slice(en); cursor = s + 2 + (sel || "fett").length; break;
      case "mark": next = value.slice(0, s) + `==${sel || "wichtig"}==` + value.slice(en); cursor = s + 2 + (sel || "wichtig").length; break;
      case "h": next = value.slice(0, lineStart) + "## " + value.slice(lineStart); cursor = en + 3; break;
      case "li": next = value.slice(0, lineStart) + "- " + value.slice(lineStart); cursor = en + 2; break;
    }
    body.value = next;
    body.focus();
    body.setSelectionRange(cursor, cursor);
  };

  $("#save").onclick = async () => {
    const title = $("#title").value.trim();
    const text = body.value;
    if (!title && !text.trim() && !photos.length) { toast("Schreib etwas oder füg ein Foto hinzu."); return; }
    const now = Date.now();
    for (const p of photos.filter((p) => p.isNew)) await db.put("images", { id: p.id, noteId: n.id, blob: p.blob, createdAt: now });
    if (removed.length) await db.delMany("images", removed);
    Object.assign(n, { title: title || "Ohne Titel", subjectId: $("#subject").value, body: text, imageIds: photos.map((p) => p.id), updatedAt: now });
    await db.put("notes", n);
    await addActivity(isNew ? 5 : 1);
    toast("Gespeichert");
    go(`#/note/${n.id}`, true);
  };
}

// ---------------------------------------------------------------- KI: Karten aus Lernzettel
function aiCardsSheet(note) {
  const ctrl = new AbortController();
  openSheet(`
    <h3>${ICON.sparkle} Karteikarten mit KI</h3>
    <div id="ai-step">
      <p class="sheet-text">Die KI liest „${esc(note.title)}“${note.imageIds?.length ? " samt Fotos" : ""} und macht daraus Lernkarten.</p>
      <div class="chips" id="count">
        <button class="chip-btn" data-n="8">8 Karten</button>
        <button class="chip-btn on" data-n="12">12 Karten</button>
        <button class="chip-btn" data-n="20">20 Karten</button>
      </div>
      <div class="btn-row"><button class="btn" data-close>Abbrechen</button><button class="btn primary" id="go">Erstellen</button></div>
    </div>`,
  {
    onClose: () => ctrl.abort(),
    onMount: (el, close) => {
      let count = 12;
      $("#count", el).onclick = (e) => {
        const b = e.target.closest("[data-n]");
        if (!b) return;
        count = +b.dataset.n;
        $$("#count .chip-btn", el).forEach((x) => x.classList.toggle("on", x === b));
      };
      $("#go", el).onclick = async () => {
        const step = $("#ai-step", el);
        step.innerHTML = spinner("Die KI schreibt deine Karten …");
        try {
          const profile = await getProfile();
          const cards = await ai.generateCards({
            title: note.title, text: note.body, images: await noteImagesBase64(note),
            count, grade: profile.grade, signal: ctrl.signal,
          });
          if (!cards.length) throw new Error("Die KI hat keine Karten gefunden. Steht genug im Lernzettel?");
          const decks = (await db.all("decks")).sort((a, b) => b.createdAt - a.createdAt);
          step.innerHTML = `
            <p class="sheet-text">${cards.length} Karten. Hak ab, was du behalten willst.</p>
            <div class="preview-list">${cards.map((c, i) => `
              <label class="preview-card"><input type="checkbox" checked data-i="${i}">
                <span><b>${esc(c.front)}</b><br><span class="muted">${esc(c.back)}</span></span></label>`).join("")}</div>
            <label class="field"><span>In welches Deck?</span>
              <select id="deck"><option value="__new">Neues Deck: ${esc(note.title)}</option>
              ${decks.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label>
            <div class="btn-row"><button class="btn" data-close>Verwerfen</button><button class="btn primary" id="keep">Karten speichern</button></div>`;
          $("#keep", el).onclick = async () => {
            const chosen = $$("input[type=checkbox]", el).filter((x) => x.checked).map((x) => cards[+x.dataset.i]);
            if (!chosen.length) { toast("Keine Karte ausgewählt."); return; }
            let deckId = $("#deck", el).value;
            if (deckId === "__new") {
              deckId = db.uid();
              await db.put("decks", { id: deckId, name: note.title, subjectId: note.subjectId, noteId: note.id, createdAt: Date.now() });
            }
            const now = Date.now();
            await db.putMany("cards", chosen.map((c, i) => ({ id: db.uid(), deckId, front: c.front.trim(), back: c.back.trim(), createdAt: now + i, ...srs.newState() })));
            await addActivity(5);
            close();
            toast(`${chosen.length} Karten gespeichert`);
            go(`#/deck/${deckId}`);
          };
        } catch (err) {
          if (ctrl.signal.aborted) return;
          step.innerHTML = `<p class="error">${esc(ai.friendlyError(err))}</p><div class="btn-row"><button class="btn" data-close>Schließen</button></div>`;
        }
      };
    },
  });
}

// ---------------------------------------------------------------- Kartendecks
function deckRows(decks, cards, smap) {
  const byDeck = {};
  for (const c of cards) (byDeck[c.deckId] ||= []).push(c);
  return `<div class="list">${decks.map((d) => {
    const cs = byDeck[d.id] || [];
    const due = cs.filter(srs.isDue).length;
    const s = smap[d.subjectId];
    return `<a class="row" href="#/deck/${d.id}">
      <span class="thumb doc" style="--c:${esc(s?.color || "#94A3B8")}">${esc(s?.emoji || "🗂️")}</span>
      <span class="row-main"><span class="row-title">${esc(d.name)}</span>
      <span class="row-sub">${cs.length} Karten${s ? ` · ${esc(s.name)}` : ""}</span></span>
      ${due ? `<span class="badge">${due}</span>` : `<span class="row-meta">✓</span>`}
    </a>`;
  }).join("")}</div>`;
}

async function decksView(_, q) {
  const [decks, cards, subjects] = await Promise.all([db.all("decks"), db.all("cards"), getSubjects()]);
  decks.sort((a, b) => b.createdAt - a.createdAt);
  const due = cards.filter(srs.isDue).length;
  page({
    title: "Karteikarten",
    actions: `<button class="icon-btn" id="new" aria-label="Neues Deck">${ICON.plus}</button>`,
    body: `
      ${due ? `<a class="cta" href="#/study/all">Alle fälligen lernen (${due})</a>` : ""}
      ${decks.length ? deckRows(decks, cards, mapBy(subjects)) :
        emptyState("Noch keine Karteikarten", "Leg ein Deck an oder öffne einen Lernzettel und lass die KI Karten erstellen.", "", "")}
      ${decks.length ? "" : `<button class="btn primary wide" id="new2">Erstes Deck anlegen</button>`}`,
  });
  const open = () => deckSheet(null, subjects, q.subject);
  $("#new").onclick = open;
  $("#new2") && ($("#new2").onclick = open);
  if (q.new === "1") { history.replaceState(null, "", "#/decks"); open(); }
}

function deckSheet(deck, subjects, presetSubject = "") {
  const isNew = !deck;
  openSheet(`
    <h3>${isNew ? "Neues Deck" : "Deck bearbeiten"}</h3>
    <label class="field"><span>Name</span><input id="dn" value="${esc(deck?.name || "")}" placeholder="z. B. Englisch Vokabeln Unit 3" autocomplete="off"></label>
    <label class="field"><span>Fach</span><select id="ds">${subjectOptions(subjects, deck?.subjectId ?? presetSubject)}</select></label>
    <div class="btn-row">${isNew ? `<button class="btn" data-close>Abbrechen</button>` : `<button class="btn danger" id="ddel">Deck löschen</button>`}
    <button class="btn primary" id="dsave">${isNew ? "Anlegen" : "Speichern"}</button></div>`,
  {
    onMount: (el, close) => {
      if (isNew) setTimeout(() => $("#dn", el).focus(), 250);
      $("#dsave", el).onclick = async () => {
        const name = $("#dn", el).value.trim();
        if (!name) { toast("Gib dem Deck einen Namen."); return; }
        const d = deck || { id: db.uid(), createdAt: Date.now() };
        Object.assign(d, { name, subjectId: $("#ds", el).value });
        await db.put("decks", d);
        close();
        go(`#/deck/${d.id}`, !isNew);
      };
      $("#ddel", el) && ($("#ddel", el).onclick = async () => {
        close();
        if (!(await confirmBox(`Deck „${deck.name}“ mit allen Karten löschen?`, "Löschen", true))) return;
        const cards = await db.byIndex("cards", "deckId", deck.id);
        await db.delMany("cards", cards.map((c) => c.id));
        await db.del("decks", deck.id);
        toast("Deck gelöscht");
        go("#/decks", true);
      });
    },
  });
}

async function deckView([id]) {
  const deck = await db.get("decks", id);
  if (!deck) return notFound();
  const [cards, subjects] = await Promise.all([db.byIndex("cards", "deckId", id), getSubjects()]);
  const s = subjects.find((x) => x.id === deck.subjectId);
  cards.sort((a, b) => a.createdAt - b.createdAt);
  const due = cards.filter(srs.isDue).length;
  const learned = cards.filter((c) => c.reps >= 2).length;

  page({
    title: deck.name,
    back: "#/decks",
    actions: `<button class="icon-btn" id="opts" aria-label="Deck-Optionen">${ICON.dots}</button><button class="icon-btn" id="add" aria-label="Karte hinzufügen">${ICON.plus}</button>`,
    body: `
      <div class="note-meta">${subjectChip(s)}<span class="muted">${cards.length} Karten · ${learned} sicher</span></div>
      <div class="deck-actions">
        ${due ? `<a class="btn primary big" href="#/study/${id}">Lernen · ${due} fällig</a>` : `<div class="btn big disabled">Heute nichts fällig ✓</div>`}
        <div class="btn-row">
          ${cards.length ? `<a class="btn" href="#/study/${id}?all=1">Alle durchgehen</a>` : ""}
          ${cards.length >= 4 ? `<a class="btn" href="#/quiz/deck/${id}">${ICON.quiz} Quiz</a>` : ""}
        </div>
      </div>
      ${deck.noteId ? `<a class="banner" href="#/note/${deck.noteId}">${ICON.notes}<span>Zum Lernzettel</span></a>` : ""}
      <h3 class="section-title">Karten</h3>
      ${cards.length ? `<div class="list">${cards.map((c) => `
        <button class="row card-row" data-id="${c.id}">
          <span class="row-main"><span class="row-title">${esc(c.front)}</span><span class="row-sub">${esc(c.back)}</span></span>
          <span class="row-meta">${srs.isDue(c) ? "fällig" : fmtDue(c.due)}</span>
        </button>`).join("")}</div>`
        : emptyState("Leeres Deck", "Füg Karten hinzu: Vorderseite = Frage, Rückseite = Antwort.", "", "")}`,
  });

  $("#add").onclick = () => cardSheet(id, null);
  $("#opts").onclick = () => deckSheet(deck, subjects);
  $$(".card-row").forEach((b) => (b.onclick = () => cardSheet(id, cards.find((c) => c.id === b.dataset.id))));
}

function fmtDue(ts) {
  const days = Math.round((ts - Date.now()) / srs.DAY);
  if (days <= 1) return "morgen";
  if (days < 30) return `in ${days} T`;
  return `in ${Math.round(days / 30)} Mon`;
}

function cardSheet(deckId, card) {
  const isNew = !card;
  let added = 0;
  openSheet(`
    <h3>${isNew ? "Neue Karte" : "Karte bearbeiten"}</h3>
    <label class="field"><span>Vorderseite (Frage)</span><textarea id="cf" rows="3">${esc(card?.front || "")}</textarea></label>
    <label class="field"><span>Rückseite (Antwort)</span><textarea id="cb" rows="3">${esc(card?.back || "")}</textarea></label>
    <div class="btn-row">
      ${isNew ? `<button class="btn" id="cmore">Speichern + nächste</button>` : `<button class="btn danger" id="cdel">Löschen</button>`}
      <button class="btn primary" id="csave">Speichern</button>
    </div>`,
  {
    onClose: () => { if (added) route(); },
    onMount: (el, close) => {
      const f = $("#cf", el), b = $("#cb", el);
      if (isNew) setTimeout(() => f.focus(), 250);
      // Werte sofort übernehmen, damit schnelles Weitertippen nichts vermischt.
      const take = () => {
        const front = f.value.trim(), back = b.value.trim();
        if (!front || !back) { toast("Beide Seiten ausfüllen."); return null; }
        const c = card || { id: db.uid(), deckId, createdAt: Date.now(), ...srs.newState() };
        return Object.assign(c, { front, back });
      };
      const store = async (c) => { await db.put("cards", c); added++; };
      $("#csave", el).onclick = async () => {
        const c = take();
        if (!c) return;
        await store(c);
        close();
      };
      $("#cmore", el) && ($("#cmore", el).onclick = async () => {
        const c = take();
        if (!c) return;
        f.value = ""; b.value = ""; f.focus();
        await store(c);
        toast(`Karte ${added} gespeichert`);
      });
      $("#cdel", el) && ($("#cdel", el).onclick = async () => {
        await db.del("cards", card.id);
        added++;
        close();
      });
    },
  });
}

// ---------------------------------------------------------------- Lernen (Wiederholung)
async function studyView([deckId], q) {
  const cram = q.all === "1";
  const deck = deckId === "all" ? null : await db.get("decks", deckId);
  const cards = deckId === "all" ? await db.all("cards") : await db.byIndex("cards", "deckId", deckId);
  const queue = cram ? shuffle(cards) : cards.filter(srs.isDue).sort((a, b) => a.due - b.due);
  const total = queue.length;
  const backHref = deck ? `#/deck/${deck.id}` : "#/";
  const title = deck ? deck.name : "Wiederholen";
  let doneCount = 0, xp = 0, again = 0;
  let revealed = false;

  const finish = async () => {
    const stats = await getStats();
    page({
      title, back: backHref,
      body: `<div class="finish">
        <div class="finish-emoji">🎉</div>
        <h2>${total ? "Geschafft!" : "Nichts fällig"}</h2>
        <p class="muted">${total ? `${total} Karten wiederholt · +${xp} XP · ${again}× nochmal` : "Für heute bist du durch. Komm morgen wieder."}</p>
        <p>🔥 ${currentStreak(stats)} ${currentStreak(stats) === 1 ? "Tag" : "Tage"} in Folge · heute ${stats.today} ${stats.today === 1 ? "Karte" : "Karten"}</p>
        <a class="btn primary wide" href="${backHref}">Fertig</a>
      </div>`,
    });
  };

  const render = () => {
    if (!queue.length) return finish();
    const card = queue[0];
    revealed = false;
    page({
      title, back: backHref, cls: "study",
      body: `
        <div class="progress"><div style="width:${(doneCount / total) * 100}%"></div></div>
        <div class="study-count muted">${doneCount + 1} / ${total}${cram ? " · ohne Bewertung" : ""}</div>
        <button class="flash" id="flash">
          <div class="face front md">${md(card.front)}</div>
          <div class="face back md hidden" id="back"><hr>${md(card.back)}</div>
        </button>
        <div class="study-actions" id="acts">
          <button class="btn primary big wide" id="reveal">Antwort zeigen</button>
        </div>`,
    });
    $("#flash").onclick = reveal;
    $("#reveal").onclick = reveal;
  };

  const reveal = () => {
    if (revealed) return;
    revealed = true;
    const card = queue[0];
    $("#back").classList.remove("hidden");
    const labels = [["Nochmal", "again"], ["Schwer", "hard"], ["Gut", "good"], ["Leicht", "easy"]];
    $("#acts").innerHTML = `<div class="grades">${labels.map(([l, c], g) => `
      <button class="grade ${c}" data-g="${g}"><b>${l}</b>${cram ? "" : `<small>${srs.formatInterval(card, g)}</small>`}</button>`).join("")}</div>`;
    $$(".grade").forEach((b) => (b.onclick = () => grade(+b.dataset.g)));
  };

  const grade = async (g) => {
    const card = queue.shift();
    let updated = card;
    if (!cram) {
      updated = srs.schedule(card, g);
      await db.put("cards", updated);
    }
    const gained = g === 0 ? 1 : g === 1 ? 2 : 3;
    xp += gained;
    await addActivity(gained, 1);
    if (g === 0) { again++; queue.push(updated); }
    else doneCount++;
    render();
  };

  const onKey = (e) => {
    if (e.target.matches("input, textarea")) return;
    if (!revealed && (e.key === " " || e.key === "Enter")) { e.preventDefault(); reveal(); }
    else if (revealed && ["1", "2", "3", "4"].includes(e.key)) grade(+e.key - 1);
  };
  document.addEventListener("keydown", onKey);
  addCleanup(() => document.removeEventListener("keydown", onKey));
  render();
}

// ---------------------------------------------------------------- Quiz
function runQuiz({ title, back, questions }) {
  let i = 0, score = 0;
  const render = async () => {
    if (i >= questions.length) {
      const gained = score * 3;
      if (gained) await addActivity(gained);
      const pct = Math.round((score / questions.length) * 100);
      page({
        title, back,
        body: `<div class="finish">
          <div class="finish-emoji">${pct >= 80 ? "🏆" : pct >= 50 ? "👍" : "💪"}</div>
          <h2>${score} von ${questions.length} richtig</h2>
          <p class="muted">${pct >= 80 ? "Stark!" : pct >= 50 ? "Gut gemacht, da geht noch was." : "Weiter üben – das wird!"} · +${gained} XP</p>
          <a class="btn primary wide" href="${back}">Fertig</a>
        </div>`,
      });
      return;
    }
    const q = questions[i];
    page({
      title, back, cls: "quiz",
      body: `
        <div class="progress"><div style="width:${(i / questions.length) * 100}%"></div></div>
        <div class="study-count muted">Frage ${i + 1} / ${questions.length}</div>
        <div class="quiz-q md">${md(q.question)}</div>
        <div class="options">${q.options.map((o, k) => `<button class="option" data-k="${k}"><span class="opt-letter">${"ABCD"[k] || k + 1}</span><span class="md">${md(o)}</span></button>`).join("")}</div>
        <div id="explain"></div>`,
    });
    $$(".option").forEach((b) => (b.onclick = () => {
      const k = +b.dataset.k;
      const right = k === q.correct;
      if (right) score++;
      $$(".option").forEach((x) => {
        x.disabled = true;
        const kk = +x.dataset.k;
        if (kk === q.correct) x.classList.add("right");
        else if (kk === k) x.classList.add("wrong");
      });
      $("#explain").innerHTML = `
        <div class="explain ${right ? "ok" : "bad"}"><b>${right ? "Richtig!" : "Leider falsch."}</b> ${q.explanation ? md(q.explanation) : ""}</div>
        <button class="btn primary big wide" id="next">${i + 1 < questions.length ? "Weiter" : "Ergebnis"}</button>`;
      $("#next").onclick = () => { i++; render(); };
      $("#next").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }));
  };
  render();
}

async function deckQuizView([id]) {
  const deck = await db.get("decks", id);
  if (!deck) return notFound();
  const cards = await db.byIndex("cards", "deckId", id);
  if (cards.length < 4) { toast("Für ein Quiz brauchst du mindestens 4 Karten."); return go(`#/deck/${id}`, true); }
  const questions = shuffle(cards).slice(0, 10).map((c) => {
    const others = shuffle([...new Set(cards.filter((x) => x.id !== c.id && x.back !== c.back).map((x) => x.back))]).slice(0, 3);
    const options = shuffle([c.back, ...others]);
    return { question: c.front, options, correct: options.indexOf(c.back), explanation: "" };
  });
  runQuiz({ title: `Quiz: ${deck.name}`, back: `#/deck/${id}`, questions });
}

async function noteQuizView([id]) {
  const note = await db.get("notes", id);
  if (!note) return notFound();
  const ctrl = new AbortController();
  addCleanup(() => ctrl.abort());
  const back = `#/note/${id}`;
  page({ title: "KI-Quiz", back, body: spinner(`Die KI baut ein Quiz zu „${note.title}“ …`) });
  try {
    const profile = await getProfile();
    const questions = await ai.generateQuiz({
      title: note.title, text: note.body, images: await noteImagesBase64(note), grade: profile.grade, signal: ctrl.signal,
    });
    if (ctrl.signal.aborted) return;
    if (!questions.length) throw new Error("Die KI konnte keine Fragen erstellen. Steht genug im Lernzettel?");
    runQuiz({ title: `Quiz: ${note.title}`, back, questions });
  } catch (err) {
    if (ctrl.signal.aborted) return;
    page({ title: "KI-Quiz", back, body: `<p class="error">${esc(ai.friendlyError(err))}</p><a class="btn wide" href="${back}">Zurück</a>` });
  }
}

// ---------------------------------------------------------------- KI-Tutor
async function tutorListView() {
  const chats = (await db.all("chats")).sort((a, b) => b.updatedAt - a.updatedAt);
  const hasKey = !!(await db.getKV("apiKey", ""));
  page({
    title: "KI-Tutor",
    actions: `<a class="icon-btn" href="#/tutor/new" aria-label="Neuer Chat">${ICON.plus}</a>`,
    body: `
      ${hasKey ? "" : `<a class="banner warn" href="#/more">${ICON.sparkle}<span>Damit der Tutor antworten kann, trag unter „Mehr“ deinen API-Schlüssel ein.</span></a>`}
      <a class="tutor-hero" href="#/tutor/new">
        <span class="tutor-hero-icon">${ICON.sparkle}</span>
        <span><b>Neue Frage stellen</b><br><span class="muted">Tippe eine Frage oder fotografiere eine Aufgabe.</span></span>
      </a>
      ${chats.length ? `<h3 class="section-title">Verlauf</h3><div class="list">${chats.map((c) => `
        <div class="row chat-row">
          <a class="row-main" href="#/tutor/${c.id}"><span class="row-title">${esc(c.title)}</span>
          <span class="row-sub">${c.messages.length ? `${Math.ceil(c.messages.length / 2)} Fragen` : "leer"} · ${fmtDate(c.updatedAt)}</span></a>
          <button class="icon-btn subtle" data-del="${c.id}" aria-label="Chat löschen">${ICON.trash}</button>
        </div>`).join("")}</div>` : ""}`,
  });
  $$("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox("Diesen Chat löschen?", "Löschen", true))) return;
    await db.del("chats", b.dataset.del);
    route();
  }));
}

async function tutorNewView(_, q) {
  const profile = await getProfile();
  const note = q.note ? await db.get("notes", q.note) : null;
  const subjectId = q.subject || note?.subjectId || "";
  const subject = subjectId ? await db.get("subjects", subjectId) : null;
  const now = Date.now();
  const chat = {
    id: db.uid(),
    title: note ? `Lernzettel: ${note.title}` : subject ? `${subject.name}-Frage` : "Neue Frage",
    subjectId,
    system: ai.tutorSystemPrompt(profile, subject?.name), // bleibt für diesen Chat unverändert
    noteRef: note ? { id: note.id, title: note.title } : null,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.put("chats", chat);
  go(`#/tutor/${chat.id}${note ? "?draft=note" : ""}`, true);
}

function userBubble(msg, chat, isFirst) {
  const texts = msg.content.filter((b) => b.type === "text");
  const imgs = msg.content.filter((b) => b.type === "image");
  const own = texts.length ? texts[texts.length - 1].text : "";
  const hasContext = isFirst && chat.noteRef && texts.length > 1;
  return `<div class="msg user">
    ${hasContext ? `<div class="ctx-chip">${ICON.notes} ${esc(chat.noteRef.title)}</div>` : ""}
    ${imgs.length && !hasContext ? `<div class="msg-imgs">${imgs.map((b) => `<img src="data:${b.source.media_type};base64,${b.source.data}" alt="Foto">`).join("")}</div>` : ""}
    ${own ? `<div class="bubble">${esc(own).replace(/\n/g, "<br>")}</div>` : ""}
  </div>`;
}

function assistantText(msg) {
  return (Array.isArray(msg.content) ? msg.content : [{ type: "text", text: String(msg.content) }])
    .filter((b) => b.type === "text").map((b) => b.text).join("");
}

async function tutorChatView([id], q) {
  const chat = await db.get("chats", id);
  if (!chat) return notFound();
  const subject = chat.subjectId ? await db.get("subjects", chat.subjectId) : null;
  document.body.classList.add("chat-mode");

  page({
    title: chat.title,
    back: "#/tutor",
    cls: "chat",
    body: `
      <div class="messages" id="msgs">
        ${chat.messages.length ? "" : `<div class="chat-intro">
          <div class="tutor-hero-icon">${ICON.sparkle}</div>
          <p><b>Hi! Ich bin dein Lern-Tutor${subject ? ` für ${esc(subject.name)}` : ""}.</b><br>Frag mich etwas, oder fotografiere eine Aufgabe, dann erkläre ich sie dir Schritt für Schritt.</p>
          <div class="suggest" id="suggest">
            ${(chat.noteRef
              ? ["Erklär mir diesen Lernzettel ganz einfach.", "Was sind die 5 wichtigsten Punkte?", "Stell mir 3 Fragen dazu, um mich zu testen."]
              : ["Erklär mir, wie man Brüche addiert.", "Hilf mir bei meiner Hausaufgabe.", "Wie lerne ich am besten für eine Klassenarbeit?"])
              .map((s) => `<button class="chip-btn">${esc(s)}</button>`).join("")}
          </div></div>`}
        ${chat.messages.map((m, i) => (m.role === "user" ? userBubble(m, chat, i === 0) : `<div class="msg ai"><div class="bubble md">${md(assistantText(m))}</div></div>`)).join("")}
      </div>
      <form class="composer" id="composer">
        <div class="attach-preview" id="ap"></div>
        <div class="composer-row">
          <label class="icon-btn attach" aria-label="Foto anhängen">${ICON.camera}<input type="file" accept="image/*" id="cfile" hidden></label>
          <textarea id="ctext" rows="1" placeholder="Frag mich etwas …" enterkeyhint="send"></textarea>
          <button class="icon-btn send" id="csend" type="submit" aria-label="Senden">${ICON.send}</button>
        </div>
      </form>`,
  });

  const msgs = $("#msgs");
  const input = $("#ctext");
  const sendBtn = $("#csend");
  const attachments = []; // {mediaType, data}
  let ctrl = null;

  const scrollBottom = () => window.scrollTo(0, document.body.scrollHeight);
  scrollBottom();

  const autosize = () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 160) + "px"; };
  input.oninput = autosize;
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(hover: hover)").matches) { e.preventDefault(); $("#composer").requestSubmit(); }
  };

  const renderAttach = () => {
    $("#ap").innerHTML = attachments.map((a, i) => `
      <div class="photo small" style="background-image:url(data:${a.mediaType};base64,${a.data})"><button type="button" class="photo-x" data-i="${i}" aria-label="Entfernen">${ICON.x}</button></div>`).join("");
  };
  $("#ap").onclick = (e) => {
    const b = e.target.closest(".photo-x");
    if (b) { attachments.splice(+b.dataset.i, 1); renderAttach(); }
  };
  $("#cfile").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try { attachments.push(await blobToBase64(await resizeImage(f, 1568))); renderAttach(); }
    catch (err) { toast(err.message); }
  };

  $("#suggest") && ($("#suggest").onclick = (e) => {
    const b = e.target.closest(".chip-btn");
    if (!b) return;
    input.value = b.textContent;
    $("#composer").requestSubmit();
  });

  if (q.draft === "note") history.replaceState(null, "", `#/tutor/${id}`);

  const setBusy = (busy) => {
    sendBtn.innerHTML = busy ? ICON.stop : ICON.send;
    sendBtn.classList.toggle("busy", busy);
    sendBtn.setAttribute("aria-label", busy ? "Stoppen" : "Senden");
  };

  addCleanup(() => ctrl?.abort());

  $("#composer").onsubmit = async (e) => {
    e.preventDefault();
    if (ctrl) { ctrl.abort(); return; }
    const text = input.value.trim();
    if (!text && !attachments.length) return;

    const isFirst = chat.messages.length === 0;
    const content = [];
    if (isFirst && chat.noteRef) {
      const note = await db.get("notes", chat.noteRef.id);
      if (note) {
        for (const img of await noteImagesBase64(note)) content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } });
        content.push({ type: "text", text: `Hier ist mein Lernzettel „${note.title}“:\n\n${note.body || "(nur Fotos)"}` });
      }
    }
    for (const a of attachments) content.push({ type: "image", source: { type: "base64", media_type: a.mediaType, data: a.data } });
    content.push({ type: "text", text: text || "Bitte erklär mir diese Aufgabe." });

    const userMsg = { role: "user", content };
    chat.messages.push(userMsg);
    $(".chat-intro")?.remove();
    msgs.insertAdjacentHTML("beforeend", userBubble(userMsg, chat, isFirst));
    msgs.insertAdjacentHTML("beforeend", `<div class="msg ai"><div class="bubble md" id="live"><span class="typing"><i></i><i></i><i></i></span></div></div>`);
    const live = $("#live");
    live.removeAttribute("id");
    const savedText = input.value;
    const savedAttach = attachments.splice(0);
    input.value = ""; autosize(); renderAttach();
    scrollBottom();

    ctrl = new AbortController();
    setBusy(true);
    let acc = "";
    let raf = 0;
    try {
      const msg = await ai.streamTutor({
        system: chat.system,
        messages: chat.messages,
        signal: ctrl.signal,
        onText: (t) => {
          acc += t;
          if (!raf) raf = requestAnimationFrame(() => { raf = 0; live.innerHTML = md(acc); scrollBottom(); });
        },
      });
      cancelAnimationFrame(raf);
      // Antwort unverändert speichern (inkl. Denk-Blöcken), damit der Verlauf gültig bleibt.
      chat.messages.push({ role: "assistant", content: msg.content });
      live.innerHTML = md(assistantText(msg)) || `<p class="muted">(keine Antwort)</p>`;
      if (isFirst && !chat.noteRef) chat.title = plain(text, 48) || "Foto-Frage";
      chat.updatedAt = Date.now();
      await db.put("chats", chat);
      $(".topbar h1").textContent = chat.title;
      await addActivity(2);
    } catch (err) {
      cancelAnimationFrame(raf);
      chat.messages.pop(); // Frage zurücknehmen, damit der Verlauf sauber bleibt
      live.closest(".msg").previousElementSibling?.remove();
      live.closest(".msg").outerHTML = `<div class="msg ai"><div class="bubble error">${esc(ai.friendlyError(err))}</div></div>`;
      input.value = savedText; autosize();
      attachments.push(...savedAttach); renderAttach();
    } finally {
      ctrl = null;
      setBusy(false);
      scrollBottom();
    }
  };
}

// ---------------------------------------------------------------- Mehr / Einstellungen
async function moreView() {
  const [profile, stats, goal, apiKey, model] = await Promise.all([
    getProfile(), getStats(), db.getKV("dailyGoal", 20), db.getKV("apiKey", ""), db.getKV("model", ai.DEFAULT_MODEL),
  ]);
  let usage = "";
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.usage != null) usage = `${(est.usage / 1048576).toFixed(1)} MB belegt`;
  } catch { /* egal */ }

  page({
    title: "Mehr",
    body: `
      <section class="group">
        <h3 class="group-title">Profil</h3>
        <label class="field"><span>Vorname</span><input id="p-name" value="${esc(profile.name)}" autocomplete="given-name"></label>
        <div class="field-row">
          <label class="field"><span>Klasse</span><select id="p-grade">${gradeOptions(profile.grade)}</select></label>
          <label class="field"><span>Schulform</span><select id="p-school">${schoolOptions(profile.school)}</select></label>
        </div>
        <label class="field"><span>Tagesziel (Karten)</span><select id="p-goal">${[10, 20, 30, 50, 80].map((g) => `<option ${g === goal ? "selected" : ""}>${g}</option>`).join("")}</select></label>
        <div class="stat-row small">
          <div class="stat"><div class="stat-num">⭐ ${stats.xp}</div><div class="stat-label">XP</div></div>
          <div class="stat"><div class="stat-num">🔥 ${currentStreak(stats)}</div><div class="stat-label">Serie</div></div>
          <div class="stat"><div class="stat-num">🏅 ${stats.best || 0}</div><div class="stat-label">Rekord</div></div>
        </div>
        <a class="row link-row" href="#/subjects"><span class="row-main"><span class="row-title">Fächer verwalten</span></span><span class="row-meta">›</span></a>
      </section>

      <section class="group">
        <h3 class="group-title">KI-Einstellungen</h3>
        <p class="hint">Der KI-Tutor nutzt Claude von Anthropic. Du brauchst einen eigenen API-Schlüssel von <b>console.anthropic.com</b> (Menü „API Keys“). Jede Anfrage kostet ein paar Cent und wird über dieses Konto abgerechnet. Der Schlüssel bleibt nur auf diesem Gerät und kommt nicht in die Sicherung.</p>
        <label class="field"><span>API-Schlüssel</span>
          <div class="input-row"><input id="k" type="password" value="${esc(apiKey)}" placeholder="sk-ant-…" autocomplete="off" autocapitalize="off" spellcheck="false">
          <button class="btn small" id="k-show" type="button">Zeigen</button></div></label>
        <label class="field"><span>Modell</span><select id="m">${ai.MODELS.map((m) => `<option value="${m.id}" ${m.id === model ? "selected" : ""}>${esc(m.label)}</option>`).join("")}</select></label>
        <div class="btn-row"><button class="btn" id="k-test">Verbindung prüfen</button><button class="btn primary" id="k-save">Speichern</button></div>
      </section>

      <section class="group">
        <h3 class="group-title">Daten</h3>
        <p class="hint">Alles liegt lokal auf diesem Gerät${usage ? ` (${usage})` : ""}. Um Lernzettel und Karten aufs iPad zu bringen: hier sichern, Datei per AirDrop schicken und dort importieren.</p>
        <button class="btn wide" id="exp">Sicherung erstellen</button>
        <label class="btn wide">Sicherung importieren<input type="file" accept="application/json,.json" id="imp" hidden></label>
        <button class="btn danger ghost wide" id="wipe">Alle Daten löschen</button>
      </section>
      <p class="muted center small">Lernwerk 1.0 · läuft offline · deine Daten gehören dir</p>`,
  });

  const saveProfile = async () => {
    await db.setKV("profile", { name: $("#p-name").value.trim(), grade: $("#p-grade").value, school: $("#p-school").value });
  };
  $("#p-name").onchange = saveProfile;
  $("#p-grade").onchange = saveProfile;
  $("#p-school").onchange = saveProfile;
  $("#p-goal").onchange = async (e) => { await db.setKV("dailyGoal", +e.target.value); toast("Tagesziel gespeichert"); };

  $("#k-show").onclick = () => {
    const k = $("#k");
    k.type = k.type === "password" ? "text" : "password";
    $("#k-show").textContent = k.type === "password" ? "Zeigen" : "Verbergen";
  };
  const saveKey = async () => {
    await db.setKV("apiKey", $("#k").value.trim());
    await db.setKV("model", $("#m").value);
  };
  $("#k-save").onclick = async () => { await saveKey(); toast("KI-Einstellungen gespeichert"); };
  $("#m").onchange = saveKey;
  $("#k-test").onclick = async () => {
    await saveKey();
    const b = $("#k-test");
    b.disabled = true; b.textContent = "Prüfe …";
    try {
      await ai.checkConnection();
      toast("✓ Verbindung klappt");
    } catch (err) {
      toast(ai.friendlyError(err));
    } finally {
      b.disabled = false; b.textContent = "Verbindung prüfen";
    }
  };

  $("#exp").onclick = async () => {
    const b = $("#exp");
    b.disabled = true; b.textContent = "Erstelle Sicherung …";
    try {
      const data = await db.exportAll();
      const name = `lernwerk-sicherung-${dayKey()}.json`;
      const file = new File([JSON.stringify(data)], name, { type: "application/json" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Lernwerk-Sicherung" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } catch (err) {
      if (err?.name !== "AbortError") toast(`Sicherung fehlgeschlagen: ${err.message}`);
    } finally {
      b.disabled = false; b.textContent = "Sicherung erstellen";
    }
  };
  $("#imp").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!(await confirmBox("Sicherung importieren? Gleiche Einträge werden überschrieben, alles andere bleibt.", "Importieren"))) return;
    try {
      await db.importAll(JSON.parse(await f.text()));
      toast("Sicherung importiert");
      go("#/", true);
    } catch (err) { toast(`Import fehlgeschlagen: ${err.message}`); }
  };
  $("#wipe").onclick = async () => {
    if (!(await confirmBox("Wirklich ALLE Lernzettel, Karten, Chats und Einstellungen löschen? Das kann man nicht rückgängig machen.", "Alles löschen", true))) return;
    await db.clearAll();
    await seed();
    toast("Alles gelöscht");
    go("#/", true);
  };
}

async function subjectsView() {
  const subjects = await getSubjects();
  page({
    title: "Fächer",
    back: "#/more",
    actions: `<button class="icon-btn" id="add" aria-label="Fach hinzufügen">${ICON.plus}</button>`,
    body: `<div class="list">${subjects.map((s) => `
      <button class="row" data-id="${s.id}">
        <span class="thumb doc" style="--c:${esc(s.color)}">${esc(s.emoji)}</span>
        <span class="row-main"><span class="row-title">${esc(s.name)}</span></span>
        <span class="row-meta">›</span>
      </button>`).join("")}</div>`,
  });
  $("#add").onclick = () => subjectSheet(null, subjects.length);
  $$("[data-id]").forEach((b) => (b.onclick = () => subjectSheet(subjects.find((s) => s.id === b.dataset.id))));
}

function subjectSheet(subject, order = 0) {
  const isNew = !subject;
  let color = subject?.color || SUBJECT_COLORS[order % SUBJECT_COLORS.length];
  openSheet(`
    <h3>${isNew ? "Neues Fach" : "Fach bearbeiten"}</h3>
    <div class="field-row">
      <label class="field narrow"><span>Symbol</span><input id="se" value="${esc(subject?.emoji || "📘")}" maxlength="4"></label>
      <label class="field"><span>Name</span><input id="sn" value="${esc(subject?.name || "")}" placeholder="z. B. Latein" autocomplete="off"></label>
    </div>
    <div class="colors" id="sc">${SUBJECT_COLORS.map((c) => `<button class="color ${c === color ? "on" : ""}" data-c="${c}" style="--c:${c}" aria-label="Farbe ${c}"></button>`).join("")}</div>
    <div class="btn-row">${isNew ? `<button class="btn" data-close>Abbrechen</button>` : `<button class="btn danger" id="sdel">Löschen</button>`}
    <button class="btn primary" id="ssave">Speichern</button></div>`,
  {
    onMount: (el, close) => {
      $("#sc", el).onclick = (e) => {
        const b = e.target.closest("[data-c]");
        if (!b) return;
        color = b.dataset.c;
        $$(".color", el).forEach((x) => x.classList.toggle("on", x === b));
      };
      $("#ssave", el).onclick = async () => {
        const name = $("#sn", el).value.trim();
        if (!name) { toast("Gib dem Fach einen Namen."); return; }
        const s = subject || { id: db.uid(), order };
        Object.assign(s, { name, emoji: $("#se", el).value.trim() || "📘", color });
        await db.put("subjects", s);
        close();
        route();
      };
      $("#sdel", el) && ($("#sdel", el).onclick = async () => {
        close();
        if (!(await confirmBox(`Fach „${subject.name}“ löschen? Lernzettel und Decks bleiben erhalten, nur ohne Fach.`, "Löschen", true))) return;
        for (const store of ["notes", "decks"]) {
          const rows = await db.byIndex(store, "subjectId", subject.id);
          await db.putMany(store, rows.map((r) => ({ ...r, subjectId: "" })));
        }
        await db.del("subjects", subject.id);
        route();
      });
    },
  });
}

function notFound() {
  page({ title: "Nicht gefunden", back: "#/", body: emptyState("Hier ist nichts", "Diese Seite gibt es nicht mehr.", "#/", "Zum Start") });
}

// ---------------------------------------------------------------- Router
const routes = [
  [/^#?\/?$/, homeView, "home"],
  [/^#\/subject\/([^/]+)$/, subjectView, "home"],
  [/^#\/subjects$/, subjectsView, "more"],
  [/^#\/notes$/, notesView, "notes"],
  [/^#\/note\/new$/, noteEditView, "notes"],
  [/^#\/note\/([^/]+)\/edit$/, noteEditView, "notes"],
  [/^#\/note\/([^/]+)$/, noteView, "notes"],
  [/^#\/decks$/, decksView, "cards"],
  [/^#\/deck\/([^/]+)$/, deckView, "cards"],
  [/^#\/study\/([^/]+)$/, studyView, "cards"],
  [/^#\/quiz\/deck\/([^/]+)$/, deckQuizView, "cards"],
  [/^#\/quiz\/note\/([^/]+)$/, noteQuizView, "notes"],
  [/^#\/tutor$/, tutorListView, "tutor"],
  [/^#\/tutor\/new$/, tutorNewView, "tutor"],
  [/^#\/tutor\/([^/]+)$/, tutorChatView, "tutor"],
  [/^#\/more$/, moreView, "more"],
];

async function route() {
  runCleanups();
  document.body.classList.remove("chat-mode");
  const [path, qs] = (location.hash || "#/").split("?");
  const q = Object.fromEntries(new URLSearchParams(qs || ""));
  for (const [re, fn, tab] of routes) {
    const m = path.match(re);
    if (!m) continue;
    $$("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
    try {
      await fn(m.slice(1), q);
    } catch (err) {
      console.error(err);
      page({ title: "Fehler", back: "#/", body: `<p class="error">${esc(err.message || String(err))}</p>` });
    }
    return;
  }
  notFound();
}

function renderNav() {
  const items = [["home", "#/", "Start", ICON.home], ["notes", "#/notes", "Lernzettel", ICON.notes], ["cards", "#/decks", "Karten", ICON.cards], ["tutor", "#/tutor", "Tutor", ICON.chat], ["more", "#/more", "Mehr", ICON.more]];
  $("#nav").innerHTML = `<div class="brand"><span class="brand-mark">L</span>Lernwerk</div>` +
    items.map(([tab, href, label, icon]) => `<a href="${href}" data-tab="${tab}">${icon}<span>${label}</span></a>`).join("");
}

async function start() {
  renderNav();
  await seed();
  db.requestPersistence();
  window.addEventListener("hashchange", route);
  await route();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("./sw.js").catch(() => { /* offline-Modus optional */ });
  }
}

start();
