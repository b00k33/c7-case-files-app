// The People Sheet's numbers, one row per person, like her Excel (her ask,
// 2026-12-30). Pure functions: no DOM, no database. A row reads only the full
// birth date (exactBirth); a person without one gets a row with no numbers,
// never a guess. Her Excel's columns: name, occupation, the date as digits
// (D D M M Y Y Y Y), Total (sum of those digits), Life path, Energy (the
// day, reduced), Chinese animal, horoscope (sign number + name).
import { exactBirth } from './person-dates.js';
import { lifePath, reduce } from './numerology.js';
import { signFor } from './chinese.js';
import { sunSign } from './western.js';

export const SIGN_ORDER = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
// Element and modality follow from the sign alone (the classic table), so they need no more than the sun sign does.
const SIGN_ELEMENT = ["Fire", "Earth", "Air", "Water"];
const SIGN_MODALITY = ["Cardinal", "Fixed", "Mutable"];

// her call, 2026-12-30 ("Cat"): the Rabbit is printed Cat on the Sheet, as in her Excel
const catName = (animal) => (animal === 'Rabbit' ? 'Cat' : animal);

/** Two digit cells for a day or month: a one-digit number leaves the first cell empty. */
function twoDigits(n) { return n < 10 ? ['', String(n)] : [String(Math.floor(n / 10)), String(n % 10)]; }

/** One Sheet row for a person (a person row from listAllPeople). */
export function sheetRow(p) {
  const base = { id: p.id, name: p.display_name || '', occupation: p.occupation || '', ok: false, digits: null };
  const b = exactBirth(p);
  const lp = b ? lifePath(b) : null;
  if (!b || !lp || !lp.ok) return base;
  const { day, month, year } = lp.parts;
  const digits = [...twoDigits(day), ...twoDigits(month), ...String(year).padStart(4, '0').split('')];
  const total = digits.reduce((s, d) => s + (d === '' ? 0 : Number(d)), 0);
  const ch = signFor(b);
  const su = sunSign(b);
  return {
    ...base,
    ok: true,
    digits,
    day, month, year,
    total,
    lp: lp.value,
    lpMaster: lp.master,
    // her pick 2027-01-02 ("Show 20/11 everywhere"): born on the 20th is energy 20/11 in every view; 11 stays 11
    energy: day === 20 ? '20/11' : reduce(day, true).value,
    animal: ch.ok && !ch.boundary ? catName(ch.animal) : null,
    animalNear: !!(ch.ok && ch.boundary),
    sign: su.ok ? su.sign : null,
    signNo: su.ok ? SIGN_ORDER.indexOf(su.sign) + 1 : 0,
    element: su.ok ? SIGN_ELEMENT[SIGN_ORDER.indexOf(su.sign) % 4] : null,
    modality: su.ok ? SIGN_MODALITY[SIGN_ORDER.indexOf(su.sign) % 3] : null,
  };
}

const NUM_KEYS = new Set(['day', 'month', 'year', 'total', 'lp', 'energy', 'signNo']);
const TEXT_KEYS = new Set(['name', 'occupation', 'animal']);
const numOf = (v) => (typeof v === 'string' ? parseFloat(v) : v); // "20/11" sorts as 20

/** Sort rows by a column key. Rows with nothing in that column always go last. */
export function sortSheet(rows, key, dir = 1) {
  const val = (r) => (NUM_KEYS.has(key) ? (r.ok ? numOf(r[key]) : null) : (r[key] || null));
  return [...rows].sort((a, b) => {
    const x = val(a); const y = val(b);
    if (x == null && y == null) return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    if (x == null) return 1;
    if (y == null) return -1;
    const c = TEXT_KEYS.has(key) ? String(x).localeCompare(String(y), undefined, { sensitivity: 'base' }) : x - y;
    return c ? c * dir : a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

/** The single jobs in an occupation cell ("actor, film producer" is two), lower case, no repeats. */
const occMemo = new Map();
export function occupationKeys(text) {
  const t = String(text || '');
  let k = occMemo.get(t);
  if (!k) { k = occupationKeysRaw(t); occMemo.set(t, k); }
  return k;
}
function occupationKeysRaw(text) {
  return [...new Set(String(text || '').split(/[,;\/]/).map((s) => s.trim().toLowerCase()).filter(Boolean))];
}

/** Every single job on the sheet with how many people have it, most people first. */
export function occupationList(rows) {
  const m = new Map();
  rows.forEach((r) => occupationKeys(r.occupation).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
  return [...m.entries()].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Rows matching the find box (name, occupation, animal, sign), the life path chip,
 * and the picked jobs (occs: a person with any one of them stays).
 */
export function filterSheet(rows, { q = '', lp = null, occs = null } = {}) {
  const needle = q.trim().toLowerCase();
  const want = occs && occs.length ? new Set(occs.map((o) => String(o).toLowerCase())) : null;
  return rows.filter((r) => {
    if (lp != null && !(r.ok && r.lp === lp)) return false;
    if (want && !occupationKeys(r.occupation).some((k) => want.has(k))) return false;
    if (!needle) return true;
    return [r.name, r.occupation, r.animal, r.sign].some((s) => s && String(s).toLowerCase().includes(needle));
  });
}
