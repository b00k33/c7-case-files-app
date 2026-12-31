// Cases — the home screen (her redesign, 2026-09-02, 28 answers). The list
// IS the home: most recently opened first, tap to go straight in (a
// person-case opens the person's profile; a family-case its overview).
// Tiles since 2026-09-13 (synth22, "i dont like row display"; the picture
// rows of 2026-09-08 before them): a responsive grid of picture tiles —
// face · name · the three tokens of the person it is about (life path,
// animal, sign); attention chips stay ("N to review →", "N open", images,
// possible duplicate); Import and ⋯ stay; no kind or count text. One shape
// for the phone and the desktop — the grid just fits more tiles per row on
// a wider screen.
import { emptyState } from '../indicators.js';
import { inlineNameForm, twoTapConfirm, inlineNote, clearInlineNote, duplicateNameBlock, zdIcon } from '../ui.js';
import { getShelfView, setShelfView, shelfOf, CELEBRITY, KNOWN } from '../privacy.js';
import { autoCaseName } from '../names.js';
import { resolveAssetUrl, preloadImage } from '../assets.js';
import { tokensHtml } from '../lifemap.js';
import { CASE_KINDS, createCaseOfKind, isPersonKind } from './dashboard.js';
import { armNewPersonFlow } from '../new-person-flow.js';
import { searchPeople, fillFromWikidata, insertFamily } from '../lookup.js';
import { fetchWorks, addWorks, fetchInstallments, addInstallments } from '../works.js';
import { fetchCompanyFacts, applyCompanyFacts, summarizeCompanyFacts } from '../company-facts.js';

const OPENED_KEY = 'c7-case-opened'; // { caseId: timestamp } — per device, that's fine

// the "⋯" menu's kind-switcher offers the two kinds a case ISN'T, each one
// click away — a cycle button hid "event" a click deep behind "family" for
// any case starting as a person (2026-09-04, her screenshot)
const KIND_LABEL = { person: 'a person case', family: 'a family case', event: 'an event case', series: 'a series case', company: 'a business case' };
const otherKinds = (kind) => Object.keys(KIND_LABEL).filter((k) => k !== (KIND_LABEL[kind] ? kind : 'person'));

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function openedMap() {
  try { return JSON.parse(localStorage.getItem(OPENED_KEY) || '{}'); } catch (_) { return {}; }
}
export function markOpened(caseId) {
  const m = openedMap();
  m[caseId] = Date.now();
  localStorage.setItem(OPENED_KEY, JSON.stringify(m));
}

/** The person a person-case is about: named like the case, else the first one created (relatives come later). */
export function subjectOf(kase, people) {
  if (!people.length) return null;
  const name = kase.name.trim().toLowerCase();
  return people.find((p) => p.display_name.trim().toLowerCase() === name)
    || [...people].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0];
}

/** Go into a case: person-case → the person's profile; family (or several people) → family overview; event → its own overview. */
export async function openCase(ctx, kase) {
  markOpened(kase.id);
  await ctx.setCaseId(kase.id);
  if (kase.kind === 'event') { ctx.navigate('#/event'); return; }
  if (kase.kind === 'series') { ctx.navigate('#/series'); return; }
  if (kase.kind === 'company') { ctx.navigate('#/company'); return; }
  const people = await ctx.store.listPeople(kase.id);
  if (kase.kind === 'family' || (kase.kind !== 'person' && people.length > 1)) { ctx.navigate('#/family'); return; }
  let p = subjectOf(kase, people);
  if (!p) {
    // do not allow duplicates (her ask, 2026-09-11, widened to cross-case)
    // — an empty person-case (its own subject merged away, say) used to
    // silently invent a fresh placeholder person here with zero check; if
    // that exact name already exists elsewhere, open the real one instead
    const matches = ctx.store.findPeopleByName(null, kase.name, 'person');
    if (matches.length) {
      const m = matches[0];
      markOpened(m.case_id);
      await ctx.setCaseId(m.case_id);
      ctx.navigate(`#/subject/${m.id}`);
      return;
    }
    p = await ctx.store.createPerson({ case_id: kase.id, display_name: kase.name, kind: 'person' });
  }
  ctx.navigate(`#/subject/${p.id}`);
}

/** Straight to what's waiting: a person-case's queue opens as the Review tab on the person, so she stays in their file. */
export async function openReview(ctx, kase, sum) {
  markOpened(kase.id);
  await ctx.setCaseId(kase.id);
  const p = isPersonKind(kase.kind) ? subjectOf(kase, sum ? sum.people : await ctx.store.listPeople(kase.id)) : null;
  ctx.navigate(p ? `#/subject/${p.id}/review` : '#/review');
}

/**
 * Converting a case to Event drops its auto-created "subject" person if it
 * still looks untouched — her call on World War 1 (2026-09-04): keep the
 * case and its evidence, but the placeholder person that only ever existed
 * to give a person-case a profile has no reason to survive the switch.
 */
