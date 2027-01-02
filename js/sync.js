// Record-by-record cloud sync — Stage 2 of the phone build (2026-09-01).
//
// Shape (the pharmacy's post-incident lessons, applied from day one):
//  - every synced record is one row in the cloud's c7_records table
//    (entity + id + full row as JSON + updated_at + deleted tombstone)
//  - every cycle PULLS before it PUSHES (catch-up gating — a stale device
//    must absorb the world before it speaks)
//  - deletes travel as tombstones, never as absences
//  - per-record last-writer-wins; a record with a pending local change is
//    never overwritten by a pull (it wins locally and pushes next)
//  - sync never blocks boot, never auto-reloads, never throws past itself
//
// change_log stays device-local audit and does not sync.

import * as db from './db.js';
import { markOutboxReady, setOutboxListener, nowISO, tidyNames, assignCasesToPlacelessPeople, backfillShelves } from './store.js';
import { splitOutbox } from './privacy.js';
import { SUPABASE_URL, SUPABASE_KEY, AUTH_STORAGE_KEY } from './config.js';

const SYNC_TABLES = [
  'case_file', 'person', 'person_alias', 'address', 'relationship', 'event', 'event_photo',
  'event_video', 'source', 'evidence', 'video_moment', 'evidence_shot', 'evidence_link', 'tag', 'tagging',
  'claim', 'question', 'finding', 'contradiction', 'distinct_pair', 'style_image',
  'inspo_theme', 'inspo_person', 'learn_teacher', 'learn_lecture', 'learn_moment',
];
const PAGE = 500;
const PUSH_BATCH = 100;
const INTERVAL_MS = 60000;
const SOON_MS = 3000;

let sb = null;            // supabase client (null until the CDN lib loads)
let session = null;
let running = false;
let timer = null;
let tableColumns = {};    // table -> [column names]
let state = { status: 'off', pending: 0, lastSync: null, error: null, pulledAt: null };
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  for (const cb of listeners) { try { cb(state); } catch (_) {} }
}
export function subscribe(cb) { listeners.add(cb); cb(state); return () => listeners.delete(cb); }
export function getState() { return state; }
export function currentUser() { return session?.user?.email || null; }
export function currentUserId() { return session?.user?.id || null; }
export function getClient() { return sb; }

// ---- local plumbing ------------------------------------------------------

function ensureLocalTables() {
  db.run('CREATE TABLE IF NOT EXISTS c7_outbox (entity TEXT NOT NULL, entity_id TEXT NOT NULL, queued_at TEXT NOT NULL, PRIMARY KEY (entity, entity_id))');
  db.run('CREATE TABLE IF NOT EXISTS c7_sync_meta (key TEXT PRIMARY KEY, value TEXT)');
}

function metaGet(key) {
  const r = db.exec('SELECT value FROM c7_sync_meta WHERE key=?', [key]);
  return r.length ? r[0].value : null;
}
function metaSet(key, value) {
  db.run('INSERT OR REPLACE INTO c7_sync_meta (key, value) VALUES (?,?)', [key, value]);
}

function columnsOf(table) {
  if (!tableColumns[table]) {
    tableColumns[table] = db.exec(`PRAGMA table_info(${table})`).map((c) => c.name);
  }
  return tableColumns[table];
}

function pendingCount() {
  const r = db.exec('SELECT COUNT(*) AS n FROM c7_outbox');
  return r.length ? r[0].n : 0;
}

// tagging has a composite key; its outbox entity_id is "tag:targetType:targetId"
function readLocalRow(entity, entityId) {
  if (entity === 'tagging') {
    const [tagId, targetType, targetId] = String(entityId).split(':');
    const r = db.exec('SELECT * FROM tagging WHERE tag_id=? AND target_type=? AND target_id=?', [tagId, targetType, targetId]);
    return r[0] || null;
  }
  const r = db.exec(`SELECT * FROM ${entity} WHERE id=?`, [entityId]);
  return r[0] || null;
}

function hasPendingLocalChange(entity, entityId) {
  const r = db.exec('SELECT 1 FROM c7_outbox WHERE entity=? AND entity_id=?', [entity, entityId]);
  return r.length > 0;
}

