// The two shelves (her plan, 2026-12-30): "Known" and "Celebrities", never in one list.
//
// A case carries a shelf. Only a case marked 'celebrity' is public: everything
// else (marked 'known', or not sorted yet, or with no case) is PRIVATE. Private
// means three things, and this file is the one place that decides them:
//   1. it never leaves the laptop: sync.js and assets.js ask isPrivateRow() /
//      pathPrivacy() before uploading anything;
//   2. it is never looked up online: lookup.js, wiki-lookup.js, works.js and
//      life-events.js ask isPrivateName() / isPrivateQid() before any request;
//   3. when in doubt, private (a row whose case can't be found is private).
//
// Pure functions over a query function, so tests can run them on an in-memory
// copy of the real schema. No names, no data, nothing personal in this file.
import * as db from './db.js';

export const KNOWN = 'known';
export const CELEBRITY = 'celebrity';

const run = (q, sql, params = []) => (q || db.exec)(sql, params);
const one = (q, sql, params) => run(q, sql, params)[0] || null;

/** Only an explicit 'celebrity' is public. */
export const isPublicShelf = (shelf) => shelf === CELEBRITY;

/** A name compared the way a person would: case, accents and spacing ignored. */
export function foldName(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
}

export function caseIsPrivate(caseId, q) {
  if (!caseId) return true;
  const c = one(q, 'SELECT shelf FROM case_file WHERE id=?', [caseId]);
  return !c || !isPublicShelf(c.shelf);
}

export function personIsPrivate(personId, q) {
  if (!personId) return true;
  const p = one(q, 'SELECT case_id FROM person WHERE id=?', [personId]);
  return !p || caseIsPrivate(p.case_id, q);
}

// Tables that carry their own case_id (and sometimes a person_id, a relationship_id).
// `source` is shared (a name and a kind, e.g. "Instagram"), has no case_id, and is not about anyone: it stays public.
const CASE_TABLES = new Set(['relationship', 'distinct_pair', 'event', 'evidence', 'claim', 'question', 'finding', 'contradiction']);

/**
 * Should this synced row stay on the laptop? `entity` and `id` are exactly what
 * the sync outbox holds (a tagging's id is "tagId:targetType:targetId").
 * Rows of the shared tables (tags, inspo themes, Learn) are not about anyone.
 */
export function isPrivateRow(entity, id, q) {
  // A row that no longer exists is a delete notice (push() sends it with no data
  // at all: just the entity and the id). That carries nothing private, and holding
  // it back would leave the deleted row alive on her phone, so it goes up.
  if (entity === 'case_file') return one(q, 'SELECT 1 AS x FROM case_file WHERE id=?', [id]) ? caseIsPrivate(id, q) : false;
  if (entity === 'person') return one(q, 'SELECT 1 AS x FROM person WHERE id=?', [id]) ? personIsPrivate(id, q) : false;
  if (CASE_TABLES.has(entity)) {
    const r = one(q, `SELECT * FROM ${entity} WHERE id=?`, [id]);
    if (!r) return false;
    if (r.case_id) return caseIsPrivate(r.case_id, q);
    if (r.person_id) return personIsPrivate(r.person_id, q);
    if (r.relationship_id) return isPrivateRow('relationship', r.relationship_id, q);
    return true; // belongs to no case and no person: nothing says it is public
  }
  if (entity === 'person_alias' || entity === 'address') {
    const r = one(q, `SELECT person_id FROM ${entity} WHERE id=?`, [id]);
    return !!r && personIsPrivate(r.person_id, q);
  }
  if (entity === 'event_photo' || entity === 'event_video') {
    const r = one(q, `SELECT event_id FROM ${entity} WHERE id=?`, [id]);
    return !!r && isPrivateRow('event', r.event_id, q);
  }
  if (entity === 'evidence_shot' || entity === 'video_moment' || entity === 'evidence_link') {
    const r = one(q, `SELECT evidence_id FROM ${entity} WHERE id=?`, [id]);
    return !!r && isPrivateRow('evidence', r.evidence_id, q);
  }
  if (entity === 'learn_teacher') {
    // a teacher she linked to one of her people follows that person
    const r = one(q, 'SELECT person_id FROM learn_teacher WHERE id=?', [id]);
    return !!(r && r.person_id && personIsPrivate(r.person_id, q));
  }
  if (entity === 'tagging') {
    const [, type, target] = String(id).split(':');
    if (type === 'person') return personIsPrivate(target, q);
    if (type === 'case') return caseIsPrivate(target, q);
    if (type === 'evidence' || type === 'event') return isPrivateRow(type, target, q);
    return false;
  }
  if (entity === 'style_image') {
    const r = one(q, 'SELECT person_id FROM style_image WHERE id=?', [id]);
    return !!(r && r.person_id && personIsPrivate(r.person_id, q));
  }
  if (entity === 'inspo_person') {
    const r = one(q, 'SELECT person_id FROM inspo_person WHERE id=?', [id]);
    return !!(r && r.person_id && personIsPrivate(r.person_id, q));
  }
  return false; // tag, inspo_theme, learn_*: shared, not about a person
}