async function dropPlaceholderPerson(store, kase) {
  const people = await store.listPeople(kase.id);
  if (people.length !== 1) return;
  const p = people[0];
  const blank = !p.birth_date && !p.death_date && !p.notes && !p.photo_path && !p.photo_url && !p.wikidata_id && !p.occupation && !p.nationality;
  if (blank && p.display_name.trim().toLowerCase() === kase.name.trim().toLowerCase()) await store.softDeletePerson(p.id);
}

function initials(name) { return name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(); }

/**
 * "Look up on Wikipedia" inside the + New form (her ask, 2026-09-04): search
 * the typed name, show the matches, and "Create from this" makes the case
 * AND the person, filled straight from Wikidata — dates, birthplace,
 * nationality, picture, Wikipedia evidence — with an optional "+ family"
 * that brings the relatives in, then lands on the profile. Same machinery
 * as the family page's batch add; Create alone still makes a bare case.
 */
function wireCaseLookup(form, ctx, store) {
  const rowEl = form.querySelector('.row');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-ghost btn-sm if-wiki';
  btn.textContent = 'Look up on Wikipedia';
  btn.title = 'Find this on Wikipedia and create the case from the record — dates, picture, evidence come with it';
  rowEl.insertBefore(btn, rowEl.querySelector('.if-cancel'));
  const results = document.createElement('div');
  results.className = 'if-wiki-results';
  form.appendChild(results);
  // this searches Wikidata for a person — no fit for "a major event" (2026-09-04)
  const kindSelect = form.querySelector('.if-choice');
  const syncWikiVisibility = () => {
    const isEvent = kindSelect?.value === 'event';
    btn.style.display = isEvent ? 'none' : '';
    if (isEvent) results.innerHTML = '';
  };
  kindSelect?.addEventListener('change', syncWikiVisibility);
  syncWikiVisibility();

  btn.addEventListener('click', async () => {
    const name = form.querySelector('input[type="text"]').value.trim();
    clearInlineNote(btn);
    results.innerHTML = '';
    if (!name) { inlineNote(btn, 'Type the name first.'); form.querySelector('input[type="text"]').focus(); return; }
    btn.disabled = true; btn.textContent = 'Searching…';
    let matches = [];
    try { matches = await searchPeople(name); }
    catch (e) { inlineNote(btn, `Couldn't reach Wikidata — ${e.message}. Are you online?`); }
    btn.disabled = false; btn.textContent = 'Look up on Wikipedia';
    if (!matches.length) { if (!btn.nextElementSibling?.classList.contains('inline-note')) inlineNote(btn, 'No match on Wikidata — likely a private person; Create makes the case by name.'); return; }
    const isSeries = kindSelect?.value === 'series';
    const isCompany = kindSelect?.value === 'company';
    results.innerHTML = `
      <div class="row wrap" style="gap:12px;margin-top:8px;align-items:center">
        <span class="section-label">Create the case from a Wikipedia record</span>
        ${isSeries || isCompany ? '' : '<label class="row" style="gap:4px;font-size:12px;color:var(--text-3);align-items:center"><input type="checkbox" class="if-family"> + family — their relatives too, like Insert family</label>'}
        ${isCompany
          ? '<label class="row" style="gap:4px;font-size:12px;color:var(--text-3);align-items:center"><input type="checkbox" checked disabled> + founding details — date, location and founders, pulled straight from Wikidata</label>'
          : `<label class="row" style="gap:4px;font-size:12px;color:var(--text-3);align-items:center"><input type="checkbox" class="if-works" checked${isSeries ? ' disabled' : ''}> ${isSeries ? '+ installments — every book or film in the series, pulled straight from Wikidata' : '+ works — albums, EPs, singles and songs with release dates (for a musician)'}</label>`}
      </div>`;
    for (const m of matches) {
      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = `<div class="main"><div class="title" style="font-size:13px">${m.label}</div><div class="sub">${m.description || 'no description'} · ${m.id}</div></div><span class="chip brass">Create from this ▸</span>`;
      row.addEventListener('click', () => createFromWikidata(m));
      results.appendChild(row);
    }
  });

  async function createFromWikidata(m) {
    const kind = form.querySelector('.if-choice')?.value || 'person';
    // do not allow duplicates (her ask, 2026-09-11, widened to cross-case)
    // — picking a Wikidata result is just as deliberate a "this exact real
    // person" moment as typing their name by hand; check before creating
    // the case, not after, so a match doesn't leave an orphaned case behind
    if (kind === 'person') {
      const matches = store.findPeopleByName(null, m.label, 'person');
      if (matches.length) {
        duplicateNameBlock(results, matches, (p) => {
          markOpened(p.case_id);
          ctx.setCaseId(p.case_id).then(() => ctx.navigate(`#/subject/${p.id}`));
        });
        return;
      }
    }
    const worldCheck = form.querySelector('.if-fictional');
    const world = worldCheck?.checked ? (form.querySelector('.if-world').value.trim() || 'Fictional') : null;
    results.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)" id="cw-progress">Creating the case…</div>';
    const prog = results.querySelector('#cw-progress');

    // a series case isn't about a person — no subject to create, no + family;
    // the franchise's own Wikidata item lives on the case, and every
    // installment is pulled and saved straight away (her call, 2026-09-21:
    // "i want only auto pulling" — no manual entry, no review step)
    if (kind === 'series') {
      const kase = await store.createCase({ name: m.label, kind, world, wikidata_id: m.id });
      await ctx.setCaseId(kase.id);
      markOpened(kase.id);
      try {
        prog.textContent = 'Reading the installments from Wikidata…';
        const list = await fetchInstallments(m.id, (msg) => { prog.textContent = `Reading the installments from Wikidata — ${msg}`; });
        const r = await addInstallments(store, kase.id, list, (msg) => { prog.textContent = `Adding installments… ${msg}`; });
        sessionStorage.setItem('c7-pi-result', `${r.added} installment${r.added === 1 ? '' : 's'} added from Wikidata${r.undated ? ` (${r.undated} without a date)` : ''}.`);
      } catch (e) { prog.textContent = `The case is made; the installments could not be read (${e.message}). + Installments again from the series page.`; }
      ctx.navigate('#/series');
      return;
    }

    // a company case isn't about a person either — no subject, no + family;
    // founding date, founding location and founder(s) are pulled and filled
    // straight away (mirrors the series case above; see company-facts.js
    // for what Wikidata does and doesn't cleanly give)
    if (kind === 'company') {
      const kase = await store.createCase({ name: m.label, kind, world, wikidata_id: m.id });
      await ctx.setCaseId(kase.id);
      markOpened(kase.id);
      try {
        prog.textContent = 'Reading founding details from Wikidata…';
        const facts = await fetchCompanyFacts(m.id);
        const r = await applyCompanyFacts(store, kase, facts);
        sessionStorage.setItem('c7-pi-result', summarizeCompanyFacts(r));
      } catch (e) { prog.textContent = `The case is made; founding details could not be read (${e.message}). Check Wikidata again from the company page.`; }
      ctx.navigate('#/company');
      return;
    }

    const family = !!form.querySelector('.if-family')?.checked;
    const works = !!form.querySelector('.if-works')?.checked;
    const kase = await store.createCase({ name: m.label, kind, world });
    await ctx.setCaseId(kase.id);
    markOpened(kase.id);
    const person = await store.createPerson({ case_id: kase.id, display_name: m.label, kind: 'person', wikidata_id: m.id, notes: `Wikidata https://www.wikidata.org/wiki/${m.id}` });
    prog.textContent = 'Filling in from Wikidata — dates, picture, evidence…';
    try { await fillFromWikidata(store, kase.id, person.id, m.id); }
    catch (e) { prog.textContent = `The case is made; the record could not be read (${e.message}). Look up again from the profile.`; }
    if (family) {
      try { await insertFamily(store, kase.id, person.id, m.id, (msg) => { prog.textContent = `Inserting family… ${msg}`; }); }
      catch (e) { prog.textContent = `Family could not be read (${e.message}) — Insert family again from the profile.`; }
    }
    if (works) {
      try {
        prog.textContent = 'Reading their works from Wikidata — up to a minute for a long catalogue…';
        // duets / covers, dates before the career started, and compilations wait for the profile's picker, where they can be ticked
        const list = (await fetchWorks(m.id, (msg) => { prog.textContent = `Reading their works from Wikidata — ${msg}`; })).filter((w) => !w.shared && !w.suspect && !w.compilation);
        const r = await addWorks(store, kase.id, person.id, list, (msg) => { prog.textContent = `Adding works… ${msg}`; });
        sessionStorage.setItem('c7-pi-result', `${r.added} work${r.added === 1 ? '' : 's'} added from Wikidata${r.undated ? ` (${r.undated} without a release date)` : ''}.`);
      } catch (e) { prog.textContent = `Works could not be read (${e.message}) — + Works again from the profile.`; }
    }
    if (kind !== 'family') armNewPersonFlow(person.id);
    ctx.navigate(kind === 'family' ? '#/family' : `#/subject/${person.id}`);
  }
}

