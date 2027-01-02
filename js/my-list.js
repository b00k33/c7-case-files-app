// My lists (her words 2026-12-30: "add data from my excel database"; her pick 2027-01-02 for one sheet:
// "Celebrity families"). A list is a private file in her data folder, data/import/, made on her laptop
// from a copy of her own sheet. It is never part of the app, never in git and never on the website:
// the app only knows how to read one. Nothing enters her data until she taps Import herself.
//   index.json: [{ key, file, title }]
//   a list:     { title, shelf: "celebrity", families: [{ name, rows: [{ name, birth, precision, note, hold }] }] }
// birth is YYYY-MM-DD (precision "day") or YYYY (precision "year") or empty. note holds her own numbers
// as she typed them: they are kept word for word and never replaced by the app's. hold is a reason the
// maker of the file already found (for example the same person is on a private sheet).
// The rule everywhere below: never guess. Certainly new is added, certainly here is skipped, anything
// uncertain is held back and said so.
import * as db from './db.js';
import * as sync from './sync.js';
import { wikiJob } from './wiki-families.js';
import { foldName } from './privacy.js';
import { titleCaseName } from './names.js';

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
// the app's own name fold (accents and letter forms too): a person on the private shelf must never slip past it
const fold = (s) => foldName(String(s || '').replace(/\s+/g, ' '));
const tokens = (s) => fold(s).replace(/[.,'"\u2019-]/g, ' ').split(' ').filter((t) => t.length > 1);
const fullDate = (b) => (/^\d{4}-\d{2}-\d{2}$/.test(String(b || '')) ? String(b) : '');

/** A birth as the app stores it: a full day, or a year alone as a year range, or nothing. Never a guess. */
export function birthOf(row) {
  const b = String((row && row.birth) || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(b)) return { birth_date: b, birth_precision: 'day' };
  if (/^\d{4}$/.test(b)) return { birth_date: null, birth_precision: 'year', birth_year_min: Number(b), birth_year_max: Number(b) };
  return { birth_date: null, birth_precision: 'unknown' };
}
/** A name typed all in small letters gets its capitals; any other name is left exactly as typed. */
export function shownName(name) {
  const n = String(name || '').trim().replace(/\s+/g, ' ');
  return n && n === n.toLowerCase() ? titleCaseName(n) : n;
}

async function readText(file) {
  const text = await db.readDataText('import', file);
  if (text != null) return text;
  try { const res = await fetch(`data/import/${file}`); return res.ok ? await res.text() : null; } catch (_) { return null; }
}

let indexCache = null;
/** The lists found on this computer; none on a phone or wherever the folder is not there. */
export async function myLists() {
  if (indexCache) return indexCache;
  let list = [];
  try { const text = await readText('index.json'); list = text ? JSON.parse(text) : []; } catch (_) { list = []; }
  indexCache = (Array.isArray(list) ? list : []).filter((l) => l && typeof l.title === 'string' && /^[\w-]+\.json$/.test(l.file || '') && l.file !== 'index.json');
  return indexCache;
}
export async function loadMyList(entry) {
  const text = await readText(entry.file);
  const list = text ? JSON.parse(text) : null;
  if (!list || !Array.isArray(list.families)) throw new Error('This list could not be read.');
  return list;
}

// A name that holds a number, a bracket or two people is never guessed apart: it is held back for her.
const ODD_NAME = /[0-9()[\]/:?]|,|&|\band\b/i;
// A row that describes someone instead of naming them ("X son", "twins") is not a name.
const NOT_A_NAME = /\b(sons?|daughters?|twins?|triplets?|bab(y|ies)|kids?|child(ren)?|wife|husband|mother|father|mum|mom|dad|brothers?|sisters?|boy|girl|grand(son|daughter|mother|father|ma|pa)|niece|nephew|aunt|uncle|cousin|unknown|unnamed)\b/i;
// An event written on its own row ("X wedding", "X death") is not a person. The maker of the list marks each one
// (hold: "event"); this word check is the second guard, and it may hold a real surname: held is the safe side.
const EVENT = /\b(weddings?|wed|weds|married|marriage|marry|divorced?|separat(ed|ion)|engage(d|ment)|proposal|break ?up|dating|met|meets?|meeting|unite[ds]?|renew(s|al|ed)?|vows?|deaths?|dead|died|dies|funeral|born|birth|birthday|miscarr\w*|still ?born|ann?ull?ment|execut\w*|excuted|launch(ed)?|anniversary|service|university|bloodline)\b/i;
export const HOLD_WORDS = {
  event: 'an event, not a person (a wedding, a death, a divorce)',
  private: 'also on a private sheet, so kept private',
  name: 'the name holds a number, a bracket or two people',
  notname: 'not a name (a word such as son, daughter or twins, or a single letter)',
  differ: 'the same name as someone already here or on the list, but a different birth date',
  maybe: 'the same birth date and part of the name as someone already here: the same person or a twin',
  undated: 'part of the name of someone already here, with no full birth date to tell them apart',
  blank: 'no name',
};

function distance(a, b) { // letters to change to turn one word into the other
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0]; prev[0] = i;
    for (let j = 1; j <= b.length; j++) { const keep = prev[j]; prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1)); last = keep; }
  }
  return prev[b.length];
}
const near = (a, b) => distance(a, b) <= (Math.min(a.length, b.length) >= 6 ? 2 : 1);
/** With the same birth date: the same person under another spelling, word order or with a middle name? */
export function sameName(a, b) {
  if (!a.length || !b.length) return false;
  const shared = a.filter((t) => b.includes(t)).length;
  if (shared >= 2 && (shared === a.length || shared === b.length)) return true; // one name inside the other: a middle name more or less, or another order
  if (a.length >= 2 && b.length >= 2) {
    const [af, al, bf, bl] = [a[0], a[a.length - 1], b[0], b[b.length - 1]];
    if ((near(af, bf) && near(al, bl)) || (near(af, bl) && near(al, bf))) return true; // first and last names each a letter or two apart
  }
  return a.length === 1 && b.length === 1 && a[0].length >= 4 && near(a[0], b[0]);
}

