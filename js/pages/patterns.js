import { lifePath } from '../numerology.js';
import { emptyState, zodiacGroup } from '../indicators.js';
import { exactBirth } from '../person-dates.js';
import { searchPeople, fillFromWikidata } from '../lookup.js';
import { renderWikiFeed, countUp, zdIcon, wireMenu } from '../ui.js';
import { sheetRow } from '../sheet-rows.js';
import { MEASURES, jobsWithDates, compareJob, topTrends } from '../occ-stats.js';
import { shelfOf, getShelfView } from '../privacy.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

const TRAIT_PICK_KEY = 'c7-trait-gallery-pick';

/**
 * "+ Tag people" (her ask, 2026-09-24, right after v141 shipped — she
 * pasted three lists, ~28 named celebrities, and asked for a fast way to
 * mark them all with "dimples"): paste a name per line, one trait, go.
 * Someone already anywhere in the file (by name, any case) just gets
 * tagged; anyone new is looked up on Wikidata — the same record-fill
 * "+ Person" already has (v138) — and gets their own person-kind case, same
 * as every other add-path in the app (her call, 2026-09-26: "every person
 * should get the full treatment from now on" — this used to land them
 * case-less, in "No case yet," which meant a dimple note was the only thing
 * ever on file for them, tree and lifeline included, with no door open to
 * add more later). The gallery needs a real birth date to place anyone by
 * life path or day, so a bare name with nothing else would never be able to
 * show up in it — this is the one add-path here that's allowed to hit the
 * network, for exactly that reason.
 */
