// The study library (her pick, 2026-12-31: "A study library, not in People"). People from
// Wikidata who are counted on Patterns but are not in her People list, so the saved file and
// the app's speed stay as they are. packs/study-people.json: [[Wikidata id, birth date, jobs, f or m, name, country]].
// Only full birth dates, born 1583 or later, one birth date on Wikidata. Read only.
import { sheetRow } from './sheet-rows.js';
import * as db from './db.js';
import { countryLabel } from './continents.js';

let rowsCache = null;
/** Every library person as a Sheet row (id = Wikidata id). Worked out once per visit to the app. */
export async function loadStudyRows() {
  if (rowsCache) return rowsCache;
  let pack = [];
  try { const res = await fetch('packs/study-people.json'); pack = res.ok ? await res.json() : []; } catch (_) { pack = []; }
  rowsCache = toStudyRows(pack);
  return rowsCache;
}

export function toStudyRows(pack) {
  return pack.map(([q, b, o, g, n, c]) => ({ ...sheetRow({ id: q, display_name: n || '', occupation: o || '', birth_date: b, birth_precision: 'day' }), sex: g === 'f' || g === 'm' ? g : '', nat: countryLabel(c) })).filter((r) => r.ok);
}

/** Her rows plus the library people she does not already have (matched by Wikidata id). */
export function withStudy(ownRows, ownWikidataIds, studyRows) {
  const have = ownWikidataIds instanceof Set ? ownWikidataIds : new Set(ownWikidataIds);
  const extra = studyRows.filter((r) => !have.has(r.id));
  return { rows: [...ownRows, ...extra], added: extra.length };
}

// Extra study sets (her pick 2027-01-02: "Separate Australia set"). A big set stays on this computer, in her
// data folder under study-sets/, never in the app's own packs or in git. index.json lists them:
// [{ key: "Australia", file: "australia.json", name, people, retrieved }]; a set file has the library's shape.
// A set joins Patterns only while its country or its continent is ticked, so the app opens as fast as before.
let setIndex = null;
const setRows = new Map();
async function readSetText(file) {
  const text = await db.readDataText('study-sets', file);
  if (text != null) return text;
  try { const res = await fetch(`data/study-sets/${file}`); return res.ok ? await res.text() : null; } catch (_) { return null; }
}
/** The sets found on this computer; none on a phone or wherever the folder is not there. Asked once per visit. */
export async function extraSets() {
  if (setIndex) return setIndex;
  let list = [];
  try { const text = await readSetText('index.json'); list = text ? JSON.parse(text) : []; } catch (_) { list = []; }
  setIndex = (Array.isArray(list) ? list : []).filter((s) => s && typeof s.key === 'string' && s.key && /^[\w-]+\.json$/.test(s.file || '') && s.file !== 'index.json');
  return setIndex;
}
/** One set's people as Sheet rows: only those whose recorded country is the set's own, never a guess. */
export async function loadSetRows(set) {
  if (setRows.has(set.key)) return setRows.get(set.key);
  let pack = [];
  try { const text = await readSetText(set.file); pack = text ? JSON.parse(text) : []; } catch (_) { pack = []; }
  const rows = toStudyRows((Array.isArray(pack) ? pack : []).filter((p) => Array.isArray(p) && p[5] === set.key));
  setRows.set(set.key, rows);
  return rows;
}

// Women and men (her ask, 2026-12-31: "give breakdown between men and women"). Library rows carry
// it as a fourth field. For the people of the other Wikipedia packs it is packs/wiki-gender.json:
// { f: "Q1 Q2 ...", m: "Q3 ..." }, from Wikidata's "sex or gender". Read only.
let sexCache = null;
let sexWait = null;   // the one wait every page shares while the pack is on its way
let sexGaveUp = 0;    // when a hung download was last given up on
export function loadSexMap() {
  if (sexCache) return Promise.resolve(sexCache);
  // a download that hangs must not leave a page blank, and must not be waited for page after page: one shared
  // wait of 4 s, then every page draws without the shares for a minute; the download itself may still finish
  if (Date.now() - sexGaveUp < 60000) return Promise.resolve(new Map());
  if (!sexWait) {
    const fill = (j) => { const map = new Map(); for (const k of ['f', 'm']) for (const q of String((j && j[k]) || '').split(' ')) if (q) map.set(q, k); sexCache = map; return map; };
    const got = fetch('packs/wiki-gender.json').then((res) => (res.ok ? res.json() : {})).then(fill, () => fill({})); // offline before the pack was cached: no split, the charts still draw
    sexWait = Promise.race([got, new Promise((res) => setTimeout(() => res(null), 4000))]).then((map) => {
      sexWait = null;
      if (map) return map;
      sexGaveUp = Date.now();
      return new Map();
    });
  }
  return sexWait;
}
/** 'f', 'm' or '': what she typed on the person wins, then the pack by Wikidata id. Never guessed from a name. */
export function sexOf(gender, wikidataId, map) {
  const g = String(gender || '').trim().toLowerCase();
  if (/^(f|female|woman|girl)$/.test(g)) return 'f';
  if (/^(m|male|man|boy)$/.test(g)) return 'm';
  return (wikidataId && map && map.get(wikidataId)) || '';
}