/**
 * One tile picture segment: a person's own photo, full-bleed and cropped to
 * the top (a portrait photo centre-cropped loses the head — the top of a
 * face is what identifies someone, her live feedback on the first version
 * of this), or — no photo — a solid block carrying their initials at a
 * scale that actually fills the space, same idea "Look, a picture of the
 * person" always intended, just no longer a small circle lost in a big
 * band (her ask, 2026-09-13: "the image is too small").
 */
async function picSegEl(person) {
  const el = document.createElement('div');
  el.className = 'seg';
  el.innerHTML = `<span class="initials">${initials(person.display_name)}</span>`;
  const src = person.photo_path ? await resolveAssetUrl(person.photo_path, 'image/jpeg') : person.photo_url;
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

function markSegEl(name) {
  const el = document.createElement('div');
  el.className = 'seg';
  el.innerHTML = `<span class="initials">${initials(name)}</span>`;
  return el;
}

/**
 * The ⋯ menu — rename, kind-switch, duplicates, delete — one implementation
 * for the row (it used to serve a card and a table row too).
 */
function wireCaseMenu(menuBtn, slot, c, ctx, store, onChanged) {
  menuBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (slot.children.length) { slot.innerHTML = ''; return; }
    const dups = await store.findDuplicates(c.id);
    const flagged = dups.people.length ? `${dups.people.length} same-name ${dups.people.length === 1 ? 'person' : 'people'} (${dups.people.map((p) => p.name).join(', ')}) — resolve them from People` : '';
    slot.innerHTML = `
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn btn-ghost btn-sm m-rename">Rename</button>
        ${otherKinds(c.kind).map((k) => `<button class="btn btn-ghost btn-sm m-kind" data-kind="${k}">Make it ${KIND_LABEL[k]}</button>`).join('')}
        <button class="btn btn-ghost btn-sm m-fiction">${c.world ? 'Edit the world' : 'Mark as fiction'}</button>
        ${c.world ? '<button class="btn btn-ghost btn-sm m-real">Mark as real</button>' : ''}
        ${isPersonKind(c.kind) ? '<button class="btn btn-ghost btn-sm m-to-people" title="Keeps everything on her — Evidence, Questions, Board — just stops showing her as her own case; find her from People instead">Move to People</button>' : ''}
        ${dups.total ? `<button class="btn btn-ghost btn-sm m-dups" style="color:var(--brass)">Clean up duplicates · ${dups.total}</button>` : ''}
        <button class="btn btn-ghost btn-sm m-delete" style="color:var(--text-3)">Delete case</button>
      </div>
      ${dups.total || flagged ? `<div class="mono" style="font-size:11px;color:var(--text-3);margin-top:6px">${[dups.claims.length ? `${dups.claims.length} claim${dups.claims.length === 1 ? '' : 's'}` : null, dups.evidenceCount ? `${dups.evidenceCount} evidence item${dups.evidenceCount === 1 ? '' : 's'} (same link)` : null, flagged || null].filter(Boolean).join(' · ')}</div>` : ''}`;
    twoTapConfirm(slot.querySelector('.m-delete'), {
      confirmLabel: 'Really delete this case?',
      onConfirm: async () => { await store.softDeleteCase(c.id); if (c.id === ctx.caseId) await ctx.setCaseId(null); onChanged(); },
    });
    if (dups.total) {
      twoTapConfirm(slot.querySelector('.m-dups'), {
        confirmLabel: `Really remove ${dups.total}?`,
        onConfirm: async () => { await store.removeDuplicates(c.id); onChanged(); },
      });
    }
    slot.querySelector('.m-rename').addEventListener('click', () => {
      slot.innerHTML = '';
      // names (2026-09-13): capitalised the moment she saves a rename, same rule as typing one in
      slot.appendChild(inlineNameForm({ value: c.name, submitLabel: 'Save', onSubmit: async (name) => { await store.updateCase(c.id, { name: autoCaseName(name) }); onChanged(); } }));
    });
    for (const btn of slot.querySelectorAll('.m-kind')) {
      btn.addEventListener('click', async () => {
        const kind = btn.dataset.kind;
        await store.updateCase(c.id, { kind });
        if (kind === 'event' || kind === 'company') await dropPlaceholderPerson(store, c);
        onChanged();
      });
    }
    // fiction after the fact (2026-09-08, "where can i save him as fiction?").
    // The tick box in "+ New" was the only way in, and case_file.world was
    // written at creation and never again — so a case made as real research
    // could never become a made-up world. It sits beside the kind switches
    // because it answers the same question: what IS this case?
    slot.querySelector('.m-fiction').addEventListener('click', () => {
      slot.innerHTML = '';
      slot.appendChild(inlineNameForm({
        label: 'Which made-up world is this? Leave it as Fictional if the world has no name.',
        value: c.world || 'Fictional',
        placeholder: 'World: Harry Potter',
        submitLabel: 'Save',
        onSubmit: async (world) => { await store.updateCase(c.id, { world }); onChanged(); },
      }));
    });
    slot.querySelector('.m-real')?.addEventListener('click', async () => {
      await store.updateCase(c.id, { world: null });
      onChanged();
    });
    // "move people from cases to people" (her ask, 2026-09-22, on a thin
    // person-kind case like Erika Kirk's) — nothing is deleted or
    // reassigned: the case and everything on it (Evidence, Questions,
    // Board) stays exactly as it is, it just stops being its own tile
    // here. Reversible from the person's own profile ("Move back to
    // Cases"), since a hidden case has no tile here to undo it from.
    slot.querySelector('.m-to-people')?.addEventListener('click', async () => {
      await store.updateCase(c.id, { hidden: 1 });
      onChanged();
    });
  });
}

