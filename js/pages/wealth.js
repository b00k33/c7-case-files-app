// Wealth: the richest people on Wikidata, what they have in common, and when they founded
// their companies (her ask and picks, 2026-12-31; data and rules in js/wealth.js, SPEC §124).
// Mostly pictures: ranked rows, most common first, MOST on top and LEAST at the bottom, the
// same charts as Patterns. Read only: nobody here is added to her data.
import { MEASURES, valueOf } from '../occ-stats.js';
import { zodiacGroup, emptyState } from '../indicators.js';
import { zdIcon } from '../ui.js';
import { loadWealth, wealthRows, rankCells, foundings, money, SIGNS, AGE_BANDS, ageBand } from '../wealth.js';
import { loadSexMap, sexOf, sexBits, sexBy, sexLine } from '../study.js';

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const pct = (x) => `${(x * 100).toFixed(1)}%`;

/** One ranked chart. cls picks the bar colour (oc-lp gold, oc-energy mint, oc-animal by group, oc-plain violet). */
export function rankChartHtml(cls, label, { cells, total }, { tags = true, animal = false, said = null, sex = null } = {}) {
  const max = Math.max(...cells.map((c) => c.share), 0.01);
  const w = (x) => Math.max(x > 0 ? 1 : 0, Math.round((x / max) * 100));
  return `<div class="oc-chart ${cls}"><div class="oc-title">${esc(label)}${total === said ? '' : ` <span class="we-of">${total}</span>`}</div><div class="or-rows">${cells.map((c, i) => {
    const grp = animal ? ` oc-cn-${zodiacGroup(c.value)}` : '';
    const tag = !tags ? '' : (i === 0 ? '<span class="or-tag or-lead">Most</span>' : (i === cells.length - 1 ? '<span class="or-tag or-least">Least</span>' : ''));
    return `<div class="or-row${i === 0 ? ' or-first' : ''}${i === cells.length - 1 ? ' or-last' : ''}${grp}" title="${esc(`${c.value}: ${c.n} of ${total}, ${pct(c.share)}`)}">
      <b class="or-val">${esc(c.value)}</b>
      <span class="or-track"><i class="oc-job" style="width:${w(c.share)}%">${sex ? sexBits(sex.get(c.value))[0] : ''}</i></span>
      <span class="or-pct">${pct(c.share)}</span><span class="or-n">${c.n}</span>${sex ? sexBits(sex.get(c.value))[1] : ''}<span class="or-tail">${tag}</span></div>`;
  }).join('')}</div></div>`;
}

const TOP_KEY = 'c7-wealth-top';