// Nationality (her words 2026-12-31: "include nationality too"): Wikidata's country of citizenship,
// the first one listed when there are several. Library rows carry it; packs/wiki-nat.json has it
// for the people of the other Wikipedia packs: { "Country": "Q1 Q2 ..." }. What she typed on a person wins.
let natCache = null;
export async function loadNatMap() {
  if (natCache) return natCache;
  const map = new Map();
  try {
    const res = await fetch('packs/wiki-nat.json'); const j = res.ok ? await res.json() : {};
    for (const [c, ids] of Object.entries(j)) for (const q of String(ids).split(' ')) if (q) map.set(q, c);
  } catch (_) { /* no pack yet: no nationality line, the list still opens */ }
  natCache = map;
  return map;
}

// The small women and men form used on every statistic (her words 2027-01-02: "show male - female
// ration for all statistics regardless of astrology"). People with no sex recorded are never guessed:
// they are left out of the two shares and counted on their own.
/** For one bar: [the men overlay for the bar, the "♀ x% ♂ y%" text]. s = { f, m }. */
export function sexBits(s) {
  const t = s ? s.f + s.m : 0;
  if (!t) return ['', '<span class="or-sex"></span>'];
  const f = Math.round((100 * s.f) / t);
  return [`<s style="width:${100 - f}%"></s>`, `<span class="or-sex" title="${s.f} women, ${s.m} men">♀ ${f}% ♂ ${100 - f}%</span>`];
}
/** Women and men per value: Map(value -> { f, m }). */
export function sexBy(items, valueOf) {
  const by = new Map();
  for (const it of items) { const v = valueOf(it); if (v == null || v === '' || !it.sex) continue; const c = by.get(v) || { f: 0, m: 0 }; c[it.sex] += 1; by.set(v, c); }
  return by;
}
/** One line for a whole group: "1,982 people ♀ 12% ♂ 88%, 14 with no sex recorded". */
export function sexLine(items, withCount = true) {
  const f = items.filter((r) => r.sex === 'f').length; const m = items.filter((r) => r.sex === 'm').length;
  const none = items.length - f - m;
  const share = f + m ? `♀ ${Math.round((100 * f) / (f + m))}% ♂ ${100 - Math.round((100 * f) / (f + m))}%` : '';
  const left = 'People with no sex recorded are left out of these two shares';
  return [withCount ? `<b>${items.length}</b> ${items.length === 1 ? 'person' : 'people'}` : '', share ? `<span title="${f} women, ${m} men. ${left}">${share}</span>` : '', none ? `<span title="${left}">${none} with no sex recorded${share ? ', left out of the shares' : ''}</span>` : ''].filter(Boolean).join(' ');
}
/** A short "♀ x% ♂ y%" for a count inside a menu or a line; nothing when no sex is recorded. s = { f, m }. */
export function sexShare(s) {
  const t = s ? s.f + s.m : 0;
  if (!t) return '';
  const f = Math.round((100 * s.f) / t);
  return `<i class="sx-in" title="${s.f} women, ${s.m} men. People with no sex recorded are left out">♀ ${f}% ♂ ${100 - f}%</i>`;
}
/** The same for a list of people ({ sex }). */
export function sexText(items) { return sexShare({ f: items.filter((r) => r.sex === 'f').length, m: items.filter((r) => r.sex === 'm').length }); }
/** The split for a list of person rows from her data (gender typed by her, else Wikidata's). Uses the sex pack once it is loaded (main.js loads it at start). */
export function peopleSex(people) { const map = sexCache || new Map(); return sexText(people.map((p) => ({ sex: sexOf(p.gender, p.wikidata_id, map) }))); }
