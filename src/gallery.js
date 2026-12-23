// The gallery: every photo, strip, photobooth shot and video you take is
// kept in one place (IndexedDB, on this device only — nothing leaves it),
// so you can tick the ones you want and download them, one by one or as a
// single zip. If IndexedDB is unavailable the gallery falls back to memory
// for the session.

const DB_NAME = 'unwrap-me-gallery';
const STORE = 'media';
let dbPromise = null;
let memoryFallback = null; // array, when IndexedDB can't be used
export let galleryPersistent = true;

function openDb() {
  if (memoryFallback) return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch { return resolve(null); }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  }).then((db) => {
    if (!db) { galleryPersistent = false; memoryFallback = []; }
    return db;
  });
  return dbPromise;
}

function tx(db, mode, run) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.onerror = () => reject(t.error);
  });
}

// item: { kind: 'photo'|'strip'|'photobooth'|'video', blob, thumb, name, createdAt }
export async function addToGallery(item) {
  const record = { ...item, createdAt: item.createdAt ?? Date.now() };
  const db = await openDb();
  if (!db) {
    record.id = (memoryFallback.at(-1)?.id ?? 0) + 1;
    memoryFallback.push(record);
    return record;
  }
  record.id = await tx(db, 'readwrite', (s) => s.add(record));
  return record;
}

export async function listGallery() {
  const db = await openDb();
  const all = db ? await tx(db, 'readonly', (s) => s.getAll()) : [...memoryFallback];
  return all.sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
}

export async function countGallery() {
  const db = await openDb();
  return db ? tx(db, 'readonly', (s) => s.count()) : memoryFallback.length;
}

export async function deleteFromGallery(ids) {
  const db = await openDb();
  if (!db) {
    memoryFallback = memoryFallback.filter((r) => !ids.includes(r.id));
    return;
  }
  await Promise.all(ids.map((id) => tx(db, 'readwrite', (s) => s.delete(id))));
}

// a small jpeg thumbnail data-URL from any canvas (photo, strip, or the
// stage at the moment a recording stops)
export function makeThumb(canvas, width = 360) {
  const scale = Math.min(1, width / canvas.width);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(canvas.width * scale));
  cv.height = Math.max(1, Math.round(canvas.height * scale));
  cv.getContext('2d').drawImage(canvas, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.72);
}

// ---- a tiny store-only zip writer (no compression: photos and videos are
// already compressed, so this is fast and dependency-free) ------------------
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function zipStore(files) {
  // files: [{ name, blob }]
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  for (const file of files) {
    const name = enc.encode(file.name);
    const data = new Uint8Array(await file.blob.arrayBuffer());
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0x800, true); // UTF-8 names
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(local.buffer), name, data);

    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
