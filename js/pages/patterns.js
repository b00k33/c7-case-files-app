import { lifePath } from '../numerology.js';
import { emptyState, zodiacGroup } from '../indicators.js';
import { exactBirth } from '../person-dates.js';
import { searchPeople, fillFromWikidata } from '../lookup.js';
import { renderWikiFeed, countUp, zdIcon, wireMenu } from '../ui.js';
import { sheetRow, occupationKeys } from '../sheet-rows.js';
import { MEASURES, WESTERN, jobsWithDates, compareJob, valueOf } from '../occ-stats.js';
import { loadWealth, wealthRows } from '../wealth.js';
import { loadStudyRows, withStudy, extraSets, loadSetRows, loadSexMap, sexOf, loadNatMap, sexBits, sexLine, sexBy, sexShare, sexText } from '../study.js';
import { shelfOf, getShelfView } from '../privacy.js';
import { CONTINENTS, continentOf, countryLabel } from '../continents.js';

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
      <div class="field"><label>Names, one per line or comma separated</label><textarea id="tp-names" style="min-height:90px" placeholder="Ariana Grande&#10;Kate Middleton"></textarea></div>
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
        nowEl.textContent = `${i + 1} of ${names.length} · ${name}`;
        step(i);
        const already = existing.find((p) => p.display_name.trim().toLowerCase() === name.toLowerCase());
        if (already) {
          await store.tagTarget(tagId, 'person', already.id);
          matched++;
          feed.addLine(`${already.display_name} tagged`);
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
          feed.addLine(`${m.label} added from Wikidata and tagged`);
        } catch (e) { failed.push(name); }
      }
      step(names.length);
      nowEl.textContent = '';
      // the gallery below needs a full page re-render to pick up new people
      // and tags — deferred to her own tap on "Done" rather than firing it
      // immediately, so the summary doesn't vanish the instant it appears
      // (same reasoning as the life-events sheet's own "Done" step)
      prog.insertAdjacentHTML('beforeend', `<div class="inline-note pt-done" style="border-left-color:var(--green)">Done: ${created} added, ${matched} already here, all tagged “${esc(trait)}.”${failed.length ? ` Couldn't find: ${failed.map(esc).join(', ')}.` : ''}</div>`);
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
  const sexMap = await loadSexMap();
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.style.marginBottom = 'var(--sp-4)';
  panel.innerHTML = `
    <div class="row between wrap" style="gap:8px">
      <div class="panel-title">Traits gallery</div>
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
      why: 'Add one from a person\'s own Edit sheet, "Traits you\'ve noticed", or the "+ Tag people" button above, which finds or adds a whole pasted list at once.',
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
    chipRow.innerHTML = traitNames.map((name, i) => `<button type="button" class="chip pt-chip${name === current ? ' on' : ''}${name === picked ? ' pop' : ''}" data-name="${esc(name)}" style="--i:${Math.min(i, 20)};border:0;cursor:pointer${name === current ? ';background:var(--brass);color:var(--on-brass)' : ''}">${esc(name)} · ${traitCount.get(name)}${sexText(people.filter((p) => tagsByPerson[p.id].some((t) => t.name === name)).map((p) => ({ sex: sexOf(p.gender, p.wikidata_id, sexMap) })))}</button>`).join('');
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
        why: `${holders.length} ${holders.length === 1 ? 'person has' : 'people have'} this trait. ${withLP.length} of them have a full birth date to check against.`,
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
      box.innerHTML = `<div class="section-label pt-head" style="margin-bottom:8px"><span class="pt-nine" aria-hidden="true">9</span>${title} · <span data-count="${rows.length}">${rows.length}</span> <span class="or-sex pt-sex">${sexLine(rows.map((r) => ({ sex: sexOf(r.p.gender, r.p.wikidata_id, sexMap) })), false)}</span></div>`;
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
let handoff = null; // the picks a panel hands to the one that replaces it when a study set joins or leaves
async function occupationStatsPanel(ctx) {
  const handed = handoff; handoff = null;
  const keptNow = () => { try { return localStorage.getItem(`c7-patterns-filter:${getShelfView()}`); } catch (_) { return null; } };
  const keptAtStart = keptNow();
  const people = (await ctx.store.listAllPeople()).filter((p) => shelfOf(p) === getShelfView());
  // the study library joins the count on the Celebrities shelf only; Known people are never mixed with it
  const sexMap = await loadSexMap();
  const natMap = await loadNatMap();
  const own = people.map((p) => ({ ...sheetRow(p), sex: sexOf(p.gender, p.wikidata_id, sexMap), nat: countryLabel(p.nationality) || countryLabel(p.wikidata_id && natMap.get(p.wikidata_id)) || '' }));
  // her pick 2027-01-02 ("Separate Australia set"): a set kept on this computer joins only while its country
  // (or its continent) is ticked. The remembered filter says whether it is ticked when the page opens.
  const sets = getShelfView() === 'celebrity' ? await extraSets() : [];
  const setOn = (s, list) => list.includes(s.key) || list.includes(`g:${continentOf(s.key)}`);
  const wantNats = handed ? handed.nats : (() => { try { const f = JSON.parse(localStorage.getItem(`c7-patterns-filter:${getShelfView()}`) || 'null'); return Array.isArray(f && f.nats) ? f.nats : []; } catch (_) { return []; } })();
  const joined = sets.filter((s) => setOn(s, wantNats));
  let library = getShelfView() === 'celebrity' ? await loadStudyRows() : [];
  if (joined.length) { // a new list: the library's own cached list is never changed
    const have = new Set(library.map((r) => r.id)); const more = [];
    for (const s of joined) for (const r of await loadSetRows(s)) if (!have.has(r.id)) { have.add(r.id); more.push(r); }
    library = [...library, ...more];
  }
  const study = getShelfView() === 'celebrity' ? withStudy(own, people.map((p) => p.wikidata_id).filter(Boolean), library) : { rows: own, added: 0 };
  const rows = study.rows;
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
  // her words, 2026-12-31: "i just want to know the majority and minority of lifepaths chinese
  // zodiacs etc". So: three charts, most common first, MOST on the top row and LEAST on the
  // bottom, for everyone or for one job. The comparison against everyone (the marker line, the
  // more / fewer triangles, the two boards of gaps) is gone: she did not follow it.
  const EVERYONE = '';
  // the richest people on Wikidata (js/wealth.js) are two more groups to look at; they are not in her data
  let wealth = []; try { wealth = await loadWealth(); } catch (_) { wealth = []; }
  const RICH = !wealth.length ? [] : [['rich:100', 'Top 100 richest', wealthRows(wealth, 100)], ['rich:1000', 'Top 1000 richest', wealthRows(wealth, 1000)]];
  RICH.forEach((g) => g[2].forEach((r) => { r.sex = sexOf('', r.id, sexMap); r.nat = countryLabel(r.country); }));
  // a field gathers its jobs (she typed "medicine" and found no job by that name, 2026-12-31)
  const MEDICAL = /medic|physician|surgeon|nurse|psychiatr|pharmac|neurolog|dentist|pa?ediatric|cardiolog|oncolog|epidemiolog|anatomist|patholog|virolog|immunolog|physiolog|midwi|gyna?ecolog|obstetric|dermatolog|radiolog|ana?esth|ophthalmolog|urolog|acupunctur|herbalist/;
  const medRows = rows.filter((r) => r.ok && occupationKeys(r.occupation).some((k) => MEDICAL.test(k)));
  const FIELDS = [['field:economics', 'Economics (all economics jobs)', /econom/], ['field:law', 'Law (all law jobs)', /lawyer|jurist|judge|attorney|barrister|solicitor|magistrate|notary|prosecutor|legal/]];
  FIELDS.forEach(([id, label, re]) => { const fr = rows.filter((r) => r.ok && occupationKeys(r.occupation).some((k) => re.test(k))); if (fr.length >= 20) RICH.unshift([id, label, fr]); });
  if (medRows.length >= 20) RICH.unshift(['field:medicine', 'Medicine (all medical jobs)', medRows]);
  const richOf = (j) => RICH.find((r) => r[0] === j);
  let sel = []; // the picked jobs and groups; none = everyone
  const jobsAz = [...jobs].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  // her pick 2026-12-31 ("impure 33 is 33/6, impure 22 is 22/4, 20 is 20/11, 28/1"): the usual rows stay,
  // and these four totals of all the digits of the birth date get their own rows under them
  // her words 2026-12-31: "i want to see of the total 6lp, what percentage are women vs men".
  // Each bar is split: women solid, men lighter, with both shares beside it. People with neither recorded are left out of the split.
  // her word 2026-12-31: "add a nationality picker beside the job picker". One country narrows every chart and list.
  // her words 2027-01-02: "allow for patterns of geography groups e.g. asia or continents, multiple country selection".
  // Several countries and continents can be ticked (any of them, each person once); a continent is written "g:Asia".
  let nats = [];
  const natHit = (r, list = nats) => !!r.nat && (list.includes(r.nat) || list.includes(`g:${continentOf(r.nat)}`));
  const natName = (k) => (k.startsWith('g:') ? k.slice(2) : k);
  const pools = new Map(); // job and country -> rows, kept so the counting index (a WeakMap by array) is reused
  const selKey = () => sel.join('\u0001');
  const rowsFor = (k) => { const g = richOf(k); return (g ? g[2] : rows.filter((r) => occupationKeys(r.occupation).includes(k))).filter((r) => r.ok); };
  const jobPool = () => {
    const k = `${selKey()}|`;
    if (!pools.has(k)) {
      let out;
      if (!sel.length) out = rows.filter((r) => r.ok);
      else if (sel.length === 1) out = rowsFor(sel[0]);
      else { const seen = new Set(); out = []; for (const s of sel) for (const r of rowsFor(s)) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); } } // someone with two of the picked jobs counts once
      pools.set(k, out);
    }
    return pools.get(k);
  };
  const poolOf = () => { if (!nats.length) return jobPool(); const k = `${selKey()}|${nats.join('\u0001')}`; if (!pools.has(k)) pools.set(k, jobPool().filter((r) => natHit(r))); return pools.get(k); };
  let open = null; let shownMax = 100; // the row whose people are listed under the charts
  // her pick 2027-01-02 ("Both"): the last filter comes back when Patterns opens, and Save keeps named ones at the top of the job menu.
  // Kept on this device only, one set per shelf.
  const FKEY = `c7-patterns-filter:${getShelfView()}`; const SKEY = `c7-patterns-saved:${getShelfView()}`;
  // the menu offers jobs with 20 people or more; a job already picked stays as long as anyone here has it
  const validJob = (k) => !!richOf(k) || jobs.some((j) => j.name === k) || rows.some((r) => r.ok && occupationKeys(r.occupation).includes(k));
  const readJson = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (_) { return d; } };
  const clean = (f) => ({ sel: (Array.isArray(f && f.sel) ? f.sel : []).filter((k) => typeof k === 'string' && k), nats: [...new Set((Array.isArray(f && f.nats) ? f.nats : []).filter((k) => typeof k === 'string').map((k) => (k.startsWith('g:') ? k : countryLabel(k))))] }); // a country kept under an older label ("England") is read as the label in use today ("United Kingdom")
  let saved = readJson(SKEY, []).filter((s) => s && typeof s.name === 'string');
  let naming = !!(handed && handed.naming); let armed = -1;
  // a country is a valid pick when someone has it, or when a waiting set would bring its people once ticked
  const natValid = (k) => jobPool().some((r) => natHit(r, [k])) || sets.some((s) => !joined.includes(s) && setOn(s, [k]));
  const joinedKey = joined.map((s) => s.key).join('\u0001');
  let rebuilding = false;
  // true while a ticked set is not in the count yet (or an unticked one still is): picks can only be judged after that
  const waiting = () => sets.filter((s) => setOn(s, nats)).map((s) => s.key).join('\u0001') !== joinedKey;
  let gone = []; // picks taken off because nobody here matches them: said in words, never silently
  const settle = () => {
    gone = [];
    if (waiting()) return;
    const job = sel.filter((k) => !validJob(k)); sel = sel.filter((k) => !job.includes(k));
    const nat = nats.filter((k) => !natValid(k)); nats = nats.filter((k) => !nat.includes(k));
    const names = (handed && handed.labels) || {};
    gone = [...job.map((k) => names[k] || k.replace(/^\w+:/, '')), ...nat.map(natName)];
  };
  { const f = clean(handed || readJson(FKEY, null)); sel = f.sel; nats = f.nats; settle(); if (!gone.length && handed && handed.gone) gone = handed.gone; }
  // a panel that is not on the page (still being built, or thrown away because she left) never writes over picks made since it started
  const remember = () => { if (!panel.isConnected && keptNow() !== keptAtStart) return; try { localStorage.setItem(FKEY, JSON.stringify({ sel, nats })); } catch (_) { /* storage full or off: the filter still works for this visit */ } };
  const keepSaved = () => { try { localStorage.setItem(SKEY, JSON.stringify(saved)); } catch (_) { /* as above */ } };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const KEY_LABEL = { lp: 'Life path', animal: 'Chinese animal', energy: 'Energy', sign: 'Star sign', element: 'Element', modality: 'Modality' };
  // her words 2027-01-02: "include western astrology analysis too". Off until she picks the shape:
  // the switch is a saved word (sign, element or all), set by hand for now, so her page is unchanged.
  const westN = ({ element: 2, all: 3 })[localStorage.getItem('c7-western') || ''] || 1;
  const shown = [...MEASURES, ...WESTERN.slice(0, westN)];
  const drawList = () => {
    const box = panel.querySelector('.or-list');
    if (!open) { box.hidden = true; box.innerHTML = ''; return; }
    const hit = poolOf().filter((r) => String(open.k === 'total' ? r.total : valueOf(r, open.k)) === open.v).sort((a, b) => (a.name || '\uffff').localeCompare(b.name || '\uffff'));
    const f = hit.filter((r) => r.sex === 'f').length; const m = hit.filter((r) => r.sex === 'm').length;
    const nat = new Map(); let natN = 0;
    const natSx = sexBy(hit, (r) => r.nat);
    for (const r of hit) { if (!r.nat) continue; natN += 1; nat.set(r.nat, (nat.get(r.nat) || 0) + 1); }
    const top = [...nat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const what = open.k === 'total' ? `Total of every digit ${(SPECIAL.find(([t]) => String(t) === open.v) || [0, open.v])[1]}` : `${KEY_LABEL[open.k]} ${open.v}`;
    const link = (r) => (/^Q\d+$/.test(r.id) ? `<a href="https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${r.id}" target="_blank" rel="noopener">${esc(r.name || r.id)}</a>` : `<a href="#/subject/${esc(r.id)}">${esc(r.name || 'No name')}</a>`);
    box.hidden = false;
    box.innerHTML = `<div class="or-list-head"><b>${esc(what)}</b><span>${hit.length} ${hit.length === 1 ? 'person' : 'people'}</span>${f + m ? `<span>♀ ${Math.round((100 * f) / (f + m))}% ♂ ${100 - Math.round((100 * f) / (f + m))}%</span>` : ''}<button type="button" class="btn btn-ghost btn-sm or-list-close">Close</button></div>
      ${top.length ? `<div class="or-list-nat">${top.map(([c, n]) => `<span>${esc(c)} <b>${Math.round((100 * n) / natN)}%</b>${sexShare(natSx.get(c))}</span>`).join('')}</div>` : ''}
      <div class="or-people">${hit.slice(0, shownMax).map((r) => `<div class="or-person">${link(r)}<span>${r.day} ${MON[r.month - 1]} ${r.year}</span><span>${esc(r.nat || '')}</span></div>`).join('')}</div>
      ${hit.length > shownMax ? `<button type="button" class="btn btn-ghost btn-sm or-list-more">Show ${Math.min(200, hit.length - shownMax)} more of ${hit.length}</button>` : ''}`;
    box.querySelector('.or-list-close').addEventListener('click', () => { open = null; paintCharts(); });
    box.querySelector('.or-list-more')?.addEventListener('click', () => { shownMax += 200; drawList(); });
  };
  const SPECIAL = [[33, '33/6'], [22, '22/4'], [20, '20/11'], [28, '28/1']];
  const specialRows = (max) => {
    const pool = poolOf();
    if (!pool.length) return '';
    const cells = SPECIAL.map(([t, label]) => { const hit = pool.filter((r) => r.total === t); const n = hit.length; return { t, label, n, share: n / pool.length, sx: { f: hit.filter((r) => r.sex === 'f').length, m: hit.filter((r) => r.sex === 'm').length } }; }).sort((a, b) => b.n - a.n);
    return `<div class="or-key">By the total of every digit</div>` + cells.map((c) => `<div class="or-row or-special${open && open.k === 'total' && open.v === String(c.t) ? ' or-open' : ''}" data-k="total" data-v="${c.t}" role="button" tabindex="0" title="${esc(`${c.label}: ${c.n} of ${pool.length} people, ${pct(c.share)}`)}">
        <b class="or-val">${c.label}</b>
        <span class="or-track"><i class="oc-job" style="width:${Math.min(100, Math.max(c.n > 0 ? 1 : 0, Math.round((c.share / max) * 100)))}%">${sexBits(c.sx)[0]}</i></span>
        <span class="or-pct">${pct(c.share)}</span><span class="or-n">${c.n}</span>${sexBits(c.sx)[1]}<span class="or-tail"></span></div>`).join('');
  };
  const labelOf = (k) => (richOf(k) ? richOf(k)[1] : k);
  const onePool = (k) => { const kk = `one:${k}|${nats.join('\u0001')}`; if (!pools.has(kk)) pools.set(kk, rowsFor(k).filter((r) => !nats.length || natHit(r))); return pools.get(kk); };
  // her pick 2027-01-02 ("Grid, darker = more"): jobs down, life paths across, the darkest cell is the highest share in the grid
  const heat = () => {
    if (!sel.length) return '';
    const [, , values] = MEASURES[0];
    const rowsH = sel.map((k) => { const cj = compareJob(onePool(k), null, 'lp', values); return [labelOf(k), cj.n, cj.cells]; });
    const top = Math.max(...rowsH.flatMap(([, , cells]) => cells.map((c) => c.share)), 0.01);
    return `<div class="oc-title">Jobs by life path <span class="we-of">stronger gold means more</span></div><div class="oh-grid" style="--n:${values.length}"><span></span>${values.map((v) => `<b>${v}</b>`).join('')}${rowsH.map(([name, n, cells]) => `<span class="oh-name" title="${esc(name)}">${esc(name)} <i>${n}</i></span>${cells.map((c) => `<span class="oh-cell${c.share / top >= 0.45 ? ' oh-hi' : ''}" style="--a:${Math.round((c.share / top) * 100)}%" title="${esc(`${name}, life path ${c.value}: ${c.n} of ${n} people, ${pct(c.share)}`)}">${n ? Math.round(c.share * 100) : ''}</span>`).join('')}`).join('')}</div>`;
  };
  // her pick 2027-01-02 ("One line per country"): one line per ticked country or continent, percent up the side, the
  // values of one measure along the bottom, a switch for the measure, the people count beside each name.
  // Three lines use the look's three colours. A fourth waits for her colour pick: no colour is invented here.
  const LINE_COLOURS = ['var(--oc-lp)', 'var(--oc-energy)', 'var(--violet)', 'var(--red)', 'var(--line-lime)', 'var(--line-white)']; // her pick 2027-01-02: coral, lime, white for lines 4 to 6; lime and white are for lines only
  let lineKey = (handed && handed.lineKey) || 'lp';
  let solo = (handed && handed.solo) || ''; // the country whose line is kept bright while the others dim (a tap on its name; tap again to restore)
  const lines = () => {
    if (!nats.length) { solo = ''; return ''; }
    const [key, , values] = shown.find((m) => m[0] === lineKey) || shown[0];
    const picks = nats.slice(0, LINE_COLOURS.length).map((k, i) => {
      const pk = `line:${selKey()}|${k}`; if (!pools.has(pk)) pools.set(pk, jobPool().filter((r) => natHit(r, [k])));
      const cj = compareJob(pools.get(pk), null, key, values);
      return { name: natName(k), n: cj.n, by: new Map(cj.cells.map((c) => [c.value, c])), colour: LINE_COLOURS[i] };
    });
    const top = Math.max(...picks.flatMap((p) => [...p.by.values()].map((c) => c.share)), 0.01);
    const W = 1000; const H = 200; const pad = 10;
    const x = (i) => (values.length > 1 ? pad + (i * (W - 2 * pad)) / (values.length - 1) : W / 2);
    const y = (s) => H - (s / top) * H; // the top border is the top value and the bottom border is 0, exactly
    if (!picks.some((p) => p.name === solo)) solo = '';
    const svg = picks.map((p) => {
      const pts = values.map((v, i) => [x(i), y((p.by.get(v) || { share: 0 }).share), p.by.get(v) || { n: 0, share: 0 }, v]);
      return `<g class="ol-g${solo && p.name !== solo ? ' ol-dim' : ''}"><polyline class="ol-line" style="stroke:${p.colour}" points="${pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ')}"/>`
        + pts.map(([a, b, c, v]) => `<line class="ol-dot" style="stroke:${p.colour}" x1="${a.toFixed(1)}" y1="${b.toFixed(1)}" x2="${a.toFixed(1)}" y2="${b.toFixed(1)}"><title>${esc(`${p.name}, ${KEY_LABEL[key]} ${v}: ${c.n} of ${p.n} people, ${pct(c.share)}`)}</title></line>`).join('') + '</g>';
    }).join('');
    return `<div class="oc-title">Countries as lines</div>
      <div class="ol-bar"><span class="zd-shelf" role="group" aria-label="What the lines show">${shown.map(([k, l]) => `<button type="button" class="zb${k === key ? ' on' : ''}" data-line="${k}" aria-pressed="${k === key}">${esc(l)}</button>`).join('')}</span>
        <span class="ol-legend">${picks.map((p) => `<button type="button" class="ol-name${solo && p.name !== solo ? ' ol-dim' : ''}" data-solo="${esc(p.name)}" aria-pressed="${p.name === solo}" title="Tap to keep this line bright and dim the others"><i style="background:${p.colour}"></i>${esc(p.name)} <b>${p.n}</b></button>`).join('')}</span></div>
      ${nats.length > LINE_COLOURS.length ? `<div class="ol-note">Lines show your first ${LINE_COLOURS.length} picks.</div>` : ''}
      <div class="ol-plot"><span class="ol-top">Top line ${pct(top)}, bottom line 0%</span><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Share of each value, one line per country">${svg}</svg></div>
      <div class="ol-x">${values.map((v, i) => `<b style="left:${((x(i) / W) * 100).toFixed(2)}%">${esc(v)}</b>`).join('')}</div>`;
  };
  const chart = ([key, label, values]) => {
    const cmp = compareJob(poolOf(), null, key, values);
    const cells = [...cmp.cells].sort((a, b) => b.share - a.share || b.n - a.n);
    const per = sel.length > 1 ? sel.map((k) => { const cj = compareJob(onePool(k), null, key, values); return [labelOf(k), cj.n, new Map(cj.cells.map((x) => [x.value, x]))]; }) : [];
    // one scale for the total bars and the per job lines: a job line longer than the top total used to be cut short
    const max = Math.max(...cells.map((c) => c.share), ...per.flatMap(([, , by]) => [...by.values()].map((x) => x.share)), 0.01);
    const w = (x) => Math.max(x > 0 ? 1 : 0, Math.round((x / max) * 100));
    const sx = new Map();
    for (const r of poolOf()) { const v = valueOf(r, key); if (!r.sex || v == null) continue; const c = sx.get(v) || { f: 0, m: 0 }; c[r.sex] += 1; sx.set(v, c); }
    // her pick 2027-01-02 ("Thin bar per job"): with several jobs ticked, a short line per job under each row
    const subs = (c, grp) => per.map(([name, n, by]) => { const x = by.get(c.value) || { n: 0, share: 0 }; return `<div class="or-sub${grp}" title="${esc(`${name}: ${x.n} of ${n} people, ${pct(x.share)}`)}"><b class="or-val"></b><span class="or-track"><i class="oc-job" style="width:${Math.min(100, w(x.share))}%"></i></span><span class="or-pct">${pct(x.share)}</span><span class="or-n">${x.n}</span><span class="or-subname">${esc(name)}</span></div>`; }).join('');
    return `<div class="oc-chart oc-${key}"><div class="oc-title">${label}</div><div class="or-rows">${cells.map((c, i) => {
      const grp = key === 'animal' ? ` oc-cn-${zodiacGroup(c.value)}` : '';
      const tip = `${c.value}: ${c.n} of ${cmp.n} people, ${pct(c.share)}`;
      const tag = i === 0 ? '<span class="or-tag or-lead">Most</span>' : (i === cells.length - 1 ? '<span class="or-tag or-least">Least</span>' : '');
      return `<div class="or-row${i === 0 ? ' or-first' : ''}${i === cells.length - 1 ? ' or-last' : ''}${grp}${open && open.k === key && open.v === String(c.value) ? ' or-open' : ''}" data-k="${key}" data-v="${esc(String(c.value))}" role="button" tabindex="0" title="${esc(tip)}. Tap to open the list">
        <b class="or-val">${esc(c.value)}</b>
        <span class="or-track"><i class="oc-job" style="width:${w(c.share)}%">${sexBits(sx.get(c.value))[0]}</i></span>
        <span class="or-pct">${pct(c.share)}</span><span class="or-n">${c.n}</span>${sexBits(sx.get(c.value))[1]}<span class="or-tail">${tag}</span></div>${subs(c, grp)}`;
    }).join('')}${key === 'lp' ? specialRows(max) : ''}</div></div>`;
  };
  // Everything she has picked, as it stands now. While a set is loading she can keep ticking: the picks are read
  // again when the new panel is ready, and if they moved meanwhile it is built once more from the newest ones.
  const picksNow = () => ({ sel: [...sel], nats: [...nats], lineKey, solo, naming, gone: [...gone], labels: Object.fromEntries(sel.map((k) => [k, labelOf(k)])) });
  const rebuild = async () => {
    rebuilding = true;
    try {
      while (waiting()) {
        const sent = picksNow(); const asked = JSON.stringify([sent, saved]);
        handoff = sent;
        const fresh = await occupationStatsPanel(ctx);
        if (!panel.isConnected) return;
        if (!waiting()) break; // she took the country off again: this panel is already right
        if (JSON.stringify([picksNow(), saved]) !== asked) continue;
        // the menu she is ticking in comes back open, with her search and her place in it
        const openMenu = ['.os-nat', '.os-job'].find((m) => !panel.querySelector(`${m}-menu`).hidden);
        const was = openMenu && panel.querySelector(`${openMenu}-menu`);
        const q = was ? was.querySelector('.sh-occ-find').value : ''; const top = was ? was.querySelector('.sh-occ-items').scrollTop : 0;
        const typed = panel.querySelector('.os-save-name')?.value || '';
        panel.replaceWith(fresh);
        if (typed) { const n = fresh.querySelector('.os-save-name'); if (n) n.value = typed; }
        if (was) {
          fresh.querySelector(`${openMenu}-btn`).click();
          const find = fresh.querySelector(`${openMenu}-menu .sh-occ-find`);
          if (q) { find.value = q; find.dispatchEvent(new Event('input')); }
          fresh.querySelector(`${openMenu}-menu .sh-occ-items`).scrollTop = top;
        }
        return;
      }
    } catch (_) { handoff = null; }
    rebuilding = false;
    settle();
    if (!waiting()) paintCharts();
  };
  // her words 2027-01-02: "cant see if i can unselect categories": every pick is a chip with its own x, and Clear takes them all off
  const paintPicks = () => {
    const x = '<i aria-hidden="true">×</i>';
    const typed = panel.querySelector('.os-save-name')?.value || '';
    panel.querySelector('.os-picks').innerHTML = sel.map((k) => `<button type="button" class="sh-chip os-pick" data-unjob="${esc(k)}" title="Take ${esc(labelOf(k))} off">${esc(labelOf(k))} ${x}</button>`).join('')
      + nats.map((k) => `<button type="button" class="sh-chip os-pick" data-unnat="${esc(k)}" title="Take ${esc(natName(k))} off">${esc(natName(k))} ${x}</button>`).join('')
      + (sel.length || nats.length ? `<button type="button" class="btn btn-ghost btn-sm os-clear">Clear</button>${naming ? '<input class="sh-occ-find os-save-name" type="text" maxlength="40" placeholder="Name this filter" aria-label="Name this filter"><button type="button" class="btn btn-ghost btn-sm os-save-ok">Save</button>' : '<button type="button" class="btn btn-ghost btn-sm os-save">Save</button>'}` : '');
    if (naming) { const n = panel.querySelector('.os-save-name'); if (n) { n.value = typed; n.focus(); } }
  };
  const paintCharts = () => {
    remember();
    // a set's country was ticked or unticked: build the panel again with or without that set
    if (waiting()) {
      paintPicks();
      const t = panel.querySelector('.os-total'); if (t) t.textContent = 'One moment: counting again.';
      if (!rebuilding) rebuild();
      return;
    }
    const hb = panel.querySelector('.or-heat'); hb.innerHTML = heat(); hb.hidden = !sel.length;
    const lb = panel.querySelector('.or-lines'); lb.innerHTML = lines(); lb.hidden = !nats.length;
    panel.querySelector('.or-grid').innerHTML = shown.map(chart).join('');
    panel.querySelector('.os-note').hidden = !sel.some((k) => k.startsWith('rich:'));
    panel.querySelector('.os-job-btn').innerHTML = `${!sel.length ? 'Everyone' : esc(labelOf(sel[0]))}${sel.length > 1 ? ` + ${sel.length - 1} more` : ''}${sel.length ? ` <b>${jobPool().length}</b>` : ''} ▾`;
    panel.querySelector('.os-nat-btn').innerHTML = `${nats.length ? `${esc(natName(nats[0]))}${nats.length > 1 ? ` + ${nats.length - 1} more` : ''} <b>${poolOf().length}</b>` : 'Every country'} ▾`;
    paintPicks();
    // her words 2027-01-02: "show male - female ration for all statistics regardless of astrology": the split of everyone counted here
    panel.querySelector('.os-total').innerHTML = `Whole group ${sexLine(poolOf(), !!(sel.length || nats.length))}${gone.length ? `<span>Taken off, nobody here matches: ${esc(gone.join(', '))}</span>` : ''}`;
    drawList();
  };
  const paint = () => {
    panel.innerHTML = `
      <div class="panel-title">Most and least · ${dated} people with a full birth date${study.added ? ` <span class="we-of">${study.added} of them from the study library</span>` : ''}</div>
      <div class="row wrap os-bar" style="gap:8px 14px;align-items:center">
        <span class="sh-occ-wrap"><button type="button" class="sh-occ-btn os-job-btn" aria-haspopup="true" aria-expanded="false" title="Everyone, or one or more occupations"></button><div class="sh-occ-menu os-job-menu" hidden><input class="sh-occ-find" type="search" placeholder="Find a job" aria-label="Find a job"><div class="sh-occ-items"></div></div></span>
        <span class="sh-occ-wrap"><button type="button" class="sh-occ-btn os-nat-btn" aria-haspopup="true" aria-expanded="false" title="Every country, or one or more countries and continents"></button><div class="sh-occ-menu os-nat-menu" hidden><input class="sh-occ-find" type="search" placeholder="Find a country" aria-label="Find a country"><div class="sh-occ-items"></div></div></span>
        <span class="os-picks"></span>
      </div>
      <div class="os-total"></div>
      <div class="or-grid or-w${3 + westN}"></div><div class="or-heat" hidden></div><div class="or-lines" hidden></div><div class="or-list" hidden></div><div class="os-note" hidden><a href="#/wealth">Their timeline, ages and the full list: Wealth</a></div>`;
    // her picks, 2026-12-31: jobs A to Z with a search box; then "allow for multiple job picking":
    // a tap ticks or unticks a job and the menu stays open, so several can be picked; Everyone clears them
    const btn = panel.querySelector('.os-job-btn'); const menu = panel.querySelector('.os-job-menu');
    const find = menu.querySelector('.sh-occ-find'); const items = menu.querySelector('.sh-occ-items');
    const closeMenu = wireMenu(btn, menu);
    // women and men per job, counted once (her words: the split on all statistics)
    const jobSx = new Map();
    for (const r of rows) { if (!r.ok || !r.sex) continue; for (const j of occupationKeys(r.occupation)) { const c = jobSx.get(j) || { f: 0, m: 0 }; c[r.sex] += 1; jobSx.set(j, c); } }
    const paintJobs = () => {
      const q = find.value.trim().toLowerCase();
      const keep = items.scrollTop;
      const list = jobsAz.filter((j) => !q || j.name.toLowerCase().includes(q));
      const all = (q ? '' : `<button type="button" class="sh-occ-item${!sel.length ? ' on' : ''}" data-job=""><span>Everyone</span><b>${dated}</b></button>`)
        + (q || !saved.length ? '' : `<div class="os-saved-head">Saved</div>${saved.map((s, i) => `<div class="os-saved-row"><button type="button" class="sh-occ-item" data-saved="${i}"><span>${esc(s.name)}</span></button><button type="button" class="os-saved-x" data-unsave="${i}" title="Remove this saved filter">${armed === i ? 'Remove?' : '×'}</button></div>`).join('')}<div class="os-saved-head">Jobs</div>`)
        + RICH.filter(([, l]) => !q || l.toLowerCase().includes(q)).map(([k, l, rr]) => `<button type="button" class="sh-occ-item${sel.includes(k) ? ' on' : ''}" data-job="${k}" aria-pressed="${sel.includes(k)}"><span>${l}</span>${sexShare(sexBy(rr.filter((r) => r.ok), () => 1).get(1))}<b>${rr.filter((r) => r.ok).length}</b></button>`).join('');
      items.innerHTML = list.length || all
        ? all + list.map((j) => `<button type="button" class="sh-occ-item${sel.includes(j.name) ? ' on' : ''}" data-job="${esc(j.name)}" aria-pressed="${sel.includes(j.name)}"><span>${esc(j.name)}</span>${sexShare(jobSx.get(j.name))}<b>${j.count}</b></button>`).join('')
        : '<div class="sh-occ-none">No job by that name.</div>';
      items.scrollTop = keep;
    };
    const pickJob = (k) => {
      if (k === '') sel = []; else sel = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k];
      settle();
      open = null; paintJobs(); paintCharts();
    };
    btn.addEventListener('click', () => { armed = -1; if (!menu.hidden) { find.value = ''; paintJobs(); find.focus(); items.scrollTop = 0; } });
    find.addEventListener('input', () => { armed = -1; paintJobs(); items.scrollTop = 0; });
    find.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = items.querySelector('[data-job]'); if (b) { pickJob(b.dataset.job); closeMenu(); } } });
    items.addEventListener('click', (e) => {
      const u = e.target.closest('[data-unsave]');
      if (u) { const i = Number(u.dataset.unsave); if (armed === i) { saved.splice(i, 1); keepSaved(); armed = -1; } else armed = i; paintJobs(); return; }
      const sv = e.target.closest('[data-saved]');
      if (sv) { const f = clean(saved[Number(sv.dataset.saved)]); sel = f.sel; nats = f.nats; settle(); armed = -1; open = null; closeMenu(); paintJobs(); paintCharts(); return; }
      const b = e.target.closest('[data-job]'); if (!b) return;
      armed = -1; pickJob(b.dataset.job); if (b.dataset.job === '') closeMenu(); });
    // her word, 2026-12-31: "add a nationality picker beside the job picker". A to Z, with a search box, like the jobs
    const nbtn = panel.querySelector('.os-nat-btn'); const nmenu = panel.querySelector('.os-nat-menu');
    const nfind = nmenu.querySelector('.sh-occ-find'); const nitems = nmenu.querySelector('.sh-occ-items');
    const closeNat = wireMenu(nbtn, nmenu);
    const paintNats = () => {
      const q = nfind.value.trim().toLowerCase();
      const keep = nitems.scrollTop;
      const by = new Map(); const grp = new Map();
      for (const r of jobPool()) { if (!r.nat) continue; by.set(r.nat, (by.get(r.nat) || 0) + 1); const g = continentOf(r.nat); if (g) grp.set(g, (grp.get(g) || 0) + 1); }
      for (const s of sets) if (!joined.includes(s) && !by.has(s.key)) by.set(s.key, 0); // a waiting set is always reachable, even for a job the library has no one of that country in
      const natSx = sexBy(jobPool(), (r) => r.nat); const grpSx = sexBy(jobPool(), (r) => continentOf(r.nat));
      const list = [...by.entries()].filter(([c]) => !q || c.toLowerCase().includes(q)).sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }));
      const item = (k, label, n) => `<button type="button" class="sh-occ-item${nats.includes(k) ? ' on' : ''}" data-nat="${esc(k)}" aria-pressed="${nats.includes(k)}"><span>${esc(label)}</span>${setHint(k)}${sexShare(k.startsWith('g:') ? grpSx.get(label) : natSx.get(k))}<b>${n}</b></button>`;
      const setHint = (k) => { const s = sets.find((x) => x.key === k && !joined.includes(x)); return s && s.people ? `<i class="sx-in os-set-hint">+${Number(s.people).toLocaleString('en-AU')} when ticked</i>` : ''; };
      const all = (q ? '' : `<button type="button" class="sh-occ-item${!nats.length ? ' on' : ''}" data-nat=""><span>Every country</span><b>${jobPool().length}</b></button>`)
        + CONTINENTS.filter((g) => grp.has(g) && (!q || g.toLowerCase().includes(q))).map((g) => item(`g:${g}`, g, grp.get(g))).join('');
      nitems.innerHTML = list.length || all
        ? all + list.map(([c, n]) => item(c, c, n)).join('')
        : '<div class="sh-occ-none">No country by that name.</div>';
      nitems.scrollTop = keep;
    };
    nbtn.addEventListener('click', () => { if (!nmenu.hidden) { nfind.value = ''; paintNats(); nfind.focus(); nitems.scrollTop = 0; } });
    nfind.addEventListener('input', paintNats);
    nfind.addEventListener('keydown', (e) => { if (e.key === 'Enter') nitems.querySelector('[data-nat]')?.click(); });
    nitems.addEventListener('click', (e) => {
      const b = e.target.closest('[data-nat]'); if (!b) return;
      const k = b.dataset.nat;
      if (k === '') { nats = []; closeNat(); } else nats = nats.includes(k) ? nats.filter((x) => x !== k) : [...nats, k];
      settle();
      open = null; paintNats(); paintCharts();
    });
    const saveNow = () => {
      const name = (panel.querySelector('.os-save-name')?.value || '').trim();
      if (!name) { panel.querySelector('.os-save-name')?.focus(); return; }
      saved = [...saved.filter((s) => s.name !== name), { name, sel: [...sel], nats: [...nats] }].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
      keepSaved(); naming = false; armed = -1; paintJobs(); paintCharts();
    };
    panel.querySelector('.os-picks').addEventListener('keydown', (e) => { if (!e.target.classList.contains('os-save-name')) return; if (e.key === 'Enter') { e.preventDefault(); saveNow(); } else if (e.key === 'Escape') { naming = false; paintCharts(); } });
    panel.querySelector('.os-picks').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.unjob != null) { pickJob(b.dataset.unjob); return; }
      if (b.classList.contains('os-save')) { naming = true; paintCharts(); return; }
      if (b.classList.contains('os-save-ok')) { saveNow(); return; }
      if (b.dataset.unnat) nats = nats.filter((k) => k !== b.dataset.unnat); else { sel = []; nats = []; naming = false; }
      settle();
      open = null; paintJobs(); paintNats(); paintCharts();
    });
    // her words 2026-12-31: "if i want to see the actual list e.g. 81 people that are 3lp, i can open the list"
    const toggle = (row) => { const o = { k: row.dataset.k, v: row.dataset.v }; open = open && open.k === o.k && open.v === o.v ? null : o; shownMax = 100; paintCharts(); if (open) panel.querySelector('.or-list').scrollIntoView({ block: 'nearest' }); };
    panel.querySelector('.or-lines').addEventListener('click', (e) => { const lb = panel.querySelector('.or-lines'); const so = e.target.closest('[data-solo]'); if (so) { const name = so.dataset.solo; solo = solo === name ? '' : name; lb.innerHTML = lines(); [...lb.querySelectorAll('[data-solo]')].find((b) => b.dataset.solo === name)?.focus(); return; } const b = e.target.closest('[data-line]'); if (!b) return; lineKey = b.dataset.line; lb.innerHTML = lines(); });
    panel.querySelector('.or-grid').addEventListener('click', (e) => { const row = e.target.closest('.or-row[data-k]'); if (row) toggle(row); });
    panel.querySelector('.or-grid').addEventListener('keydown', (e) => { const row = e.target.closest('.or-row[data-k]'); if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(row); } });
    paintCharts();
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
