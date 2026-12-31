// The only module the UI calls for data. Every function here is async and
// can fail — written as if the data were already remote, because one day
// it will be. Locally these run SQL against sql.js (via db.js); hosted,
// the same signatures become fetch() calls and nothing above this file
// changes.

import * as db from './db.js';
import { titleCaseName, looksHurried } from './names.js';
import { caseFilePaths } from './privacy.js';

export function uuid() { return crypto.randomUUID(); }
export function nowISO() { return new Date().toISOString(); }

// change_log is device-local audit. The sync outbox rides the same
// chokepoint: every mutation that logs a change also queues that record for
// the next cloud push (the outbox tables exist once sync.js has booted).
let outboxReady = false;
let outboxListener = null;
export function markOutboxReady() { outboxReady = true; }
/** sync.js registers here to push soon after any change lands in the outbox. */
export function setOutboxListener(fn) { outboxListener = fn; }

// A bulk add (the Wikipedia packs, v250) turns the audit line off: 150,000 "added" lines
// took the saved file from 28 MB to 125 MB and nothing reads them. The sync outbox still fills.
let bulkImport = false;
export function setBulkImport(on) { bulkImport = !!on; }
function logChange(entity, entityId, op, payload) {
  if (!bulkImport) db.run(
    'INSERT INTO change_log (id, entity, entity_id, op, payload, at, device) VALUES (?,?,?,?,?,?,?)',
    [uuid(), entity, entityId, op, JSON.stringify(payload), nowISO(), 'local']
  );
  if (outboxReady && entity !== 'change_log') {
    db.run('INSERT OR REPLACE INTO c7_outbox (entity, entity_id, queued_at) VALUES (?,?,?)', [entity, entityId, nowISO()]);
    if (outboxListener) { try { outboxListener(); } catch (_) { /* never let sync scheduling break a save */ } }
  }
}

// ---------------------------------------------- cases home: search + summaries --

/** Everything, across every case: cases, people, evidence titles/notes, video quotes. */
export async function searchAll(q) {
  const like = `%${q}%`;
  const cases = db.exec(
    `SELECT id, name AS label, id AS case_id, name AS case_name, kind AS case_kind FROM case_file
     WHERE deleted_at IS NULL AND kind != 'fun' AND name LIKE ? ORDER BY name LIMIT 10`, [like]
  ).map((r) => ({ type: 'case', ...r }));
  // Fun & Zodiac people are in the same pool (her call, 2026-09-07: "one
  // pool of people") — case_kind lets the results mark them ✦
  const people = db.exec(
    `SELECT p.id, p.display_name AS label, p.occupation AS sub, p.case_id, c.name AS case_name, c.kind AS case_kind FROM person p
     JOIN case_file c ON c.id = p.case_id
     WHERE p.deleted_at IS NULL AND c.deleted_at IS NULL
       AND (p.display_name LIKE ? OR p.name_at_birth LIKE ? OR p.notes LIKE ?) ORDER BY p.display_name LIMIT 20`, [like, like, like]
  ).map((r) => ({ type: 'person', ...r }));
  const evidence = db.exec(
    `SELECT e.id, e.title AS label, e.case_id, c.name AS case_name, e.type AS sub FROM evidence e
     JOIN case_file c ON c.id = e.case_id
     WHERE e.deleted_at IS NULL AND c.deleted_at IS NULL AND (e.title LIKE ? OR e.notes LIKE ?) ORDER BY e.created_at DESC LIMIT 20`, [like, like]
  ).map((r) => ({ type: 'evidence', ...r }));
  const moments = db.exec(
    `SELECT m.id, COALESCE(m.quote, m.label) AS label, e.id AS evidence_id, e.title AS sub, e.case_id, c.name AS case_name FROM video_moment m
     JOIN evidence e ON e.id = m.evidence_id JOIN case_file c ON c.id = e.case_id
     WHERE e.deleted_at IS NULL AND (m.quote LIKE ? OR m.label LIKE ? OR m.note LIKE ?) LIMIT 20`, [like, like, like]
  ).map((r) => ({ type: 'moment', ...r }));
  return [...cases, ...people, ...evidence, ...moments];
}

/** What a case card needs: its people (with pictures) and the counts that earn a badge. */
export async function caseSummary(caseId) {
  const people = await listPeople(caseId);
  // one true count (her ask28, 2026-09-18): Review's own queue is drafted
  // claims PLUS unconfirmed, non-theory relationships (js/pages/review.js) —
  // count both here too, so the "N to review" pill never disagrees with it
  const draftedClaims = db.exec(`SELECT COUNT(*) AS n FROM claim WHERE case_id=? AND state='drafted'`, [caseId])[0]?.n || 0;
  const unconfirmedRels = db.exec(`SELECT COUNT(*) AS n FROM relationship WHERE case_id=? AND confirmed=0 AND theory_id IS NULL`, [caseId])[0]?.n || 0;
  const toReview = draftedClaims + unconfirmedRels;
  const questions = db.exec(`SELECT COUNT(*) AS n FROM question WHERE case_id=? AND resolved=0 AND parent_id IS NULL`, [caseId])[0]?.n || 0;
  const inbox = await countInbox(caseId);
  return { people, toReview, questions, inbox };
}

/**
 * Every person in every research case, for the People view — LEFT JOIN
 * because a person can have no case at all (case_id IS NULL: "nowhere else
 * yet", her ask 2026-09-21) and still needs to show up here; an INNER JOIN
 * would silently drop them.
 */
export async function listAllPeople() {
  return db.exec(
    `SELECT p.*, c.name AS case_name, c.kind AS case_kind, c.shelf AS case_shelf FROM person p
     LEFT JOIN case_file c ON c.id = p.case_id
     WHERE p.deleted_at IS NULL AND (c.id IS NULL OR (c.deleted_at IS NULL AND c.kind != 'fun'))
     ORDER BY p.display_name COLLATE NOCASE`
  );
}

// ------------------------------------------------------------- the shelves --
// 'celebrity' = a public figure; 'known' = someone she knows; null = not sorted
// yet, which counts as Known (private) so nothing leaks by being unsorted.
// What private means (never synced, never looked up online) lives in privacy.js.

/** Put a whole case on a shelf. Moving to Celebrity queues the case for sync once, since it was held back. */
export async function setCaseShelf(caseId, shelf) {
  if (shelf !== 'known' && shelf !== 'celebrity') throw new Error('shelf must be known or celebrity');
  const before = db.exec('SELECT shelf FROM case_file WHERE id=?', [caseId])[0];
  if (!before) return null;
  await updateCase(caseId, { shelf });
  if (shelf === 'celebrity' && before.shelf !== 'celebrity') {
    // everything the case holds was skipped by sync while private: queue it now
    const mark = (entity, rows) => rows.forEach((r) => db.run('INSERT OR REPLACE INTO c7_outbox (entity, entity_id, queued_at) VALUES (?,?,?)', [entity, r.id, nowISO()]));
    for (const t of ['person', 'relationship', 'distinct_pair', 'event', 'evidence', 'claim', 'question', 'finding', 'contradiction']) {
      mark(t, db.exec(`SELECT id FROM ${t} WHERE case_id=?`, [caseId]));
    }
    const ids = (t, col, ref, rows) => db.exec(`SELECT id FROM ${t} WHERE ${col} IN (${rows.map(() => '?').join(',') || "''"})`, rows.map((r) => r.id));
    const people = db.exec('SELECT id FROM person WHERE case_id=?', [caseId]);
    const events = db.exec('SELECT id FROM event WHERE case_id=?', [caseId]);
    const evid = db.exec('SELECT id FROM evidence WHERE case_id=?', [caseId]);
    mark('person_alias', ids('person_alias', 'person_id', 'person', people));
    mark('address', ids('address', 'person_id', 'person', people));
    mark('style_image', ids('style_image', 'person_id', 'person', people));
    mark('event_photo', ids('event_photo', 'event_id', 'event', events));
    mark('event_video', ids('event_video', 'event_id', 'event', events));
    mark('evidence_shot', ids('evidence_shot', 'evidence_id', 'evidence', evid));
    mark('video_moment', ids('video_moment', 'evidence_id', 'evidence', evid));
    mark('evidence_link', ids('evidence_link', 'evidence_id', 'evidence', evid));
    // tags on its people, events and evidence (a tagging's outbox id is "tag:type:target")
    for (const [type, rows] of [['person', people], ['event', events], ['evidence', evid]]) {
      for (const r of rows) {
        for (const t of db.exec('SELECT tag_id FROM tagging WHERE target_type=? AND target_id=?', [type, r.id])) {
          db.run('INSERT OR REPLACE INTO c7_outbox (entity, entity_id, queued_at) VALUES (?,?,?)', ['tagging', `${t.tag_id}:${type}:${r.id}`, nowISO()]);
        }
      }
    }
    // its pictures were dropped from the upload queue while private: queue them again
    db.run('CREATE TABLE IF NOT EXISTS c7_asset_queue (file_path TEXT PRIMARY KEY, mime TEXT, queued_at TEXT NOT NULL)');
    for (const f of caseFilePaths(caseId)) db.run('INSERT OR REPLACE INTO c7_asset_queue (file_path, mime, queued_at) VALUES (?,?,?)', [f, null, nowISO()]);
    if (outboxListener) { try { outboxListener(); } catch (_) { /* never let sync scheduling break a save */ } }
  }
  return getCase(caseId);
}

/**
 * Once per database file (the same guard as tidyNames): a case that exists the
 * day the shelves arrive and has a Wikidata link (its own, or any person in it)
 * was built from Wikipedia and Wikidata, so it is marked Celebrity. A case with
 * NO link stays unsorted, which counts as Known (private) until she sorts it:
 * nothing can say it is a public figure, so nothing is uploaded on a guess.
 * The run is instant and runs before the first upload (sync.js, main.js), and it
 * only touches cases created before it ran. Returns the counts.
 */
export async function backfillShelves() {
  if (db.exec("SELECT value FROM meta WHERE key='shelves_v1'")[0]?.value) return null;
  const cases = db.exec('SELECT id, wikidata_id FROM case_file WHERE deleted_at IS NULL AND shelf IS NULL');
  let marked = 0;
  const left = [];
  for (const c of cases) {
    const linked = c.wikidata_id || db.exec('SELECT 1 FROM person WHERE case_id=? AND wikidata_id IS NOT NULL AND deleted_at IS NULL LIMIT 1', [c.id]).length;
    if (linked) { await updateCase(c.id, { shelf: 'celebrity' }); marked++; } else left.push(c.id);
  }
  db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('shelves_v1', ?)", [String(Date.now())]);
  return { marked, unsorted: left.length };
}

/**
 * A Wikidata pick says a person is a public figure, but the shelf belongs to the
 * whole case. So an unsorted case is promoted to Celebrity only when EVERYONE in
 * it (apart from `exceptPersonId`, the one being matched right now) already has
 * a Wikidata link. Otherwise it stays unsorted and she decides, so one famous
 * name never publishes the friends in the same case.
 */
export async function promoteCaseIfAllPublic(caseId, exceptPersonId) {
  const c = db.exec('SELECT shelf FROM case_file WHERE id=?', [caseId])[0];
  if (!c || c.shelf) return false;
  const others = db.exec('SELECT 1 FROM person WHERE case_id=? AND deleted_at IS NULL AND wikidata_id IS NULL AND id IS NOT ? LIMIT 1', [caseId, exceptPersonId || null]);
  if (others.length) return false;
  await setCaseShelf(caseId, 'celebrity');
  return true;
}

