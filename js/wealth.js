// The richest people study (her ask, 2026-12-31: "analyse the top 100 people net worth ...
// what they have in common, as well as top 1000 ... a full timeline of when they founded the
// company"). packs/wiki-wealth.json: people ranked by their latest net worth on Wikidata, in
// US dollars, each figure with the year it is from (her pick: never passed off as today's).
// [{ r, q, n, b, w, y, c, o, co: [{ n, d, t }] }]  b = birth date or "", y = year of the figure
// or 0, c = country, o = occupations, co = companies founded (d = "YYYY-MM-DD" or "YYYY").
// Read only: nobody is added to her data. Pure functions here; the page is js/pages/wealth.js.
import { sheetRow, SIGN_ORDER } from './sheet-rows.js';
import { personalYear } from './numerology.js';
import { ANIMALS, animalIndex } from './chinese.js';

let cache = null;
export async function loadWealth() {
  if (!cache) {
    const res = await fetch('packs/wiki-wealth.json');
    cache = res.ok ? await res.json() : [];
  }
  return cache;
}

const cat = (a) => (a === 'Rabbit' ? 'Cat' : a);
export const yearAnimal = (year) => cat(ANIMALS[animalIndex(year)]);

/** The first `limit` people as Sheet rows (numbers only from a full birth date), each with its pack entry. */
export function wealthRows(pack, limit) {
  return pack.slice(0, limit).map((p) => ({
    ...sheetRow({ id: p.q, display_name: p.n, occupation: p.o || '', birth_date: p.b || null, birth_precision: p.b ? 'day' : 'unknown' }),
    rank: p.r, worth: p.w, worthYear: p.y, country: p.c || '', companies: p.co || [],
  }));
}

/** How often each value shows up: cells most common first, plus how many people had a value at all. */
export function rankCells(items, valueOf, values = null) {
  const by = new Map(); let total = 0;
  for (const it of items) { const v = valueOf(it); if (v == null || v === '') continue; total += 1; by.set(v, (by.get(v) || 0) + 1); }
  const keys = values || [...by.keys()];
  const cells = keys.map((v) => ({ value: v, n: by.get(v) || 0, share: total ? (by.get(v) || 0) / total : 0 }))
    .sort((a, b) => b.n - a.n || String(a.value).localeCompare(String(b.value), 'en', { numeric: true }));
  return { cells, total };
}

export const SIGNS = SIGN_ORDER;
export const AGE_BANDS = ['under 20', '20 to 24', '25 to 29', '30 to 34', '35 to 39', '40 to 49', '50 and over'];
export function ageBand(age) {
  if (age < 20) return AGE_BANDS[0];
  if (age < 25) return AGE_BANDS[1];
  if (age < 30) return AGE_BANDS[2];
  if (age < 35) return AGE_BANDS[3];
  if (age < 40) return AGE_BANDS[4];
  if (age < 50) return AGE_BANDS[5];
  return AGE_BANDS[6];
}

/**
 * Every company founding with a year, oldest first. age and personal year only when the
 * founder has a full birth date; the company's own numbers only when its date is a full date.
 */
export function foundings(rows) {
  const out = [];
  for (const r of rows) {
    for (const c of r.companies) {
      const year = Number(String(c.d || '').slice(0, 4));
      if (!year) continue;
      const full = /^\d{4}-\d{2}-\d{2}$/.test(c.d);
      const co = full ? sheetRow({ id: c.n, display_name: c.n, birth_date: c.d, birth_precision: 'day' }) : { ok: false };
      // a birthday not yet reached in the founding year is not known from a bare year: the age is the year gap
      const age = r.ok ? year - r.year : null;
      const py = r.ok ? personalYear(`${String(r.year).padStart(4, '0')}-${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`, year) : null;
      out.push({
        year, date: c.d, full, company: c.n, industry: c.t || '', founder: r.name, rank: r.rank, sex: r.sex || '',
        age: age != null && age >= 10 && age <= 95 ? age : null,
        personalYear: py && py.ok ? py.value : null,
        animal: yearAnimal(year),
        coLp: co.ok ? co.lp : null, coEnergy: co.ok ? (co.day === 20 ? '20/11' : co.energy) : null,
      });
    }
  }
  return out.sort((a, b) => a.year - b.year || a.rank - b.rank);
}

/** 790000000000 -> "$790 B"; under a billion in millions. */
export function money(w) {
  if (!w) return '';
  return w >= 1e9 ? `$${(w / 1e9).toFixed(w >= 1e11 ? 0 : 1)} B` : `$${Math.round(w / 1e6)} M`;
}