// A pulled tagging record's own `id` is a hashed placeholder (see push()'s
// taggingCloudId, below) — never the tagId:targetType:targetId triple every
// LOCAL lookup (the outbox, readLocalRow) is keyed by. Anything that needs
// to match a pulled tagging record against local state has to rebuild that
// triple from the record's own `data` first.
function localEntityId(record) {
  if (record.entity !== 'tagging') return record.id;
  const d = record.data || {};
  return `${d.tag_id}:${d.target_type}:${d.target_id}`;
}

/** Returns true only when this device's data actually changed. */
function applyRemote(record) {
  const entity = record.entity;
  if (!SYNC_TABLES.includes(entity)) return false;
  const cols = columnsOf(entity);
  const localId = localEntityId(record);
  if (record.deleted) {
    const existing = readLocalRow(entity, localId);
    if (!existing || existing.deleted_at != null) return false; // already gone here
    if (entity === 'tagging') {
      const [tagId, targetType, targetId] = localId.split(':');
      db.run('DELETE FROM tagging WHERE tag_id=? AND target_type=? AND target_id=?', [tagId, targetType, targetId]);
    } else if (cols.includes('deleted_at')) {
      db.run(`UPDATE ${entity} SET deleted_at=? WHERE id=? AND deleted_at IS NULL`, [record.updated_at || nowISO(), record.id]);
    } else {
      db.run(`DELETE FROM ${entity} WHERE id=?`, [record.id]);
    }
    return true;
  }
  const data = { ...(record.data || {}) };
  const local = readLocalRow(entity, localId);
  // the shelves (2026-12-30): only public rows are ever uploaded, so a case that
  // arrives from the cloud is a Celebrity case; and the cloud never moves a case
  // this laptop has marked Known back to Celebrity
  if (entity === 'case_file') {
    if (local && local.shelf === 'known') delete data.shelf;
    else if (!local && !data.shelf) data.shelf = 'celebrity';
  }
  // last-writer-wins per record: an older remote copy never overwrites newer
  // local. Equal timestamps are the SAME version.
  if (entity !== 'tagging' && cols.includes('updated_at')) {
    if (local && local.updated_at && data.updated_at && local.updated_at >= data.updated_at) return false;
  }
  const useCols = cols.filter((c) => c in data);
  if (!useCols.length) return false;
  // Twelve of the sixteen tables carry no updated_at, so the check above
  // cannot tell "the row I already hold" from a change. The overlap window
  // re-delivers her own rows every cycle; a row identical to the local one
  // is not a change — and saying it was repainted her screen every minute
  // (review, 2026-09-03).
  const same = (a, b) => (a === undefined ? null : a) === (b === undefined ? null : b);
  if (local && useCols.every((c) => same(local[c], data[c]))) return false;
  // upsert, not INSERT OR REPLACE: REPLACE deletes the row first, so any
  // column the sending device did not carry (an older app version without
  // gender, nationality or photo_path) came back NULL on this device.
  // Columns absent from the payload are left exactly as they are.
  const pk = entity === 'tagging' ? null : 'id';
  if (pk) {
    const setCols = useCols.filter((c) => c !== 'id');
    const sets = setCols.length ? setCols.map((c) => `${c}=excluded.${c}`).join(',') : 'id=excluded.id';
    db.run(
      `INSERT INTO ${entity} (${useCols.join(',')}) VALUES (${useCols.map(() => '?').join(',')})
       ON CONFLICT(id) DO UPDATE SET ${sets}`,
      useCols.map((c) => data[c])
    );
    return true;
  }
  db.run(
    `INSERT OR REPLACE INTO ${entity} (${useCols.join(',')}) VALUES (${useCols.map(() => '?').join(',')})`,
    useCols.map((c) => data[c])
  );
  return true;
}

// ---- the cycle: pull, then push -----------------------------------------

// The pull cursor is the cloud row's updated_at, which push() stamps with
// the PUSH time (not the edit time). A phone edit made at 13:35 but pushed
// at 13:50 — after the desktop had already pulled past 13:35 — would
// otherwise never arrive. Plus a ten-minute overlap: applying a record
// twice is harmless (last-writer-wins), missing one is not. The overlap is
// ten minutes of REAL time after the cursor last moved: a push that was
// in flight when we pulled has landed by then, and re-fetching the same
// batch every minute for the rest of the day bought nothing.
const OVERLAP_MS = 10 * 60 * 1000;
const EPOCH = '1970-01-01T00:00:00Z';