/** One name sits inside the other with two words or more in common: a title, a middle name or a comma more or less. */
const inside = (a, b) => Math.min(a.length, b.length) >= 2 && (a.every((w) => b.includes(w)) || b.every((w) => a.includes(w)));
/** A stage name made of first letters ("abc" for "Anna Bell Cole"). */
const initials = (a, b) => a.length === 1 && b.length >= 2 && a[0] === b.map((w) => w[0]).join('');

/**
 * What Import would do, without doing it.
 * existing: everyone already in C7 (every shelf, Fun and Zodiac too) as { name, birth, home } (a plain name also works);
 * home is the Celebrity family case the person sits in, if any.
 * homes: folded name -> the family case that person sits in.
 * Returns { families: [{ name, home, add: [row] }], stats }.
 */
export function planMyList(list, existing, homes = new Map()) {
  const here = new Map();   // folded name -> the full birth dates on file under that name
  const byDate = new Map(); // full birth date -> the name words and family case of everyone born that day
  const everyone = [];
  const caseOf = new Map(homes); // folded name -> family case
  for (const e of existing) {
    const name = typeof e === 'string' ? e : e.name; const birth = fullDate(typeof e === 'string' ? '' : e.birth);
    const key = fold(name); if (!key) continue;
    everyone.push({ words: tokens(name), birth, year: birth.slice(0, 4) || String((e && e.year) || '') });
    if (!here.has(key)) here.set(key, []);
    here.get(key).push(birth);
    if (birth) { if (!byDate.has(birth)) byDate.set(birth, []); byDate.get(birth).push({ words: tokens(name), home: (e && e.home) || homes.get(key) || null }); }
    if (e && e.home) caseOf.set(key, e.home);
  }
  const seen = new Map(); // folded name -> the birth of the first row with that name on this list
  const heldNames = new Map(); // a name the maker held back is held on every row of the list, not only the flagged one
  for (const fam of list.families) for (const row of fam.rows || []) if (row.hold && fold(row.name)) heldNames.set(fold(row.name), row.hold);
  const stats = { rows: 0, add: 0, already: 0, twice: 0, held: {}, families: 0, newCases: 0, joined: 0, singles: 0, noDate: 0, yearOnly: 0 };
  const hold = (why) => { stats.held[why] = (stats.held[why] || 0) + 1; };
  const sits = (inCase, c) => { if (c) inCase.set(c, (inCase.get(c) || 0) + 1); };
  const families = [];
  for (const fam of list.families) {
    const add = []; const inCase = new Map();
    for (const row of fam.rows || []) {
      stats.rows += 1;
      const key = fold(row.name); const birth = fullDate(row.birth);
      const why = row.hold || heldNames.get(key) || (!key ? 'blank' : (EVENT.test(row.name) ? 'event' : (NOT_A_NAME.test(row.name) || [...key].length === 1 ? 'notname' : (ODD_NAME.test(row.name) ? 'name' : ''))));
      if (why) { hold(why); continue; }
      if (here.has(key)) { // the same name is already in C7: the same person unless both birth dates are known and differ
        const dates = here.get(key).filter(Boolean);
        if (birth && dates.length && !dates.includes(birth)) { hold('differ'); continue; }
        stats.already += 1; sits(inCase, caseOf.get(key)); continue;
      }
      if (birth && byDate.has(birth)) { // someone in C7 shares the birth date: compare the names
        const mine = tokens(row.name); const born = byDate.get(birth);
        const same = born.find((t) => sameName(mine, t.words));
        if (same) { stats.already += 1; sits(inCase, same.home); continue; } // a relative matched by date counts toward joining too
        if (born.some((t) => t.words.some((w) => mine.includes(w)) || initials(mine, t.words) || initials(t.words, mine))) { hold('maybe'); continue; }
      }
      // one of the two has no full birth date, and one name sits inside the other: nothing can settle it, so it is held
      const own = tokens(row.name);
      // the same name with a title, a middle name or a comma more or less, but another full birth date: a typing slip or a different person.
      // Born more than 12 years apart is a parent and a child who share names, so those are two people
      if (birth && everyone.some((p) => p.birth && p.birth !== birth && Math.abs(Number(p.year) - Number(birth.slice(0, 4))) <= 12 && inside(own, p.words))) { hold('differ'); continue; }
      const year = birth.slice(0, 4) || (/^\d{4}$/.test(String(row.birth || '')) ? String(row.birth) : '');
      if (own.length && everyone.some((p) => p.words.length && !(birth && p.birth) && !(year && p.year && year !== p.year)
        && (own.every((w) => p.words.includes(w)) || p.words.every((w) => own.includes(w)) || new Set(own.filter((w) => p.words.includes(w))).size >= 2) && (!birth || Math.min(own.length, p.words.length) >= 2))) { hold('undated'); continue; }
      if (seen.has(key)) { // the same name earlier on this list
        const first = seen.get(key);
        if (birth && first && birth !== first) { hold('differ'); continue; }
        stats.twice += 1; continue;
      }
      seen.set(key, birth);
      add.push(row);
    }
    if (!add.length) continue;
    // a family already in C7 is joined only when two or more of its people sit in the same family case: one shared name is not proof
    const best = [...inCase.entries()].sort((a, b) => b[1] - a[1])[0];
    const home = best && best[1] >= 2 ? best[0] : null;
    stats.add += add.length;
    for (const r of add) { const p = birthOf(r).birth_precision; if (p === 'unknown') stats.noDate += 1; else if (p === 'year') stats.yearOnly += 1; }
    if (home) stats.joined += 1; else if (add.length === 1) stats.singles += 1; else stats.newCases += 1;
    stats.families += 1;
    families.push({ name: fam.name, home, add });
  }
  return { families, stats };
}

