// People — everyone across every case; tap → their profile.
// Tiles since 2026-09-13 (synth22, same tile as Cases so the two pages
// match): a responsive grid — face · name · the three tokens (life path,
// animal, sign), the case they live in as a dim mono note when it isn't
// just their own name. No kind or count text on a tile. One list, sorted by
// name, the search box at the top of every page does the finding. Faces are
// decoded before the grid is shown, so they arrive with the page instead of
// popping in after it.
import { emptyState } from '../indicators.js';
import { resolveAssetUrl, preloadImage } from '../assets.js';
import { tokensHtml } from '../lifemap.js';
import { twoTapConfirm, inlineNameForm, inlineNote, clearInlineNote, duplicateNameBlock, zdIcon, countUp as countUpIn } from '../ui.js';
import { markOpened } from './cases.js';
import { createCaseOfKind } from './dashboard.js';
import { armNewPersonFlow } from '../new-person-flow.js';
import { searchPeople, fillFromWikidata, fetchItemPhoto, savePhotoFromUrl } from '../lookup.js';
import { renderAnimals, animalsCount } from './people-animals.js';
import { renderSheet } from './people-sheet.js';
import { openWikiPack } from '../wiki-pack.js';
import { myLists, openMyList } from '../my-list.js';

import { getShelfView, setShelfView, shelfOf, CELEBRITY, KNOWN } from '../privacy.js';
const FILTER_KEY = 'c7-people-filter'; // the People filter tab she last picked
let peopleSeen = false; // the page rises in when she arrives, not on a redraw after an edit
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/people')) peopleSeen = false; });