async function pull() {
  const since = metaGet('last_pull') || EPOCH;
  const sinceAt = metaGet('last_pull_at');
  const open = sinceAt == null ? OVERLAP_MS : Math.max(0, OVERLAP_MS - (Date.now() - Number(sinceAt)));
  let newest = since;
  let applied = 0;
  let cursor = new Date(Math.max(0, Date.parse(since) - open)).toISOString();
  if (Number.isNaN(Date.parse(since))) cursor = since;
  // the window has closed: nothing stamped at or before `since` can still
  // arrive, so the first page starts strictly after it
  let op = open > 0 || since === EPOCH ? 'gte' : 'gt';
  // updated_at is NOT unique — push() stamps a whole batch of 100 with one
  // timestamp — so paging with `gt(lastSeen)` would step over every other
  // row sharing that instant, permanently. Page with `gte` instead and
  // remember which ids were already applied AT the cursor instant.
  // (Found by review 2026-09-03, before her data crossed one page.)
  let seenAtCursor = new Set();
  for (;;) {
    const { data, error } = await sb
      .from('c7_records')
      .select('id, entity, data, updated_at, deleted')
      [op]('updated_at', cursor)
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(PAGE);
    if (error) throw error;
    op = 'gte';
    if (!data || !data.length) break;
    let advanced = false;
    let fresh = 0;
    for (const rec of data) {
      if (rec.updated_at === cursor && seenAtCursor.has(rec.id)) continue; // already applied this instant
      if (rec.updated_at > cursor) { cursor = rec.updated_at; seenAtCursor = new Set(); advanced = true; }
      seenAtCursor.add(rec.id);
      fresh += 1;
      // a record she edited here and hasn't pushed yet wins locally
      if (!hasPendingLocalChange(rec.entity, localEntityId(rec)) && applyRemote(rec)) applied += 1;
      if (rec.updated_at > newest) newest = rec.updated_at;
    }
    if (data.length < PAGE) break;
    // A full page that is entirely one instant cannot be paged past without
    // losing the rest of it. PUSH_BATCH (100) is far below PAGE (500), so
    // this should be unreachable — if it ever happens, say so instead of
    // silently dropping records.
    if (!advanced && !fresh) {
      throw new Error(`More than ${PAGE} records share one timestamp — use "Re-pull everything" in this drawer.`);
    }
  }
  if (newest !== since) { metaSet('last_pull', newest); metaSet('last_pull_at', String(Date.now())); }
  return applied;
}

