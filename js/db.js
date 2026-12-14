// Lokale Datenbank (IndexedDB). Alles bleibt auf dem Gerät.
const DB_NAME = "lernwerk";
const DB_VERSION = 1;
export const STORES = ["subjects", "notes", "images", "decks", "cards", "chats", "kv"];

let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (db.objectStoreNames.contains(name)) continue;
          const os = db.createObjectStore(name, { keyPath: "id" });
          if (name === "cards") os.createIndex("deckId", "deckId");
          if (name === "notes" || name === "decks") os.createIndex("subjectId", "subjectId");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });

export async function get(store, id) {
  if (id == null) return undefined;
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).get(id));
}

export async function all(store) {
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).getAll());
}

export async function byIndex(store, index, value) {
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).index(index).getAll(value));
}

export async function put(store, obj) {
  const db = await open();
  const t = db.transaction(store, "readwrite");
  t.objectStore(store).put(obj);
  await done(t);
  return obj;
}

export async function putMany(store, list) {
  const db = await open();
  const t = db.transaction(store, "readwrite");
  const os = t.objectStore(store);
  for (const o of list) os.put(o);
  await done(t);
}

export async function del(store, id) {
  const db = await open();
  const t = db.transaction(store, "readwrite");
  t.objectStore(store).delete(id);
  await done(t);
}

export async function delMany(store, ids) {
  const db = await open();
  const t = db.transaction(store, "readwrite");
  const os = t.objectStore(store);
  for (const id of ids) os.delete(id);
  await done(t);
}

export async function clearAll() {
  const db = await open();
  const t = db.transaction(STORES, "readwrite");
  for (const s of STORES) t.objectStore(s).clear();
  await done(t);
}

export async function getKV(key, fallback) {
  const row = await get("kv", key);
  return row === undefined ? fallback : row.value;
}

export function setKV(key, value) {
  return put("kv", { id: key, value });
}

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// Bittet iOS, die Daten nicht automatisch zu löschen.
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch { /* nicht unterstützt */ }
  return false;
}

// ---- Sicherung (Export/Import) ----

function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

async function dataURLToBlob(url) {
  const r = await fetch(url);
  return r.blob();
}

export async function exportAll() {
  const out = { app: "lernwerk", version: 1, exportedAt: new Date().toISOString(), data: {} };
  for (const s of STORES) {
    let rows = await all(s);
    if (s === "kv") rows = rows.filter((r) => r.id !== "apiKey"); // Schlüssel nie mitsichern
    if (s === "images") {
      rows = await Promise.all(rows.map(async (r) => ({ ...r, blob: undefined, dataURL: await blobToDataURL(r.blob) })));
    }
    out.data[s] = rows;
  }
  return out;
}

export async function importAll(json) {
  if (!json || json.app !== "lernwerk" || !json.data) throw new Error("Das ist keine Lernwerk-Sicherung.");
  for (const s of STORES) {
    let rows = json.data[s] || [];
    if (s === "images") {
      rows = await Promise.all(rows.map(async (r) => {
        const { dataURL, ...rest } = r;
        return { ...rest, blob: await dataURLToBlob(dataURL) };
      }));
    }
    await putMany(s, rows);
  }
}