function initials(name) { return name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtDate(iso) { return iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : null; }
function birthYear(p) { return p.birth_date ? p.birth_date.slice(0, 4) : (p.birth_year_min ? String(p.birth_year_min) : null); }

// full-bleed, top-anchored crop (her ask, 2026-09-13: "the image is too
// small" — a 48px round face was lost in this same 96px band; the bolder
// of her two picked options fills the whole band with the person's own
// photo, cropped from the top so a portrait doesn't lose the head).
async function picSegEl(p) {
  const el = document.createElement('div');
  el.className = 'seg';
  el.innerHTML = `<span class="initials">${initials(p.display_name)}</span>`;
  const src = p.photo_path ? await resolveAssetUrl(p.photo_path, 'image/jpeg') : p.photo_url;
  if (src && await preloadImage(src)) {
    const img = document.createElement('img');
    img.alt = ''; img.src = src;
    const initialsEl = el.querySelector('.initials');
    if (img.complete && img.naturalWidth) initialsEl?.remove();
    else img.addEventListener('load', () => initialsEl?.remove());
    img.addEventListener('error', () => img.remove());
    el.appendChild(img);
  }
  return el;
}

function goToPerson(ctx, p) { markOpened(p.case_id); ctx.setCaseId(p.case_id).then(() => ctx.navigate(`#/subject/${p.id}`)); }

/**
 * "Find photos" (her ask, 2026-09-26, on a real People page full of bare
 * initials: "find photos immediately"): every person still without one
 * gets a pass — someone who already carries a wikidata_id (added via
 * Insert Family, a lookup, or Wikidata drafted them without ever finding a
 * usable image) is fetched by that exact id; anyone with no wikidata_id
 * yet is matched by name first, same trust "+ Tag people" already puts in
 * a Wikidata search result, and the match is kept on their record too —
 * a fictional character or an obscure relative with no photo anywhere on
 * Wikipedia just stays a bare initial, same as today.
 */
function wireFindPhotos(btn, slot, ctx, people, onChanged) {
  const { store } = ctx;
  btn.addEventListener('click', async () => {
    if (slot.children.length) { slot.innerHTML = ''; return; }
    if (navigator.onLine === false) { slot.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)">Finding photos needs the internet. Nothing was changed. Try again when you are back online.</div>'; return; }
    const missing = people.filter((p) => !p.photo_path && !p.photo_url);
    slot.innerHTML = `
      <div id="fp-progress" class="inline-note" style="border-left-color:var(--brass)">Starting…</div>
      <div class="row wrap" style="gap:8px;margin-top:6px" id="fp-actions"><button class="btn btn-ghost btn-sm" id="fp-cancel">Cancel</button></div>
    `;
    const prog = slot.querySelector('#fp-progress');
    let cancelled = false;
    slot.querySelector('#fp-cancel').addEventListener('click', () => { cancelled = true; slot.innerHTML = ''; });
    let found = 0, checked = 0, offline = false;
    const failed = [];
    for (const p of missing) {
      if (cancelled) return;
      checked++;
      prog.textContent = `${checked} of ${missing.length} · ${p.display_name}`;
      try {
        let qid = p.wikidata_id;
        if (!qid) {
          const hits = await searchPeople(p.display_name);
          if (!hits.length) { failed.push(p.display_name); continue; }
          qid = hits[0].id;
        }
        const { photoUrl } = await fetchItemPhoto(qid);
        if (!photoUrl) { failed.push(p.display_name); continue; }
        await savePhotoFromUrl(store, p.id, photoUrl);
        if (!p.wikidata_id) await store.updatePerson(p.id, { wikidata_id: qid });
        found++;
      } catch (e) { if (navigator.onLine === false || e instanceof TypeError) { offline = true; break; } failed.push(p.display_name); } // a fetch that cannot reach the internet throws a TypeError, also on Wi-Fi with no internet behind it
    }
    if (cancelled) return;
    if (offline) { prog.innerHTML = `<div class="inline-note" style="border-left-color:var(--brass)">${found ? `The internet dropped out: ${found} found so far. The rest were not checked.` : 'Finding photos needs the internet. Nothing was changed.'} Try again when you are back online.</div>`; slot.querySelector('#fp-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="fp-done">Done</button>'; slot.querySelector('#fp-done').addEventListener('click', onChanged); return; }
    prog.innerHTML = `<div class="inline-note" style="border-left-color:var(--brass)">Done: ${found} of ${missing.length} found${failed.length ? `. No luck for: ${failed.slice(0, 6).map(esc).join(', ')}${failed.length > 6 ? `, +${failed.length - 6} more` : ''}` : ''}.</div>`;
    slot.querySelector('#fp-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="fp-done">Done</button>';
    slot.querySelector('#fp-done').addEventListener('click', onChanged);
  });
}

// + Person (her ask, 2026-09-17): this page spans every case, so there is
// no "current case" to add into the way Relations' own "+ Person" has —
// reuses Cases' "+ New" pattern verbatim instead (same duplicate guard,
// same createCaseOfKind), landing on a fresh one-person case rather than
// asking her to pick or make one first. Always a real case now (her call,
// 2026-09-26: "every person should get the full treatment from now on") —
// this used to offer a case-less "No case yet" as a second, lighter door
// (her ask, 2026-09-21, for quick batch-tagging), but a case-less person's
// own tile here couldn't even be opened, only renamed or removed, which
// is what she hit trying to add a real subject the normal way. Existing
// case-less people are swept into their own case once by
// store.assignCasesToPlacelessPeople(), not by anything on this page.
function openAddPerson(slot, ctx) {
  const { store } = ctx;
  if (slot.querySelector('.inline-form')) return;
  const form = inlineNameForm({
    placeholder: 'Their name',
    onSubmit: async (name) => {
      const matches = store.findPeopleByName(null, name, 'person');
      if (matches.length) {
        duplicateNameBlock(form.querySelector('input'), matches, (p) => goToPerson(ctx, p));
        return;
      }
      const kase = await createCaseOfKind(store, ctx, name, 'person', null);
      markOpened(kase.id);
    },
  });
  wireAddPersonLookup(form, ctx, store);
  slot.appendChild(form);
}

/**
 * "Look up on Wikipedia" inside + Person (her ask, 2026-09-22: "how to add
 * someone from wikipedia directly to people" — until now that record fill
 * (dates, picture, Wikipedia evidence) only lived on Cases' own "+ New").
 * Same search, deliberately smaller than Cases' version: no kind switch
 * (always a person here) and no +family/+works — those pull relatives or a
 * discography INTO a case, and a fresh case here only ever has the one person.
 */
function wireAddPersonLookup(form, ctx, store) {
  const rowEl = form.querySelector('.row');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-ghost btn-sm if-wiki';
  btn.textContent = 'Look up on Wikipedia';
  btn.title = 'Find this person on Wikipedia and fill them in from the record: dates, picture, evidence come with it';
  rowEl.insertBefore(btn, rowEl.querySelector('.if-cancel'));
  const results = document.createElement('div');
  results.className = 'if-wiki-results';
  form.appendChild(results);

  btn.addEventListener('click', async () => {
    const name = form.querySelector('input[type="text"]').value.trim();
    clearInlineNote(btn);
    results.innerHTML = '';
    if (!name) { inlineNote(btn, 'Type the name first.'); form.querySelector('input[type="text"]').focus(); return; }
    btn.disabled = true; btn.textContent = 'Searching…';
    let matches = [];
    try { matches = await searchPeople(name); }
    catch (e) { inlineNote(btn, `Couldn't reach Wikidata: ${e.message}. Are you online?`); }
    btn.disabled = false; btn.textContent = 'Look up on Wikipedia';
    if (!matches.length) { if (!btn.nextElementSibling?.classList.contains('inline-note')) inlineNote(btn, 'No match on Wikidata. Likely a private person; Create makes them by name.'); return; }
    results.innerHTML = '<div class="section-label" style="margin-top:8px">Fill them in from a Wikipedia record</div>';
    for (const m of matches) {
      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = `<div class="main"><div class="title" style="font-size:13px">${m.label}</div><div class="sub">${m.description || 'no description'} · ${m.id}</div></div><span class="chip brass">Create from this ▸</span>`;
      row.addEventListener('click', () => createFromWikidata(m));
      results.appendChild(row);
    }
  });

  async function createFromWikidata(m) {
    // do not allow duplicates — picking a Wikidata result is just as
    // deliberate a "this exact real person" moment as typing their name
    // by hand (her ask, 2026-09-11, widened cross-case)
    const dupes = store.findPeopleByName(null, m.label, 'person');
    if (dupes.length) { duplicateNameBlock(results, dupes, (p) => goToPerson(ctx, p)); return; }
    results.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)" id="ap-progress">Filling them in from Wikidata…</div>';
    const prog = results.querySelector('#ap-progress');
    const kase = await store.createCase({ name: m.label, kind: 'person' });
    markOpened(kase.id);
    await ctx.setCaseId(kase.id);
    const person = await store.createPerson({ case_id: kase.id, display_name: m.label, kind: 'person', wikidata_id: m.id, notes: `Wikidata https://www.wikidata.org/wiki/${m.id}` });
    try { await fillFromWikidata(store, kase.id, person.id, m.id); }
    catch (e) { prog.textContent = `They're added; the record could not be read (${e.message}). Look up again from their profile.`; }
    armNewPersonFlow(person.id);
    ctx.navigate(`#/subject/${person.id}`);
  }
}

// ---- duplicates, anywhere in the app (her ask, 2026-09-11: "lisa is
// duplicated but i dont know how to resolve it," then "the app should not
// allow any duplicates") --------------------------------------------------
// Two people with the same name — a double entry, not a judgement call.
// Grouped by normalised name + kind ACROSS EVERY CASE, not just within
// one: the same real person can turn up twice split across two different
// cases just as easily as twice in one (their own dedicated case, and
// again inside someone else's family case under the same name). The
// oldest is the keeper, every later one gets a merge chip, wherever it
// lives.

/** lower-cased name + kind -> { keepPerson } for every later duplicate, regardless of case. */
function findDuplicatePeople(people) {
  const groups = new Map();
  for (const p of people) {
    const name = (p.display_name || '').trim().toLowerCase();
    if (!name) continue;
    const key = `${name}::${p.kind || 'person'}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const dupOf = new Map(); // person id -> { keepPerson }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
    const [keep, ...rest] = group;
    for (const dup of rest) dupOf.set(dup.id, { keepPerson: keep });
  }
  return dupOf;
}

// A same-name pair that's already recorded as related to each other (a
// father and son sharing a name, say) is almost certainly two distinct
// people, not a double entry — the same real person merged under two rows
// would never carry a relationship to themselves. Adversarial review
// caught this before ship (2026-09-11): merging such a pair silently
// deletes that relationship (mergePerson collapses a->keep, b->keep into a
// self-link and drops it) with no warning that names it. Rather than touch
// the shared merge primitive, a related pair is simply never offered the
// one-tap merge here.
async function hasDirectRelationship(store, aId, bId) {
  const rels = await store.listRelationshipsForPerson(aId);
  return rels.some((r) => r.a_id === bId || r.b_id === bId);
}

/** The merge chip — same look as the Cases page's "Possible duplicate" flag
 * — plus a quieter "Not the same person" beside it, set off by a divider
 * so the two opposite-verdict actions don't invite a mistap: real
 * namesakes exist (a grandfather and grandson can share a name), and
 * dismissing one pair that way can't be undone anywhere in the app, so it
 * gets the same two-tap weight as the merge next to it, not a lighter one.
 * A pair can now span two different cases — say so instead of assuming
 * "this case" when it does. */
function dupFlagHtml(p, dupInfo) {
  const when = fmtDate(dupInfo.keepPerson.created_at);
  const crossCase = p.case_id !== dupInfo.keepPerson.case_id;
  const where = crossCase && dupInfo.keepPerson.case_name ? ` in “${esc(dupInfo.keepPerson.case_name)}”` : ' in this case';
  // "not the same person" is recorded against a case (distinct_pair.case_id
  // is NOT NULL) — with both sides placeless there's no case to hang it on,
  // so that option drops out; merging (which doesn't need one) still shows
  const canFlagDistinct = p.case_id || dupInfo.keepPerson.case_id;
  return `<button type="button" class="chip brass dup-flag" style="border:0;cursor:pointer" title="Merges this entry into the other ${esc(dupInfo.keepPerson.display_name)}${when ? ` (added ${when})` : ''}${where} — every relation, event and evidence link moves over, and this one is removed">Possible duplicate →</button>
    ${canFlagDistinct ? `<button type="button" class="btn btn-ghost btn-sm not-dup" style="border-left:1px solid var(--line);margin-left:2px;padding-left:10px" title="Marks these two as different people, for good — this stops asking about this pair and can't be undone">Not the same person</button>` : ''}`;
}
function wireDupFlag(row, p, dupInfo, store, onChanged) {
  const btn = row.querySelector('.dup-flag');
  if (!btn || !dupInfo) return;
  // Birth years, when known, on the confirm step itself — visible on tap,
  // unlike the chip's hover-only title — so a genuine mismatch (two
  // different Lisas) is catchable before the merge, not after.
  const dupYear = birthYear(p), keepYear = birthYear(dupInfo.keepPerson);
  const years = [dupYear ? `this: b.${dupYear}` : null, keepYear ? `keeping: b.${keepYear}` : null].filter(Boolean).join(' · ');
  const crossCase = p.case_id !== dupInfo.keepPerson.case_id;
  const where = crossCase && dupInfo.keepPerson.case_name ? `, in “${dupInfo.keepPerson.case_name}”` : '';
  twoTapConfirm(btn, {
    confirmLabel: `Merge into the other ${dupInfo.keepPerson.display_name}${where}?${years ? ` (${years})` : ''}`,
    onConfirm: async () => { await store.mergePerson(dupInfo.keepPerson.id, p.id); onChanged(); },
  });
  const notDupBtn = row.querySelector('.not-dup');
  if (notDupBtn) {
    twoTapConfirm(notDupBtn, {
      confirmLabel: 'Sure? Different people, stop asking',
      onConfirm: async () => { await store.markPeopleDistinct(p.case_id || dupInfo.keepPerson.case_id, p.id, dupInfo.keepPerson.id); onChanged(); },
    });
  }
}

// A placeless person (case_id IS NULL — "no case yet") has no profile to
// open, so a tap opens a small rename/remove editor in place instead of
// navigating; picking them into a case happens from that case's own +
// Add person, not from here.
function wirePlacelessEditor(row, p, ctx, onChanged) {
  const { store } = ctx;
  const slot = row.querySelector('.placeless-edit');
  row.addEventListener('click', (e) => {
    if (e.target.closest('button, .inline-form')) return;
    if (slot.children.length) { slot.innerHTML = ''; return; }
    const form = inlineNameForm({
      label: 'Rename',
      value: p.display_name,
      submitLabel: 'Save',
      onSubmit: async (name) => { await store.updatePerson(p.id, { display_name: name }); onChanged(); },
      onCancel: () => { slot.innerHTML = ''; },
    });
    slot.appendChild(form);
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-ghost btn-sm';
    delBtn.style.cssText = 'margin-top:6px;color:var(--red)';
    delBtn.textContent = 'Remove';
    slot.appendChild(delBtn);
    twoTapConfirm(delBtn, {
      confirmLabel: 'Remove them, sure?',
      onConfirm: async () => { await store.softDeletePerson(p.id); onChanged(); },
    });
  });
}

/** One tile: face band · name (· case, when it says something) · tokens · merge flag. */
async function buildPicRow(p, ctx, dupInfo, onChanged) {
  const { store } = ctx;
  const row = document.createElement('div');
  row.className = 'tile';
  const placeless = !p.case_id;
  const sameName = (p.case_name || '').trim().toLowerCase() === (p.display_name || '').trim().toLowerCase();
  row.innerHTML = `
    <div class="pic"></div>
    <div class="main">
      <div class="line"><div class="title">${esc(p.display_name)}</div></div>
      ${placeless ? `<div class="line"><span class="where" title="Not part of a case yet: pick them from Family, an Event or a Series' + Add person">No case yet</span></div>`
        : (!sameName && p.case_name ? `<div class="line"><span class="where" title="The case this person lives in">${esc(p.case_name)}</span></div>` : '')}
      <div class="line"><div class="lm-tokens">${tokensHtml(p, { compact: true })}</div></div>
      ${dupInfo ? `<div class="line foot"><div class="badges">${dupFlagHtml(p, dupInfo)}</div></div>` : ''}
      ${placeless ? `<div class="placeless-edit"></div>` : ''}
    </div>`;
  row.querySelector('.pic').appendChild(await picSegEl(p));
  if (placeless) {
    wirePlacelessEditor(row, p, ctx, onChanged);
  } else {
    row.addEventListener('click', (e) => { if (e.target.closest('button')) return; goToPerson(ctx, p); });
  }
  wireDupFlag(row, p, dupInfo, store, onChanged);
  return row;
}

export async function render(root, ctx) {
  const { store } = ctx;
  // two shelves, never in one list (her plan, 2026-12-30): Celebrities (what she
  // had before) and Known (people she knows; never synced, never looked up)
  const everyone = await store.listAllPeople();
  const shelf = getShelfView();
  const shelfCount = { celebrity: everyone.filter((p) => shelfOf(p) === CELEBRITY).length, known: everyone.filter((p) => shelfOf(p) === KNOWN).length };
  const people = everyone.filter((p) => shelfOf(p) === shelf);
  const missingPhotoCount = people.filter((p) => !p.photo_path && !p.photo_url).length;

  // Zanda-style redesign (her ask, 2026-10-23: "redesign the people page the
  // same way" as the profile / Their Story / tree pages): a header card with
  // a teal edge, count pills, squared uppercase buttons, and filter tabs with
  // count badges (Zanda's "Appointments 13 | Tasks 0") over the tiles.
  const caseCount = new Set(people.filter((p) => p.case_id).map((p) => p.case_id)).size;
  const placelessCount = people.filter((p) => !p.case_id).length;
  const enter = !peopleSeen;
  peopleSeen = true;
  root.innerHTML = `
    <div class="stack zd zd-people${enter ? ' zd-enter' : ''}">
      <div class="zd-head">
        <div class="zd-top">
          <span class="zd-since">${zdIcon('user')}<span><b data-count="${people.length}">${people.length}</b> ${people.length === 1 ? 'person' : 'people'}</span></span>
        </div>
        <div class="zd-who">
          <div class="zd-id">
            <div class="zd-name">People</div>
          </div>
        </div>
        <div class="zd-btns">
          <button class="zb zb-fill" id="new-person-btn">${zdIcon('plus')}Person</button>
          <span class="zd-shelf" id="shelf-switch" role="group" aria-label="Shelf">
            <button class="zb${shelf === CELEBRITY ? ' on' : ''}" data-shelf="celebrity" aria-pressed="${shelf === CELEBRITY}">Celebrities <span class="zd-cnt">${shelfCount.celebrity}</span></button>
            <button class="zb${shelf === KNOWN ? ' on' : ''}" data-shelf="known" aria-pressed="${shelf === KNOWN}" title="People you know. Kept on this laptop: never synced, never looked up online.">Known <span class="zd-cnt">${shelfCount.known}</span></button>
          </span>
          ${missingPhotoCount && shelf === CELEBRITY ? `<button class="zb" id="find-photos-btn" title="Look up a picture on Wikipedia for everyone who doesn't have one">${zdIcon('img')}Find photos <span class="zd-cnt">${missingPhotoCount}</span></button>` : ''}
          ${shelf === CELEBRITY ? `<button class="zb" id="wiki-pack-btn" title="Add the most famous actors, scientists, inventors and founders">${zdIcon('plus')}From Wikipedia</button>` : ''}
          <span class="zd-sp"></span>
          <a class="zb" href="#/fashion">${zdIcon('star')}Fashion</a>
        </div>
      </div>
      <div id="find-photos-slot"></div>
      <div id="new-person-slot"></div>
      <div class="zd-card">
        <div class="tab-strip zd-tabs" id="people-filter"></div>
        <div class="pp-chips" id="people-chips" hidden></div>
        <div class="zd-people-body" id="people-body"></div>
      </div>
    </div>
  `;

  root.querySelector('#shelf-switch').addEventListener('click', (e) => {
    const b = e.target.closest('[data-shelf]');
    if (!b || b.dataset.shelf === shelf) return;
    setShelfView(b.dataset.shelf);
    render(root, ctx);
  });
  root.querySelector('#new-person-btn').addEventListener('click', () => openAddPerson(root.querySelector('#new-person-slot'), ctx));
  const wikiPackBtn = root.querySelector('#wiki-pack-btn');
  if (wikiPackBtn) wikiPackBtn.addEventListener('click', () => openWikiPack(root.querySelector('#new-person-slot'), ctx, () => render(root, ctx)));
  // her own lists, kept in her data folder on this computer (v271): a button per list, only where one is found
  if (wikiPackBtn) myLists().then((lists) => {
    if (!wikiPackBtn.isConnected) return;
    for (const l of [...lists].reverse()) {
      const b = document.createElement('button');
      b.className = 'zb'; b.type = 'button'; b.textContent = `My list: ${l.title}`;
      b.addEventListener('click', () => openMyList(root.querySelector('#new-person-slot'), ctx, l, () => render(root, ctx)));
      wikiPackBtn.after(b);
    }
  }).catch(() => {});
  const findPhotosBtn = root.querySelector('#find-photos-btn');
  if (findPhotosBtn) wireFindPhotos(findPhotosBtn, root.querySelector('#find-photos-slot'), ctx, people, () => render(root, ctx));

  const body = root.querySelector('#people-body');
  if (!people.length) {
    body.appendChild(emptyState({ missing: 'No people yet.', why: 'Create a case about a person and they appear here.', action: '+ Person', onAction: () => openAddPerson(root.querySelector('#new-person-slot'), ctx) }));
    return;
  }
  const dupOf = findDuplicatePeople(people);
  await Promise.all([...dupOf.entries()].map(async ([dupId, info]) => {
    if (await hasDirectRelationship(store, dupId, info.keepPerson.id)) { dupOf.delete(dupId); return; }
    if (store.arePeopleMarkedDistinct(dupId, info.keepPerson.id)) dupOf.delete(dupId);
  }));
  const onChanged = () => render(root, ctx);
  const sorted = [...people].sort((a, b) => (a.display_name || '').localeCompare(b.display_name || '', undefined, { sensitivity: 'base' }));
  // the filter tabs — each with its count; a filter with nobody in it is not shown
  // the Sheet (her ask, 2026-12-30) comes first and is what opens by default;
  // the tile grid is "Faces", as in her mock
  const FILTERS = [
    ['sheet', 'Sheet', () => true],
    ['all', 'Faces', () => true],
    ['dups', 'Possible duplicates', (p) => dupOf.has(p.id)],
    ['nophoto', 'No photo', (p) => !p.photo_path && !p.photo_url],
    ['nocase', 'Not in a case', (p) => !p.case_id],
  ].map(([k, l, fn]) => ({ k, l, fn, n: sorted.filter(fn).length })).filter((f) => f.k === 'all' || f.n);
  // People › Animals (her ask, 2026-12-06): everyone by their Chinese zodiac
  // animal, Rat to Pig, men and women — its own view, not a filter of the tiles
  // 2026-12-31 her "remove excess of features" (Animals not ticked on 12/30): the
  // tab is hidden, the view and its code stay (SHOW_ANIMALS_TAB = one word to bring it back)
  const SHOW_ANIMALS_TAB = false;
  const animalsN = SHOW_ANIMALS_TAB ? animalsCount(people) : 0;
  if (animalsN) FILTERS.push({ k: 'animals', l: 'Animals', fn: () => false, n: animalsN });
  // companies, brands and cryptos with a full founding date read like people on the
  // Sheet: the date as digits, life path, animal and sign (her ask, 2026-12-31)
  const coRows = (await store.listCases()).filter((c) => c.kind === 'company' && shelfOf(c) === shelf && c.founding_date && c.founding_date_precision === 'day')
    .map((c) => ({ id: c.id, display_name: c.name, occupation: c.description || '', birth_date: c.founding_date, birth_precision: 'day' }));
  if (coRows.length) FILTERS.push({ k: 'companies', l: 'Companies', fn: () => false, n: coRows.length });
  let filter = 'sheet';
  try { filter = localStorage.getItem(FILTER_KEY) || 'sheet'; } catch { /* private window */ }
  if (!FILTERS.some((f) => f.k === filter)) filter = 'sheet';
  const tabs = root.querySelector('#people-filter');
  const chips = root.querySelector('#people-chips');
  const paint = async (animate) => {
    // her pick 2026-12-31: three tabs (Sheet, Faces, Companies); the three filters of the faces are small chips inside Faces
    const VIEWS = ['sheet', 'all', 'companies'];
    const inFaces = !VIEWS.includes(filter) || filter === 'all';
    tabs.innerHTML = FILTERS.filter((f) => VIEWS.includes(f.k)).map((f) => `<a href="#/people" data-f="${f.k}" class="${f.k === filter || (f.k === 'all' && inFaces) ? 'active' : ''}">${f.l}${f.k === 'companies' ? ` <span class="zd-cnt">${f.n}</span>` : ''}</a>`).join('');
    const chipFs = FILTERS.filter((f) => !VIEWS.includes(f.k));
    chips.hidden = !inFaces || !chipFs.length;
    chips.innerHTML = chipFs.map((f) => `<button type="button" class="sh-chip${f.k === filter ? ' on' : ''}" data-f="${f.k === filter ? 'all' : f.k}" aria-pressed="${f.k === filter}">${f.l} ${f.n}</button>`).join('');
    // the Sheet gets the whole screen: the big header card shrinks to one slim row
    root.querySelector('.zd-people').classList.toggle('zd-sheetmode', filter === 'sheet' || filter === 'companies');
    if (filter === 'companies') { renderSheet(body, coRows, { occLabel: 'Kind', onOpen: (c) => ctx.setCaseId(c.id).then(() => ctx.navigate('#/company')) }); return; }
    if (filter === 'animals') { await renderAnimals(body, ctx, { animate }); return; }
    if (filter === 'sheet') { renderSheet(body, sorted, { onOpen: (p) => goToPerson(ctx, p) }); return; }
    const shown = sorted.filter(FILTERS.find((f) => f.k === filter).fn);
    // every tile is built (faces decoded) before any of them is shown
    const list = document.createElement('div');
    list.className = `tile-grid${animate ? ' zd-tiles-in' : ''}`;
    // thousands of people: 120 faces at a time, the rest on a tap (2026-12-31)
    const PAGE = 120;
    let drawn = 0;
    const addPage = async () => {
      const next = await Promise.all(shown.slice(drawn, drawn + PAGE).map((p) => buildPicRow(p, ctx, dupOf.get(p.id), onChanged)));
      next.forEach((r, i) => { r.style.setProperty('--i', String(Math.min(i, 24))); list.appendChild(r); });
      drawn += next.length;
      body.querySelector('.pp-more')?.remove();
      if (drawn < shown.length) {
        const more = document.createElement('button');
        more.type = 'button'; more.className = 'btn btn-ghost pp-more';
        more.textContent = `Show ${Math.min(PAGE, shown.length - drawn)} more (${shown.length - drawn} left)`;
        more.addEventListener('click', addPage);
        body.appendChild(more);
      }
      tiltTiles(list);
      return next;
    };
    body.replaceChildren(list);
    const rows = await addPage();
    // once they've landed, the arrival class goes so hover and tilt glide again
    if (animate) setTimeout(() => list.classList.remove('zd-tiles-in'), 1200 + Math.min(rows.length, 24) * 32);
  };
  const onPick = async (e) => {
    const a = e.target.closest('[data-f]');
    if (!a) return;
    e.preventDefault();
    if (a.dataset.f === filter || (a.dataset.f === 'all' && a.closest('#people-filter') && filter === 'all')) return;
    filter = a.dataset.f;
    try { localStorage.setItem(FILTER_KEY, filter); } catch { /* private window */ }
    // the old tiles drop away before the new ones rise in
    const old = body.querySelector('.tile-grid');
    if (old && !calm()) { old.classList.add('pp-out'); await new Promise((r) => setTimeout(r, 170)); }
    paint(true);
  };
  tabs.addEventListener('click', onPick);
  chips.addEventListener('click', onPick);
  await paint(enter);
  if (enter) countUp(root);
}

// Lively People page (her ask, 2026-10-23: "make the people page more lively
// with animations"): the header numbers count up once per visit, tiles tilt
// toward a mouse with a light over the photo (same as the dashboard's tiles).
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function countUp(root) {
  const page = root.querySelector('.zd-people');
  if (page) countUpIn(page);
}
function tiltTiles(list) {
  if (calm() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  list.querySelectorAll('.tile').forEach((tile) => {
    tile.addEventListener('pointermove', (e) => {
      const r = tile.getBoundingClientRect();
      tile.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 8}deg`);
      tile.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 8}deg`);
      tile.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    });
    tile.addEventListener('pointerleave', () => { tile.style.removeProperty('--rx'); tile.style.removeProperty('--ry'); });
  });
}