function wireBatchTag(btn, slot, ctx) {
  const { store } = ctx;
  btn.addEventListener('click', () => {
    if (slot.children.length) { slot.innerHTML = ''; return; }
    slot.innerHTML = `
      <div class="field"><label>Trait</label><input type="text" id="tp-trait" placeholder="dimples"></div>
      <div class="field"><label>Names — one per line, or comma separated</label><textarea id="tp-names" style="min-height:90px" placeholder="Ariana Grande&#10;Kate Middleton"></textarea></div>
      <div class="row wrap" style="gap:8px" id="tp-actions"><button class="btn btn-primary btn-sm" id="tp-go">Tag them</button><button class="btn btn-ghost btn-sm" id="tp-cancel">Cancel</button></div>
      <div id="tp-progress" style="margin-top:6px"></div>
    `;
    slot.querySelector('#tp-cancel').addEventListener('click', () => { slot.innerHTML = ''; });
    slot.querySelector('#tp-go').addEventListener('click', async () => {
      const trait = slot.querySelector('#tp-trait').value.trim();
      const names = slot.querySelector('#tp-names').value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
      const goBtn = slot.querySelector('#tp-go');
      const prog = slot.querySelector('#tp-progress');
      if (!trait || !names.length) { prog.textContent = 'Type a trait and at least one name first.'; return; }
      goBtn.disabled = true;
      const tagId = await store.ensureTag(trait);
      const existing = await store.listAllPeople(); // checked fresh each run, so a name added earlier in THIS same batch is found too
      let created = 0, matched = 0;
      const failed = [];
      // lively (2026-10-25): a bar that fills and the app's live feed, one ticked line per person
      prog.innerHTML = '<div class="pt-now mono"></div><div class="pt-bar"><i></i></div><div class="pt-feed"></div>';
      const nowEl = prog.querySelector('.pt-now');
      const barEl = prog.querySelector('.pt-bar i');
      const feed = renderWikiFeed(prog.querySelector('.pt-feed'));
      const step = (i) => { barEl.style.width = `${Math.round((i / names.length) * 100)}%`; };
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        nowEl.textContent = `${i + 1} of ${names.length} — ${name}`;
        step(i);
        const already = existing.find((p) => p.display_name.trim().toLowerCase() === name.toLowerCase());
        if (already) {
          await store.tagTarget(tagId, 'person', already.id);
          matched++;
          feed.addLine(`${already.display_name} — tagged`);
          continue;
        }
        try {
          const hits = await searchPeople(name);
          if (!hits.length) { failed.push(name); continue; }
          const m = hits[0]; // the best Wikidata match — reasonable for a named public figure, same trust the rest of this app puts in a Wikidata search
          const kase = await store.createCase({ name: m.label, kind: 'person' });
          const person = await store.createPerson({ case_id: kase.id, display_name: m.label, kind: 'person', wikidata_id: m.id, notes: `Wikidata https://www.wikidata.org/wiki/${m.id}` });
          await fillFromWikidata(store, kase.id, person.id, m.id);
          await store.tagTarget(tagId, 'person', person.id);
          existing.push(person);
          created++;
          feed.addLine(`${m.label} — added from Wikidata and tagged`);
        } catch (e) { failed.push(name); }
      }
      step(names.length);
      nowEl.textContent = '';
      // the gallery below needs a full page re-render to pick up new people
      // and tags — deferred to her own tap on "Done" rather than firing it
      // immediately, so the summary doesn't vanish the instant it appears
      // (same reasoning as the life-events sheet's own "Done" step)
      prog.insertAdjacentHTML('beforeend', `<div class="inline-note pt-done" style="border-left-color:var(--green)">Done — ${created} added, ${matched} already here, all tagged “${esc(trait)}.”${failed.length ? ` Couldn't find: ${failed.map(esc).join(', ')}.` : ''}</div>`);
      slot.querySelector('#tp-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="tp-done">Done</button>';
      slot.querySelector('#tp-done').addEventListener('click', () => ctx.rerender());
    });
  });
}

/**
 * Traits gallery (her ask, 2026-09-24: "a gallery of people who have
 * dimples and show that they are either 9 life path or born on 9 day") —
 * cross-case, unlike everything else on this page, since a physical trait
 * isn't scoped to one case. Traits ride the tag system already built for
 * Fun & Zodiac's "note a trait" box, now also settable from any real
 * person's own Edit sheet. Grouped by reason (her pick over a face-grid
 * and a flat list, from three real mocks): a "Life path 9" panel and a
 * "Born on the 9th" panel, someone satisfying both flagged in each.
 */
async function traitsGalleryPanel(ctx) {
  const { store } = ctx;
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.style.marginBottom = 'var(--sp-4)';
  panel.innerHTML = `
    <div class="row between wrap" style="gap:8px">
      <div class="panel-title">Traits gallery — a trait, crossed with life path 9 or a birthday on the 9th</div>
      <button class="btn btn-ghost btn-sm" id="tag-people-btn">+ Tag people</button>
    </div>
    <div id="tag-people-slot"></div>
  `;
  wireBatchTag(panel.querySelector('#tag-people-btn'), panel.querySelector('#tag-people-slot'), ctx);

  const people = await store.listAllPeople();
  const tagsByPerson = {};
  const allTags = store.listTagsByPerson(); // one query, not one per person (20,000 people)
  for (const p of people) tagsByPerson[p.id] = allTags.get(p.id) || [];

  // every trait actually in use, anywhere — excludes the event-outcome
  // tags ('outcome:worked'/'outcome:failed'), which ride this same tag
  // table for an unrelated reason (2026-09-07) and aren't traits
  const traitCount = new Map();
  for (const p of people) for (const t of tagsByPerson[p.id]) {
    if (t.name.startsWith('outcome:')) continue;
    traitCount.set(t.name, (traitCount.get(t.name) || 0) + 1);
  }
  const traitNames = [...traitCount.keys()].sort((a, b) => a.localeCompare(b));

  if (!traitNames.length) {
    panel.appendChild(emptyState({
      missing: 'No traits noted on anyone yet.',
      why: 'Add one from a person\'s own Edit sheet — "Traits you\'ve noticed" — or the "+ Tag people" button above, which finds or adds a whole pasted list at once.',
    }));
    return panel;
  }

  const remembered = localStorage.getItem(TRAIT_PICK_KEY);
  let current = traitNames.includes(remembered) ? remembered : traitNames[0];

  const chipRow = document.createElement('div');
  chipRow.className = 'row wrap';
  chipRow.style.cssText = 'gap:6px;margin:8px 0';
  const resultsEl = document.createElement('div');
  panel.appendChild(chipRow);
  panel.appendChild(resultsEl);

  // lively (2026-10-25): the chips pop in once when the gallery is drawn; picking one pops it
  // and the results swap (the old ones fade out, the new ones rise in)
  let chipsArrived = false;
  const paintChips = (picked) => {
    chipRow.classList.toggle('pt-chips-in', !chipsArrived);
    chipsArrived = true;
    chipRow.innerHTML = traitNames.map((name, i) => `<button type="button" class="chip pt-chip${name === current ? ' on' : ''}${name === picked ? ' pop' : ''}" data-name="${esc(name)}" style="--i:${Math.min(i, 20)};border:0;cursor:pointer${name === current ? ';background:var(--brass);color:var(--on-brass)' : ''}">${esc(name)} · ${traitCount.get(name)}</button>`).join('');
    chipRow.querySelectorAll('[data-name]').forEach((btn) => btn.addEventListener('click', () => {
      if (btn.dataset.name === current) return;
      current = btn.dataset.name;
      localStorage.setItem(TRAIT_PICK_KEY, current);
      paintChips(current);
      if (calm()) { paintResults(); return; }
      resultsEl.classList.add('pt-out');
      setTimeout(() => { resultsEl.classList.remove('pt-out'); paintResults(); }, 160);
    }));
  };

  const paintResults = () => {
    const holders = people.filter((p) => tagsByPerson[p.id].some((t) => t.name === current));
    const withLP = holders.map((p) => ({ p, lp: lifePath(exactBirth(p)) })).filter((r) => r.lp.ok); // never p.birth_date — see js/person-dates.js
    const life9 = withLP.filter((r) => r.lp.value === 9);
    const day9 = withLP.filter((r) => r.lp.parts.day === 9);
    const bothIds = new Set(life9.filter((r) => day9.some((d) => d.p.id === r.p.id)).map((r) => r.p.id));

    resultsEl.innerHTML = '';
    if (!life9.length && !day9.length) {
      resultsEl.appendChild(emptyState({
        missing: `Nobody tagged “${current}” is life path 9 or born on the 9th.`,
        why: `${holders.length} ${holders.length === 1 ? 'person has' : 'people have'} this trait — ${withLP.length} of them have a full birth date to check against.`,
      }));
      return;
    }
    // each result group rises in with its gold 9 spinning on, its count counting up and its
    // people sliding in one after another; "★ both" shines (painted only on arrival or a new pick)
    let k = 0;
    const group = (title, rows, kind) => {
      const box = document.createElement('div');
      box.className = `pt-group pt-${kind}`;
      box.style.cssText = `--g:${k++};background:var(--ink-2);border-radius:var(--r-lg);padding:var(--sp-3);margin-top:8px`;
      box.innerHTML = `<div class="section-label pt-head" style="margin-bottom:8px"><span class="pt-nine" aria-hidden="true">9</span>${title} · <span data-count="${rows.length}">${rows.length}</span></div>`;
      const list = document.createElement('div');
      list.className = 'stack';
      list.style.gap = '2px';
      for (const [i, r] of rows.entries()) {
        const row = document.createElement('div');
        row.className = 'list-row pt-row';
        row.style.setProperty('--i', Math.min(i, 24));
        row.innerHTML = `<div class="main"><div class="title">${esc(r.p.display_name)}</div></div>${bothIds.has(r.p.id) ? '<span class="chip brass pt-both" style="border:0"><i aria-hidden="true">★</i> both</span>' : ''}`;
        row.addEventListener('click', () => ctx.navigate(`#/subject/${r.p.id}`));
        list.appendChild(row);
      }
      box.appendChild(list);
      return box;
    };
    if (life9.length) resultsEl.appendChild(group('Life path 9', life9, 'life'));
    if (day9.length) resultsEl.appendChild(group('Born on the 9th', day9, 'day'));
    countUp(resultsEl);
  };

  paintChips();
  paintResults();
  return panel;
}

// The pair matrix, case-wide relation counts, children-vs-parents, event-date
// numbers and Findings panels were cut 2026-09-28 (ask28 declutter round) —
// no usage signal since they shipped. The Traits gallery above is unrelated
// (cross-case, her own ask, still in active use) and stays as the whole page.
/**
 * Numbers by occupation (her ask, 2026-12-31): pick a job and a measure (life
 * path, Chinese animal, energy) and see each value's share in that job against
 * everyone on the open shelf, with the gaps that are unlikely to be chance marked.
 * Reads only; js/occ-stats.js does the counting.
 */
async function occupationStatsPanel(ctx) {
  const people = (await ctx.store.listAllPeople()).filter((p) => shelfOf(p) === getShelfView());
  const rows = people.map(sheetRow);
  const jobs = jobsWithDates(rows, 20);
  const panel = document.createElement('div');
  panel.className = 'panel os-panel';
  panel.style.marginBottom = 'var(--sp-4)';
  const dated = rows.filter((r) => r.ok).length;
  if (!jobs.length) {
    panel.innerHTML = '<div class="panel-title">Numbers by occupation</div>';
    panel.appendChild(emptyState({ missing: 'Not enough people yet.', why: 'A job needs 20 people with a full birth date before its numbers mean anything.' }));
    return panel;
  }
  let job = jobs[0].name; // opens on the job with the most people
  const jobsAz = [...jobs].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

  const trends = topTrends(rows, { limit: 400 });
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  // her "improve the graph views" (2026-12-31): all three measures at once as
  // column charts (colour = this job, grey = everyone), the gap in points over each
  // pair, and the biggest gaps as bars left (fewer) and right (more) of a centre line
  const pts = (c) => `${c.share >= c.baseShare ? '+' : '−'}${Math.abs((c.share - c.baseShare) * 100).toFixed(1)}`;
  // her pick A, 2026-12-31 ("its not easy to see who is in the lead and who is the
  // least"): rows sorted from most common to least common in this job, the top one
  // marked LEAD and the bottom one LEAST; the thin grey line is everyone
  const chart = ([key, label, values]) => {
    const cmp = compareJob(rows, job, key, values);
    const cells = [...cmp.cells].sort((a, b) => b.share - a.share || b.n - a.n);
    const max = Math.max(...cells.map((c) => Math.max(c.share, c.baseShare)), 0.01);
    const w = (x) => Math.max(x > 0 ? 1 : 0, Math.round((x / max) * 100));
    return `<div class="oc-chart oc-${key}"><div class="oc-title">${label}</div><div class="or-rows">${cells.map((c, i) => {
      const grp = key === 'animal' ? ` oc-cn-${zodiacGroup(c.value)}` : '';
      const tip = `${c.value}: ${c.n} people, ${pct(c.share)} in this job, ${pct(c.baseShare)} of everyone (${pts(c)} points), ${c.expected.toFixed(1)} expected`;
      const tag = i === 0 ? '<span class="or-tag or-lead">Lead</span>' : (i === cells.length - 1 ? '<span class="or-tag or-least">Least</span>' : '');
      const mark = c.strong ? `<span class="${c.z > 0 ? 'os-up' : 'os-down'}"><b>${c.z > 0 ? '▲' : '▼'}</b></span>` : '';
      return `<div class="or-row${i === 0 ? ' or-first' : ''}${i === cells.length - 1 ? ' or-last' : ''}${grp}" title="${esc(tip)}">
        <b class="or-val">${esc(c.value)}</b>
        <span class="or-track"><i class="oc-job" style="width:${w(c.share)}%"></i><u style="left:${w(c.baseShare)}%"></u></span>
        <span class="or-pct">${pct(c.share)}</span><span class="or-n">${c.n}</span><span class="or-tail">${mark}${tag}</span></div>`;
    }).join('')}</div></div>`;
  };
  const paint = () => {
    const n = jobs.find((j) => j.name === job).count;
    const tMax = Math.max(...trends.map((t) => Math.abs(t.share - t.baseShare)), 0.01);
    panel.innerHTML = `
      <div class="panel-title">Numbers by occupation · ${dated} people with a full birth date</div>
      <div class="row wrap os-bar" style="gap:8px 14px;align-items:center">
        <span class="sh-occ-wrap"><button type="button" class="sh-occ-btn os-job-btn" aria-haspopup="true" aria-expanded="false" title="Occupation">${esc(job)} <b>${n}</b> ▾</button><div class="sh-occ-menu os-job-menu" hidden><input class="sh-occ-find" type="search" placeholder="Find a job" aria-label="Find a job"><div class="sh-occ-items"></div></div></span>
        <span class="oc-legend"><i class="oc-key oc-key-job"></i>${esc(job)}<i class="or-key-all"></i>everyone<span class="os-up" title="More than expected, unlikely to be chance (2 standard steps or more, at least 5 people expected)"><b>▲</b></span>more<span class="os-down" title="Fewer than expected, unlikely to be chance"><b>▼</b></span>fewer</span>
      </div>
      <div class="or-grid">${MEASURES.map(chart).join('')}</div>
      
      ${trends.length ? `<div class="og-boards">${[['up', 'More common than usual', trends.filter((t) => t.z > 0)], ['down', 'Rarer than usual', trends.filter((t) => t.z < 0)]].map(([dir, title, list]) => {
        // her ask, 2026-12-31 ("biggest gaps section, improve the display"): two ranked
        // boards, biggest gap first, the value as a coloured chip, the gap as the bar
        const top = [...list].sort((a, b) => Math.abs(b.share - b.baseShare) - Math.abs(a.share - a.baseShare)).slice(0, 8);
        return `<div class="og-board og-${dir}"><div class="oc-title">${title}</div>${top.length ? top.map((t, i) => {
          const w = Math.max(3, Math.round((Math.abs(t.share - t.baseShare) / tMax) * 100));
          const chip = t.key === 'animal' ? `oc-cn-${zodiacGroup(t.value)}` : `og-${t.key}`;
          const tip = `${t.job}: ${t.label} ${t.value}, ${t.n} people, ${pct(t.share)} of this job against ${pct(t.baseShare)} of everyone, so about ${Math.round(t.expected)} would be usual`;
          // her pick A, 2026-12-31 ("i dont understand fewer than expected"): real counts, how many the job has beside how many would be usual
          return `<button type="button" class="os-trend og-row" data-job="${esc(t.job)}" title="${esc(tip)}"><span class="og-rank">${i + 1}</span><span class="og-job">${esc(t.job)}</span><span class="og-chip ${chip}">${t.key === 'lp' ? 'LP ' : (t.key === 'energy' ? 'E ' : '')}${esc(t.value)}</span><span class="og-has">has <b>${t.n}</b></span><span class="og-usual">usual ${Math.round(t.expected)}</span></button>`;
        }).join('') : '<div class="os-note">None yet.</div>'}</div>`;
      }).join('')}</div>` : '<div class="os-note">No gap is big enough to mark yet.</div>'}`;
    // her pick, 2026-12-31 ("list of occupation seems randomly organised"): A to Z, with a search box
    const btn = panel.querySelector('.os-job-btn'); const menu = panel.querySelector('.os-job-menu');
    const find = panel.querySelector('.sh-occ-find'); const items = panel.querySelector('.sh-occ-items');
    const closeMenu = wireMenu(btn, menu);
    const paintJobs = () => {
      const q = find.value.trim().toLowerCase();
      const list = jobsAz.filter((j) => !q || j.name.toLowerCase().includes(q));
      items.innerHTML = list.length
        ? list.map((j) => `<button type="button" class="sh-occ-item${j.name === job ? ' on' : ''}" data-job="${esc(j.name)}"><span>${esc(j.name)}</span><b>${j.count}</b></button>`).join('')
        : '<div class="sh-occ-none">No job by that name.</div>';
    };
    btn.addEventListener('click', () => { if (!menu.hidden) { find.value = ''; paintJobs(); find.focus(); items.scrollTop = 0; } });
    find.addEventListener('input', paintJobs);
    find.addEventListener('keydown', (e) => { if (e.key === 'Enter') items.querySelector('[data-job]')?.click(); });
    items.addEventListener('click', (e) => { const b = e.target.closest('[data-job]'); if (!b) return; closeMenu(); job = b.dataset.job; paint(); });
    panel.querySelectorAll('.os-trend').forEach((b) => b.addEventListener('click', () => { job = b.dataset.job; paint(); panel.scrollIntoView({ block: 'start' }); }));
  };
  paint();
  return panel;
}

export async function render(root, ctx) {
  // the page's header card, same as Cases and People: the pill counts the people on the open shelf
  const onShelf = (await ctx.store.listAllPeople()).filter((p) => shelfOf(p) === getShelfView()).length;
  root.innerHTML = `<div class="stack">
    <div class="zd-head">
      <div class="zd-top"><span class="zd-since">${zdIcon('user')}<span><b>${onShelf}</b> ${onShelf === 1 ? 'person' : 'people'}</span></span></div>
      <div class="zd-who"><div class="zd-id"><div class="zd-name">Patterns</div></div></div>
    </div>
  </div>`;
  root.querySelector('.stack').appendChild(await occupationStatsPanel(ctx));
  root.querySelector('.stack').appendChild(await traitsGalleryPanel(ctx));
}
