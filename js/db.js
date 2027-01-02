// Opens, holds and saves the SQLite file. This is the ONLY module that
// touches sql.js, the File System Access API or the filesystem shape of
// data/. Everything else goes through store.js.
//
// Persistence model: app code (js/, css/, vendor/, schema.sql) is served
// read-only over http://localhost by the launcher. The user-writable data/
// folder is reached separately via the File System Access API, which is
// exactly the capability file:// cannot offer — the reason this app has to
// be served at all. The user picks the app folder once; the handle is
// remembered in this browser's IndexedDB for next time.

const BACKUPS_TO_KEEP = 30;
const SAVE_DEBOUNCE_MS = 2000;

let SQL = null;          // sql.js module
let db = null;           // sql.js Database instance
let rootHandle = null;   // FileSystemDirectoryHandle: the app folder
let dataHandle = null;   // .../data
let assetsHandle = null; // .../data/assets
let backupsHandle = null;// .../data/backups
let dbFileHandle = null; // .../data/c7.db

let dirty = false;
let saveTimer = null;
let state = { status: 'idle', saveState: 'saved', error: null };
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  for (const cb of listeners) cb(state);
}

export function subscribe(cb) {
  listeners.add(cb);
  cb(state);
  return () => listeners.delete(cb);
}

// --- tiny IndexedDB helper. Originally just remembered the directory
// handle; since the phone build (Stage 1, 2026-09-01) it is also the whole
// data home on browsers without the File System Access API: 'files' holds
// the SQLite bytes, 'assets' the attachment blobs, 'backups' rolling copies.
function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('c7-case-files', 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      for (const s of ['handles', 'files', 'assets', 'backups']) {
        if (!d.objectStoreNames.contains(s)) d.createObjectStore(s);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbGet(storeName, key) {
  const conn = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = conn.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}
async function idbSet(storeName, key, value) {
  const conn = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = conn.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbDelete(storeName, key) {
  const conn = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = conn.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbKeys(storeName) {
  const conn = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = conn.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export function hasFileSystemAccess() {
  return typeof window.showDirectoryPicker === 'function';
}

// Some phone browsers expose showDirectoryPicker but can't actually open a
// folder — she hit exactly this on Android (2026-09-01). A phone never
// wants the folder flow anyway: its data arrives by sync.
function looksLikeAPhone() {
  if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

// 'folder' = desktop Chrome/Edge, data lives in the visible data/ folder via
// the File System Access API. 'idb' = every browser without that API
// (phones, Safari, Firefox): the same SQLite database lives inside the
// browser's own IndexedDB instead — no folder picker, no connect screen.
let mode = 'folder';

export function storageMode() { return mode; }

/** Try to reconnect silently using a previously-granted handle. */
// a desktop that chose "Skip the folder" once is never asked again
const STORAGE_CHOICE_KEY = 'c7-storage-choice';

export async function init() {
  if (!hasFileSystemAccess() || looksLikeAPhone() || localStorage.getItem(STORAGE_CHOICE_KEY) === 'browser') {
    return useBrowserStorage();
  }
  setState({ status: 'connecting' });
  const saved = await idbGet('handles', 'root');
  if (!saved) {
    setState({ status: 'needs-connect' });
    return false;
  }
  const perm = await saved.queryPermission({ mode: 'readwrite' });
  if (perm !== 'granted') {
    setState({ status: 'needs-connect', pendingHandle: saved });
    return false;
  }
  rootHandle = saved;
  await open();
  return true;
}

/**
 * Skip the folder entirely and keep the database in this browser's own
 * storage. Automatic on phones; also offered as a button on the connect
 * screen so nobody is ever stuck at a folder picker.
 */
export async function useBrowserStorage() {
  mode = 'idb';
  try { localStorage.setItem(STORAGE_CHOICE_KEY, 'browser'); } catch (_) { /* private mode: ask again next time */ }
  setState({ status: 'connecting', pendingHandle: null, error: null });
  await open();
  return state.status === 'ready';
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} took longer than ${Math.round(ms / 1000)}s — something is stuck, not just slow.`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Must be called from a user gesture (a click). Shows the folder picker. */
export async function connect() {
  setState({ status: 'connecting' });
  try {
    const handle = state.pendingHandle
      ? state.pendingHandle
      : await window.showDirectoryPicker({ mode: 'readwrite' });
    // showDirectoryPicker({mode:'readwrite'}) already asks for readwrite —
    // check before asking again, so a granted handle never triggers a
    // second, easy-to-miss permission prompt.
    const already = await handle.queryPermission({ mode: 'readwrite' });
    const perm = already === 'granted' ? already : await handle.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      setState({ status: 'needs-connect', error: 'Permission was not granted.' });
      return false;
    }
    rootHandle = handle;
    try { localStorage.removeItem(STORAGE_CHOICE_KEY); } catch (_) { /* nothing to clear */ }
    await idbSet('handles', 'root', handle);
    await open();
    return true;
  } catch (e) {
    if (e && e.name === 'AbortError') {
      setState({ status: 'needs-connect', error: null });
      return false;
    }
    setState({ status: 'needs-connect', error: String(e && e.message || e) });
    return false;
  }
}

async function open() {
  try {
    if (mode === 'folder') {
      dataHandle = await rootHandle.getDirectoryHandle('data', { create: true });
      assetsHandle = await dataHandle.getDirectoryHandle('assets', { create: true });
      backupsHandle = await dataHandle.getDirectoryHandle('backups', { create: true });
    }

    if (!SQL) {
      SQL = await withTimeout(
        window.initSqlJs({ locateFile: (f) => `vendor/${f}` }),
        20000,
        'Loading the database engine'
      );
    }

    let bytes = null;
    let isNew = false;
    if (mode === 'idb') {
      const stored = await idbGet('files', 'c7.db');
      if (stored && stored.byteLength) bytes = new Uint8Array(stored.buffer || stored);
      else isNew = true;
    } else {
      try {
        dbFileHandle = await dataHandle.getFileHandle('c7.db', { create: false });
        const file = await dbFileHandle.getFile();
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch (e) {
        isNew = true;
        dbFileHandle = await dataHandle.getFileHandle('c7.db', { create: true });
      }
    }

    if (isNew || !bytes || bytes.length === 0) {
      db = new SQL.Database();
      const schemaRes = await withTimeout(fetch('js/schema.sql'), 10000, 'Loading the database schema');
      const schemaSql = await schemaRes.text();
      db.run(schemaSql);
      applyMigrations();
      setState({ status: 'ready', saveState: 'unsaved', freshlyCreated: true });
    } else {
      db = new SQL.Database(bytes);
      applyMigrations();
      setState({ status: 'ready', saveState: 'saved', freshlyCreated: false });
    }
  } catch (e) {
    setState({ status: 'error', error: String(e && e.message || e) });
  }
}

// Tables added after the first release. Every statement is idempotent so a
// database created from any earlier schema.sql gains them on open; keep
// each in step with its schema.sql definition.
const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS contradiction (
    id TEXT PRIMARY KEY,
    case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
    person_id TEXT REFERENCES person(id) ON DELETE SET NULL,
    a_evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    a_moment_id TEXT, a_quote TEXT,
    b_evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    b_moment_id TEXT, b_quote TEXT,
    note TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_contradiction_person ON contradiction(person_id)',
  // extra pictures on one evidence item (2026-09-08, her ask: "I want these
  // screenshots added to the relevant evidence"). A court decree runs to
  // several pages and a set of posts is several shots — one file_path column
  // could only ever hold the first. The item's own file_path stays the cover,
  // so every card thumbnail in the app keeps working untouched; these are the
  // pages after it. Sync needs no cloud change: c7_records is one generic
  // table, so a new entity name is all it takes.
  `CREATE TABLE IF NOT EXISTS evidence_shot (
    id TEXT PRIMARY KEY,
    evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    file_path TEXT, sha256 TEXT, bytes INTEGER, mime TEXT,
    caption TEXT,
    ord INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_evidence_shot_ev ON evidence_shot(evidence_id)',
  // "do not allow duplicates" (2026-09-11): a pair of same-named people
  // she's confirmed are genuinely different, so the duplicate flag stops
  // asking about them. See schema.sql for the full note.
  `CREATE TABLE IF NOT EXISTS distinct_pair (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL REFERENCES case_file(id) ON DELETE CASCADE,
    person_a_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
    person_b_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    UNIQUE(person_a_id, person_b_id)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_distinct_pair_case ON distinct_pair(case_id)',
  // the Fashion gallery (2026-09-26): a picture of one person's style, or
  // (person_id null) plain inspiration with nobody named. See schema.sql.
  `CREATE TABLE IF NOT EXISTS style_image (
    id TEXT PRIMARY KEY,
    person_id TEXT REFERENCES person(id) ON DELETE CASCADE,
    file_path TEXT, sha256 TEXT, bytes INTEGER, mime TEXT,
    source_url TEXT,
    dated TEXT, date_precision TEXT DEFAULT 'unknown',
    caption TEXT,
    origin TEXT NOT NULL DEFAULT 'upload',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_style_image_person ON style_image(person_id)',
  // the Inspo board (2026-10-08): themes (Productivity…), each with its own
  // people; quotes/accomplishments are one-per-line text. See schema.sql.
  `CREATE TABLE IF NOT EXISTS inspo_theme (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, ord INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS inspo_person (
    id TEXT PRIMARY KEY, theme_id TEXT NOT NULL REFERENCES inspo_theme(id) ON DELETE CASCADE,
    name TEXT NOT NULL, tagline TEXT, quotes TEXT, accomplishments TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_inspo_person_theme ON inspo_person(theme_id)',
  // the Learn page (2026-10-15): teachers she studies from, their lectures,
  // and timestamped moments. See schema.sql.
  `CREATE TABLE IF NOT EXISTS learn_teacher (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, subject TEXT, tagline TEXT,
    photo_path TEXT, photo_url TEXT, wikidata_id TEXT, person_id TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS learn_lecture (
    id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES learn_teacher(id) ON DELETE CASCADE,
    title TEXT NOT NULL, url TEXT, status TEXT NOT NULL DEFAULT 'queued',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS learn_moment (
    id TEXT PRIMARY KEY, lecture_id TEXT NOT NULL REFERENCES learn_lecture(id) ON DELETE CASCADE,
    seconds INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL DEFAULT 'point', text TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_learn_lecture_teacher ON learn_lecture(teacher_id)',
  'CREATE INDEX IF NOT EXISTS idx_learn_moment_lecture ON learn_moment(lecture_id)',
  // extra pictures on one milestone (2026-09-27, her ask: "let multiple
  // photos per milestone"). event.photo_path stays the cover, same split as
  // evidence/evidence_shot above.
  `CREATE TABLE IF NOT EXISTS event_photo (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
    file_path TEXT, sha256 TEXT, bytes INTEGER, mime TEXT,
    caption TEXT,
    ord INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_event_photo_event ON event_photo(event_id)',
  // a video on an event or milestone (2026-09-29, her ask: "add video to
  // the event in timeline or relationship"). Link-only, never downloaded —
  // same one-slot-vs-several split as event_photo above.
  `CREATE TABLE IF NOT EXISTS event_video (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    caption TEXT,
    ord INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_event_video_event ON event_video(event_id)',
  // a tree reads one case's links; without this every read scanned the whole table (v250: tens of thousands of links)
  'CREATE INDEX IF NOT EXISTS idx_relationship_case ON relationship(case_id)',
];
// columns added to existing tables after first release (SQLite has no
// ADD COLUMN IF NOT EXISTS, so check PRAGMA first)
const ADDED_COLUMNS = [
  ['person', 'gender', 'TEXT'],
  ['person', 'nationality', 'TEXT'],
  ['person', 'marital_status', 'TEXT'],
  ['video_moment', 'file_path', 'TEXT'], // a picture of the moment (2026-09-02)
  ['person', 'photo_path', 'TEXT'],      // profile picture as a stored asset (2026-09-02)
  ['person', 'photo_url', 'TEXT'],       // where it came from (Wikipedia) or a remote fallback
  ['person', 'wikidata_id', 'TEXT'],     // the Wikidata item a lookup matched — so a relative is recognised by identity, not by spelling (2026-09-03)
  ['person', 'role', 'TEXT'],            // a series cast member's character(s) — "Harvey Specter" (2026-09-21)
  ['case_file', 'hidden', 'INTEGER DEFAULT 0'], // "Move to People" on a thin person-kind case (2026-09-22): the case and all its content are untouched, it just stops being its own tile on the Cases grid — reached from People instead
  ['case_file', 'world', 'TEXT'],        // the fictional world this case is about, set at creation only; null = real research (2026-09-03)
  ['question', 'parent_id', 'TEXT'],     // questions & theories (2026-09-03): a row with parent_id is a theory answering that question
  ['question', 'person_id', 'TEXT'],     // what the question is about; null = the world / the case
  ['question', 'pick', 'INTEGER DEFAULT 0'], // her ★ on a theory — as many as she likes
  ['question', 'answer_id', 'TEXT'],     // the theory that settled the question (with resolved = 1)
  ['question', 'created_at', 'TEXT'],
  ['event', 'theory_id', 'TEXT'],        // theory timelines (2026-09-04): an event that belongs to a theory, never to the record
  ['event', 'songs', 'TEXT'],            // "Getaway Car · Delicate" — the song references an entry cites
  ['event', 'with_ids', 'TEXT'],         // the people an entry names ("with: Calvin Harris"), comma-joined person ids
  ['relationship', 'theory_id', 'TEXT'], // a theory-only link (dashed on the tree, never confirmed, never in Review)
  ['event', 'wikidata_id', 'TEXT'],      // works from Wikidata (2026-09-04): the album/single/song item behind a release event — re-running adds nothing twice
  ['person', 'name_needs_formatting', 'INTEGER DEFAULT 0'], // names (2026-09-13): still eligible for a Wikidata relabel even after the app's own capitaliser has cased it — see lookup.js's looksUnformatted
  ['event', 'photo_path', 'TEXT'],       // the poster (2026-09-13): the place/school/award's own picture, fetched once from Wikipedia and cached as an asset
  ['event', 'photo_url', 'TEXT'],        // where it came from, or a remote fallback
  ['event', 'relationship_id', 'TEXT'],  // Their Story (2026-09-15): a milestone that belongs to a relationship, not a person — lets a couple's own timeline exist even when one of them has more than one marriage on file
  ['person', 'commercial_override', 'INTEGER'], // Commercial tab gating (2026-09-15): null = auto-detect from occupation/events, 1 = always show, 0 = always hide — her manual correction for the rare miss
  ['case_file', 'wikidata_id', 'TEXT'],  // series cases (2026-09-21): the franchise's own Wikidata item, so "+installments" can be re-run without duplicating rows
  ['person', 'death_place', 'TEXT'],     // "maximum info" (2026-09-28, synth22): P20, only ever set for the deceased
  ['person', 'death_manner', 'TEXT'],    // same ask: P1196 (natural causes, accident, suicide…), only for the deceased
  // a company/corporation case (2026-09-29) — see schema.sql's case_file note
  ['case_file', 'founding_date', 'TEXT'], ['case_file', 'founding_date_precision', "TEXT DEFAULT 'unknown'"],
  ['case_file', 'founding_year_min', 'INTEGER'], ['case_file', 'founding_year_max', 'INTEGER'],
  ['case_file', 'founding_city', 'TEXT'], ['case_file', 'founding_country', 'TEXT'],
  ['case_file', 'headquarters_city', 'TEXT'], ['case_file', 'headquarters_country', 'TEXT'], // distinct from founding location (2026-09-30) — see schema.sql's case_file note
  ['case_file', 'reference_url', 'TEXT'], // a manual lookup link for a business Wikidata doesn't cover well (2026-10-01) — see schema.sql's case_file note
  ['case_file', 'franchise_date', 'TEXT'], ['case_file', 'franchise_date_precision', "TEXT DEFAULT 'unknown'"],
  ['case_file', 'franchise_year_min', 'INTEGER'], ['case_file', 'franchise_year_max', 'INTEGER'],
  ['inspo_person', 'photo_path', 'TEXT'], ['inspo_person', 'photo_url', 'TEXT'], ['inspo_person', 'wikidata_id', 'TEXT'], ['inspo_person', 'person_id', 'TEXT'], // Inspo Board photo / Wikidata match / link to a C7 person (2026-10-08)
  ['event', 'city', 'TEXT'], ['event', 'country', 'TEXT'], // a company case's Locations tab only — see schema.sql's event note
  ['case_file', 'shelf', 'TEXT'],        // the two shelves (2026-12-30): 'celebrity' | 'known' | null (= not sorted, private) — see js/privacy.js
  ['person', 'body_photo_path', 'TEXT'], ['person', 'body_photo_url', 'TEXT'], // People › Animals (2026-12-06): the full-length picture she chose, beside the face (photo_path)
];
function applyMigrations() {
  for (const sql of MIGRATIONS) db.run(sql);
  for (const [table, col, type] of ADDED_COLUMNS) {
    const cols = db.exec(`PRAGMA table_info(${table})`);
    const names = cols.length ? cols[0].values.map((r) => r[1]) : [];
    if (!names.includes(col)) db.run(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  }
}

export function isReady() {
  return state.status === 'ready' && !!db;
}

/** The whole database as SQLite bytes — for the Download-backup button. */
export function exportBytes() {
  if (!db) throw new Error('database not open');
  return db.export();
}

// --- query helpers used by store.js ---

export function exec(sql, params = []) {
  if (!db) throw new Error('database not open');
  const res = db.exec(sql, params);
  if (!res.length) return [];
  const { columns, values } = res[0];
  return values.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
}

export function run(sql, params = []) {
  if (!db) throw new Error('database not open');
  db.run(sql, params);
  markDirty();
}

export function runMany(statements) {
  if (!db) throw new Error('database not open');
  db.run('BEGIN');
  try {
    for (const [sql, params] of statements) db.run(sql, params || []);
    db.run('COMMIT');
  } catch (e) {
    db.run('ROLLBACK');
    throw e;
  }
  markDirty();
}

export function markDirty() {
  dirty = true;
  setState({ saveState: 'unsaved' });
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { persist(); }, SAVE_DEBOUNCE_MS);
}

function pad(n) { return String(n).padStart(2, '0'); }
function backupName() {
  const d = new Date();
  return `c7-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.db`;
}

// A backup is kept only when the data really changed, and at most one per
// BACKUP_GAP_MS (2026-10-25: every minute's sync marked the db dirty and the
// save copied the identical file again, so 30 backups held ~30 minutes of the
// same bytes and real history was pruned away).
const BACKUP_GAP_MS = 10 * 60 * 1000;
let lastBackupHash = null; // sha256 of the newest backup (read once, then kept)
let lastBackupAt = 0;      // when the newest backup was made
let backupScanned = false;

async function newestBackupInfo() {
  if (backupScanned) return;
  backupScanned = true;
  try {
    if (mode === 'idb') {
      const names = (await idbKeys('backups')).filter((n) => String(n).startsWith('c7-')).sort();
      for (let i = names.length - 1; i >= 0; i--) {
        const bytes = await idbGet('backups', names[i]);
        if (bytes && bytes.byteLength) { lastBackupHash = await sha256(bytes); lastBackupAt = backupTime(names[i]); break; }
      }
    } else {
      const files = [];
      for await (const [name, h] of backupsHandle.entries()) {
        if (name.startsWith('c7-') && name.endsWith('.db')) files.push([name, h]);
      }
      files.sort((a, b) => (a[0] < b[0] ? -1 : 1));
      for (let i = files.length - 1; i >= 0; i--) {
        const f = await files[i][1].getFile();
        if (f.size > 0) { lastBackupHash = await sha256(await f.arrayBuffer()); lastBackupAt = f.lastModified || backupTime(files[i][0]); break; }
      }
    }
  } catch (_) { /* no backups yet */ }
}
function backupTime(name) {
  const m = /^c7-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0;
}
/** Back up `existing` (the bytes about to be overwritten) unless it is the same as the newest backup, or one was made in the last 10 minutes. */
async function wantBackup(existingHash) {
  await newestBackupInfo();
  if (existingHash === lastBackupHash) return false;
  return Date.now() - lastBackupAt >= BACKUP_GAP_MS;
}
function noteBackup(hash) { lastBackupHash = hash; lastBackupAt = Date.now(); }

async function pruneBackups() {
  const names = [];
  for await (const [name, h] of backupsHandle.entries()) {
    if (!(name.startsWith('c7-') && name.endsWith('.db'))) continue;
    // a 0-byte file is a save that was cut off before it wrote anything: it
    // holds nothing, so it is cleared away and never counts as a backup
    try {
      if ((await h.getFile()).size === 0) { await backupsHandle.removeEntry(name); continue; }
    } catch (_) { /* unreadable: leave it */ }
    names.push(name);
  }
  names.sort();
  const excess = names.length - BACKUPS_TO_KEEP;
  for (let i = 0; i < excess; i++) {
    try { await backupsHandle.removeEntry(names[i]); } catch (_) { /* ignore */ }
  }
}

// IDB storage is thriftier than a disk folder — keep fewer rolling backups
const IDB_BACKUPS_TO_KEEP = 5;

async function pruneIdbBackups() {
  const names = (await idbKeys('backups')).filter((n) => String(n).startsWith('c7-')).sort();
  const excess = names.length - IDB_BACKUPS_TO_KEEP;
  for (let i = 0; i < excess; i++) {
    try { await idbDelete('backups', names[i]); } catch (_) { /* ignore */ }
  }
}

export async function persist() {
  if (!db || !dirty || saveHold) return; // nothing is saved in the middle of an all or nothing batch
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  setState({ saveState: 'saving' });
  try {
    const bytes = db.export();
    const newHash = await sha256(bytes);
    if (mode === 'idb') {
      // back up what's currently stored BEFORE overwriting it — same law
      // as the folder mode, browser-storage edition
      let existing = null;
      try { existing = await idbGet('files', 'c7.db'); } catch (_) { /* first-ever save */ }
      const existingHash = existing && existing.byteLength ? await sha256(existing) : null;
      if (existingHash !== newHash) { // nothing changed: no write, no backup
        if (existingHash && await wantBackup(existingHash)) {
          try {
            await idbSet('backups', backupName(), existing);
            noteBackup(existingHash);
            await pruneIdbBackups();
          } catch (_) { /* a failed backup never blocks the save */ }
        }
        await idbSet('files', 'c7.db', bytes);
      }
    } else {
      // back up whatever is currently on disk BEFORE overwriting it
      let existingBuf = null;
      try {
        const existing = await dbFileHandle.getFile();
        if (existing.size > 0) existingBuf = await existing.arrayBuffer();
      } catch (_) { /* first-ever save, nothing to back up yet */ }
      const existingHash = existingBuf ? await sha256(existingBuf) : null;
      if (existingHash !== newHash) { // nothing changed: no write, no backup
        if (existingHash && await wantBackup(existingHash)) {
          const name = backupName();
          try {
            const backupHandle = await backupsHandle.getFileHandle(name, { create: true });
            const w = await backupHandle.createWritable();
            await w.write(existingBuf);
            await w.close();
            noteBackup(existingHash);
          } catch (_) {
            try { await backupsHandle.removeEntry(name); } catch (__) { /* nothing was made */ }
          }
          try { await pruneBackups(); } catch (_) { /* ignore */ }
        }
        const writable = await dbFileHandle.createWritable();
        await writable.write(bytes);
        await writable.close();
      }
    }

    dirty = false;
    setState({ saveState: 'saved', error: null });
  } catch (e) {
    setState({ saveState: 'error', error: String(e && e.message || e) });
    // deliberately do not clear `dirty` and do not schedule a retry —
    // a failed write must stay visible, never silently swallowed.
  }
}

window.addEventListener('pagehide', () => { if (dirty) persist(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && dirty) persist(); });

// --- asset storage (data/assets/), keyed by content hash ---

// All or nothing (v274). A big import must never be left half done: while the batch runs nothing is
// saved to disk and sync does not run; if anything throws, the data is put back exactly as it was.
let saveHold = false;
export function isHeld() { return saveHold; }
export async function allOrNothing(fn) {
  if (!db) throw new Error('database not open');
  if (saveHold) throw new Error('another batch is running');
  const before = db.export();
  const wasDirty = dirty;
  saveHold = true;
  try {
    const out = await fn();
    saveHold = false;
    markDirty();
    return out;
  } catch (e) {
    const Database = db.constructor;
    try { db.close(); } catch (_) { /* the old copy is dropped either way */ }
    db = new Database(before);
    saveHold = false;
    dirty = wasDirty;
    setState({ saveState: wasDirty ? 'unsaved' : 'saved' });
    throw e;
  }
}

/**
 * A safety copy of the data as it is now, made before a big import (v271). Its name does not start
 * with "c7-", so the tidy of old backups never removes it. False when it could not be written.
 */
export async function backupNow(prefix) {
  try {
    const bytes = exportBytes();
    if (!bytes || !bytes.length) return false;
    const name = `${prefix}-${backupName().slice(3)}`;
    if (mode === 'idb') { await idbSet('backups', name, bytes); return true; }
    try {
      const handle = await backupsHandle.getFileHandle(name, { create: true });
      const w = await handle.createWritable();
      await w.write(bytes);
      await w.close();
      return (await handle.getFile()).size > 0;
    } catch (_) {
      try { await backupsHandle.removeEntry(name); } catch (__) { /* nothing was made */ }
      return false;
    }
  } catch (_) { return false; }
}

/**
 * The text of a file in her data folder, read only: null when there is no such file or the app is not
 * working from a folder. Used for the extra study sets, which stay on this computer (v270).
 */
export async function readDataText(...parts) {
  if (mode !== 'folder' || !dataHandle) return null;
  try {
    let dir = dataHandle;
    for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: false });
    const handle = await dir.getFileHandle(parts[parts.length - 1], { create: false });
    return await (await handle.getFile()).text();
  } catch (_) { return null; }
}

export async function sha256(arrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Store a File's bytes keyed by hash, return {filePath, sha256, bytes, mime}. */
export async function storeAsset(file) {
  const buf = await file.arrayBuffer();
  const hash = await sha256(buf);
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  const filePath = `${hash}.${ext}`;
  const mime = file.type || 'application/octet-stream';
  if (mode === 'idb') {
    await idbSet('assets', filePath, new Blob([buf], { type: mime }));
  } else {
    const handle = await assetsHandle.getFileHandle(filePath, { create: true });
    const w = await handle.createWritable();
    await w.write(buf);
    await w.close();
  }
  return { filePath, sha256: hash, bytes: file.size, mime };
}

/** Save bytes fetched from the cloud under an existing file path (this device didn't have them). */
export async function importAsset(filePath, blob, mime) {
  if (mode === 'idb') {
    await idbSet('assets', filePath, blob.type ? blob : new Blob([blob], { type: mime || 'application/octet-stream' }));
    return;
  }
  const handle = await assetsHandle.getFileHandle(filePath, { create: true });
  const w = await handle.createWritable();
  await w.write(await blob.arrayBuffer());
  await w.close();
}

/**
 * Resolve an asset's bytes as an object URL for display (images, PDFs).
 * The bytes are copied into memory first: a URL backed by the File itself
 * dies the moment the file on disk is touched — and her data folder lives
 * in OneDrive, which touches every file it syncs (2026-09-02: Dolly's
 * picture showed once, then never again until a reload).
 */
export async function assetUrl(filePath) {
  if (mode === 'idb') {
    const blob = await idbGet('assets', filePath);
    if (!blob) throw new Error('asset not found in browser storage');
    return URL.createObjectURL(blob);
  }
  const handle = await assetsHandle.getFileHandle(filePath, { create: false });
  const file = await handle.getFile();
  const bytes = await file.arrayBuffer();
  return URL.createObjectURL(new Blob([bytes], { type: file.type || 'application/octet-stream' }));
}
