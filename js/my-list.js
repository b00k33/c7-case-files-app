// My lists (her words 2026-12-30: "add data from my excel database"; her pick 2027-01-02 for one sheet:
// "Celebrity families"). A list is a private file in her data folder, data/import/, made on her laptop
// from a copy of her own sheet. It is never part of the app, never in git and never on the website:
// the app only knows how to read one. Nothing enters her data until she taps Import herself.
//   index.json: [{ key, file, title }]
//   a list:     { title, shelf: "celebrity", families: [{ name, rows: [{ name, birth, precision, note, hold }] }] }
// birth is YYYY-MM-DD (precision "day") or YYYY (precision "year") or empty. note holds her own numbers
// as she typed them: they are kept word for word and never replaced by the app's. hold is a reason the
// maker of the file already found (for example the same person is on a private sheet).
import * as db from './db.js';
import { wikiJob } from './wiki-families.js';
import { foldName } from './privacy.js';

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
// the app's own name fold (accents and letter forms too): a person on the private shelf must never slip past it
const fold = (s) => foldName(String(s || '').replace(/\s+/g, ' '));
/** A birth as the app stores it: a full day, or a year alone as a year range, or nothing. Never a guess. */
export function birthOf(row) {
  const b = String((row && row.birth) || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(b)) return { birth_date: b, birth_precision: 'day' };
  if (/^\d{4}$/.test(b)) return { birth_date: null, birth_precision: 'year', birth_year_min: Number(b), birth_year_max: Number(b) };
  return { birth_date: null, birth_precision: 'unknown' };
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
export const HOLD_WORDS = {
  private: 'also on a private sheet, so kept private',
  name: 'the name holds a number, a bracket or two people',
  blank: 'no name',
};

/**
 * What Import would do, without doing it.
 * taken: names already in C7 (every shelf, Fun and Zodiac too). homes: folded name -> the family case that person sits in.
 * Returns { families: [{ name, home, add: [row] }], stats }.
 */
export function planMyList(list, taken, homes = new Map()) {
  const have = new Set([...taken].map(fold));
  const seen = new Set();
  const heldNames = new Map(); // a name the maker held back is held on every row of the list, not only the flagged one
  for (const fam of list.families) for (const row of fam.rows || []) if (row.hold && fold(row.name)) heldNames.set(fold(row.name), row.hold);
  const stats = { rows: 0, add: 0, already: 0, twice: 0, held: {}, families: 0, newCases: 0, joined: 0, singles: 0, noDate: 0, yearOnly: 0 };
  const families = [];
  for (const fam of list.families) {
    const add = []; const inCase = new Map();
    for (const row of fam.rows || []) {
      stats.rows += 1;
      const key = fold(row.name);
      const why = row.hold || heldNames.get(key) || (!key ? 'blank' : (ODD_NAME.test(row.name) ? 'name' : ''));
      if (why) { stats.held[why] = (stats.held[why] || 0) + 1; continue; }
      if (have.has(key)) { stats.already += 1; const c = homes.get(key); if (c) inCase.set(c, (inCase.get(c) || 0) + 1); continue; }
      if (seen.has(key)) { stats.twice += 1; continue; }
      seen.add(key);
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

/** Do it: every new person lands on the Celebrities shelf, in the family the sheet put them in. */
export async function addMyList(store, plan, onProgress = () => {}) {
  let done = 0; let added = 0; const failed = [];
  const have = new Set(store.listPeopleKeys().map((p) => fold(p.display_name))); // read again: the plan may be minutes old
  for (const fam of plan.families) {
    try {
      const rows = fam.add.filter((r) => !have.has(fold(r.name)));
      if (rows.length) {
        const single = !fam.home && rows.length === 1; // one person alone is a person, not a family (her word: no single people in Cases)
        const home = fam.home || (await store.createCase({ name: single ? rows[0].name : fam.name, kind: single ? 'person' : 'family', shelf: 'celebrity' })).id;
        for (const r of rows) {
          await store.createPerson({
            case_id: home, kind: 'person', display_name: r.name,
            ...birthOf(r),
            notes: r.note || null,
          });
          have.add(fold(r.name)); added += 1;
        }
      }
    } catch (e) { failed.push(fam.name); }
    done += 1;
    if (done % 5 === 0 || done === plan.families.length) { onProgress(done, plan.families.length); await new Promise((res) => setTimeout(res, 0)); }
  }
  return { added, failed };
}

/** The door: counts first, one Import button, a backup before anything is written. */
export async function openMyList(slot, ctx, entry, onDone) {
  if (slot.querySelector('.ml-panel')) { slot.innerHTML = ''; return; }
  slot.innerHTML = '<div class="panel wp-panel ml-panel"><div class="panel-title"></div><div class="ml-body"><div class="wp-note">Reading the list.</div></div></div>';
  const panel = slot.querySelector('.ml-panel'); const body = panel.querySelector('.ml-body');
  panel.querySelector('.panel-title').textContent = `My list: ${entry.title}`;
  let plan;
  try {
    const list = await loadMyList(entry);
    const keys = ctx.store.listPeopleKeys();
    const homes = new Map();
    for (const p of await ctx.store.listAllPeople()) if (p.case_kind === 'family' && p.case_shelf === 'celebrity') homes.set(fold(p.display_name), p.case_id);
    plan = planMyList(list, keys.map((p) => p.display_name), homes);
  } catch (e) { body.innerHTML = `<div class="inline-note">${esc(e.message || 'This list could not be read.')}</div>`; return; }
  const s = plan.stats;
  const held = Object.entries(s.held).map(([k, n]) => `${n} ${HOLD_WORDS[k] || k}`);
  const heldN = Object.values(s.held).reduce((a, n) => a + n, 0);
  body.innerHTML = `
    <div class="wp-note">These go on the Celebrities shelf, each in its family. Nothing is looked up online by this step. Your own numbers from the sheet are kept in each person's notes, as you typed them. A copy of your data is saved first.</div>
    <div class="wp-fam-counts"><span><b>${s.add}</b> people to add</span><span><b>${s.newCases}</b> new family cases</span><span><b>${s.joined}</b> families already in C7, joined</span><span><b>${s.singles}</b> single people</span><span><b>${s.already + s.twice}</b> already here</span><span><b>${heldN}</b> held back</span></div>
    ${s.noDate || s.yearOnly ? `<div class="wp-note">Of those to add: ${[s.yearOnly ? `${s.yearOnly} with a year only` : '', s.noDate ? `${s.noDate} with no birth date` : ''].filter(Boolean).join(', ')}. They are added as they are, with no numbers worked out.</div>` : ''}
    ${held.length ? `<div class="wp-note">Held back, not added: ${held.map(esc).join('; ')}.</div>` : ''}
    <div class="row wrap ml-actions" style="gap:8px"><button class="btn btn-primary btn-sm" id="ml-go"${s.add ? '' : ' disabled'}>Import ${s.add} people</button></div>
    <div class="wp-fam-progress"></div>`;
  body.querySelector('#ml-go').addEventListener('click', async (e) => {
    if (wikiJob.running) return;
    wikiJob.running = true; e.target.disabled = true;
    const prog = body.querySelector('.wp-fam-progress');
    prog.innerHTML = '<div class="pt-now mono">Saving a copy of your data first.</div><div class="pt-bar"><i></i></div>';
    let res;
    try {
      const kept = await db.backupNow('before-import');
      if (!kept) { prog.innerHTML = '<div class="inline-note">The safety copy could not be saved, so nothing was imported.</div>'; e.target.disabled = false; return; }
      ctx.store.setBulkImport(true);
      res = await addMyList(ctx.store, plan, (i, n) => {
        prog.querySelector('.pt-now').textContent = `${i} of ${n} families`;
        prog.querySelector('.pt-bar i').style.width = `${Math.round((i / n) * 100)}%`;
      });
    } catch (err) {
      prog.innerHTML = `<div class="inline-note">${esc(err.message || 'The import stopped.')}</div>`; return;
    } finally { wikiJob.running = false; ctx.store.setBulkImport(false); }
    prog.innerHTML = `<div class="inline-note" style="border-left-color:var(--green)">Added ${res.added} people.${res.failed.length ? ` ${res.failed.length} families could not be added.` : ''}</div>`;
    body.querySelector('.ml-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="ml-done">Done</button>';
    body.querySelector('#ml-done').addEventListener('click', () => onDone());
  });
}