/**
 * People with nowhere else yet (case_id IS NULL) — the pool Family/Event/
 * Series pick from instead of typing a brand-new name into their own case
 * (her ask, 2026-09-21: "remove people from the case files and just use
 * the people in people tab"). Deliberately excludes anyone already homed
 * in a case — claiming them away from where they live is a different,
 * declined feature (her answer: only offer people who genuinely have
 * nowhere else yet).
 */
export async function listUnplacedPeople() {
  return db.exec(
    `SELECT * FROM person WHERE case_id IS NULL AND deleted_at IS NULL ORDER BY display_name COLLATE NOCASE`
  );
}

// ---------------------------------------------------------------- cases --

export async function listCases() {
  return db.exec('SELECT * FROM case_file WHERE deleted_at IS NULL ORDER BY updated_at DESC');
}

export async function getCase(id) {
  const rows = db.exec('SELECT * FROM case_file WHERE id=? AND deleted_at IS NULL', [id]);
  return rows[0] || null;
}

export async function createCase(obj) {
  const id = uuid();
  const now = nowISO();
  db.run(
    `INSERT INTO case_file (id,name,kind,description,era_start,era_end,owner_id,world,wikidata_id,shelf,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    // a case that starts from a Wikidata item is a public figure; anything else
    // is unsorted (null), which the app treats as Known: private (js/privacy.js)
    [id, obj.name, obj.kind || 'research', obj.description || null, obj.era_start ?? null, obj.era_end ?? null, 'local', obj.world || null, obj.wikidata_id || null, obj.shelf || (obj.wikidata_id ? 'celebrity' : null), now, now]
  );
  logChange('case_file', id, 'insert', obj);
  return getCase(id);
}

export async function updateCase(id, patch) {
  const now = nowISO();
  const fields = Object.keys(patch);
  if (!fields.length) return getCase(id);
  db.run(
    `UPDATE case_file SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`,
    [...fields.map((f) => patch[f]), now, id]
  );
  logChange('case_file', id, 'update', patch);
  return getCase(id);
}

export async function softDeleteCase(id) {
  const now = nowISO();
  db.run('UPDATE case_file SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('case_file', id, 'delete', {});
}

// --------------------------------------------------------------- people --

export async function listPeople(caseId) {
  return db.exec(
    'SELECT * FROM person WHERE case_id=? AND deleted_at IS NULL ORDER BY display_name COLLATE NOCASE',
    [caseId]
  );
}

export async function getPerson(id) {
  const rows = db.exec('SELECT * FROM person WHERE id=? AND deleted_at IS NULL', [id]);
  return rows[0] || null;
}

export async function createPerson(obj) {
  const id = uuid();
  const now = nowISO();
  db.run(
    `INSERT INTO person (id,case_id,kind,display_name,name_at_birth,ref_code,
       birth_date,birth_precision,birth_year_min,birth_year_max,birth_time,birth_time_precision,
       birth_place,birth_lat,birth_lng,birth_tz,death_date,death_precision,gender,nationality,
       marital_status,occupation,status,notes,wikidata_id,name_needs_formatting,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id, obj.case_id, obj.kind || 'person', obj.display_name, obj.name_at_birth || null, obj.ref_code || null,
      obj.birth_date || null, obj.birth_precision || 'unknown', obj.birth_year_min ?? null, obj.birth_year_max ?? null,
      obj.birth_time || null, obj.birth_time_precision || 'unknown',
      obj.birth_place || null, obj.birth_lat ?? null, obj.birth_lng ?? null, obj.birth_tz || null,
      obj.death_date || null, obj.death_precision || 'unknown', obj.gender || null, obj.nationality || null,
      obj.marital_status || null, obj.occupation || null, obj.status || 'active', obj.notes || null,
      obj.wikidata_id || null, obj.name_needs_formatting ? 1 : 0, now, now,
    ]
  );
  logChange('person', id, 'insert', obj);
  // a person who comes from a Wikidata item is a public figure; an unsorted case
  // becomes Celebrity only if everyone in it has a Wikidata link (promoteCaseIfAllPublic).
  // A case she marked Known stays Known.
  if (obj.wikidata_id && obj.case_id) await promoteCaseIfAllPublic(obj.case_id, id);
  return getPerson(id);
}

/**
 * The person in this case already tied to a Wikidata item — by the stored
 * id, or by the "Wikidata https://…/Qnnn" note earlier lookups left. Matching
 * by identity first is what stops "Henry VIII" and "Henry VIII of England"
 * becoming two people (2026-09-03, The Tudors).
 */
export function findPersonByWikidata(caseId, qid) {
  if (!qid) return null;
  const rows = db.exec('SELECT * FROM person WHERE case_id=? AND deleted_at IS NULL AND (wikidata_id=? OR notes LIKE ?) ORDER BY created_at', [caseId, qid, `%/wiki/${qid}%`]);
  const re = new RegExp(`/wiki/${qid}(?!\\d)`);
  return rows.find((p) => p.wikidata_id === qid || re.test(p.notes || '')) || null;
}

/**
 * Every non-deleted person in this case whose name matches, trimmed and
 * case-insensitive, oldest first — the hard-block check behind "do not
 * allow duplicates" (her ask, 2026-09-11, after a Joe Jackson appeared
 * twice in the Michael Jackson case). Can return more than one match: a
 * case can already hold two same-named people from before this existed.
 */
// caseId=null searches every case (her 2026-09-11 follow-up: "the app
// should not allow any duplicates" — the same real person shouldn't be
// able to exist twice even split across two different cases, e.g. their
// own dedicated case AND a family case that mentions them by the same
// name). caseId scopes to one case — kept for the couple of silent/
// automatic reuse paths (Review-queue claim acceptance, the Wikidata
// auto-relabel guard) that deliberately stay conservative, matching the
// pre-existing silent-dedupe precedent they follow.
export function findPeopleByName(caseId, name, kind = 'person') {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return [];
  // matched in JS, not SQL: sqlite's built-in lower() only folds ASCII, so
  // "JOSÉ" wouldn't have matched an existing "José" — a real gap in a
  // check now backing a hard, no-escape-hatch block
  const sql = caseId
    ? 'SELECT p.*, c.name AS case_name FROM person p JOIN case_file c ON c.id=p.case_id WHERE p.case_id=? AND p.kind=? AND p.deleted_at IS NULL AND c.deleted_at IS NULL'
    : 'SELECT p.*, c.name AS case_name FROM person p JOIN case_file c ON c.id=p.case_id WHERE p.kind=? AND p.deleted_at IS NULL AND c.deleted_at IS NULL';
  const params = caseId ? [caseId, kind] : [kind];
  return db.exec(sql, params)
    .filter((p) => (p.display_name || '').trim().toLowerCase() === n)
    .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
}

export async function updatePerson(id, patch) {
  const now = nowISO();
  const fields = Object.keys(patch);
  if (!fields.length) return getPerson(id);
  db.run(
    `UPDATE person SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`,
    [...fields.map((f) => patch[f]), now, id]
  );
  logChange('person', id, 'update', patch);
  return getPerson(id);
}

