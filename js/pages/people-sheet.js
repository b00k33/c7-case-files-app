// People › Sheet (her ask, 2026-12-30: "i wish this was more like my excel
// database sheet so i can see many people all at once"). One row per person on
// the open shelf, her Excel's columns and colours, rows as tight as her Excel
// (about 48 on a screen). Read only: a row opens the person, nothing is edited
// here. Her picks (via 33, 30 Dec): her Excel colours, tight rows, the date as
// separate digit columns, the Rabbit printed Cat. The numbers come from
// js/sheet-rows.js (full birth dates only, never a guess).
import { sheetRow, sortSheet, filterSheet } from '../sheet-rows.js';
import { zodiacGroup } from '../indicators.js';

// Chinese column fill: 'excel' = her Excel's four pale trine fills (her 30 Dec pick,
// "My Excel colours"); 'app' = the app's own animal colours, as on the Faces cards.
// One word to switch back and forth.
const CHINESE_FILL = 'excel';

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

const SORT_KEY = 'c7-sheet-sort';
const LP_CHIPS = [1, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33]; // no 2: her word, a life path 2 is the master 11
// header cells: label, sort key, column class. The four digit groups sort by day / month / year.
const COLS = [
  ['Name', 'name', 'sh-name'], ['Occupation', 'occupation', 'sh-occ'],
  ['D', 'day', 'sh-d'], ['D', 'day', 'sh-d'], ['M', 'month', 'sh-m'], ['M', 'month', 'sh-m'],
  ['Y', 'year', 'sh-y'], ['Y', 'year', 'sh-y'], ['Y', 'year', 'sh-y'], ['Y', 'year', 'sh-y'],
  ['Total', 'total', 'sh-t'], ['Life path', 'lp', 'sh-lp'], ['Energy', 'energy', 'sh-e'],
  ['Chinese', 'animal', 'sh-c'], ['Horoscope', 'signNo', 'sh-h'],
];

function readSort() {
  try {
    const s = JSON.parse(localStorage.getItem(SORT_KEY) || 'null');
    if (s && COLS.some((c) => c[1] === s.key) && (s.dir === 1 || s.dir === -1)) return s;
  } catch { /* private window */ }
  return { key: 'name', dir: 1 };
}

function rowHtml(r) {
  if (!r.ok) {
    return `<tr data-id="${esc(r.id)}"><td class="sh-name">${esc(r.name)}</td><td class="sh-occ">${esc(r.occupation)}</td><td class="sh-none" colspan="${COLS.length - 2}">needs a full birth date</td></tr>`;
  }
  const dg = r.digits.map((d, i) => `<td class="${COLS[i + 2][2]}">${d}</td>`).join('');
  const lpTxt = `${r.lp}${r.lpMaster ? '★' : ''}`;
  const an = r.animal ? esc(r.animal) : (r.animalNear ? '<span class="sh-dim" title="Born near the lunar new year">?</span>' : '');
  const grp = r.animal ? zodiacGroup(r.animal) : null; // her trine colour: yellow, blue, green or pink
  const sg = r.sign ? `<span class="sh-sign sh-s-${r.sign.toLowerCase()}">${r.signNo} ${esc(r.sign)}</span>` : '';
  return `<tr data-id="${esc(r.id)}"><td class="sh-name">${esc(r.name)}</td><td class="sh-occ">${esc(r.occupation)}</td>${dg}`
    + `<td class="sh-t">${r.total}</td><td class="sh-lp">${lpTxt}</td><td class="sh-e">${r.energy}</td><td class="sh-c${grp ? ` sh-c-${grp}` : ''}">${an}</td><td class="sh-h">${sg}</td></tr>`;
}

/**
 * Paint the Sheet into `body`. people: the open shelf's people (already filtered).
 * onOpen(person): where a tap on a row goes.
 */
export function renderSheet(body, people, { onOpen }) {
  const byId = new Map(people.map((p) => [String(p.id), p]));
  const all = people.map(sheetRow);
  let sort = readSort();
  let q = '';
  let lp = null;

  body.innerHTML = `
    <div class="sh-wrap">
      <div class="sh-bar">
        <input class="sh-find" type="search" placeholder="Find in this list" aria-label="Find in this list">
        <span class="sh-count mono"></span>
        <span class="sh-lpchips" role="group" aria-label="Life path"><span class="sh-lplabel">Life path</span>${LP_CHIPS.map((n) => `<button type="button" class="sh-chip" data-lp="${n}" aria-pressed="false">${n}</button>`).join('')}</span>
      </div>
      <div class="sh-scroll"><table class="sh-table sh-cn-${CHINESE_FILL}"><colgroup>${COLS.map(([, , c]) => `<col class="${c}">`).join('')}</colgroup><thead><tr>${COLS.map(([l, k, c]) => `<th class="${c}" data-sort="${k}" tabindex="0" role="button" aria-sort="none"><span>${l}</span><i></i></th>`).join('')}</tr></thead><tbody></tbody></table></div>
    </div>`;
  const tbody = body.querySelector('tbody');
  const count = body.querySelector('.sh-count');

  const paint = () => {
    const rows = sortSheet(filterSheet(all, { q, lp }), sort.key, sort.dir);
    tbody.innerHTML = rows.map(rowHtml).join('');
    count.textContent = `${rows.length} of ${all.length}`;
    body.querySelectorAll('th[data-sort]').forEach((th) => {
      const on = th.dataset.sort === sort.key;
      th.classList.toggle('on', on);
      th.setAttribute('aria-sort', on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none');
      th.querySelector('i').textContent = on ? (sort.dir === 1 ? '↑' : '↓') : '';
    });
    body.querySelectorAll('.sh-chip').forEach((c) => {
      const on = Number(c.dataset.lp) === lp;
      c.classList.toggle('on', on);
      c.setAttribute('aria-pressed', String(on));
    });
  };

  const sortBy = (key) => {
    sort = sort.key === key ? { key, dir: -sort.dir } : { key, dir: 1 };
    try { localStorage.setItem(SORT_KEY, JSON.stringify(sort)); } catch { /* private window */ }
    paint();
  };
  const thead = body.querySelector('thead');
  thead.addEventListener('click', (e) => { const th = e.target.closest('th[data-sort]'); if (th) sortBy(th.dataset.sort); });
  thead.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const th = e.target.closest('th[data-sort]');
    if (th) { e.preventDefault(); sortBy(th.dataset.sort); }
  });
  body.querySelector('.sh-find').addEventListener('input', (e) => { q = e.target.value; paint(); });
  body.querySelector('.sh-lpchips').addEventListener('click', (e) => {
    const c = e.target.closest('.sh-chip');
    if (!c) return;
    const n = Number(c.dataset.lp);
    lp = lp === n ? null : n;
    paint();
  });
  tbody.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    const p = tr && byId.get(tr.dataset.id);
    if (p) onOpen(p);
  });
  paint();
}
