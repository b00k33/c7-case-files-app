// People › Animals, the pure part: who belongs to which Chinese zodiac
// animal, and in which row (men / women / another recorded sex / not set).
// No DOM, no database — tests/browser-tests.html checks it.
//
// Placing follows the app's own honesty rule for signs: a person goes under
// an animal only when the date settles it. A full date goes through signFor()
// (exact at the lunar new year). A month-only date settles it from March on,
// because the lunar new year never falls later than 20 February. A year alone,
// a range of years, or a January/February month can't settle it, and nor can
// a full date by the new year in a year the CNY table doesn't cover: those
// people wait in "Can't place".
import { ANIMALS, ELEMENTS, signFor, animalIndex, elementIndex } from './chinese.js';

/** { animal, element } when the birth date settles it, else { cant: 'no date' | 'year only' | 'month only' | 'near new year' }. */
export function animalOf(p) {
  const prec = p.birth_precision;
  const d = p.birth_date ? String(p.birth_date).slice(0, 10) : '';
  if (prec === 'day' && d) {
    const s = signFor(d);
    if (s.ok && s.animal) return { animal: s.animal, element: s.element };
    return { cant: s.ok ? 'near new year' : 'no date' };
  }
  if (prec === 'month' && d) {
    const y = parseInt(d.slice(0, 4), 10), m = parseInt(d.slice(5, 7), 10);
    if (m >= 3) return { animal: ANIMALS[animalIndex(y)], element: ELEMENTS[elementIndex(y)] };
    return { cant: 'month only' };
  }
  if (prec === 'year' || prec === 'range' || p.birth_year_min) return { cant: 'year only' };
  return { cant: 'no date' };
}

/** The row a recorded sex belongs in: 'men', 'women', 'unset', or the word itself for anything else. */
export function sexRow(gender) {
  const g = String(gender || '').trim().toLowerCase();
  if (!g) return 'unset';
  if (g === 'male' || g === 'man' || g === 'trans man') return 'men';
  if (g === 'female' || g === 'woman' || g === 'trans woman') return 'women';
  return g.charAt(0).toUpperCase() + g.slice(1);
}

// one record wins when the same person is on file twice (the same Wikidata
// item in two cases): the one with the full birth date, then a face, a
// recorded sex, a body picture; the others lend what it lacks
function score(p) {
  return (p.birth_precision === 'day' ? 8 : 0) + (p.photo_path || p.photo_url ? 4 : 0) + (p.gender ? 2 : 0) + (p.body_photo_path ? 1 : 0);
}

/**
 * Everyone, once each, by animal:
 * { bands: [{ animal, rows: [{ key, people }] }] in zodiac order (Rat → Pig),
 *   cant: [person…] A–Z, placed: count }.
 * Rows: men, women, then any other recorded sex (its own word), then 'unset'.
 * Each row oldest first. A person carries `_animal`, `_element`, `_cant`, and
 * `_ids` (every record that is this person, so a write can reach the right one).
 */
export function animalGroups(people) {
  const groups = new Map();
  for (const p of people) {
    const k = p.wikidata_id ? `q:${p.wikidata_id}` : `id:${p.id}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const merged = [];
  for (const list of groups.values()) {
    const sorted = list.slice().sort((a, b) => score(b) - score(a));
    const top = { ...sorted[0], _ids: list.map((x) => x.id) };
    for (const other of sorted.slice(1)) {
      if (!top.photo_path && !top.photo_url && (other.photo_path || other.photo_url)) { top.photo_path = other.photo_path; top.photo_url = other.photo_url; }
      if (!top.body_photo_path && other.body_photo_path) { top.body_photo_path = other.body_photo_path; top.body_photo_url = other.body_photo_url; }
      if (!top.gender && other.gender) top.gender = other.gender;
    }
    merged.push(top);
  }

  const bands = ANIMALS.map((animal) => ({ animal, byRow: new Map() }));
  const cant = [];
  let placed = 0;
  for (const p of merged) {
    const a = animalOf(p);
    if (a.cant) { cant.push({ ...p, _cant: a.cant }); continue; }
    placed++;
    const band = bands[ANIMALS.indexOf(a.animal)];
    const row = sexRow(p.gender);
    if (!band.byRow.has(row)) band.byRow.set(row, []);
    band.byRow.get(row).push({ ...p, _animal: a.animal, _element: a.element });
  }
  const born = (p) => String(p.birth_date || '');
  const byAge = (x, y) => born(x).localeCompare(born(y)) || String(x.display_name).localeCompare(String(y.display_name));
  const order = (key) => (key === 'men' ? 0 : key === 'women' ? 1 : key === 'unset' ? 3 : 2);
  return {
    bands: bands.map(({ animal, byRow }) => ({
      animal,
      rows: [...byRow.entries()]
        .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
        .map(([key, list]) => ({ key, people: list.sort(byAge) })),
    })),
    cant: cant.sort((x, y) => String(x.display_name).localeCompare(String(y.display_name), undefined, { sensitivity: 'base' })),
    placed,
  };
}

// Wikidata P21 (sex or gender) values → the words the app already stores
// (fillFromWikidata capitalises Wikidata's own English label)
export const SEX_WORDS = {
  Q6581097: 'Male', Q6581072: 'Female', Q2449503: 'Trans man', Q1052281: 'Trans woman',
  Q48270: 'Non-binary', Q18116794: 'Genderfluid', Q1097630: 'Intersex',
};