export async function softDeletePerson(id) {
  const now = nowISO();
  db.run('UPDATE person SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('person', id, 'delete', {});
}

/**
 * The quiet one-time tidy (her answer, 2026-09-13 synth22): every
 * lower-/upper-case name already in the file gets the same casing a typed
 * name now gets going forward — through updatePerson/updateCase, so it
 * bumps updated_at, logs, and queues for sync like any other edit — rather
 * than a silent direct UPDATE that sync would never see. Runs once per
 * database FILE (the flag lives in the `meta` table, which is the file
 * itself, not a per-device setting) — see callers in sync.js and main.js
 * for when "once" is. Returns the count and names tidied, for the one line
 * in the sync drawer.
 */
export async function tidyNames() {
  if (db.exec("SELECT value FROM meta WHERE key='tidy_names_v1'")[0]?.value) return null;
  const tidied = [];
  for (const p of db.exec('SELECT id, display_name FROM person WHERE deleted_at IS NULL')) {
    if (!looksHurried(p.display_name)) continue;
    const cased = titleCaseName(p.display_name);
    if (cased === p.display_name) continue;
    await updatePerson(p.id, { display_name: cased, name_needs_formatting: 1 });
    tidied.push(cased);
  }
  for (const c of db.exec('SELECT id, name FROM case_file WHERE deleted_at IS NULL')) {
    if (!looksHurried(c.name)) continue;
    const cased = titleCaseName(c.name);
    if (cased === c.name) continue;
    await updateCase(c.id, { name: cased });
    tidied.push(cased);
  }
  db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('tidy_names_v1', ?)", [String(Date.now())]);
  const result = { count: tidied.length, names: tidied };
  if (result.count) lastTidyResult = result; // read once by the sync drawer (this session only)
  return result;
}

let lastTidyResult = null;
/** What tidyNames() just fixed, THIS session only — the sync drawer's one quiet line. */
export function getLastTidyResult() { return lastTidyResult; }

/**
 * Every person used to be allowed to exist with no case at all — "No case
 * yet" (her ask, 2026-09-21), a quick way to get someone into the batch-tag
 * tool without spinning up a case for them. She reversed that 2026-09-26,
 * on hitting it herself while trying to add a real subject the normal way:
 * "every person should get the full treatment from now on" — a case, even
 * a one-person one, is what unlocks the tree/relations/lifeline/commercial
 * tabs, and a case-less person's own tile on the People page couldn't even
 * be opened, only renamed or removed (their tap opened a small rename/
 * remove editor in place — see wirePlacelessEditor). This walks every
 * case-less person once and gives each their own person-kind case, named
 * after them — the exact same shape createCaseOfKind makes by hand from
 * Cases' own "+ New". Same "once per database file" guard as tidyNames,
 * same two call sites (sync.js after a pull, main.js's fallback when sync
 * never runs) so a device mid-sync never races a pending pull that would
 * have placed the same person properly.
 */
export async function assignCasesToPlacelessPeople() {
  if (db.exec("SELECT value FROM meta WHERE key='placeless_cases_v1'")[0]?.value) return null;
  const fixed = [];
  for (const p of db.exec('SELECT id, display_name FROM person WHERE case_id IS NULL AND deleted_at IS NULL')) {
    const kase = await createCase({ name: p.display_name, kind: 'person' });
    await updatePerson(p.id, { case_id: kase.id });
    fixed.push(p.display_name);
  }
  db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('placeless_cases_v1', ?)", [String(Date.now())]);
  const result = { count: fixed.length, names: fixed };
  if (result.count) lastPlacelessFixResult = result; // read once by the sync drawer (this session only)
  return result;
}

let lastPlacelessFixResult = null;
/** What assignCasesToPlacelessPeople() just fixed, THIS session only — the sync drawer's one quiet line. */
export function getLastPlacelessFixResult() { return lastPlacelessFixResult; }

export async function listAliases(personId) {
  return db.exec('SELECT * FROM person_alias WHERE person_id=? ORDER BY alias', [personId]);
}

export async function createAlias(obj) {
  const id = uuid();
  db.run('INSERT INTO person_alias (id,person_id,alias,kind) VALUES (?,?,?,?)', [id, obj.person_id, obj.alias, obj.kind || 'other']);
  logChange('person_alias', id, 'insert', obj);
  return id;
}

export async function listAddresses(personId) {
  return db.exec('SELECT * FROM address WHERE person_id=? ORDER BY from_year', [personId]);
}

export async function createAddress(obj) {
  const id = uuid();
  db.run('INSERT INTO address (id,person_id,label,from_year,to_year,notes) VALUES (?,?,?,?,?,?)',
    [id, obj.person_id, obj.label, obj.from_year ?? null, obj.to_year ?? null, obj.notes || null]);
  logChange('address', id, 'insert', obj);
  return id;
}

// --------------------------------------------------------- relationships --

export async function listRelationships(caseId) {
  return db.exec('SELECT * FROM relationship WHERE case_id=?', [caseId]);
}

export async function listRelationshipsForPerson(personId) {
  return db.exec('SELECT * FROM relationship WHERE a_id=? OR b_id=?', [personId, personId]);
}

export async function getRelationship(id) {
  const rows = db.exec('SELECT * FROM relationship WHERE id=?', [id]);
  return rows[0] || null;
}

export async function upsertRelationship(obj) {
  const now = nowISO();
  if (obj.id) {
    const fields = ['a_id', 'b_id', 'kind', 'start_date', 'end_date', 'confidence', 'confirmed', 'notes', 'theory_id'].filter((f) => f in obj);
    db.run(`UPDATE relationship SET ${fields.map((f) => `${f}=?`).join(',')} WHERE id=?`, [...fields.map((f) => obj[f]), obj.id]);
    logChange('relationship', obj.id, 'update', obj);
    return obj.id;
  }
  const id = uuid();
  db.run(
    `INSERT INTO relationship (id,case_id,a_id,b_id,kind,start_date,end_date,confidence,confirmed,notes,theory_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.case_id, obj.a_id, obj.b_id, obj.kind, obj.start_date || null, obj.end_date || null,
      obj.confidence ?? 50, obj.confirmed ?? 0, obj.notes || null, obj.theory_id || null]
  );
  logChange('relationship', id, 'insert', obj);
  return id;
}

export async function deleteRelationship(id) {
  db.run('DELETE FROM relationship WHERE id=?', [id]);
  logChange('relationship', id, 'delete', {});
}

// --------------------------------------------------------------- events --

export async function listEventsForCase(caseId) {
  return db.exec('SELECT * FROM event WHERE case_id=? ORDER BY date', [caseId]);
}

/**
 * Every product logged on any business case's Products tab, with its
 * brand's own founding facts attached — the one cross-case query My Shelf
 * (js/pages/shelf.js) needs to group her inventory by brand zodiac
 * (2026-10-01, her ask: "organise my inventory... group them in
 * numerology/astrology"). kind='shelf_item', deliberately not 'product' —
 * the Commercial tab's BIZ_MILESTONE_KINDS already uses 'product' for a
 * brand's own "product launch" milestone, a different fact (the brand
 * shipping something) from this (her owning something). `category` is
 * `event.place` reused, not a new column — see schema.sql's event note.
 */
export async function listBeautyProducts() {
  return db.exec(`
    SELECT e.id, e.title AS name, e.place AS category, e.notes,
           c.id AS case_id, c.name AS brand,
           c.founding_date, c.founding_date_precision, c.founding_year_min
    FROM event e
    JOIN case_file c ON c.id = e.case_id
    WHERE e.kind='shelf_item' AND c.deleted_at IS NULL
    ORDER BY c.name, e.title
  `);
}

// ---- Inspo board (2026-10-08) — see schema.sql's inspo_theme note ----------
export async function listInspoThemes() {
  return db.exec('SELECT * FROM inspo_theme WHERE deleted_at IS NULL ORDER BY ord, created_at');
}
export async function createInspoTheme(name) {
  const id = uuid(); const now = nowISO();
  db.run('INSERT INTO inspo_theme (id,name,ord,created_at,updated_at) VALUES (?,?,?,?,?)', [id, name, Date.now() % 1e9, now, now]);
  logChange('inspo_theme', id, 'insert', { name });
  return id;
}
export async function renameInspoTheme(id, name) {
  db.run('UPDATE inspo_theme SET name=?, updated_at=? WHERE id=?', [name, nowISO(), id]);
  logChange('inspo_theme', id, 'update', { name });
}
export async function deleteInspoTheme(id) {
  const now = nowISO();
  db.run('UPDATE inspo_theme SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  db.run('UPDATE inspo_person SET deleted_at=?, updated_at=? WHERE theme_id=? AND deleted_at IS NULL', [now, now, id]);
  logChange('inspo_theme', id, 'delete', {});
}
export async function listInspoPeople(themeId) {
  return db.exec('SELECT * FROM inspo_person WHERE theme_id=? AND deleted_at IS NULL ORDER BY created_at', [themeId]);
}
export async function createInspoPerson(obj) {
  const id = uuid(); const now = nowISO();
  db.run('INSERT INTO inspo_person (id,theme_id,name,tagline,quotes,accomplishments,photo_path,photo_url,wikidata_id,person_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    [id, obj.theme_id, obj.name, obj.tagline || null, obj.quotes || null, obj.accomplishments || null,
      obj.photo_path || null, obj.photo_url || null, obj.wikidata_id || null, obj.person_id || null, now, now]);
  logChange('inspo_person', id, 'insert', obj);
  return id;
}
export async function updateInspoPerson(id, patch) {
  const fields = Object.keys(patch);
  if (!fields.length) return;
  db.run(`UPDATE inspo_person SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`, [...fields.map((f) => patch[f]), nowISO(), id]);
  logChange('inspo_person', id, 'update', patch);
}
export async function deleteInspoPerson(id) {
  const now = nowISO();
  db.run('UPDATE inspo_person SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('inspo_person', id, 'delete', {});
}

// ---- Learn page (2026-10-15) — see schema.sql's learn_teacher note ----------
export async function listLearnTeachers() {
  return db.exec(`
    SELECT t.*,
      (SELECT COUNT(*) FROM learn_lecture l WHERE l.teacher_id=t.id AND l.deleted_at IS NULL) AS lecture_count,
      (SELECT COUNT(*) FROM learn_moment m JOIN learn_lecture l ON l.id=m.lecture_id
         WHERE l.teacher_id=t.id AND l.deleted_at IS NULL AND m.deleted_at IS NULL) AS moment_count
    FROM learn_teacher t WHERE t.deleted_at IS NULL
    ORDER BY t.subject COLLATE NOCASE, t.created_at`);
}
export async function createLearnTeacher(obj) {
  const id = uuid(); const now = nowISO();
  db.run(`INSERT INTO learn_teacher (id,name,subject,tagline,photo_path,photo_url,wikidata_id,person_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.name, obj.subject || null, obj.tagline || null, obj.photo_path || null, obj.photo_url || null, obj.wikidata_id || null, obj.person_id || null, now, now]);
  logChange('learn_teacher', id, 'insert', obj);
  return id;
}
export async function updateLearnTeacher(id, patch) {
  const fields = Object.keys(patch);
  if (!fields.length) return;
  db.run(`UPDATE learn_teacher SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`, [...fields.map((f) => patch[f]), nowISO(), id]);
  logChange('learn_teacher', id, 'update', patch);
}
/** Soft-deletes the teacher, and every lecture and moment under them. */
export async function deleteLearnTeacher(id) {
  const now = nowISO();
  for (const l of db.exec('SELECT id FROM learn_lecture WHERE teacher_id=? AND deleted_at IS NULL', [id])) await deleteLearnLecture(l.id);
  db.run('UPDATE learn_teacher SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('learn_teacher', id, 'delete', {});
}
export async function listLearnLectures(teacherId) {
  return db.exec('SELECT * FROM learn_lecture WHERE teacher_id=? AND deleted_at IS NULL ORDER BY created_at', [teacherId]);
}
export async function createLearnLecture(obj) {
  const id = uuid(); const now = nowISO();
  db.run('INSERT INTO learn_lecture (id,teacher_id,title,url,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
    [id, obj.teacher_id, obj.title, obj.url || null, obj.status || 'queued', now, now]);
  logChange('learn_lecture', id, 'insert', obj);
  return id;
}
export async function updateLearnLecture(id, patch) {
  const fields = Object.keys(patch);
  if (!fields.length) return;
  db.run(`UPDATE learn_lecture SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`, [...fields.map((f) => patch[f]), nowISO(), id]);
  logChange('learn_lecture', id, 'update', patch);
}
export async function deleteLearnLecture(id) {
  const now = nowISO();
  for (const m of db.exec('SELECT id FROM learn_moment WHERE lecture_id=? AND deleted_at IS NULL', [id])) await deleteLearnMoment(m.id);
  db.run('UPDATE learn_lecture SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('learn_lecture', id, 'delete', {});
}
/** Every moment under one teacher's lectures, in time order within each lecture. */
export async function listLearnMoments(teacherId) {
  return db.exec(`
    SELECT m.* FROM learn_moment m JOIN learn_lecture l ON l.id=m.lecture_id
    WHERE l.teacher_id=? AND l.deleted_at IS NULL AND m.deleted_at IS NULL
    ORDER BY m.lecture_id, m.seconds, m.created_at`, [teacherId]);
}
export async function createLearnMoment(obj) {
  const id = uuid(); const now = nowISO();
  db.run('INSERT INTO learn_moment (id,lecture_id,seconds,kind,text,done,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
    [id, obj.lecture_id, obj.seconds || 0, obj.kind || 'point', obj.text, obj.done ? 1 : 0, now, now]);
  logChange('learn_moment', id, 'insert', obj);
  return id;
}
export async function updateLearnMoment(id, patch) {
  const fields = Object.keys(patch);
  if (!fields.length) return;
  db.run(`UPDATE learn_moment SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`, [...fields.map((f) => patch[f]), nowISO(), id]);
  logChange('learn_moment', id, 'update', patch);
}
export async function deleteLearnMoment(id) {
  const now = nowISO();
  db.run('UPDATE learn_moment SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('learn_moment', id, 'delete', {});
}

export async function listEventsForPerson(personId) {
  return db.exec('SELECT * FROM event WHERE person_id=? ORDER BY date', [personId]);
}

export async function listEventsForRelationship(relationshipId) {
  return db.exec('SELECT * FROM event WHERE relationship_id=? ORDER BY date', [relationshipId]);
}

export async function createEvent(obj) {
  const id = uuid();
  db.run(
    `INSERT INTO event (id,case_id,person_id,title,kind,date,date_precision,date_year_min,date_year_max,place,notes,theory_id,songs,with_ids,wikidata_id,relationship_id,city,country)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.case_id, obj.person_id || null, obj.title, obj.kind || 'other', obj.date || null,
      obj.date_precision || 'day', obj.date_year_min ?? null, obj.date_year_max ?? null, obj.place || null, obj.notes || null,
      obj.theory_id || null, obj.songs || null, obj.with_ids || null, obj.wikidata_id || null, obj.relationship_id || null,
      obj.city || null, obj.country || null]
  );
  logChange('event', id, 'insert', obj);
  return id;
}

export async function updateEvent(id, patch) {
  const fields = Object.keys(patch);
  if (!fields.length) return;
  db.run(`UPDATE event SET ${fields.map((f) => `${f}=?`).join(',')} WHERE id=?`, [...fields.map((f) => patch[f]), id]);
  logChange('event', id, 'update', patch);
}

// ---- extra pictures on one milestone -------------------------------------
// Picture one is the event's own photo_path (the card thumbnail, the
// life-line "why card"). Everything after it is an event_photo row — same
// split as evidence/evidence_shot above.

export async function listEventPhotos(eventId) {
  return db.exec(
    'SELECT * FROM event_photo WHERE event_id=? AND deleted_at IS NULL ORDER BY ord, created_at',
    [eventId]
  );
}

export async function addEventPhoto(obj) {
  const id = uuid();
  const now = nowISO();
  const r = db.exec('SELECT MAX(ord) AS m FROM event_photo WHERE event_id=?', [obj.event_id]);
  const ord = (r.length && r[0].m != null ? r[0].m : 0) + 1;
  db.run(
    `INSERT INTO event_photo (id,event_id,file_path,sha256,bytes,mime,caption,ord,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.event_id, obj.file_path || null, obj.sha256 || null, obj.bytes ?? null,
     obj.mime || null, obj.caption || null, ord, now, now]
  );
  logChange('event_photo', id, 'insert', obj);
  return id;
}

export async function deleteEventPhoto(id) {
  const now = nowISO();
  db.run('UPDATE event_photo SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('event_photo', id, 'delete', {});
}

// ---- video on an event or milestone --------------------------------------
// Link-only (her call, 2026-09-29) — a URL string, never a downloaded file.
// Same shape as event_photo above; a plain event's own form caps this at
// one row, a milestone's form allows several.

export async function listEventVideos(eventId) {
  return db.exec(
    'SELECT * FROM event_video WHERE event_id=? AND deleted_at IS NULL ORDER BY ord, created_at',
    [eventId]
  );
}

export async function addEventVideo(obj) {
  const id = uuid();
  const now = nowISO();
  const r = db.exec('SELECT MAX(ord) AS m FROM event_video WHERE event_id=?', [obj.event_id]);
  const ord = (r.length && r[0].m != null ? r[0].m : 0) + 1;
  db.run(
    `INSERT INTO event_video (id,event_id,url,caption,ord,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?)`,
    [id, obj.event_id, obj.url, obj.caption || null, ord, now, now]
  );
  logChange('event_video', id, 'insert', obj);
  return id;
}

export async function deleteEventVideo(id) {
  const now = nowISO();
  db.run('UPDATE event_video SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('event_video', id, 'delete', {});
}

export async function deleteEvent(id) {
  db.run('DELETE FROM event WHERE id=?', [id]);
  logChange('event', id, 'delete', {});
}

// -------------------------------------------------------------- sources --

export async function listSources() {
  return db.exec('SELECT * FROM source ORDER BY name');
}

export async function createSource(obj) {
  const id = uuid();
  db.run(
    'INSERT INTO source (id,name,kind,agenda_note,counts_as_evidence) VALUES (?,?,?,?,?)',
    [id, obj.name, obj.kind, obj.agenda_note || null, obj.kind === 'dramatisation' ? 0 : (obj.counts_as_evidence ?? 1)]
  );
  logChange('source', id, 'insert', obj);
  return getSource(id);
}

export async function getSource(id) {
  const rows = db.exec('SELECT * FROM source WHERE id=?', [id]);
  return rows[0] || null;
}

// ------------------------------------------------------- contradictions --

const CONTRA_SELECT = `
  SELECT c.*,
    ea.title AS a_title, ea.dated AS a_dated, ea.original_url AS a_url, ea.type AS a_type,
    eb.title AS b_title, eb.dated AS b_dated, eb.original_url AS b_url, eb.type AS b_type,
    ma.t_ms AS a_t_ms, mb.t_ms AS b_t_ms
  FROM contradiction c
  JOIN evidence ea ON ea.id = c.a_evidence_id
  JOIN evidence eb ON eb.id = c.b_evidence_id
  LEFT JOIN video_moment ma ON ma.id = c.a_moment_id
  LEFT JOIN video_moment mb ON mb.id = c.b_moment_id`;

export async function listContradictionsForCase(caseId) {
  return db.exec(`${CONTRA_SELECT} WHERE c.case_id=? AND c.deleted_at IS NULL ORDER BY c.created_at DESC`, [caseId]);
}

export async function createContradiction(obj) {
  const id = uuid();
  const now = nowISO();
  db.run(
    `INSERT INTO contradiction (id,case_id,person_id,a_evidence_id,a_moment_id,a_quote,b_evidence_id,b_moment_id,b_quote,note,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.case_id, obj.person_id || null, obj.a_evidence_id, obj.a_moment_id || null, obj.a_quote || null,
      obj.b_evidence_id, obj.b_moment_id || null, obj.b_quote || null, obj.note || null, now, now]
  );
  logChange('contradiction', id, 'insert', obj);
  return id;
}

// ------------------------------------------------------------- evidence --

export async function listEvidence(caseId) {
  return db.exec(
    `SELECT e.*, s.name as source_name, s.kind as source_kind, s.counts_as_evidence as source_counts
     FROM evidence e LEFT JOIN source s ON s.id = e.source_id
     WHERE e.case_id=? AND e.deleted_at IS NULL ORDER BY e.created_at DESC`,
    [caseId]
  );
}

export async function getEvidence(id) {
  const rows = db.exec(
    `SELECT e.*, s.name as source_name, s.kind as source_kind, s.counts_as_evidence as source_counts
     FROM evidence e LEFT JOIN source s ON s.id = e.source_id
     WHERE e.id=? AND e.deleted_at IS NULL`,
    [id]
  );
  return rows[0] || null;
}

export async function createEvidence(obj) {
  const id = uuid();
  const now = nowISO();
  db.run(
    `INSERT INTO evidence (id,case_id,type,title,source_id,original_url,archive_url,captured_at,captured_by,
       file_path,sha256,bytes,mime,duration_ms,dated,date_precision,verification,extracted_text,notes,
       created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id, obj.case_id, obj.type, obj.title, obj.source_id || null, obj.original_url || null, obj.archive_url || null,
      obj.captured_at || now, obj.captured_by || null,
      obj.file_path || null, obj.sha256 || null, obj.bytes ?? null, obj.mime || null, obj.duration_ms ?? null,
      obj.dated || null, obj.date_precision || 'day', obj.verification || 'drafted', obj.extracted_text || null, obj.notes || null,
      now, now,
    ]
  );
  logChange('evidence', id, 'insert', obj);
  return getEvidence(id);
}

export async function updateEvidence(id, patch) {
  const now = nowISO();
  const fields = Object.keys(patch);
  if (!fields.length) return getEvidence(id);
  db.run(`UPDATE evidence SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`,
    [...fields.map((f) => patch[f]), now, id]);
  logChange('evidence', id, 'update', patch);
  return getEvidence(id);
}

export async function softDeleteEvidence(id) {
  const now = nowISO();
  db.run('UPDATE evidence SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('evidence', id, 'delete', {});
}

// returns the evidence table's own column names, so callers can spread it
// straight into createEvidence (db.storeAsset speaks camelCase — that
// mismatch silently dropped file_path on every upload until 2026-09-02)
export async function storeEvidenceFile(file) {
  const r = await db.storeAsset(file);
  return { file_path: r.filePath, sha256: r.sha256, bytes: r.bytes, mime: r.mime };
}

// ---------------------------------------------- fashion gallery ------------------
// Not case-scoped, like evidence — a person's style spans every case, the
// same as their profile photo or their traits already do (2026-09-26).

export async function getStyleImage(id) {
  const rows = db.exec('SELECT * FROM style_image WHERE id=? AND deleted_at IS NULL', [id]);
  return rows[0] || null;
}

export async function createStyleImage(obj) {
  const id = uuid();
  const now = nowISO();
  db.run(
    `INSERT INTO style_image (id,person_id,file_path,sha256,bytes,mime,source_url,dated,date_precision,caption,origin,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.person_id || null, obj.file_path || null, obj.sha256 || null, obj.bytes ?? null, obj.mime || null,
      obj.source_url || null, obj.dated || null, obj.date_precision || 'unknown', obj.caption || null, obj.origin || 'upload', now, now]
  );
  logChange('style_image', id, 'insert', obj);
  return getStyleImage(id);
}

export async function updateStyleImage(id, patch) {
  const now = nowISO();
  const fields = Object.keys(patch);
  if (!fields.length) return getStyleImage(id);
  db.run(`UPDATE style_image SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`, [...fields.map((f) => patch[f]), now, id]);
  logChange('style_image', id, 'update', patch);
  return getStyleImage(id);
}

export async function softDeleteStyleImage(id) {
  const now = nowISO();
  db.run('UPDATE style_image SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('style_image', id, 'delete', {});
}

/** Every image across every case, newest-dated first — undated inspiration sorts last. */
export async function listStyleImages() {
  return db.exec(
    `SELECT si.*, p.display_name AS person_name FROM style_image si
     LEFT JOIN person p ON p.id = si.person_id
     WHERE si.deleted_at IS NULL
     ORDER BY (si.dated IS NULL), si.dated DESC, si.created_at DESC`
  );
}

/** One person's own style images, newest-dated first — the Profile page's Fashion widget (2026-09-27). */
export async function listStyleImagesForPerson(personId) {
  return db.exec(
    `SELECT * FROM style_image WHERE person_id=? AND deleted_at IS NULL
     ORDER BY (dated IS NULL), dated DESC, created_at DESC`,
    [personId]
  );
}

/** People who already have at least one style image on file — the filter chips. */
export async function listStylePeople() {
  return db.exec(
    `SELECT p.id, p.display_name, COUNT(*) AS n FROM style_image si
     JOIN person p ON p.id = si.person_id AND p.deleted_at IS NULL
     WHERE si.deleted_at IS NULL
     GROUP BY p.id ORDER BY p.display_name COLLATE NOCASE`
  );
}

// ---- the pictures on one evidence item ----------------------------------
// Picture one is the item's own file_path (the card thumbnail). Everything
// after it is an evidence_shot row: page 2 of a decree, the next post in a
// set. listEvidencePictures() hands back both as one list so callers never
// have to remember the split (2026-09-08).

export async function listEvidenceShots(evidenceId) {
  return db.exec(
    'SELECT * FROM evidence_shot WHERE evidence_id=? AND deleted_at IS NULL ORDER BY ord, created_at',
    [evidenceId]
  );
}

/** Cover first, then the shots — each as { id, file_path, mime, caption, cover }. */
export async function listEvidencePictures(item) {
  const out = [];
  if (item.file_path && /^image\//.test(item.mime || '')) {
    out.push({ id: null, cover: true, file_path: item.file_path, mime: item.mime, caption: null });
  }
  for (const s of await listEvidenceShots(item.id)) out.push({ ...s, cover: false });
  return out;
}

export async function addEvidenceShot(obj) {
  const id = uuid();
  const now = nowISO();
  const r = db.exec('SELECT MAX(ord) AS m FROM evidence_shot WHERE evidence_id=?', [obj.evidence_id]);
  const ord = (r.length && r[0].m != null ? r[0].m : 0) + 1;
  db.run(
    `INSERT INTO evidence_shot (id,evidence_id,file_path,sha256,bytes,mime,caption,ord,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.evidence_id, obj.file_path || null, obj.sha256 || null, obj.bytes ?? null,
     obj.mime || null, obj.caption || null, ord, now, now]
  );
  logChange('evidence_shot', id, 'insert', obj);
  return id;
}

export async function updateEvidenceShot(id, patch) {
  const fields = Object.keys(patch);
  if (!fields.length) return;
  db.run(`UPDATE evidence_shot SET ${fields.map((f) => `${f}=?`).join(',')}, updated_at=? WHERE id=?`,
    [...fields.map((f) => patch[f]), nowISO(), id]);
  logChange('evidence_shot', id, 'update', patch);
}

export async function deleteEvidenceShot(id) {
  const now = nowISO();
  db.run('UPDATE evidence_shot SET deleted_at=?, updated_at=? WHERE id=?', [now, now, id]);
  logChange('evidence_shot', id, 'delete', {});
}

/**
 * Take the cover picture off an item. Nothing is promoted in its place —
 * the card thumbnail falls through to the first shot on its own — and the
 * stored file is left where it is, so an accidental tap costs a link, not
 * the picture.
 */
export async function dropEvidenceCover(evidenceId) {
  await updateEvidence(evidenceId, { file_path: null, sha256: null, bytes: null, mime: null });
}

export async function listVideoMoments(evidenceId) {
  return db.exec('SELECT * FROM video_moment WHERE evidence_id=? ORDER BY t_ms', [evidenceId]);
}

export async function createVideoMoment(obj) {
  const id = uuid();
  db.run(
    'INSERT INTO video_moment (id,evidence_id,t_ms,label,note,quote,conflicts) VALUES (?,?,?,?,?,?,?)',
    [id, obj.evidence_id, obj.t_ms, obj.label || null, obj.note || null, obj.quote || null, obj.conflicts ? 1 : 0]
  );
  logChange('video_moment', id, 'insert', obj);
  return id;
}

export async function listLinksForEvidence(evidenceId) {
  return db.exec('SELECT * FROM evidence_link WHERE evidence_id=?', [evidenceId]);
}

export async function unlinkEvidence(linkId) {
  db.run('DELETE FROM evidence_link WHERE id=?', [linkId]);
  logChange('evidence_link', linkId, 'delete', {});
}

export async function listLinksForTarget(targetType, targetId) {
  return db.exec(
    `SELECT el.*, e.title as evidence_title, e.type as evidence_type, e.verification as evidence_verification
     FROM evidence_link el JOIN evidence e ON e.id = el.evidence_id
     WHERE el.target_type=? AND el.target_id=? AND e.deleted_at IS NULL`,
    [targetType, targetId]
  );
}

export async function linkEvidence(obj) {
  const id = uuid();
  db.run(
    'INSERT INTO evidence_link (id,evidence_id,moment_id,target_type,target_id,note) VALUES (?,?,?,?,?,?)',
    [id, obj.evidence_id, obj.moment_id || null, obj.target_type, obj.target_id, obj.note || null]
  );
  logChange('evidence_link', id, 'insert', obj);
  return id;
}

// ------------------------------------------------------------------ tags --

export async function listTags() {
  return db.exec('SELECT * FROM tag ORDER BY name');
}

export async function createTag(name, colour) {
  const id = uuid();
  db.run('INSERT INTO tag (id,name,colour) VALUES (?,?,?)', [id, name, colour || null]);
  logChange('tag', id, 'insert', { name, colour });
  return id;
}

export async function tagTarget(tagId, targetType, targetId) {
  db.run('INSERT OR IGNORE INTO tagging (tag_id,target_type,target_id) VALUES (?,?,?)', [tagId, targetType, targetId]);
  logChange('tagging', `${tagId}:${targetType}:${targetId}`, 'insert', { tagId, targetType, targetId });
}

export async function untagTarget(tagId, targetType, targetId) {
  db.run('DELETE FROM tagging WHERE tag_id=? AND target_type=? AND target_id=?', [tagId, targetType, targetId]);
  logChange('tagging', `${tagId}:${targetType}:${targetId}`, 'delete', {});
}

// ---- the life map's "worked / failed" on an event rides the tag system
// too (her pick, 2026-09-07): tags 'outcome:worked' / 'outcome:failed' on
// target_type 'event' — no schema change, and the tagging table already
// syncs. One outcome per event; setting one clears the other. ----
export async function listEventOutcomes() {
  const map = new Map();
  for (const r of db.exec(`SELECT tg.target_id AS id, t.name AS name FROM tagging tg JOIN tag t ON t.id = tg.tag_id WHERE tg.target_type='event' AND t.name LIKE 'outcome:%'`)) {
    map.set(r.id, r.name.slice('outcome:'.length));
  }
  return map;
}

export async function setEventOutcome(eventId, outcome) {
  for (const name of ['outcome:worked', 'outcome:failed']) {
    const tag = (await listTags()).find((t) => t.name === name);
    if (tag) await untagTarget(tag.id, 'event', eventId);
  }
  if (outcome === 'worked' || outcome === 'failed') await tagTarget(await ensureTag(`outcome:${outcome}`), 'event', eventId);
}

// ---- the image inbox rides the tag system: 'inbox' marks unsorted
// evidence, 'purpose:<kind>' records why an image was kept ----

export const INBOX_TAG = 'inbox';
export const PURPOSES = [
  { key: 'identifies-person', label: 'identifies a person' },
  { key: 'date-place', label: 'establishes a date or place' },
  { key: 'behaviour', label: 'shows behaviour' },
  { key: 'contradiction', label: 'shows a contradiction' },
  { key: 'context', label: 'context / background' },
];

export async function ensureTag(name) {
  const existing = (await listTags()).find((t) => t.name.toLowerCase() === name.toLowerCase());
  return existing ? existing.id : createTag(name);
}

export async function tagEvidence(evidenceId, name) {
  const id = await ensureTag(name);
  await tagTarget(id, 'evidence', evidenceId);
}

export async function untagEvidence(evidenceId, name) {
  const t = (await listTags()).find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (t) await untagTarget(t.id, 'evidence', evidenceId);
}

export async function evidenceTagNames(evidenceId) {
  return (await listTagsForTarget('evidence', evidenceId)).map((t) => t.name);
}

export async function listInboxEvidence(caseId) {
  return db.exec(
    `SELECT e.* FROM evidence e
     JOIN tagging tg ON tg.target_type='evidence' AND tg.target_id=e.id
     JOIN tag t ON t.id=tg.tag_id
     WHERE t.name=? AND e.case_id=? AND e.deleted_at IS NULL
     ORDER BY e.created_at DESC`,
    [INBOX_TAG, caseId]
  );
}

export async function countInbox(caseId) {
  const r = db.exec(
    `SELECT COUNT(*) AS n FROM evidence e
     JOIN tagging tg ON tg.target_type='evidence' AND tg.target_id=e.id
     JOIN tag t ON t.id=tg.tag_id
     WHERE t.name=? AND e.case_id=? AND e.deleted_at IS NULL`,
    [INBOX_TAG, caseId]
  );
  return r.length ? r[0].n : 0;
}

/** Every tag used as a person's trait (Patterns), never the event outcome tags. */
export async function listTraitTags() {
  return db.exec(`SELECT DISTINCT t.* FROM tag t JOIN tagging tg ON tg.tag_id = t.id
    WHERE tg.target_type='person' AND t.name NOT LIKE 'outcome:%' ORDER BY t.name COLLATE NOCASE`);
}

export async function listTagsForTarget(targetType, targetId) {
  return db.exec(
    `SELECT t.* FROM tagging tg JOIN tag t ON t.id = tg.tag_id WHERE tg.target_type=? AND tg.target_id=?`,
    [targetType, targetId]
  );
}

// ---------------------------------------------------------------- claims --
// The review queue. Everything drafted or imported lives here, at zero
// confidence, until a person decides. Accepting a claim is the ONLY way a
// drafted fact is allowed to touch person/relationship/event rows.

export async function listClaims(caseId, state) {
  if (state) return db.exec('SELECT * FROM claim WHERE case_id=? AND state=? ORDER BY created_at', [caseId, state]);
  return db.exec('SELECT * FROM claim WHERE case_id=? ORDER BY created_at', [caseId]);
}

export async function getClaim(id) {
  const rows = db.exec('SELECT * FROM claim WHERE id=?', [id]);
  return rows[0] || null;
}

export async function createClaim(obj) {
  const id = uuid();
  const now = nowISO();
  db.run(
    `INSERT INTO claim (id,case_id,target_type,target_id,field,value,origin,state,rationale,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [id, obj.case_id, obj.target_type, obj.target_id || null, obj.field, JSON.stringify(obj.value),
      obj.origin, 'drafted', obj.rationale || null, now]
  );
  logChange('claim', id, 'insert', obj);
  return id;
}

const PERSON_FIELDS = new Set([
  'display_name', 'name_at_birth', 'birth_date', 'birth_precision', 'birth_year_min', 'birth_year_max',
  'birth_time', 'birth_time_precision', 'birth_place', 'death_date', 'death_precision', 'occupation', 'notes',
  'gender', 'nationality', 'marital_status', 'death_place', 'death_manner',
]);

export function relationshipExists(caseId, aId, bId, kind) {
  return db.exec(
    'SELECT 1 FROM relationship WHERE case_id=? AND kind=? AND ((a_id=? AND b_id=?) OR (a_id=? AND b_id=?)) LIMIT 1',
    [caseId, kind, aId, bId, bId, aId]
  ).length > 0;
}

/** A fact applied directly (Insert family) still leaves its claim — already accepted — as the audit trail. */
export async function createAcceptedClaim(obj) {
  const id = await createClaim(obj);
  const now = nowISO();
  db.run("UPDATE claim SET state='accepted', decided_at=? WHERE id=?", [now, id]);
  logChange('claim', id, 'update', { state: 'accepted', decided_at: now });
  return id;
}

export async function deleteClaim(id) {
  db.run('DELETE FROM claim WHERE id=?', [id]);
  logChange('claim', id, 'delete', {}); // a tombstone, so other devices drop it too
}

// ------------------------------------------------------------ duplicates --
// Her ask (2026-09-03): a way to clear copies. Exact copies only — a drafted
// claim identical in target, field and value; an evidence item whose link is
// the same as another's. Same-name people are counted, never removed.

export async function findDuplicates(caseId) {
  const claims = db.exec("SELECT id, target_type, target_id, field, value FROM claim WHERE case_id=? AND state='drafted' ORDER BY created_at", [caseId]);
  const seen = new Set();
  const dupClaims = [];
  for (const c of claims) {
    const key = [c.target_type, c.target_id, c.field, c.value].join('');
    if (seen.has(key)) dupClaims.push(c.id); else seen.add(key);
  }
  const evidence = db.exec("SELECT id, original_url FROM evidence WHERE case_id=? AND deleted_at IS NULL AND original_url IS NOT NULL AND trim(original_url) != '' ORDER BY created_at", [caseId]);
  const byUrl = new Map();
  for (const e of evidence) {
    const key = e.original_url.trim().toLowerCase();
    if (!byUrl.has(key)) byUrl.set(key, { keep: e.id, remove: [] }); else byUrl.get(key).remove.push(e.id);
  }
  const dupEvidence = [...byUrl.values()].filter((g) => g.remove.length);
  const people = db.exec(
    'SELECT MIN(display_name) AS name, COUNT(*) AS n FROM person WHERE case_id=? AND deleted_at IS NULL GROUP BY lower(trim(display_name)) HAVING n > 1', [caseId]
  ).map((r) => ({ name: r.name, count: r.n }));
  // two people tied to one Wikidata item are one person under two spellings
  for (const r of db.exec("SELECT GROUP_CONCAT(display_name, ' / ') AS name, COUNT(*) AS n FROM person WHERE case_id=? AND deleted_at IS NULL AND wikidata_id IS NOT NULL GROUP BY wikidata_id HAVING n > 1", [caseId])) {
    if (!people.some((p) => p.name === r.name)) people.push({ name: r.name, count: r.n });
  }
  const evidenceCount = dupEvidence.reduce((n, g) => n + g.remove.length, 0);
  return { claims: dupClaims, evidence: dupEvidence, evidenceCount, people, total: dupClaims.length + evidenceCount };
}

/** Remove the copies findDuplicates reports; the oldest of each set stays. */
export async function removeDuplicates(caseId) {
  const d = await findDuplicates(caseId);
  for (const id of d.claims) await deleteClaim(id);
  for (const g of d.evidence) {
    for (const dupId of g.remove) {
      // whatever hung off the copy moves to the kept item
      for (const l of db.exec('SELECT * FROM evidence_link WHERE evidence_id=?', [dupId])) {
        const has = db.exec('SELECT 1 FROM evidence_link WHERE evidence_id=? AND target_type=? AND target_id=?', [g.keep, l.target_type, l.target_id]).length;
        if (has) { db.run('DELETE FROM evidence_link WHERE id=?', [l.id]); logChange('evidence_link', l.id, 'delete', {}); }
        else { db.run('UPDATE evidence_link SET evidence_id=? WHERE id=?', [g.keep, l.id]); logChange('evidence_link', l.id, 'update', { evidence_id: g.keep }); }
      }
      for (const m of db.exec('SELECT id FROM video_moment WHERE evidence_id=?', [dupId])) {
        db.run('UPDATE video_moment SET evidence_id=? WHERE id=?', [g.keep, m.id]);
        logChange('video_moment', m.id, 'update', { evidence_id: g.keep });
      }
      await softDeleteEvidence(dupId);
    }
  }
  return d;
}

/**
 * Fold `dupId` into `keepId`: every alias, address, relationship, event,
 * evidence link, tag, claim and contradiction that pointed at the duplicate
 * now points at the kept person, and any blank field on the kept person is
 * filled from the duplicate. A relationship that would become a self-link,
 * or a duplicate of one `keepId` already has, is dropped rather than kept
 * twice. `dupId` is then soft-deleted. Used for two people the same
 * Wikidata item was matched to under different spellings.
 */
export async function mergePerson(keepId, dupId) {
  if (keepId === dupId) return;
  const keep = await getPerson(keepId), dup = await getPerson(dupId);
  if (!keep || !dup) throw new Error('one of these people no longer exists');

  for (const row of db.exec('SELECT id FROM person_alias WHERE person_id=?', [dupId])) {
    db.run('UPDATE person_alias SET person_id=? WHERE id=?', [keepId, row.id]);
    logChange('person_alias', row.id, 'update', { person_id: keepId });
  }
  for (const row of db.exec('SELECT id FROM address WHERE person_id=?', [dupId])) {
    db.run('UPDATE address SET person_id=? WHERE id=?', [keepId, row.id]);
    logChange('address', row.id, 'update', { person_id: keepId });
  }
  for (const row of db.exec('SELECT id FROM event WHERE person_id=?', [dupId])) {
    await updateEvent(row.id, { person_id: keepId });
  }
  for (const row of db.exec('SELECT id FROM contradiction WHERE person_id=? AND deleted_at IS NULL', [dupId])) {
    db.run('UPDATE contradiction SET person_id=?, updated_at=? WHERE id=?', [keepId, nowISO(), row.id]);
    logChange('contradiction', row.id, 'update', { person_id: keepId });
  }
  for (const row of db.exec('SELECT id, target_id FROM claim WHERE target_type=\'person\' AND target_id=?', [dupId])) {
    db.run('UPDATE claim SET target_id=? WHERE id=?', [keepId, row.id]);
    logChange('claim', row.id, 'update', { target_id: keepId });
  }
  for (const row of db.exec('SELECT id, evidence_id FROM evidence_link WHERE target_type=\'person\' AND target_id=?', [dupId])) {
    const already = db.exec('SELECT 1 FROM evidence_link WHERE evidence_id=? AND target_type=\'person\' AND target_id=?', [row.evidence_id, keepId]).length;
    if (already) { db.run('DELETE FROM evidence_link WHERE id=?', [row.id]); logChange('evidence_link', row.id, 'delete', {}); }
    else { db.run('UPDATE evidence_link SET target_id=? WHERE id=?', [keepId, row.id]); logChange('evidence_link', row.id, 'update', { target_id: keepId }); }
  }
  for (const row of db.exec('SELECT tag_id FROM tagging WHERE target_type=\'person\' AND target_id=?', [dupId])) {
    await untagTarget(row.tag_id, 'person', dupId);
    await tagTarget(row.tag_id, 'person', keepId);
  }
  for (const r of db.exec('SELECT * FROM relationship WHERE a_id=? OR b_id=?', [dupId, dupId])) {
    const a = r.a_id === dupId ? keepId : r.a_id, b = r.b_id === dupId ? keepId : r.b_id;
    if (a === b || relationshipExists(r.case_id, a, b, r.kind)) { await deleteRelationship(r.id); continue; }
    db.run('UPDATE relationship SET a_id=?, b_id=? WHERE id=?', [a, b, r.id]);
    logChange('relationship', r.id, 'update', { a_id: a, b_id: b });
  }
  // a "these two are different people" decision made about dupId should
  // still hold about whoever it was distinct from, once dupId's identity
  // folds into keepId — otherwise the same namesake fact she already
  // settled gets forgotten and re-flagged under the merged identity
  for (const row of db.exec('SELECT * FROM distinct_pair WHERE person_a_id=? OR person_b_id=?', [dupId, dupId])) {
    const other = row.person_a_id === dupId ? row.person_b_id : row.person_a_id;
    db.run('DELETE FROM distinct_pair WHERE id=?', [row.id]);
    logChange('distinct_pair', row.id, 'delete', {});
    if (other !== keepId) await markPeopleDistinct(row.case_id, keepId, other);
  }

  const patch = {};
  for (const f of ['name_at_birth', 'ref_code', 'birth_date', 'birth_precision', 'birth_year_min', 'birth_year_max',
    'birth_time', 'birth_time_precision', 'birth_place', 'birth_lat', 'birth_lng', 'birth_tz',
    'death_date', 'death_precision', 'gender', 'nationality', 'marital_status', 'photo_path', 'photo_url',
    'wikidata_id', 'occupation', 'notes']) {
    if ((keep[f] == null || keep[f] === '') && dup[f] != null && dup[f] !== '') patch[f] = dup[f];
  }
  if (Object.keys(patch).length) await updatePerson(keepId, patch);
  await softDeletePerson(dupId);
}

// person ids in a fixed order, so a pair has exactly one row no matter
// which side of it was clicked
function orderedPair(aId, bId) { return aId < bId ? [aId, bId] : [bId, aId]; }

/**
 * The opposite of mergePerson: records that two same-named people in a
 * case are genuinely different (a grandfather and grandson can share a
 * name) so the duplicate flag never asks about this exact pair again.
 * Idempotent — marking the same pair twice is a no-op.
 */
export async function markPeopleDistinct(caseId, aId, bId) {
  const [a, b] = orderedPair(aId, bId);
  if (arePeopleMarkedDistinct(a, b)) return;
  const id = uuid();
  db.run('INSERT INTO distinct_pair (id,case_id,person_a_id,person_b_id,created_at) VALUES (?,?,?,?,?)', [id, caseId, a, b, nowISO()]);
  logChange('distinct_pair', id, 'insert', { case_id: caseId, person_a_id: a, person_b_id: b });
}

export function arePeopleMarkedDistinct(aId, bId) {
  const [a, b] = orderedPair(aId, bId);
  return db.exec('SELECT 1 FROM distinct_pair WHERE person_a_id=? AND person_b_id=? LIMIT 1', [a, b]).length > 0;
}

/**
 * Fold `dupCaseId` into `keepCaseId`: every case-scoped row (people,
 * relationships, events, evidence, claims, questions, findings,
 * contradictions) is re-homed to the kept case, the two matching subject
 * people are folded into one with `mergePerson` (so it's one profile
 * afterward, not two), and the now-empty case is soft-deleted. For two
 * case files about the same person made by mistake — e.g. "Michael
 * Jackson" and "Michael jackson" as separate cases (her screenshot,
 * 2026-09-06) — never for two cases that might genuinely be different
 * people; that call is the caller's (the Cases page only offers this for
 * an exact, normalised name match, and it's a tap to confirm, not
 * automatic).
 */
export async function mergeCase(keepCaseId, dupCaseId, keepPersonId, dupPersonId) {
  if (keepCaseId === dupCaseId) return;
  const keep = await getCase(keepCaseId), dup = await getCase(dupCaseId);
  if (!keep || !dup) throw new Error('one of these cases no longer exists');

  for (const table of ['person', 'relationship', 'event', 'evidence', 'claim', 'question', 'finding', 'contradiction', 'distinct_pair']) {
    for (const row of db.exec(`SELECT id FROM ${table} WHERE case_id=?`, [dupCaseId])) {
      db.run(`UPDATE ${table} SET case_id=? WHERE id=?`, [keepCaseId, row.id]);
      logChange(table, row.id, 'update', { case_id: keepCaseId });
    }
  }
  if (keepPersonId && dupPersonId && keepPersonId !== dupPersonId) {
    await mergePerson(keepPersonId, dupPersonId);
  }
  // the caller only ever names ONE explicit pair — the two cases' own
  // subject — but a case built up independently (its own "Insert family"
  // run, say) can carry OTHER people who now collide too: a spouse or
  // child entered once per case ends up twice the moment both cases share
  // a case_id, each keeping its own untouched relationship row to the
  // now-single subject. Sweep the same way the People page's own
  // duplicate detector would, so a case merge never leaves a fresh crop
  // of person (and relationship) duplicates behind for her to find later
  // (her real Michael Jackson case, 2026-09-12: exactly this — the
  // subject merged clean, every OTHER family member came through doubled).
  const survivors = db.exec('SELECT * FROM person WHERE case_id=? AND deleted_at IS NULL', [keepCaseId]);
  const groups = new Map();
  for (const p of survivors) {
    const name = (p.display_name || '').trim().toLowerCase();
    if (!name) continue;
    const key = `${name}::${p.kind || 'person'}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
    const [survivor, ...rest] = group;
    for (const dup of rest) {
      // already related to each other → a namesake (a father and son
      // sharing a name), not a duplicate — same guard the People page uses
      const rels = await listRelationshipsForPerson(dup.id);
      if (rels.some((r) => r.a_id === survivor.id || r.b_id === survivor.id)) continue;
      await mergePerson(survivor.id, dup.id);
    }
  }
  await softDeleteCase(dupCaseId);
}

/**
 * Apply an accepted claim's value to the actual data. This is the single
 * chokepoint where a drafted fact is allowed to become real.
 */
async function applyClaim(claim) {
  const value = JSON.parse(claim.value);
  if (PERSON_FIELDS.has(claim.field) && claim.target_type === 'person' && claim.target_id) {
    const patch = { [claim.field]: value };
    // a full date being accepted implies day-level precision, kept in sync
    // so the calculation modules (which read birth_date, not this column)
    // and the honesty rules (which read birth_precision) never disagree.
    if (claim.field === 'birth_date') patch.birth_precision = 'day';
    if (claim.field === 'death_date') patch.death_precision = 'day';
    await updatePerson(claim.target_id, patch);
    return;
  }
  if (claim.field === 'birth') {
    const patch = { birth_precision: value.precision };
    // day and month both carry a real birth_date ('YYYY-MM-01' for month,
    // per parseDate) — only year precision has none. This branch used to
    // write birth_date for 'day' only, so accepting a month-precision claim
    // (unreachable before the alternate-birthday form, 2026-09-08 — every
    // earlier source of a 'birth' claim only ever built 'day' or 'year')
    // left the OLD birth_date sitting under the NEW precision label,
    // silently wrong. exactBirth() already refuses anything but 'day'
    // precision, so a month's placeholder '01' can never leak into a
    // calculation — it's safe to store, exactly like every other place in
    // the app that handles month precision (profile-parse.js's setBirth,
    // the person Edit form).
    if (value.precision === 'day' || value.precision === 'month') patch.birth_date = value.date;
    else if (value.precision === 'year') { patch.birth_year_min = value.year; patch.birth_year_max = value.year; }
    await updatePerson(claim.target_id, patch);
    return;
  }
  if (claim.field === 'death') {
    // the person table only has a single death_date column (no year_min/max
    // range, unlike birth) — a year-only death can't honestly be stored here,
    // so only day-precision claims land on the person; year-only stays on
    // the event record, which does support year precision.
    if (value.precision === 'day') await updatePerson(claim.target_id, { death_date: value.date, death_precision: 'day' });
    return;
  }
  if (claim.field === 'relationship') {
    // do not allow duplicates: unlike the 'person' and 'relative' branches
    // right below, this one had no existence check at all — accepting the
    // same drafted relationship twice (two paste-import claims describing
    // the same pair, say) silently doubled the relationship row
    if (!relationshipExists(claim.case_id, value.a_id, value.b_id, value.kind)) {
      await upsertRelationship({ ...value, case_id: claim.case_id, confidence: value.confidence ?? 50, confirmed: 0 });
    }
    return;
  }
  if (claim.field === 'event') {
    await createEvent({ ...value, case_id: claim.case_id });
    return;
  }
  if (claim.field === 'alias') {
    await createAlias({ ...value, person_id: claim.target_id });
    return;
  }
  if (claim.field === 'address') {
    await createAddress({ ...value, person_id: claim.target_id });
    return;
  }
  if (claim.field === 'person') {
    const { spouse_of, ...fields } = value;
    // do not allow duplicates (her ask, 2026-09-11): reuse a same-named
    // person already in this case rather than a second one, exactly like
    // the 'relative' branch below already does — there's no live typing
    // moment to hard-block against here, since this claim was drafted
    // earlier and is only now being accepted from the Review queue
    const draftedName = String(fields.display_name || '').trim();
    // names (2026-09-13): a manually-typed claim (the paste-import claim
    // form has no autocapitalize) gets the same casing a live "+ Person"
    // form would have applied, so it doesn't land in Review lower-case and
    // stay that way forever once accepted
    const hurried = looksHurried(draftedName);
    if (draftedName) fields.display_name = hurried ? titleCaseName(draftedName) : draftedName;
    const reused = fields.display_name && findPeopleByName(claim.case_id, fields.display_name, fields.kind || 'person')[0];
    const created = reused || await createPerson({ ...fields, case_id: claim.case_id, name_needs_formatting: hurried ? 1 : 0 });
    // reusing an existing person still fills in whatever this claim knew
    // that they didn't already have — same as the 'relative' branch below
    // backfills wikidata_id, so a drafted birth date isn't silently lost
    if (reused) {
      const fill = {};
      if (fields.birth_date && !reused.birth_date) { fill.birth_date = fields.birth_date; fill.birth_precision = fields.birth_precision || 'day'; }
      if (Object.keys(fill).length) await updatePerson(reused.id, fill);
    }
    // a looked-up spouse also becomes a spouse relationship, unconfirmed,
    // so the person's marital status reads from the map straight away
    if (spouse_of && created && created.id && !relationshipExists(claim.case_id, spouse_of, created.id, 'spouse')) {
      await upsertRelationship({ case_id: claim.case_id, a_id: spouse_of, b_id: created.id, kind: 'spouse', confidence: 50, confirmed: 0, notes: claim.rationale || null });
    }
    return;
  }
  if (claim.field === 'relative') {
    // a looked-up relative: the person with that name if the case already
    // has them, otherwise a new person carrying the dates; then the
    // relationship, unconfirmed and cited (her picks, 2026-09-03)
    const name = String(value.display_name || '').trim();
    if (!name || !value.of) return;
    // the same Wikidata item first, the same name second
    let person = (value.qid && findPersonByWikidata(claim.case_id, value.qid))
      || db.exec('SELECT * FROM person WHERE case_id=? AND deleted_at IS NULL AND lower(trim(display_name))=lower(?) LIMIT 1', [claim.case_id, name])[0] || null;
    if (!person) {
      const b = value.birth || null, d = value.death || null;
      person = await createPerson({
        case_id: claim.case_id, kind: 'person', display_name: name,
        birth_date: b && (b.precision === 'day' || b.precision === 'month') ? b.date : null,
        birth_precision: b ? b.precision : 'unknown',
        birth_year_min: b && b.precision === 'year' ? b.year : null, birth_year_max: b && b.precision === 'year' ? b.year : null,
        death_date: d && d.precision === 'day' ? d.date : null, death_precision: d && d.precision === 'day' ? 'day' : 'unknown',
        wikidata_id: value.qid || null,
        notes: value.qid ? `Wikidata https://www.wikidata.org/wiki/${value.qid}` : null,
      });
    } else if (value.qid && !person.wikidata_id) {
      await updatePerson(person.id, { wikidata_id: value.qid });
    }
    const subject = value.of, other = person.id;
    const DIRECTED = { // [kind, a_id, b_id] — for parent/godparent, A is the parent/godparent of B
      father: ['parent', other, subject], mother: ['parent', other, subject], child: ['parent', subject, other],
      sibling: ['sibling', subject, other], spouse: ['spouse', subject, other],
      godparent: ['godparent', other, subject], godchild: ['godparent', subject, other],
    };
    const [kind, a, b] = DIRECTED[value.role] || ['associate', subject, other];
    if (!relationshipExists(claim.case_id, a, b, kind)) {
      await upsertRelationship({ case_id: claim.case_id, a_id: a, b_id: b, kind, confidence: 70, confirmed: 0, notes: claim.rationale || null });
    }
    return;
  }
  throw new Error(`don't know how to apply claim field "${claim.field}"`);
}

export async function decideClaim(id, decision, rationale) {
  const claim = await getClaim(id);
  if (!claim) throw new Error('claim not found');
  const now = nowISO();

  if (decision === 'accepted') {
    await applyClaim(claim);
  }
  if (decision === 'question') {
    await createQuestion({
      case_id: claim.case_id,
      // the person it's about, so Questions can offer the one-tap answer (2026-10-29)
      person_id: claim.target_type === 'person' ? claim.target_id : null,
      text: rationale || `Unclear: ${claim.field} (${claim.target_type || 'new'}) from a ${claim.origin} claim.`,
    });
  }

  db.run('UPDATE claim SET state=?, rationale=?, decided_at=? WHERE id=?', [decision, rationale || claim.rationale, now, id]);
  logChange('claim', id, 'update', { state: decision, rationale });
  return getClaim(id);
}

// ------------------------------------------------------------- questions --

export async function listQuestions(caseId) {
  return db.exec('SELECT * FROM question WHERE case_id=? ORDER BY resolved, created_at, text', [caseId]);
}

export async function createQuestion(obj) {
  const id = uuid();
  db.run('INSERT INTO question (id,case_id,text,resolved,notes,parent_id,person_id,pick,answer_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [id, obj.case_id, obj.text, obj.resolved ? 1 : 0, obj.notes || null, obj.parent_id || null, obj.person_id || null, obj.pick ? 1 : 0, obj.answer_id || null, nowISO()]);
  logChange('question', id, 'insert', obj);
  return id;
}

/** Any of text, notes, resolved, pick, answer_id, person_id on a question or a theory. */
export async function updateQuestion(id, patch) {
  const fields = ['text', 'notes', 'resolved', 'pick', 'answer_id', 'person_id'].filter((f) => f in patch);
  if (!fields.length) return;
  db.run(`UPDATE question SET ${fields.map((f) => `${f}=?`).join(',')} WHERE id=?`, [...fields.map((f) => patch[f]), id]);
  logChange('question', id, 'update', patch);
}

/** A theory goes alone; a question takes its theories and every evidence link on them with it. */
export async function deleteQuestion(id) {
  const theories = db.exec('SELECT id FROM question WHERE parent_id=?', [id]).map((r) => r.id);
  for (const tid of [...theories, id]) {
    for (const l of db.exec(`SELECT id FROM evidence_link WHERE target_type='question' AND target_id=?`, [tid])) {
      db.run('DELETE FROM evidence_link WHERE id=?', [l.id]);
      logChange('evidence_link', l.id, 'delete', {});
    }
    db.run('DELETE FROM question WHERE id=?', [tid]);
    logChange('question', tid, 'delete', {});
  }
}

// ------------------------------------------------------------------ seed --
// Runs exactly once, the moment a brand-new database is created, so the
// app shows something real on first open. Entirely fictional people —
// safe to delete from the Dashboard once you're ready to start your own case.

export async function seedExampleCase() {
  const kase = await createCase({
    name: 'Example: The Harrow Household',
    kind: 'research',
    description: 'A seeded example case demonstrating every feature — fictional people, safe to delete.',
    era_start: 1885,
    era_end: 2026,
  });

  const mara = await createPerson({
    case_id: kase.id, display_name: 'Mara Harrow', name_at_birth: 'Mara Voss',
    birth_date: '1981-11-13', birth_precision: 'day', birth_place: 'Ashfield',
    occupation: 'Glassblower', status: 'active', ref_code: 'REF-0001',
  });
  const tobias = await createPerson({
    case_id: kase.id, display_name: 'Tobias Harrow', birth_date: '1978-06-21', birth_precision: 'day',
    birth_place: 'Millbrook', occupation: 'Archivist', status: 'active', ref_code: 'REF-0002',
  });
  const wren = await createPerson({
    case_id: kase.id, display_name: 'Wren Harrow', birth_date: '2009-02-10', birth_precision: 'day',
    birth_place: 'Ashfield', occupation: null, status: 'active', ref_code: 'REF-0003',
  });
  const voss = await createPerson({
    case_id: kase.id, display_name: 'R. Voss', birth_precision: 'range',
    birth_year_min: 1889, birth_year_max: 1891, occupation: 'Merchant', status: 'watch',
    notes: 'Birth year contested between two civil records.', ref_code: 'REF-0004',
  });

  await createAlias({ person_id: voss.id, alias: 'R.V.', kind: 'handle' });
  await createAlias({ person_id: voss.id, alias: 'Rudolph Voss', kind: 'other' });

  await createAddress({ person_id: mara.id, label: 'Childhood home, Bellmoor Lane', from_year: 1981, to_year: 1999 });
  await createAddress({ person_id: mara.id, label: 'Ashfield Road', from_year: 1999, to_year: null });

  await upsertRelationship({ case_id: kase.id, a_id: mara.id, b_id: wren.id, kind: 'parent', confidence: 90, confirmed: 1 });
  await upsertRelationship({ case_id: kase.id, a_id: tobias.id, b_id: wren.id, kind: 'parent', confidence: 90, confirmed: 1 });
  await upsertRelationship({ case_id: kase.id, a_id: mara.id, b_id: tobias.id, kind: 'spouse', start_date: '2005-06-02', confidence: 85, confirmed: 1 });
  await upsertRelationship({ case_id: kase.id, a_id: mara.id, b_id: voss.id, kind: 'associate', confidence: 30, confirmed: 0, notes: 'Possible great-aunt; birth year unsettled.' });

  await createEvent({ case_id: kase.id, person_id: mara.id, title: 'Born, Ashfield', kind: 'birth', date: '1981-11-13', date_precision: 'day' });
  await createEvent({ case_id: kase.id, person_id: tobias.id, title: 'Born, Millbrook', kind: 'birth', date: '1978-06-21', date_precision: 'day' });
  await createEvent({ case_id: kase.id, person_id: wren.id, title: 'Born, Ashfield', kind: 'birth', date: '2009-02-10', date_precision: 'day' });
  await createEvent({ case_id: kase.id, person_id: mara.id, title: 'Married Tobias Harrow', kind: 'marriage', date: '2005-06-02', date_precision: 'day' });
  await createEvent({ case_id: kase.id, person_id: tobias.id, title: 'Married Mara Voss', kind: 'marriage', date: '2005-06-02', date_precision: 'day' });
  await createEvent({ case_id: kase.id, person_id: mara.id, title: 'Moved to Ashfield Road', kind: 'move', date: '1999-03-01', date_precision: 'day' });
  await createEvent({
    case_id: kase.id, person_id: voss.id, title: 'Opened a general store', kind: 'business',
    date: null, date_precision: 'year', date_year_min: 1912, date_year_max: 1912,
  });
  await createEvent({
    case_id: kase.id, person_id: voss.id, title: 'Unconfirmed rumor — second business venture', kind: 'business',
    date: null, date_precision: 'unknown', notes: 'No year known yet; sits in the undated tray until dated.',
  });

  const srcState = await createSource({ name: 'Public Records Office', kind: 'state' });
  const srcOwn = await createSource({ name: 'Family scrapbook', kind: 'own' });
  const srcSecondary = await createSource({ name: 'Local Gazette archive', kind: 'secondary' });
  const srcDram = await createSource({ name: 'Dramatised podcast retelling', kind: 'dramatisation' });

  const evBirth = await createEvidence({
    case_id: kase.id, type: 'document', title: 'Birth registration — Mara Harrow', source_id: srcState.id,
    captured_at: '2024-02-01', captured_by: 'you', dated: '1981-11-13', date_precision: 'day', verification: 'two_plus',
  });
  await linkEvidence({ evidence_id: evBirth.id, target_type: 'person', target_id: mara.id, note: 'Primary birth record' });

  const evMarriage = await createEvidence({
    case_id: kase.id, type: 'document', title: 'Marriage record — Harrow / Voss', source_id: srcState.id,
    captured_at: '2024-02-01', dated: '2005-06-02', date_precision: 'day', verification: 'single',
  });
  await linkEvidence({ evidence_id: evMarriage.id, target_type: 'person', target_id: mara.id });
  await linkEvidence({ evidence_id: evMarriage.id, target_type: 'person', target_id: tobias.id });

  const evGazette = await createEvidence({
    case_id: kase.id, type: 'clipping', title: 'Gazette clipping — Voss dispute', source_id: srcSecondary.id,
    captured_at: '2024-03-15', dated: '1962-03', date_precision: 'month', verification: 'disputed',
    notes: 'Conflicts with the civil register on the birth year.',
  });
  await linkEvidence({ evidence_id: evGazette.id, target_type: 'person', target_id: voss.id });

  const evVideo = await createEvidence({
    case_id: kase.id, type: 'video', title: 'Interview — family history recording', source_id: srcOwn.id,
    captured_at: '2023-11-20', verification: 'single', duration_ms: 754000,
  });
  await linkEvidence({ evidence_id: evVideo.id, target_type: 'person', target_id: mara.id });
  await createVideoMoment({ evidence_id: evVideo.id, t_ms: 42000, label: 'Mentions Voss by name', quote: '"...that would have been great-uncle Rudolph, I think."' });
  await createVideoMoment({ evidence_id: evVideo.id, t_ms: 301000, label: 'Conflicts with Gazette date', conflicts: 1, note: 'Says 1963, Gazette clipping says 1962.' });

  await createEvidence({
    case_id: kase.id, type: 'screenshot', title: 'Possible obituary — R. Voss', source_id: srcSecondary.id,
    captured_at: nowISO(), verification: 'drafted', notes: 'Found via search, not yet reviewed.',
  });
  await createEvidence({
    case_id: kase.id, type: 'video', title: 'Podcast dramatisation — Voss backstory', source_id: srcDram.id,
    captured_at: nowISO(), verification: 'drafted', notes: 'Dramatisation — can be tagged, cannot raise confidence.',
  });

  await createClaim({
    case_id: kase.id, target_type: 'person', target_id: voss.id, field: 'birth_date',
    value: '1890-03-04', origin: 'import',
    rationale: 'Found in a digitised parish register; unconfirmed against the two known candidates.',
  });
  await createClaim({
    case_id: kase.id, target_type: 'person', target_id: voss.id, field: 'event',
    value: { person_id: voss.id, title: 'Declared bankrupt', kind: 'business', date: '1930-05-01', date_precision: 'day', place: 'Millbrook' },
    origin: 'paste', rationale: 'Pasted from an unverified local-history blog post.',
  });

  await createQuestion({ case_id: kase.id, text: 'Which birth-year record for R. Voss is correct — the 1889 civil register or the 1891 church register?' });

  return kase;
}

/** Every tag on every person in one query: Map(person id -> tag rows). For pages that would otherwise ask once per person. */
export function listTagsByPerson() {
  const out = new Map();
  for (const r of db.exec("SELECT tg.target_id AS _pid, t.* FROM tagging tg JOIN tag t ON t.id = tg.tag_id WHERE tg.target_type='person'")) {
    if (!out.has(r._pid)) out.set(r._pid, []);
    out.get(r._pid).push(r);
  }
  return out;
}

/**
 * Move everything in one case into another and close the emptied case (the family
 * builder, 2026-12-31). Unlike mergeCase it folds nobody together: two relatives
 * who share a name stay two people. The caller makes sure nobody is doubled.
 */
export async function moveCaseInto(keepCaseId, fromCaseId) {
  if (keepCaseId === fromCaseId) return;
  for (const table of ['person', 'relationship', 'event', 'evidence', 'claim', 'question', 'finding', 'contradiction', 'distinct_pair']) {
    for (const row of db.exec(`SELECT id FROM ${table} WHERE case_id=?`, [fromCaseId])) {
      db.run(`UPDATE ${table} SET case_id=? WHERE id=?`, [keepCaseId, row.id]);
      logChange(table, row.id, 'update', { case_id: keepCaseId });
    }
  }
  await softDeleteCase(fromCaseId);
}

/** How many people live in each case: Map(case id -> count). One query. */
export function peopleCountByCase() {
  const out = new Map();
  for (const r of db.exec('SELECT case_id AS c, COUNT(*) AS n FROM person WHERE deleted_at IS NULL AND case_id IS NOT NULL GROUP BY case_id')) out.set(r.c, r.n);
  return out;
}

/**
 * People added twice from the Wikipedia list (v250: tapping "From Wikipedia" again while
 * an add was still running started a second add). A double is removed only when it is an
 * empty copy: same Wikidata id and same name as someone who stays, alone in its own person
 * case, with nothing attached (no link, event, evidence, fact, question, tag, picture,
 * alias or address). Anything else is left for her to look at. dryRun counts only.
 */
export async function removePackDoubles({ dryRun = false } = {}) {
  const groups = new Map();
  for (const p of db.exec(`SELECT p.id, p.case_id, p.display_name, p.wikidata_id, p.created_at, p.photo_path, p.photo_url, p.body_photo_path, p.body_photo_url, c.kind AS ck
    FROM person p JOIN case_file c ON c.id = p.case_id
    WHERE p.deleted_at IS NULL AND c.deleted_at IS NULL AND p.wikidata_id IS NOT NULL AND p.wikidata_id != ''
      AND p.wikidata_id IN (SELECT wikidata_id FROM person WHERE deleted_at IS NULL AND wikidata_id IS NOT NULL GROUP BY wikidata_id HAVING COUNT(*) > 1)
    ORDER BY p.created_at`)) {
    if (!groups.has(p.wikidata_id)) groups.set(p.wikidata_id, []);
    groups.get(p.wikidata_id).push(p);
  }
  if (!groups.size) return { doubles: 0, removed: 0 };
  const ids = (sql) => new Set(db.exec(sql).map((r) => r.x));
  const busyPerson = new Set([
    ...ids('SELECT a_id AS x FROM relationship'), ...ids('SELECT b_id AS x FROM relationship'),
    ...ids('SELECT person_id AS x FROM event WHERE person_id IS NOT NULL'),
    ...ids('SELECT person_id AS x FROM person_alias'), ...ids('SELECT person_id AS x FROM address'),
    ...ids('SELECT person_id AS x FROM style_image WHERE person_id IS NOT NULL'),
    ...ids('SELECT person_id AS x FROM question WHERE person_id IS NOT NULL'),
    ...ids('SELECT person_id AS x FROM inspo_person WHERE person_id IS NOT NULL'),
    ...ids("SELECT target_id AS x FROM tagging WHERE target_type='person'"),
    ...ids("SELECT target_id AS x FROM evidence_link WHERE target_type='person'"),
  ]);
  const busyCase = new Set([
    ...ids('SELECT case_id AS x FROM event WHERE case_id IS NOT NULL'), ...ids('SELECT case_id AS x FROM evidence WHERE case_id IS NOT NULL'),
    ...ids('SELECT case_id AS x FROM claim WHERE case_id IS NOT NULL'), ...ids('SELECT case_id AS x FROM question WHERE case_id IS NOT NULL'),
    ...ids('SELECT case_id AS x FROM relationship WHERE case_id IS NOT NULL'),
  ]);
  const count = peopleCountByCase();
  const fold = (s) => String(s || '').normalize('NFKC').trim().toLowerCase();
  const empty = (p) => p.ck === 'person' && (count.get(p.case_id) || 0) === 1 && !busyPerson.has(p.id) && !busyCase.has(p.case_id)
    && !p.photo_path && !p.photo_url && !p.body_photo_path && !p.body_photo_url;
  let doubles = 0; let removed = 0;
  for (const g of groups.values()) {
    doubles += g.length - 1;
    // keep one: a copy with something attached if there is one, otherwise the first added
    const keep = g.find((p) => !empty(p)) || g[0];
    for (const p of g) {
      if (p === keep || !empty(p) || fold(p.display_name) !== fold(keep.display_name)) continue;
      removed += 1;
      if (dryRun) continue;
      await softDeletePerson(p.id);
      await softDeleteCase(p.case_id);
    }
  }
  return { doubles, removed };
}

/** Name and Wikidata id of everyone, Fun & Zodiac included: what a bulk add checks so nobody is doubled. */
export function listPeopleKeys() {
  return db.exec(`SELECT p.display_name, p.wikidata_id FROM person p LEFT JOIN case_file c ON c.id = p.case_id
    WHERE p.deleted_at IS NULL AND (c.id IS NULL OR c.deleted_at IS NULL)`);
}
