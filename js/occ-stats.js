// Numbers by occupation (her ask, 2026-12-31: "statistical analysis of trends of
// people with numerology and astrology"; her picks: life path, Chinese animal and
// energy, each by occupation). Pure functions over Sheet rows (js/sheet-rows.js):
// only people with a full birth date count, never a guess.
import { occupationKeys } from './sheet-rows.js';

export const MEASURES = [
  ['lp', 'Life path', [1, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33]],
  ['animal', 'Chinese animal', ['Rat', 'Ox', 'Tiger', 'Cat', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']],
  ['energy', 'Energy', [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22]],
];

const has = (r, key) => r.ok && r[key] != null && r[key] !== '';

/** Jobs with at least `min` people who have a full birth date, most people first. */
export function jobsWithDates(rows, min = 20) {
  const m = new Map();
  rows.filter((r) => r.ok).forEach((r) => occupationKeys(r.occupation).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
  return [...m.entries()].filter(([, n]) => n >= min).map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * One job against everyone: for each value of the measure, how many in the job,
 * their share, the share among everyone, how many you would expect, and z (how
 * many standard steps away from expected). `strong` only when the gap is unlikely
 * to be chance (|z| >= 2) and the expected count is at least 5.
 */
export function compareJob(rows, job, key, values) {
  const all = rows.filter((r) => has(r, key));
  const grp = all.filter((r) => occupationKeys(r.occupation).includes(job));
  const N = grp.length; const T = all.length;
  return {
    job, n: N, total: T,
    cells: values.map((v) => {
      const inAll = all.filter((r) => r[key] === v).length;
      const n = grp.filter((r) => r[key] === v).length;
      const p0 = T ? inAll / T : 0;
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