// c7_records.id is a uuid column; tagging's own key (tagId:targetType:
// targetId) isn't one, so it's hashed into a stable, uuid-shaped id instead
// of being sent raw — the same composite key always maps to the same hash,
// so repeated tag/untag of the same pair still upserts in place rather than
// piling up duplicate cloud rows. Found live, 2026-09-30: every tag/untag
// push had been failing Postgres's "invalid input syntax for type uuid"
// check since sync shipped — one bad row in a batch throws for the whole
// batch, and a permanently-failing batch is never cleared from the outbox,
// so it blocks every later-queued record behind it too (471 stuck on her
// real device, sync fully wedged). The real composite key travels in `data`
// (tag_id/target_type/target_id) instead, which is what applyRemote()'s own
// tagging lookups read now — never this id.
async function taggingCloudId(compositeKey) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(compositeKey)));
  const hex = [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function push() {
  // queued_at comes along so the delete below can tell "the entry I just
  // uploaded" from "a newer edit to the same record, queued while I was on
  // the network" — deleting the latter lost that edit until the next change
  const queued = db.exec('SELECT entity, entity_id, queued_at FROM c7_outbox ORDER BY queued_at LIMIT 1000');
  if (!queued.length) return;
  // Known people never leave this laptop (privacy.js): their rows are dropped
  // from the queue here, at the one place anything is uploaded, so every path
  // that queues (edits, first sign-in, a re-queue) is covered. Unsorted counts as Known.
  const { send: items, keep: held } = splitOutbox(queued);
  if (held.length) {
    db.runMany(held.map(({ entity, entity_id, queued_at }) => ['DELETE FROM c7_outbox WHERE entity=? AND entity_id=? AND queued_at=?', [entity, entity_id, queued_at]]));
  }
  if (!items.length) return;
  const uid = session.user.id;
  for (let i = 0; i < items.length; i += PUSH_BATCH) {
    // the shelf can change while an earlier batch was on the network: check this batch again
    const { send: slice, keep: heldNow } = splitOutbox(items.slice(i, i + PUSH_BATCH));
    if (heldNow.length) db.runMany(heldNow.map(({ entity, entity_id, queued_at }) => ['DELETE FROM c7_outbox WHERE entity=? AND entity_id=? AND queued_at=?', [entity, entity_id, queued_at]]));
    if (!slice.length) continue;
    const pushedAt = nowISO();
    const rows = await Promise.all(slice.map(async ({ entity, entity_id }) => {
      const row = readLocalRow(entity, entity_id);
      const gone = !row || (row.deleted_at != null);
      let data = gone ? (row || {}) : row;
      let cloudId = String(entity_id);
      if (entity === 'tagging') {
        const [tagId, targetType, targetId] = String(entity_id).split(':');
        data = { ...data, tag_id: tagId, target_type: targetType, target_id: targetId };
        cloudId = await taggingCloudId(entity_id);
      }
      return {
        owner_id: uid,
        entity,
        id: cloudId,
        data,
        deleted: gone,
        // arrival time, so other devices' pull cursors can't skip it; the
        // row's own updated_at (inside data) still decides last-writer-wins
        updated_at: pushedAt,
      };
    }));
    const { error } = await sb.from('c7_records').upsert(rows, { onConflict: 'owner_id,entity,id' });
    if (error) throw error;
    db.runMany(slice.map(({ entity, entity_id, queued_at }) => ['DELETE FROM c7_outbox WHERE entity=? AND entity_id=? AND queued_at=?', [entity, entity_id, queued_at]]));
  }
}

// First sign-in on any device: queue EVERY local row for upload, once.
// Upserts are idempotent and per-record last-writer-wins, so re-sending
// rows the cloud already has is harmless — and it means the order devices
// sign in can never cause a device's existing data to be skipped (an
// earlier version only uploaded when the cloud was empty; a phone that
// created one record first would have silently blocked the desktop's
// whole upload). The pull that precedes this has already applied anything
// newer from the cloud. If the cloud already holds data, this device's
// untouched example case is removed rather than pushed up as a duplicate.
async function migrateIfFirst() {
  if (metaGet('migration_done')) return;
  const { count, error } = await sb.from('c7_records').select('id', { count: 'exact', head: true });
  if (error) throw error;
  if (count > 0) {
    // the seed is named "Example: The Harrow Household" — match loosely
    const seed = db.exec("SELECT id FROM case_file WHERE name LIKE '%Harrow Household%' AND deleted_at IS NULL");
    for (const s of seed) {
      if (!hasPendingLocalChange('case_file', s.id)) {
        db.run('UPDATE case_file SET deleted_at=? WHERE id=?', [nowISO(), s.id]);
      }
    }
  }
  const statements = [];
  for (const t of SYNC_TABLES) {
    for (const row of db.exec(`SELECT * FROM ${t}`)) {
      const id = t === 'tagging' ? `${row.tag_id}:${row.target_type}:${row.target_id}` : row.id;
      statements.push(['INSERT OR REPLACE INTO c7_outbox (entity, entity_id, queued_at) VALUES (?,?,?)', [t, id, nowISO()]]);
    }
  }
  if (statements.length) db.runMany(statements);
  metaSet('migration_done', '1');
}

export async function syncNow() {
  if (!sb || !session || running || !db.isReady() || db.isHeld()) return; // never in the middle of an all or nothing batch
  // no signal: nothing is tried and nothing is lost. The outbox keeps every change and the next run sends it.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { setState({ status: 'offline', pending: pendingCount(), error: null }); return; }
  running = true;
  setState({ status: 'syncing', error: null });
  try {
    await migrateIfFirst();
    const pulled = await pull();
    // what arrived is written to storage NOW, not on the 2s timer — on the
    // phone the app is often closed before a timer fires (2026-09-03)
    if (pulled) { try { await db.persist(); } catch (_) { /* the timer will retry */ } }
    // the quiet name tidy (2026-09-13): only after this device has caught up
    // with the world, never before — a stale capitalisation fix must not
    // out-race a genuine edit another device already pushed. No-ops after
    // its first real run (the flag lives in the database file itself).
    await tidyNames();
    // her ask, 2026-09-26: every person gets a real case, none left "no
    // case yet" — same timing rule as tidyNames, after this device has
    // caught up, never before
    await assignCasesToPlacelessPeople();
    // the shelves arrive (2026-12-30): once per database file, before anything is uploaded
    await backfillShelves();
    await push();
    setState({ status: 'idle', pending: pendingCount(), lastSync: Date.now(), error: null, pulledAt: pulled ? Date.now() : state.pulledAt });
  } catch (e) {
    setState({ status: 'error', pending: pendingCount(), error: String(e && e.message || e) });
  } finally {
    running = false;
  }
}

/** Is this device signed in, or was it when last online? (The sign in is kept even when the sync library could not load.) */
export function hasAccount() {
  if (session) return true;
  try { return !!localStorage.getItem(AUTH_STORAGE_KEY); } catch (_) { return false; }
}
/** One whole sync, started now and finished without error. False when it could not finish in time. */
export async function syncFully(ms = 30000) {
  const end = Date.now() + ms;
  const rest = () => new Promise((r) => setTimeout(r, 200));
  while (running && Date.now() < end) await rest(); // one already on its way may have read the cloud too early
  if (running || !sb || !session) return false;
  const from = Date.now();
  syncNow();
  while (running && Date.now() < end) await rest();
  return !running && state.status === 'idle' && (state.lastSync || 0) >= from;
}

// ---- auth ----------------------------------------------------------------

async function loadSupabaseLib() {
  if (window.supabase) return true;
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
    setTimeout(() => resolve(!!window.supabase), 15000); // never hang boot
  });
}