/**
 * Do it, all or nothing: every new person lands on the Celebrities shelf, in the family the sheet put them in.
 * Nothing is saved or synced while it runs; any error puts the data back exactly as it was (db.allOrNothing).
 * The ids it adds are kept under a meta key, so exactly these can be found again later.
 */
export async function addMyList(store, plan, listKey = 'list') {
  return db.allOrNothing(async () => {
    const have = new Set(store.listPeopleKeys().map((p) => fold(p.display_name))); // read again: the plan may be minutes old
    const people = []; const cases = [];
    for (const fam of plan.families) {
      const rows = fam.add.filter((r) => !have.has(fold(r.name)));
      if (!rows.length) continue;
      const single = !fam.home && rows.length === 1; // one person alone is a person, not a family (her word: no single people in Cases)
      let home = fam.home;
      if (!home) { home = (await store.createCase({ name: single ? shownName(rows[0].name) : fam.name.replace(/^(Family of )(.+)$/, (_, a, b) => a + shownName(b)), kind: single ? 'person' : 'family', shelf: 'celebrity' })).id; cases.push(home); }
      for (const r of rows) {
        const p = await store.createPerson({ case_id: home, kind: 'person', display_name: shownName(r.name), ...birthOf(r), notes: r.note || null });
        have.add(fold(r.name)); people.push(p.id);
      }
    }
    const stamp = new Date().toISOString();
    db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [`import:${listKey}:${stamp}`, JSON.stringify({ at: stamp, people, cases })]);
    return { added: people.length, cases: cases.length };
  });
}