function wireImportBtn(btn, c, ctx, store) {
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    markOpened(c.id); await ctx.setCaseId(c.id);
    const people = await store.listPeople(c.id);
    const subject = c.kind !== 'family' && c.kind !== 'series' ? subjectOf(c, people) : null;
    // a person's Import is the profile's own Paste now (her 2026-10-29 pick)
    if (subject) sessionStorage.setItem('c7-open-add', 'paste');
    ctx.navigate(subject ? `#/subject/${subject.id}` : '#/import');
  });
}

/**
 * Same-named person-cases, cross-case (her screenshot, 2026-09-06: two
 * "Michael Jackson" cases side by side) — the per-case "Clean up
 * duplicates" menu only ever looked inside its own case, so it could never
 * see this. Grouped by the subject's name (or the case's own name, for a
 * case with no people yet); the oldest case is the keeper, every later one
 * gets a "Possible duplicate of …" flag whose tap merges it in.
 */
function findDuplicateCases(withSums) {
  const groups = new Map(); // lower-cased subject name -> [{ c, sum, subject }]
  for (const item of withSums) {
    if (item.c.kind !== 'person') continue;
    const subject = subjectOf(item.c, item.sum.people);
    const name = (subject?.display_name || item.c.name).trim().toLowerCase();
    if (!name) continue;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ ...item, subject });
  }
  const dupOf = new Map(); // caseId -> { keepCase, keepPersonId, dupPersonId }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => (a.c.created_at || '').localeCompare(b.c.created_at || ''));
    const [keep, ...rest] = group;
    for (const dup of rest) {
      dupOf.set(dup.c.id, { keepCase: keep.c, keepPersonId: keep.subject?.id || null, dupPersonId: dup.subject?.id || null });
    }
  }
  return dupOf;
}

