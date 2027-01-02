// Sources (her words 2027-01-02: "add a source page in c7 to list where the data is retried etc and list
// all sources"). One row per source, read from packs/sources.json, plus her own entries counted from her
// data. A new source is one more record in that file: the page fills itself. Counts only, no names.
import { emptyState } from '../indicators.js';
import { extraSets } from '../study.js';

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${m[1]}` : ''; };
const num = (n) => (n == null ? '' : Number(n).toLocaleString('en-AU'));

export async function loadSources() {
  const res = await fetch('./packs/sources.json');
  if (!res.ok) throw new Error('sources');
  const list = await res.json();
  return Array.isArray(list) ? list.filter((s) => s && s.name) : [];
}

/** Her own entries as two source rows: typed by her, and looked up inside C7 (they carry a Wikidata id). */
export function ownSources(people) {
  const wiki = people.filter((p) => p.wikidata_id).length;
  const mine = people.length - wiki;
  return [
    { id: 'me', name: 'Added by me', supplies: 'Everything I typed or imported', used: 'People, Cases, Fun and Zodiac', url: '', licence: 'Mine, kept on my devices', retrieved: '', people: mine },
    { id: 'me-wikidata', name: 'Wikidata: people I added', supplies: 'Names, birth dates, occupations, family, pictures', used: 'People, Cases, Fun and Zodiac', url: 'https://www.wikidata.org/', licence: 'CC0 (public domain)', retrieved: '', people: wiki },
  ];
}

export async function render(root, ctx) {
  let packed = [];
  try { packed = await loadSources(); } catch (_) { packed = []; }
  let people = [];
  try { people = await ctx.store.listPeopleKeys(); } catch (_) { people = []; } // everyone, Fun and Zodiac people too (v269)
  // sets kept on this computer only (v270): listed from their own index, so the count and date are the real ones
  let local = [];
  try { local = (await extraSets()).map((s) => ({ id: `set-${s.key}`, name: s.name || `Wikidata: ${s.key} set`, supplies: 'Names, birth dates, occupations, sex, country', used: `Patterns, only while ${s.key} is ticked. Counted by recorded citizenship of ${s.key}: someone born there with none recorded is not counted. Kept on this computer only`, url: 'https://www.wikidata.org/', licence: 'CC0 (public domain)', retrieved: s.retrieved || '', people: s.people })); } catch (_) { local = []; }
  const rows = [...ownSources(people), ...packed, ...local];
  root.innerHTML = '<div class="stack so-page"></div>';
  const page = root.querySelector('.so-page');
  if (!packed.length) page.appendChild(emptyState({ missing: 'The source list is not here yet.', why: 'It comes with the app. Open C7 once with the internet on.' }));
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.innerHTML = `<div class="panel-title">Where the data comes from · ${rows.length} sources</div>
    <div class="we-scroll"><table class="we-table so-table"><thead><tr><th class="l">Source</th><th class="l">What it gives</th><th class="l">Used for</th><th>People</th><th class="l">Last retrieved</th><th class="l">Licence</th></tr></thead>
    <tbody>${rows.map((s) => `<tr><td class="l"><b>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</b></td><td class="l" data-l="Gives">${esc(s.supplies)}</td><td class="l" data-l="Used for">${esc(s.used)}</td><td data-l="${s.unit ? 'Count' : 'People'}">${num(s.people)}${s.unit ? ` ${esc(s.unit)}` : ''}</td><td class="l" data-l="Last retrieved">${esc(day(s.retrieved))}</td><td class="l" data-l="Licence">${esc(s.licence)}</td></tr>`).join('')}</tbody></table></div>
    <div class="so-note">One person can come from more than one source, so the numbers do not add up to one total.</div>`;
  page.appendChild(panel);
}