// Every place a stored file is named: [table, column, sync entity].
const FILE_COLUMNS = [
  ['person', 'photo_path', 'person'], ['person', 'body_photo_path', 'person'],
  ['event', 'photo_path', 'event'], ['event_photo', 'file_path', 'event_photo'],
  ['evidence', 'file_path', 'evidence'], ['evidence_shot', 'file_path', 'evidence_shot'],
  ['video_moment', 'file_path', 'video_moment'], ['style_image', 'file_path', 'style_image'],
  ['inspo_person', 'photo_path', 'inspo_person'], ['learn_teacher', 'photo_path', 'learn_teacher'],
];
/** Every stored file a case's rows name (setCaseShelf re-queues them when the case goes Celebrity). */
export function caseFilePaths(caseId, q) {
  const sql = [
    'SELECT photo_path AS f FROM person WHERE case_id=?1', 'SELECT body_photo_path AS f FROM person WHERE case_id=?1',
    'SELECT photo_path AS f FROM event WHERE case_id=?1',
    'SELECT file_path AS f FROM event_photo WHERE event_id IN (SELECT id FROM event WHERE case_id=?1)',
    'SELECT file_path AS f FROM evidence WHERE case_id=?1',
    'SELECT file_path AS f FROM evidence_shot WHERE evidence_id IN (SELECT id FROM evidence WHERE case_id=?1)',
    'SELECT file_path AS f FROM video_moment WHERE evidence_id IN (SELECT id FROM evidence WHERE case_id=?1)',
    'SELECT file_path AS f FROM style_image WHERE person_id IN (SELECT id FROM person WHERE case_id=?1)',
  ];
  const out = new Set();
  for (const s of sql) for (const r of run(q, s.replace(/\?1/g, '?'), [caseId])) if (r.f) out.add(r.f);
  return [...out];
}

/**
 * Is this stored picture private? 'private' when any row using it is private,
 * 'public' when it is used and every user is public, 'unused' when no row names
 * it yet (a file saved a moment before its row: held back, never uploaded blind).
 */
export function pathPrivacy(filePath, q) {
  let used = false;
  for (const [table, col, entity] of FILE_COLUMNS) {
    for (const r of run(q, `SELECT id FROM ${table} WHERE ${col}=?`, [filePath])) {
      used = true;
      if (isPrivateRow(entity, r.id, q)) return 'private';
    }
  }
  return used ? 'public' : 'unused';
}

/** Names that must never be searched online: every private person, their birth name and aliases. */
export function privateNames(q) {
  const own = `p.deleted_at IS NULL AND (c.id IS NULL OR (c.deleted_at IS NULL AND c.shelf IS NOT '${CELEBRITY}'))`;
  const names = new Set();
  for (const r of run(q, `SELECT p.display_name, p.name_at_birth FROM person p LEFT JOIN case_file c ON c.id=p.case_id WHERE ${own}`)) {
    if (r.display_name) names.add(foldName(r.display_name));
    if (r.name_at_birth) names.add(foldName(r.name_at_birth));
  }
  for (const r of run(q, `SELECT a.alias FROM person_alias a JOIN person p ON p.id=a.person_id LEFT JOIN case_file c ON c.id=p.case_id WHERE ${own}`)) {
    if (r.alias) names.add(foldName(r.alias));
  }
  names.delete('');
  return names;
}