/** The "possible duplicate" badge — merges on a two-tap confirm. */
function dupFlagHtml(dupInfo) {
  return `<button type="button" class="chip brass dup-flag" style="border:0;cursor:pointer" title="Merges everything on this case into ${esc(dupInfo.keepCase.name)} and removes this one">Possible duplicate of ${esc(dupInfo.keepCase.name)} →</button>`;
}
function wireDupFlag(el, dupCaseId, dupInfo, store, onChanged) {
  const btn = el.querySelector('.dup-flag');
  if (!btn || !dupInfo) return;
  twoTapConfirm(btn, {
    confirmLabel: `Merge into ${dupInfo.keepCase.name}?`,
    onConfirm: async () => { await store.mergeCase(dupInfo.keepCase.id, dupCaseId, dupInfo.keepPersonId, dupInfo.dupPersonId); onChanged(); },
  });
}

/**
 * One tile: a picture band on top (a person's face, up to three of a
 * family's, or the violet Event mark), then the name, the subject's three
 * tokens, attention chips, and Import · ⋯ on the last line. The tile itself
 * opens the case; every chip that counts something opens the things it
 * counts (her tile mock, synth22, 2026-09-13 — replaces the picture row).
 */
async function buildPicRow(c, sum, ctx, store, onChanged, dupInfo) {
  const row = document.createElement('div');
  row.className = 'tile';
  const subject = c.kind === 'event' || c.kind === 'series' ? null : subjectOf(c, sum.people);
  // a real, explicit person-kind case keeps its original, count-independent
  // behaviour; a legacy/unrecognized kind (schema's old 'research' default)
  // only counts as person-shaped here when there's genuinely just the one
  // person — a real multi-person family stuck on that old kind shouldn't
  // show one person's own tokens as if the tile were about them alone
  const tokensOk = c.kind === 'person' || (isPersonKind(c.kind) && sum.people.length <= 1);
  const tokens = tokensOk && subject ? tokensHtml(subject, { compact: true }) : '';
  row.innerHTML = `
    <div class="pic"></div>
    <div class="main">
      <div class="line">
        <div class="title">${esc(c.name)}</div>
        ${c.world ? `<span class="world" title="Not a real-world case">${esc(c.world === 'Fictional' ? 'Fictional' : c.world)}</span>` : ''}
      </div>
      <div class="line"><div class="lm-tokens">${tokens}</div></div>
      <div class="line foot">
        <div class="badges"></div>
        <div class="actions"><button class="btn btn-ghost btn-sm import-btn">Import</button><button class="btn btn-ghost btn-sm menu-btn" title="Rename · change kind · delete">⋯</button></div>
      </div>
      <div class="menu-slot"></div>
    </div>
  `;
  // picture: full-bleed — the person's own photo (or up to three family
  // photos side by side), or the violet Event mark, filling the whole band
  // (her ask, 2026-09-13: "the image is too small" — the old round face
  // sat small and lost inside this same band; a family of three now gets
  // a strip, one segment per person, rather than three overlapping circles
  // that had no full-bleed equivalent)
  const pic = row.querySelector('.pic');
  if (c.kind === 'event') {
    pic.classList.add('event');
    pic.appendChild(markSegEl(c.name));
  } else if (c.kind === 'series') {
    pic.classList.add('series');
    pic.appendChild(markSegEl(c.name));
  } else {
    const faces = c.kind === 'family' ? sum.people.slice(0, 3) : (subject ? [subject] : []);
    if (!faces.length) pic.appendChild(markSegEl(c.name));
    else { if (faces.length > 1) pic.classList.add('multi'); for (const p of faces) pic.appendChild(await picSegEl(p)); }
  }
  // attention chips only when there is something — each one a door
  const badges = row.querySelector('.badges');
  if (sum.toReview) badges.innerHTML += `<span class="chip brass rv-open" title="Tap to review them">${sum.toReview} to review →</span>`;
  if (sum.inbox) badges.innerHTML += `<span class="chip inbox-open" title="Images waiting for a title and a person — tap to sort them">${sum.inbox} image${sum.inbox === 1 ? '' : 's'} →</span>`;
  if (sum.questions) badges.innerHTML += `<span class="chip q-open" title="Open questions — tap to see them">${sum.questions} open</span>`;
  if (dupInfo) badges.innerHTML += dupFlagHtml(dupInfo);

  row.addEventListener('click', (e) => { if (e.target.closest('button, .menu-slot, .inline-form, .q-open, .rv-open, .inbox-open')) return; openCase(ctx, c); });
  row.querySelector('.q-open')?.addEventListener('click', async () => { markOpened(c.id); await ctx.setCaseId(c.id); ctx.navigate('#/questions'); });
  row.querySelector('.rv-open')?.addEventListener('click', () => openReview(ctx, c, sum));
  row.querySelector('.inbox-open')?.addEventListener('click', async () => { markOpened(c.id); await ctx.setCaseId(c.id); ctx.navigate('#/inbox'); });
  wireImportBtn(row.querySelector('.import-btn'), c, ctx, store);
  wireCaseMenu(row.querySelector('.menu-btn'), row.querySelector('.menu-slot'), c, ctx, store, onChanged);
  wireDupFlag(row, c.id, dupInfo, store, onChanged);
  return row;
}