/** Everyone in C7 with their birth date, for the plan: every shelf, Fun and Zodiac too. */
function everyoneHere() {
  return db.exec(`SELECT p.display_name AS name, CASE WHEN p.birth_precision = 'day' THEN p.birth_date ELSE '' END AS birth,
      CASE WHEN c.kind = 'family' AND c.shelf = 'celebrity' THEN c.id END AS home,
      CASE WHEN p.birth_precision = 'year' THEN p.birth_year_min END AS year
    FROM person p LEFT JOIN case_file c ON c.id = p.case_id
    WHERE p.deleted_at IS NULL AND (c.id IS NULL OR c.deleted_at IS NULL)`);
}

/** The door: counts first, one Import button, a safety copy before anything is written. */
export async function openMyList(slot, ctx, entry, onDone) {
  if (slot.querySelector('.ml-panel')) { slot.innerHTML = ''; return; }
  slot.innerHTML = '<div class="panel wp-panel ml-panel"><div class="panel-title"></div><div class="ml-body"><div class="wp-note">Reading the list.</div></div></div>';
  const panel = slot.querySelector('.ml-panel'); const body = panel.querySelector('.ml-body');
  panel.querySelector('.panel-title').textContent = `My list: ${entry.title}`;
  const close = () => { slot.innerHTML = ''; };
  let plan;
  const compute = async () => {
    const list = await loadMyList(entry);
    return planMyList(list, everyoneHere());
  };
  // signed in: what her other device added must come down first, or the same person could be added twice. No finished sync, no import.
  const account = sync.hasAccount();
  const NOSYNC = 'C7 could not finish syncing first, so nothing was imported. Someone added on your other device could be added twice. Check the internet and the sync dot, then open this again.';
  try {
    if (account) {
      body.innerHTML = '<div class="wp-note">Syncing first, so nobody is added twice.</div>';
      if (!(await sync.syncFully())) { body.innerHTML = `<div class="inline-note">${NOSYNC}</div>`; return; }
    }
    plan = await compute();
  } catch (e) { body.innerHTML = `<div class="inline-note">${esc(e.message || 'This list could not be read.')}</div>`; return; }
  const s = plan.stats;
  const held = Object.entries(s.held).map(([k, n]) => `${n} ${HOLD_WORDS[k] || k}`);
  const heldN = Object.values(s.held).reduce((a, n) => a + n, 0);
  body.innerHTML = `
    <div class="wp-note">These go on the Celebrities shelf, each in its family. Nothing is looked up online by this step. Your own numbers from the sheet are kept in each person's notes, as you typed them. A copy of your data is saved first, and it is all or nothing: if anything goes wrong, nothing is added.</div>
    <div class="wp-fam-counts"><span><b>${s.add}</b> people to add</span><span><b>${s.newCases}</b> new family cases</span><span><b>${s.joined}</b> families already in C7, joined</span><span><b>${s.singles}</b> single people</span><span><b>${s.already}</b> already in C7</span><span><b>${s.twice}</b> twice on the list</span><span><b>${heldN}</b> held back</span></div>
    ${s.noDate || s.yearOnly ? `<div class="wp-note">Of those to add: ${[s.yearOnly ? `${s.yearOnly} with a year only` : '', s.noDate ? `${s.noDate} with no birth date` : ''].filter(Boolean).join(', ')}. They are added as they are, with no numbers worked out.</div>` : ''}
    ${held.length ? `<div class="wp-note">Held back, not added: ${held.map(esc).join('; ')}.</div>` : ''}
    ${account ? '' : '<div class="wp-note">You are not signed in to sync, so this compares with the people on this computer only.</div>'}
    <div class="row wrap ml-actions" style="gap:8px"><button class="btn btn-primary btn-sm" id="ml-go"${s.add ? '' : ' disabled'}>Import ${s.add} people</button><button class="btn btn-ghost btn-sm" id="ml-cancel">Cancel</button></div>
    <div class="wp-fam-progress"></div>`;
  body.querySelector('#ml-cancel').addEventListener('click', close);
  body.querySelector('#ml-go').addEventListener('click', async (e) => {
    if (wikiJob.running) return;
    wikiJob.running = true; e.target.disabled = true; body.querySelector('#ml-cancel').disabled = true;
    const prog = body.querySelector('.wp-fam-progress');
    prog.innerHTML = '<div class="pt-now mono">Checking, then saving a copy of your data first.</div>';
    let res; let again = false;
    try {
      if (account && !(await sync.syncFully())) { prog.innerHTML = `<div class="inline-note">${NOSYNC}</div>`; e.target.disabled = false; body.querySelector('#ml-cancel').disabled = false; return; }
      const now = await compute();
      if (JSON.stringify(now.stats) !== JSON.stringify(plan.stats)) { // the sync brought something new: she sees the new counts before anything is added
        again = true; return;
      }
      const kept = await db.backupNow('before-import');
      if (!kept) { prog.innerHTML = '<div class="inline-note">The safety copy could not be saved, so nothing was imported.</div>'; e.target.disabled = false; body.querySelector('#ml-cancel').disabled = false; return; }
      prog.querySelector('.pt-now').textContent = 'Adding.';
      ctx.store.setBulkImport(true);
      res = await addMyList(ctx.store, now, entry.key || 'list'); // planned again at this moment
    } catch (err) {
      prog.innerHTML = '<div class="inline-note">The import stopped, and nothing was added: your data is as it was.</div>';
      body.querySelector('.ml-actions').innerHTML = '<button class="btn btn-ghost btn-sm" id="ml-close">Close</button>';
      body.querySelector('#ml-close').addEventListener('click', close);
      return;
    } finally { wikiJob.running = false; ctx.store.setBulkImport(false); if (again) { close(); openMyList(slot, ctx, entry, onDone); } }
    prog.innerHTML = `<div class="inline-note" style="border-left-color:var(--green)">Added ${res.added} people in ${res.cases} new cases.</div>`;
    body.querySelector('.ml-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="ml-done">Done</button>';
    body.querySelector('#ml-done').addEventListener('click', () => onDone());
  });
}