/** Wikidata items belonging to private people (by stored id or the "wiki/Q…" note a lookup leaves). */
export function privateQids(q) {
  const qids = new Set();
  for (const r of run(q, `SELECT p.wikidata_id, p.notes FROM person p LEFT JOIN case_file c ON c.id=p.case_id WHERE p.deleted_at IS NULL AND (c.id IS NULL OR (c.deleted_at IS NULL AND c.shelf IS NOT '${CELEBRITY}'))`)) {
    if (r.wikidata_id) qids.add(r.wikidata_id);
    const m = /wikidata\.org\/wiki\/(Q\d+)(?!\d)/.exec(r.notes || '');
    if (m) qids.add(m[1]);
  }
  return qids;
}

export function isPrivateName(name, q) {
  const f = foldName(name);
  return !!f && privateNames(q).has(f);
}
export function isPrivateQid(qid, q) {
  return !!qid && privateQids(q).has(String(qid));
}

export const PRIVATE_MESSAGE = 'Known people are never looked up online. Mark them Celebrity first.';
/** Throws when a lookup is about a private person: the one line every online function calls first. */
export function assertPublicName(name, q) { if (isPrivateName(name, q)) throw new Error(PRIVATE_MESSAGE); }
export function assertPublicQid(qid, q) { if (isPrivateQid(qid, q)) throw new Error(PRIVATE_MESSAGE); }
export function assertPublicPerson(personId, q) { if (personIsPrivate(personId, q)) throw new Error(PRIVATE_MESSAGE); }

/**
 * The net under every online lookup: getJSON() (lookup.js) calls this with the
 * address it is about to fetch. It refuses when the address names a private
 * person's Wikidata item, or searches for / opens an article under a private
 * person's name. So a new lookup function that forgets its own guard is still
 * covered, because they all go through getJSON.
 */
export function assertPublicUrl(url, q) {
  const raw = String(url || '');
  let whole = raw;
  try { whole = decodeURIComponent(raw); } catch (_) { /* keep the raw text */ }
  const ids = whole.match(/\bQ\d+(?!\d)/g);
  if (ids) { const priv = privateQids(q); if (ids.some((x) => priv.has(x))) throw new Error(PRIVATE_MESSAGE); }
  // names: read the parameters properly (a name holding & or + must not split the check)
  const words = [];
  try {
    const u = new URL(raw);
    for (const k of ['search', 'titles', 'gsrsearch', 'srsearch', 'gcmtitle', 'page']) {
      const v = u.searchParams.get(k);
      if (v) for (const part of String(v).split('|')) words.push(part.replace(/^Category:/i, ''));
    }
    const tail = /\/page\/summary\/([^?#]*)/.exec(u.pathname);
    if (tail) { try { words.push(decodeURIComponent(tail[1])); } catch (_) { words.push(tail[1]); } }
  } catch (_) {
    // not a full address: fall back to the cruder reading, still failing closed
    for (const m of whole.matchAll(/[?&](?:search|titles|gsrsearch|srsearch)=([^&]*)/g)) words.push(m[1]);
  }
  if (words.length) {
    const priv = privateNames(q);
    if (words.some((w) => priv.has(foldName(String(w).replace(/_/g, ' '))))) throw new Error(PRIVATE_MESSAGE);
  }
}

// ---- the shelf she is looking at (People, Cases, Animals share it) ----------
const SHELF_VIEW_KEY = 'c7-shelf';
/** 'celebrity' (default: everything she had before the shelves) or 'known'. */
export function getShelfView() {
  try { return localStorage.getItem(SHELF_VIEW_KEY) === KNOWN ? KNOWN : CELEBRITY; } catch (_) { return CELEBRITY; }
}
export function setShelfView(shelf) {
  try { localStorage.setItem(SHELF_VIEW_KEY, shelf === KNOWN ? KNOWN : CELEBRITY); } catch (_) { /* private window */ }
}
/** Which shelf a row from listAllPeople() / listCases() is on: anything not marked Celebrity is Known. */
export const shelfOf = (row) => (isPublicShelf(row && (row.case_shelf !== undefined ? row.case_shelf : row.shelf)) ? CELEBRITY : KNOWN);

/** Splits sync outbox items into what may upload and what stays home. Pure: no writes. */
export function splitOutbox(items, q) {
  const send = [], keep = [];
  for (const it of items) (isPrivateRow(it.entity, it.entity_id, q) ? keep : send).push(it);
  return { send, keep };
}