/**
 * The dashboard's movement (her ask, 2026-10-23: "make the dashboard more
 * lively with animations"): the numbers count up from 0 as she arrives
 * (once per visit — `dashSeen`, reset when she leaves — never on a redraw),
 * and each tile tilts a little toward the pointer on a mouse or pen. A
 * reduced-motion setting turns both off.
 */
let dashSeen = false;
window.addEventListener('hashchange', () => { if (!/^#\/?(cases)?$/.test(location.hash)) dashSeen = false; });
function liveliness(root) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const arriving = !dashSeen;
  dashSeen = true;
  const dash = root.querySelector('.zd-dash');
  if (dash && arriving && !calm) { dash.classList.add('dash-in'); setTimeout(() => dash.classList.remove('dash-in'), 2600); } // one-shot: off again so the tilt and hover own the tiles
  if (arriving && !calm) {
    root.querySelectorAll('[data-count]').forEach((el, k) => {
      const to = +el.dataset.count;
      if (!to) return;
      const t0 = performance.now() + k * 90, dur = 700 + Math.min(to, 40) * 12;
      el.textContent = '0';
      const step = (now) => {
        const p = Math.min(1, Math.max(0, (now - t0) / dur));
        el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      setTimeout(() => { el.textContent = String(to); }, dur + k * 90 + 600); // the real number always lands, even if the tab was hidden mid-count
    });
  }
  if (calm || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  root.querySelectorAll('.zd-dash .tile').forEach((tile) => {
    tile.addEventListener('pointermove', (e) => {
      const r = tile.getBoundingClientRect();
      tile.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 7}deg`);
      tile.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 7}deg`);
      tile.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    });
    tile.addEventListener('pointerleave', () => { tile.style.removeProperty('--rx'); tile.style.removeProperty('--ry'); });
  });
}

export async function render(root, ctx) {
  const { store } = ctx;
  const opened = openedMap();
  const allCases = (await store.listCases()).filter((c) => c.kind !== 'fun' && !c.hidden);
  const shelf = getShelfView();
  const countOn = (s) => allCases.filter((c) => c.kind !== 'person' && shelfOf(c) === s).length;
  const shelfCount = { celebrity: countOn(CELEBRITY), known: countOn(KNOWN) };
  // her word, 2026-12-31: "no single people in cases". A case about one person is
  // not listed here (nothing is changed on it): the person is on the People page.
  const groupCases = allCases.filter((c) => c.kind !== 'person');
  const cases = groupCases.filter((c) => shelfOf(c) === shelf);
  // a thousand companies would swamp this page: it shows the 24 opened most recently,
  // the whole list is on People › Companies (2026-12-31)
  const CO_CAP = 24;
  const coAll = cases.filter((c) => c.kind === 'company');
  const coKeep = new Set([...coAll].sort((a, b) => (opened[b.id] || Date.parse(b.updated_at) || 0) - (opened[a.id] || Date.parse(a.updated_at) || 0)).slice(0, CO_CAP).map((c) => c.id));
  const faAll = cases.filter((c) => c.kind === 'family');
  // families: the ones she has opened first, then her older ones, so thousands of new Wikipedia families never push hers out
  const famRank = (c) => opened[c.id] || (1e12 - (Date.parse(c.created_at) || 0)) / 1e3;
  const faKeep = new Set([...faAll].sort((a, b) => famRank(b) - famRank(a)).slice(0, CO_CAP).map((c) => c.id));
  const tiled = cases.filter((c) => (c.kind !== 'company' || coKeep.has(c.id)) && (c.kind !== 'family' || faKeep.has(c.id)));
  const withSums = await Promise.all(tiled.map(async (c) => ({ c, sum: await store.caseSummary(c.id) })));
  const dupOf = findDuplicateCases(withSums);
  // most recently opened first — the one she was just in is at the top
  const lastOpened = (c) => (c.kind === 'family' ? famRank(c) : opened[c.id] || Date.parse(c.updated_at) || 0);
  withSums.sort((a, b) => lastOpened(b.c) - lastOpened(a.c));

  // an explicit person-kind case counts regardless of how many people ended
  // up in it (original behaviour, untouched). The bulk button acts on every
  // match with one click and no per-case review, unlike the single-case menu
  // button above — so a legacy/unrecognized kind only counts here when the
  // case genuinely has just the one person, not when it's really a
  // multi-person family stuck on the schema's old default
  const personCases = withSums.filter(({ c, sum }) => c.kind === 'person' || (isPersonKind(c.kind) && sum.people.length <= 1)).map(({ c }) => c);
  // the Zanda-style header card (2026-10-23, "do it for all pages"): the same
  // teal-edged card as People, with the count pill and squared buttons
  const kindCount = (k) => withSums.filter(({ c }) => c.kind === k).length;
  // what is waiting on her across every case (2026-10-23, "make the dashboard more
  // lively") — three pills whose numbers count up as the page opens
  const waiting = withSums.reduce((t, { sum }) => ({ review: t.review + (sum.toReview || 0), inbox: t.inbox + (sum.inbox || 0), questions: t.questions + (sum.questions || 0) }), { review: 0, inbox: 0, questions: 0 });
  root.innerHTML = `
    <div class="stack zd-dash">
      <div class="zd-head">
        <div class="zd-top"><span class="zd-since">${zdIcon('brief')}<span><b data-count="${cases.length}">${cases.length}</b> case${cases.length === 1 ? '' : 's'}</span></span></div>
        <div class="zd-who"><div class="zd-id">
          <div class="zd-name">Cases</div>
          <div class="zd-meta">
            ${kindCount('family') ? `<span>${zdIcon('tree')}${kindCount('family')} famil${kindCount('family') === 1 ? 'y' : 'ies'}</span>` : ''}
            ${kindCount('event') ? `<span>${zdIcon('cal')}${kindCount('event')} event${kindCount('event') === 1 ? '' : 's'}</span>` : ''}
            ${kindCount('series') ? `<span>${zdIcon('star')}${kindCount('series')} series</span>` : ''}
            ${kindCount('company') ? `<span>${zdIcon('brief')}${kindCount('company')} compan${kindCount('company') === 1 ? 'y' : 'ies'}</span>` : ''}
            ${personCases.length ? `<span>${zdIcon('user')}${personCases.length} about one person</span>` : ''}
          </div>
        </div></div>
        <div class="zd-stats dash-waiting">
          <span class="zd-stat${waiting.review ? ' hot' : ''}">${zdIcon('check')}<span><b data-count="${waiting.review}">${waiting.review}</b> to review</span></span>
          <span class="zd-stat${waiting.inbox ? ' hot' : ''}">${zdIcon('img')}<span><b data-count="${waiting.inbox}">${waiting.inbox}</b> image${waiting.inbox === 1 ? '' : 's'} waiting</span></span>
          <span class="zd-stat pink${waiting.questions ? ' hot' : ''}">${zdIcon('star')}<span><b data-count="${waiting.questions}">${waiting.questions}</b> open question${waiting.questions === 1 ? '' : 's'}</span></span>
        </div>
        <div class="zd-btns">
          <button class="btn btn-primary" id="new-case-btn">${zdIcon('plus')}New</button>
          <span class="zd-shelf" id="shelf-switch" role="group" aria-label="Shelf">
            <button class="zb${shelf === CELEBRITY ? ' on' : ''}" data-shelf="celebrity" aria-pressed="${shelf === CELEBRITY}">Celebrities <span class="zd-cnt">${shelfCount.celebrity}</span></button>
            <button class="zb${shelf === KNOWN ? ' on' : ''}" data-shelf="known" aria-pressed="${shelf === KNOWN}" title="People you know. Kept on this laptop: never synced, never looked up online.">Known <span class="zd-cnt">${shelfCount.known}</span></button>
          </span>
          <span class="zd-sp"></span>
          ${personCases.length ? `<button class="btn btn-ghost btn-sm" id="move-all-btn" title="Every person-kind case (not family, event, series or company) stops being its own tile — nothing on any of them is deleted or reassigned, and each is reachable from People instead">Move all ${personCases.length} to People</button>` : ''}
        </div>
      </div>
      <div id="new-case-slot"></div>
      <div id="cases-body"></div>
    </div>
  `;

  // "make people in cases just people" (her ask, 2026-09-22, the day after
  // the one-at-a-time "Move to People" shipped) — same mechanism, applied
  // to every visible person-kind case at once rather than her own case's
  // menu, one at a time. Family/event/series cases are untouched, same as
  // the single-case version; each one is still reversible on its own from
  // the person's own profile ("Move back to Cases"), since a bulk undo
  // wasn't asked for and nothing here is destructive to begin with.
  if (personCases.length) {
    twoTapConfirm(root.querySelector('#move-all-btn'), {
      confirmLabel: `Really move all ${personCases.length}?`,
      onConfirm: async () => {
        for (const c of personCases) await store.updateCase(c.id, { hidden: 1 });
        render(root, ctx);
      },
    });
  }

  root.querySelector('#shelf-switch').addEventListener('click', (e) => {
    const b = e.target.closest('[data-shelf]');
    if (!b || b.dataset.shelf === shelf) return;
    setShelfView(b.dataset.shelf);
    render(root, ctx);
  });
  root.querySelector('#new-case-btn').addEventListener('click', () => {
    const slot = root.querySelector('#new-case-slot');
    if (slot.querySelector('.inline-form')) return;
    const form = inlineNameForm({
      placeholder: 'Who or what is this case about?',
      choices: CASE_KINDS,
      withFictional: true,
      onSubmit: async (name, kind, world) => {
        // do not allow duplicates (her ask, 2026-09-11, widened to
        // cross-case) — a NEW case about a person is exactly how her real
        // "own case AND a family case" duplicate happened; a person-kind
        // case auto-creates its subject, so check before that create
        if ((kind || 'person') === 'person') {
          const matches = store.findPeopleByName(null, name, 'person');
          if (matches.length) {
            duplicateNameBlock(form.querySelector('input'), matches, (p) => {
              markOpened(p.case_id);
              ctx.setCaseId(p.case_id).then(() => ctx.navigate(`#/subject/${p.id}`));
            });
            return;
          }
        }
        const kase = await createCaseOfKind(store, ctx, name, kind, world);
        markOpened(kase.id);
        if (kind === 'person') sessionStorage.setItem('c7-offer-lookup', '1'); // the new profile offers Look up
      },
    });
    slot.appendChild(form);
    wireCaseLookup(form, ctx, store);
  });

  const body = root.querySelector('#cases-body');
  if (!cases.length) {
    body.appendChild(emptyState({
      missing: 'No case files yet.',
      why: 'A case is about one person, a family, a major event, or a series. Everything you attach — evidence, relations, contradictions — lives inside it.',
      action: '+ New case',
      onAction: () => root.querySelector('#new-case-btn').click(),
    }));
    return;
  }
  // every tile is built (faces decoded) before any of them is shown
  const onChanged = () => render(root, ctx);
  const rows = await Promise.all(withSums.map(({ c, sum }) => buildPicRow(c, sum, ctx, store, onChanged, dupOf.get(c.id))));
  // the case she was last in carries a small "Last opened" tag
  if (rows[0] && opened[withSums[0].c.id]) rows[0].querySelector('.pic')?.insertAdjacentHTML('beforeend', '<span class="dash-last">Last opened</span>');
  // her ask, 2026-12-31 ("improve the display of cases companies etc"): one titled
  // band per kind (families, companies, series, events), newest opened first in each
  const BANDS = [['family', 'Families'], ['company', 'Companies'], ['series', 'Series'], ['event', 'Events']];
  const bandOf = (k) => (BANDS.some(([b]) => b === k) ? k : 'other');
  let n = 0;
  for (const [k, label] of [...BANDS, ['other', 'Other']]) {
    const mine = rows.filter((_, i) => bandOf(withSums[i].c.kind) === k);
    if (!mine.length) continue;
    const band = document.createElement('section');
    band.className = 'cs-band';
    const moreFam = k === 'family' && faAll.length > mine.length;
    const more = k === 'company' && coAll.length > mine.length;
    band.innerHTML = `<h2 class="cs-band-title">${label} <span class="zd-cnt">${more ? coAll.length : (moreFam ? faAll.length : mine.length)}</span>${moreFam ? `<span class="cs-band-more">Yours and the ones you opened first. Find any family or person in the search box at the top</span>` : ''}${more ? `<a class="cs-band-more" href="#/people">The ${mine.length} opened last. All of them: People, Companies tab</a>` : ''}</h2>`;
    const list = document.createElement('div');
    list.className = 'tile-grid';
    mine.forEach((r) => { r.style.setProperty('--i', String(Math.min(n++, 24))); list.appendChild(r); });
    band.appendChild(list);
    body.appendChild(band);
  }
  liveliness(root);

  // (the page's own "Search everything" box left on 2026-09-07 — the one
  // search box at the top of every page, in main.js, replaced it)
}
