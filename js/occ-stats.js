// Numbers by occupation (her ask, 2026-12-31: "statistical analysis of trends of
// people with numerology and astrology"; her picks: life path, Chinese animal and
// energy, each by occupation). Pure functions over Sheet rows (js/sheet-rows.js):
// only people with a full birth date count, never a guess.
// Counted once per list of rows (one pass), so 20,000 people stay quick.
import { occupationKeys, SIGN_ORDER } from './sheet-rows.js';

export const MEASURES = [
  ['lp', 'Life path', [1, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33]],
  ['animal', 'Chinese animal', ['Rat', 'Ox', 'Tiger', 'Cat', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']],
  ['energy', 'Energy', [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, '20/11', 22]],
];

// Western astrology (her words 2027-01-02: "include western astrology analysis too"). Counted with the
// three above; Patterns shows them only when its switch is on, until she picks the shape.
export const WESTERN = [
  ["sign", "Star sign", SIGN_ORDER],
  ["element", "Element", ["Fire", "Earth", "Air", "Water"]],
  ["modality", "Modality", ["Cardinal", "Fixed", "Mutable"]],
];
const COUNTED = [...MEASURES, ...WESTERN];


// her pick 2027-01-02 ("Own row, named 20/11"): born on the 20th is energy 20/11 in the counts, and row 2 keeps only
// the 2nd. The Sheet and the person page still print the reduced day.
export const valueOf = (r, k) => (k === 'energy' && r.day === 20 ? '20/11' : r[k]);
const has = (r, key) => r.ok && r[key] != null && r[key] !== '';
const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);

// rows array -> { dated: Map(job -> people with a full date), all: {key: {n, by}}, jobs: Map(job -> {key: {n, by}}) }
const indexes = new WeakMap();
function indexOf(rows) {
  let ix = indexes.get(rows);
  if (ix) return ix;
  const blank = () => Object.fromEntries(COUNTED.map(([k]) => [k, { n: 0, by: new Map() }]));
  ix = { dated: new Map(), all: blank(), jobs: new Map() };
  for (const r of rows) {
    if (!r.ok) continue;
    const keys = occupationKeys(r.occupation);
    for (const j of keys) { bump(ix.dated, j); if (!ix.jobs.has(j)) ix.jobs.set(j, blank()); }
    for (const [k] of COUNTED) {
      if (!has(r, k)) continue;
      const v = valueOf(r, k);
      ix.all[k].n += 1; bump(ix.all[k].by, v);
      for (const j of keys) { const c = ix.jobs.get(j)[k]; c.n += 1; bump(c.by, v); }
    }
  }
  indexes.set(rows, ix);
  return ix;
}

/** Jobs with at least `min` people who have a full birth date, most people first. */
export function jobsWithDates(rows, min = 20) {
  return [...indexOf(rows).dated.entries()].filter(([, n]) => n >= min).map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * One job against everyone: for each value of the measure, how many in the job,
 * their share, the share among everyone, how many you would expect, and z (how
 * many standard steps away from expected). `strong` only when the gap is unlikely
 * to be chance (|z| >= 2) and the expected count is at least 5.
 */
export function compareJob(rows, job, key, values) {
  const ix = indexOf(rows);
  const all = ix.all[key];
  // job null = everyone
  const grp = job == null ? all : ((ix.jobs.get(job) || {})[key] || { n: 0, by: new Map() });
  const N = grp.n; const T = all.n;
  return {
    job, n: N, total: T,
    cells: values.map((v) => {
      const n = grp.by.get(v) || 0;
      const p0 = T ? (all.by.get(v) || 0) / T : 0;
      const expected = N * p0;
      const sd = Math.sqrt(N * p0 * (1 - p0));
      const z = sd ? (n - expected) / sd : 0;
      return { value: v, n, share: N ? n / N : 0, baseShare: p0, expected, z, strong: Math.abs(z) >= 2 && expected >= 5 };
    }),
  };
}

/** The biggest gaps across every job and measure: strong cells only, furthest from expected first. */
export function topTrends(rows, { min = 30, limit = 12 } = {}) {
  const out = [];
  for (const j of jobsWithDates(rows, min)) {
    for (const [key, label, values] of MEASURES) {
      for (const c of compareJob(rows, j.name, key, values).cells) if (c.strong) out.push({ job: j.name, jobN: j.count, key, label, ...c });
    }
  }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, limit);
}