export async function render(root, ctx) {
  let pack = [];
  try { pack = await loadWealth(); } catch (_) { pack = []; }
  const sexMap = await loadSexMap();
  if (!pack.length) {
    root.innerHTML = '<div class="stack"></div>';
    root.querySelector('.stack').appendChild(emptyState({ missing: 'The list is not here yet.', why: 'It comes with the app. Open C7 once with the internet on.' }));
    return;
  }
  let top = Number(localStorage.getItem(TOP_KEY)) === 1000 ? 1000 : 100;
  let pickedYear = null;

  const paint = () => {
    const rows = wealthRows(pack, top);
    rows.forEach((r) => { r.sex = sexOf('', r.id, sexMap); }); // from Wikidata, never guessed from a name
    const dated = rows.filter((r) => r.ok);
    const fo = foundings(rows);
    const byKey = (key) => rankCells(dated, (r) => valueOf(r, key), MEASURES.find((m) => m[0] === key)[2]);
    const sx = (items, fn) => sexBy(items, fn);
    const foA = fo.filter((f) => f.age != null);
    const years = new Map();
    for (const f of fo) { if (!years.has(f.year)) years.set(f.year, []); years.get(f.year).push(f); }
    const yMin = fo.length ? Math.max(1850, fo[0].year) : 1900; const yMax = new Date().getFullYear();
    const yTop = Math.max(...[...years.values()].map((a) => a.length), 1);
    if (pickedYear == null || !years.has(pickedYear)) pickedYear = [...years.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0]?.[0] ?? null;
    const cols = [];
    for (let y = yMin; y <= yMax; y += 1) {
      const list = years.get(y) || [];
      const g = list.length ? zodiacGroup(list[0].animal) : '';
      cols.push(`<button type="button" class="we-yr${y === pickedYear ? ' on' : ''}${list.length ? '' : ' none'}" data-y="${y}" title="${y}: ${list.length} founded" ${list.length ? '' : 'tabindex="-1"'}><i class="${g ? `we-cn-${g}` : ''}" style="height:${Math.round((list.length / yTop) * 100)}%"></i>${y % 10 === 0 ? `<span>${y}</span>` : ''}</button>`);
    }
    const sel = years.get(pickedYear) || [];

    root.innerHTML = `<div class="stack we-page">
      <div class="zd-head">
        <div class="zd-top"><span class="zd-since">${zdIcon('user')}<span><b>${rows.length}</b> richest on Wikidata, each figure with its year</span><span class="we-sexline">${sexLine(rows, false)}</span></span></div>
        <div class="zd-who"><div class="zd-id"><div class="zd-name">Wealth</div></div></div>
        <div class="zd-btns"><span class="zd-shelf" role="group" aria-label="How many people">${[100, 1000].map((n) => `<button type="button" data-top="${n}" class="zb${top === n ? ' on' : ''}" aria-pressed="${top === n}">Top ${n}</button>`).join('')}</span></div>
      </div>

      <div class="panel"><div class="panel-title">Most and least · ${dated.length} of ${rows.length} with a full birth date</div>
        <div class="or-grid we-grid4">
          ${rankChartHtml('oc-lp', 'Life path', byKey('lp'), { said: dated.length, sex: sx(dated, (r) => r.lp) })}
          ${rankChartHtml('oc-animal', 'Chinese animal', byKey('animal'), { animal: true, said: dated.length, sex: sx(dated, (r) => r.animal) })}
          ${rankChartHtml('oc-energy', 'Energy', byKey('energy'), { said: dated.length, sex: sx(dated, (r) => valueOf(r, 'energy')) })}
          ${rankChartHtml('oc-plain', 'Star sign', rankCells(dated, (r) => r.sign, SIGNS), { said: dated.length, sex: sx(dated, (r) => r.sign) })}
        </div>
      </div>

      <div class="panel"><div class="panel-title">When they founded · ${fo.length} companies with a founding year <span class="we-of">${new Set(fo.map((f) => f.rank)).size} founders ${sexLine([...new Map(fo.map((f) => [f.rank, f])).values()], false)}</span></div>
        <div class="or-grid we-grid4">
          ${rankChartHtml('oc-plain we-wide', 'Age at founding', rankCells(foA, (f) => ageBand(f.age), AGE_BANDS), { sex: sx(foA, (f) => ageBand(f.age)) })}
          ${rankChartHtml('oc-lp', 'Founder’s personal year', rankCells(fo, (f) => f.personalYear, [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22]), { sex: sx(fo, (f) => f.personalYear) })}
          ${rankChartHtml('oc-animal', 'Animal of the founding year', rankCells(fo, (f) => f.animal, MEASURES[1][2]), { animal: true, sex: sx(fo, (f) => f.animal) })}
          ${rankChartHtml('oc-lp', 'Company life path', rankCells(fo, (f) => f.coLp, MEASURES[0][2]), { sex: sx(fo, (f) => f.coLp) })}
          ${rankChartHtml('oc-energy', 'Company energy', rankCells(fo, (f) => f.coEnergy, MEASURES[2][2]), { sex: sx(fo, (f) => f.coEnergy) })}
        </div>
      </div>

      <div class="panel"><div class="panel-title">Timeline · every founding, by year</div>
        <div class="we-line" role="group" aria-label="Foundings by year">${cols.join('')}</div>
        <div class="we-year"><div class="oc-title">${pickedYear ?? ''} ${sel.length ? `· year of the ${esc(sel[0].animal)} · ${sel.length} founded` : ''}</div>
          ${sel.map((f) => `<div class="we-f"><b>${esc(f.company)}</b><span>${esc(f.founder)}</span><span class="we-dim">${f.age != null ? `age ${f.age}` : ''}</span><span class="we-dim">${esc(f.full ? f.date : '')}</span><span class="we-dim">${esc(f.industry)}</span></div>`).join('')}
        </div>
      </div>

      <div class="panel"><div class="panel-title">Where and what</div>
        <div class="or-grid we-grid2">
          ${rankChartHtml('oc-plain we-wide', 'Country', (() => { const r = rankCells(rows, (x) => x.country); return { cells: r.cells.slice(0, 12), total: r.total }; })(), { tags: false, sex: sx(rows, (x) => x.country) })}
          ${rankChartHtml('oc-plain we-wide', 'Industry of the company', (() => { const r = rankCells(fo, (f) => f.industry); return { cells: r.cells.slice(0, 12), total: r.total }; })(), { tags: false, sex: sx(fo, (f) => f.industry) })}
        </div>
      </div>

      <div class="panel"><div class="panel-title">The list</div>
        <div class="we-scroll"><table class="we-table"><thead><tr><th>#</th><th class="l">Name</th><th>Net worth</th><th>Figure from</th><th>Born</th><th>Life path</th><th>Energy</th><th>Chinese</th><th>Sign</th><th class="l">Country</th><th class="l">Founded</th></tr></thead>
        <tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td class="l"><b>${esc(r.name)}</b></td><td>${money(r.worth)}</td><td>${r.worthYear || 'no year'}</td><td>${r.ok ? r.year : ''}</td><td class="we-lp">${r.ok ? r.lp : ''}</td><td class="we-e">${r.ok ? r.energy : ''}</td><td>${esc(r.animal || '')}</td><td>${esc(r.sign || '')}</td><td class="l">${esc(r.country)}</td><td class="l">${esc(r.companies.map((c) => `${c.n}${c.d ? ` ${String(c.d).slice(0, 4)}` : ''}`).slice(0, 3).join(', '))}</td></tr>`).join('')}</tbody></table></div>
      </div>
    </div>`;

    root.querySelectorAll('[data-top]').forEach((b) => b.addEventListener('click', () => { top = Number(b.dataset.top); localStorage.setItem(TOP_KEY, String(top)); pickedYear = null; paint(); }));
    root.querySelector('.we-line').addEventListener('click', (e) => {
      const b = e.target.closest('.we-yr:not(.none)'); if (!b) return;
      pickedYear = Number(b.dataset.y);
      const y = root.querySelector('.we-line').scrollLeft; const sy = window.scrollY;
      paint();
      root.querySelector('.we-line').scrollLeft = y; window.scrollTo(0, sy);
    });
  };
  paint();
}