export async function initSync() {
  ensureLocalTables();
  markOutboxReady();
  const ok = await loadSupabaseLib();
  if (!ok) {
    // opened with no signal before the sync library was ever stored: the app works, changes wait in the outbox,
    // and sync starts by itself the moment the signal is back (it used to wait for the next launch)
    setState({ status: 'offline', pending: pendingCount(), error: null });
    window.addEventListener('online', () => { initSync(); }, { once: true });
    return;
  }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_STORAGE_KEY },
  });
  const { data } = await sb.auth.getSession();
  session = data?.session || null;
  sb.auth.onAuthStateChange((_evt, s) => {
    session = s;
    if (session) { setState({ status: 'idle' }); syncNow(); }
    else setState({ status: 'off' });
  });
  if (session) { setState({ status: 'idle', pending: pendingCount() }); syncNow(); }
  else setState({ status: 'off' });

  window.addEventListener('online', () => syncNow());
  window.addEventListener('offline', () => { if (session) setState({ status: 'offline', pending: pendingCount(), error: null }); });
  timer = setInterval(() => { if (pendingCount() > 0 || session) syncNow(); }, INTERVAL_MS);
  // a change pushes within seconds, not at the next minute tick — on the
  // phone the app is often closed again long before a minute passes
  let soon = null;
  setOutboxListener(() => { clearTimeout(soon); soon = setTimeout(() => syncNow(), SOON_MS); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pendingCount() > 0) syncNow();
  });
}

/** Forget the pull cursor and fetch the whole cloud again — the recovery for a device that shows less than the cloud holds. */
export async function repullAll() {
  if (!db.isReady()) return;
  ensureLocalTables();
  // a cycle already in flight holds the old cursor in a local variable and
  // would write it back over this reset when it finishes — wait it out
  for (let i = 0; running && i < 60; i++) await new Promise((r) => setTimeout(r, 500));
  metaSet('last_pull', EPOCH);
  metaSet('last_pull_at', String(Date.now()));
  await syncNow();
}

export async function signIn(email, password) {
  if (!sb) throw new Error('Sync is not available right now.');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signOut() {
  if (!sb) return;
  await sb.auth.signOut();
}

// test hook: lets the browser harness drive a full pull/push/migrate cycle
// against a mock cloud, so the engine is proven before real data meets it.
export function _testHook(fakeSb, fakeSession) {
  sb = fakeSb;
  session = fakeSession;
  ensureLocalTables();
  markOutboxReady();
}
