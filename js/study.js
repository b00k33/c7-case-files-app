// The study library (her pick, 2026-12-31: "A study library, not in People"). People from
// Wikidata who are counted on Patterns but are not in her People list, so the saved file and
// the app's speed stay as they are. packs/study-people.json: [[Wikidata id, birth date, jobs]].
// Only full birth dates, born 1583 or later, one birth date on Wikidata. Read only.
import { sheetRow } from './sheet-rows.js';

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
  return pack.map(([q, b, o]) => sheetRow({ id: q, display_name: '', occupation: o || '', birth_date: b, birth_precision: 'day' })).filter((r) => r.ok);
}

/** Her rows plus the library people she does not already have (matched by Wikidata id). */
export function withStudy(ownRows, ownWikidataIds, studyRows) {
  const have = ownWikidataIds instanceof Set ? ownWikidataIds : new Set(ownWikidataIds);
  const extra = studyRows.filter((r) => !have.has(r.id));
  return { rows: [...ownRows, ...extra], added: extra.length };
}
