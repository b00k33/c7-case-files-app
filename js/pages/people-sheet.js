// People › Sheet (her ask, 2026-12-30: "i wish this was more like my excel
// database sheet so i can see many people all at once"). One row per person on
// the open shelf, her Excel's columns and colours, rows as tight as her Excel
// (about 48 on a screen). Read only: a row opens the person, nothing is edited
// here. Her picks (via 33, 30 Dec): her Excel colours, tight rows, the date as
// separate digit columns, the Rabbit printed Cat. The numbers come from
// js/sheet-rows.js (full birth dates only, never a guess).
import { sheetRow, sortSheet, filterSheet, occupationList } from '../sheet-rows.js';
import { wireMenu } from '../ui.js';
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
export function renderSheet(body, people, { onOpen, occLabel }) {
  const OCC = occLabel || 'Occupation';
  const byId = new Map(people.map((p) => [String(p.id), p]));
  const all = people.map(sheetRow);
  let sort = readSort();
  let q = '';
  let lp = null;
  // her ask, 2026-12-31 ("i can filter by occupation"): pick one job or several from
  // every job on the sheet; a person with any picked job stays
  const jobs = occupationList(all);
  const occs = new Set();
  let jobQ = '';

  body.innerHTML = `
    <div class="sh-wrap">
      <div class="sh-bar">
        <input class="sh-find" type="search" placeholder="Find in this list" aria-label="Find in this list">
        <span class="sh-occ-wrap"><button type="button" class="sh-occ-btn" aria-haspopup="true" aria-expanded="false">${OCC} ▾</button><div class="sh-occ-menu" hidden><input class="sh-occ-find" type="search" placeholder="Find a job" aria-label="Find a job"><div class="sh-occ-items"></div></div></span>
        <span class="sh-count mono"></span>
        <span class="sh-picked"></span>
        <span class="sh-lpchips" role="group" aria-label="Life path"><span class="sh-lplabel">Life path</span>${LP_CHIPS.map((n) => `<button type="button" class="sh-chip" data-lp="${n}" aria-pressed="false">${n}</button>`).join('')}</span>
      </div>
      <div class="sh-scroll"><table class="sh-table sh-cn-${CHINESE_FILL}"><colgroup>${COLS.map(([, , c]) => `<col class="${c}">`).join('')}</colgroup><thead><tr>${COLS.map(([l, k, c]) => `<th class="${c}" data-sort="${k}" tabindex="0" role="button" aria-sort="none"><span>${k === 'occupation' ? OCC : l}</span><i></i></th>`).join('')}</tr></thead><tbody></tbody></table></div>
    </div>`;
  const tbody = body.querySelector('tbody');
  const count = body.querySelector('.sh-count');

  const occBtn = body.querySelector('.sh-occ-btn');
  const occItems = body.querySelector('.sh-occ-items');
  const picked = body.querySelector('.sh-picked');
  const paintJobs = () => {
    const n = jobQ.trim().toLowerCase();
    const list = jobs.filter((j) => !n || j.name.includes(n));
    occItems.innerHTML = list.length
      ? list.map((j) => `<button type="button" class="sh-occ-item${occs.has(j.name) ? ' on' : ''}" data-job="${esc(j.name)}" aria-pressed="${occs.has(j.name)}"><span>${esc(j.name)}</span><b>${j.count}</b></button>`).join('')
      : '<div class="sh-occ-none">No job by that name.</div>';
    occBtn.classList.toggle('on', occs.size > 0);
    occBtn.textContent = occs.size ? `${OCC} · ${occs.size} ▾` : `${OCC} ▾`;
    picked.innerHTML = [...occs].map((o) => `<button type="button" class="sh-pick" data-job="${esc(o)}" title="Remove this job">${esc(o)} ×</button>`).join('')
      + (occs.size > 1 ? '<button type="button" class="sh-pick sh-pick-clear" data-clear="1">Clear</button>' : '');
  };
  const toggleJob = (j) => { if (occs.has(j)) occs.delete(j); else occs.add(j); paint(); };
  wireMenu(occBtn, body.querySelector('.sh-occ-menu'));
  occBtn.addEventListener('click', () => { const i = body.querySelector('.sh-occ-find'); if (!i.closest('[hidden]')) i.focus(); });
  body.querySelector('.sh-occ-find').addEventListener('input', (e) => { jobQ = e.target.value; paintJobs(); });
  occItems.addEventListener('click', (e) => { const b = e.target.closest('[data-job]'); if (b) toggleJob(b.dataset.job); });
  picked.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.clear) { occs.clear(); paint(); } else toggleJob(b.dataset.job);
  });

  const scroller = body.querySelector('.sh-scroll');
  const CHUNK = 300;
  let shown = []; let drawn = 0;
  const more = () => {
    if (drawn >= shown.length) return;
    tbody.insertAdjacentHTML('beforeend', shown.slice(drawn, drawn + CHUNK).map(rowHtml).join(''));
    drawn += CHUNK;
  };
  scroller.addEventListener('scroll', () => { if (scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 600) more(); });
  const paint = () => {
    const rows = sortSheet(filterSheet(all, { q, lp, occs: [...occs] }), sort.key, sort.dir);
    paintJobs();
    // thousands of people: draw the first screens, add the rest as she scrolls down
    shown = rows; drawn = 0; tbody.innerHTML = ''; scroller.scrollTop = 0; more();
    count.textContent = rows.length === all.length ? '' : `${rows.length} of ${all.length}`;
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
