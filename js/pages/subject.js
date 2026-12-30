import { lifePath, birthdayNumber } from '../numerology.js';
import { signFor, ANIMALS as ZOD_ANIMALS, animalIndex as zodIndex } from '../chinese.js';
import { sunSign } from '../western.js';
import { relation } from '../relations.js';
import { numberIcons, relationGlyph, barRow, emptyState, verificationConfidence, verificationLabel, zodiacColor, signColor, animalHtml, animalLabel, signHtml } from '../indicators.js';
import { exactBirth } from '../person-dates.js';
import { parseProfileText, parseDate } from '../profile-parse.js';
import { searchPeople, fetchProfile, draftFromLookup, insertFamily } from '../lookup.js';
import { WIKIS, searchWiki, fetchWikiArticle, draftFromWikiText } from '../wiki-lookup.js';
import { fetchWorks, addWorks, WORK_GROUPS, countByFamily } from '../works.js';
import { isCommercialRelevant } from '../milestone-kinds.js';
import { fetchLifeEvents, addLifeEvents, alreadyHere, LIFE_GROUPS, countByGroup } from '../life-events.js';
import { compressImage, queueUpload, resolveAssetUrl, flushUploads } from '../assets.js';
import { inlineNote, clearInlineNote, twoTapConfirm, inlineNameForm, openShotViewer, videoPosterTile, renderWikiFeed, zdIcon, wireMenu } from '../ui.js';
import { buildLifeLine, renderLifeLine, renderWhyCard, tokensHtml, collectEventPictures, buildRelationshipLine, coupleChildIds } from '../lifemap.js';
import { miniSvg, zodiacSvg, sceneKind } from '../story-art.js';
import { autoCaseName, looksHurried } from '../names.js';
import { renderTree, renderAddFamilyMember } from './relations.js';
import { subjectOf } from './cases.js';
import { isPersonKind } from './dashboard.js';
import { saveStyleFiles } from './fashion.js';
import { loadWidgetPrefs, renderArrangeDrawer } from '../profile-widgets.js';
import { maybeStartNewPersonFlow } from '../new-person-flow.js';

// the kinds she can give an event by hand (the life line's marks read them)
const EVENT_KINDS = [
  ['other', 'event'], ['marriage', 'married'], ['divorce', 'ended'], ['award', 'award'], ['trial', 'trial'],
  ['crisis', 'crisis'], ['move', 'moved'], ['business', 'business'], ['release', 'release'], ['death', 'died'],
];

/** Any images on the clipboard, as Files — a paste usually carries one screenshot. */
function imagesFromClipboard(dt) {
  const files = [];
  for (const item of dt?.items || []) {
    if (item.kind === 'file' && /^image\//.test(item.type)) {
      const f = item.getAsFile();
      if (f) files.push(f);
    }
  }
  return files;
}
let fashionPasteHandler = null; // the Profile page's own Fashion widget paste listener — one at a time

function fmtLongDate(iso) {
  if (!iso) return null;
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// 'HH:MM' (the <input type=time> shape) -> "4:24pm" — no chart is drawn
// from this yet (western.js has no rising-sign calc), it's reference only,
// same footing as birthplace
function fmtTime12h(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  const period = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')}${period}`;
}

// a parsed date read at its honest precision: "14 Nov 1996" · "Nov 1996" · "1996"
function preciseText(d) {
  if (!d) return '—';
  if (d.precision === 'day' && d.date) return fmtLongDate(d.date);
  if (d.precision === 'month' && d.date) return new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  return String(d.year || (d.date ? d.date.slice(0, 4) : '—'));
}

// "44 (born 13 Nov 1981)" · "died at 56" · "≈44 (born 1981)" · "unknown" — never a guess dressed as a fact
function ageText(person) {
  const endISO = person.death_date || new Date().toISOString().slice(0, 10);
  const died = !!person.death_date;
  if (person.birth_precision === 'day' && person.birth_date) {
    const a = ageAt(person.birth_date, endISO);
    return died ? `died at ${a}` : `${a}`;
  }
  const y = person.birth_year_min || (person.birth_date ? parseInt(person.birth_date.slice(0, 4), 10) : null);
  if (y) {
    const approx = parseInt(endISO.slice(0, 4), 10) - y;
    return died ? `died at ≈${approx}` : `≈${approx}`;
  }
  return 'unknown';
}

function bornText(person) {
  if (person.birth_precision === 'day' && person.birth_date) return fmtLongDate(person.birth_date);
  if (person.birth_precision === 'month' && person.birth_date) return new Date(`${person.birth_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  if (person.birth_year_min) return person.birth_year_min === person.birth_year_max || !person.birth_year_max ? String(person.birth_year_min) : `${person.birth_year_min}–${person.birth_year_max}`;
  return null;
}

// she asked for this directly (2026-09-27): the Edit form's birth date was
// a native <input type="date"> (which cannot express anything but a full
// day) plus a separate precision dropdown she had to remember to flip, and
// two fields labelled "(if range)" that were actually required for plain
// year-only too. Replaced with the same free-text the paste box and "when
// they met" field already parse everywhere else in the app — "2024" or
// "Sept 2024" just works, nothing else to touch. Returns null only when
// the text genuinely isn't a date at all (not for blank, which means
// "unknown" and is always valid).
function parseBirthField(raw) {
  const s = String(raw || '').trim();
  if (!s) return { date: null, precision: 'unknown', yearMin: null, yearMax: null };
  const d = parseDate(s);
  if (d) return { date: d.precision === 'year' ? null : d.date, precision: d.precision, yearMin: d.precision === 'year' ? d.year : null, yearMax: d.precision === 'year' ? d.year : null };
  const range = s.match(/^(\d{4})\s*(?:-|–|—|to|or)\s*(\d{4})$/i);
  if (range) {
    const a = parseInt(range[1], 10), b = parseInt(range[2], 10);
    return { date: null, precision: 'range', yearMin: Math.min(a, b), yearMax: Math.max(a, b) };
  }
  return null;
}

function ageAt(birthISO, atISO) {
  const b = new Date(birthISO), a = new Date(atISO);
  let years = a.getFullYear() - b.getFullYear();
  const m = a.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && a.getDate() < b.getDate())) years--;
  return years;
}

async function evidenceStatusForPerson(store, personId) {
  const links = await store.listLinksForTarget('person', personId);
  const hasStrong = links.some((l) => ['two_plus', 'single'].includes(l.evidence_verification));
  const hasDisputed = links.some((l) => ['disputed', 'dead_link'].includes(l.evidence_verification));
  if (hasDisputed) return 'contradicted';
  if (hasStrong) return 'sourced';
  return 'drafted';
}

function chartPanel(person, status) {
  const el = document.createElement('div');
  const hasFullDate = person.birth_precision === 'day' && !!person.birth_date;

  if (!hasFullDate) {
    let why = 'No birth date on file.';
    if (person.birth_precision === 'range' && person.birth_year_min) {
      why = `Birth year contested — ${person.birth_year_min} or ${person.birth_year_max}. No day or month known for either candidate, so no chart can be drawn for either.`;
    } else if (person.birth_precision === 'year' && person.birth_year_min) {
      why = `Only the birth year (${person.birth_year_min}) is known. Life path, personal year and sun sign all need a day and month.`;
    } else if (person.birth_precision === 'month') {
      why = 'Only a birth month is known — a day is still needed.';
    }
    el.appendChild(emptyState({ missing: 'Chart cannot be drawn.', why, action: null }));
    return el;
  }

  const birth = exactBirth(person); // never person.birth_date — see js/person-dates.js
  const lp = lifePath(birth);
  const bn = birthdayNumber(birth);
  const dayBorn = parseInt(birth.slice(8, 10), 10);
  const chinese = signFor(birth);
  const sun = sunSign(birth);

  // number · animal picture · sign glyph (her call, 2026-09-03 — no symbol tokens)
  const tokRow = numberIcons({ lifePath: lp, chinese, sun }, { size: 'lg' });
  tokRow.title = `Evidence status: ${status}`;
  el.appendChild(tokRow);

  // just the five she reads (her call, 2026-09-05: expression/soul urge/
  // personality and personal-year removed — "i dont use these things")
  const wrap = document.createElement('div');
  wrap.className = 'stack';
  wrap.style.marginTop = '16px';
  // the numbers read as numbers (audit 2026-09-01, her pick); the arithmetic
  // stays one tap away under "show working", never lost
  // colour: gold for the life path (the one place gold lives by day, v81); the animal and sun sign take her zodiac colour code
  const big = (value, label, color) => `<div><div class="title" style="font-size:22px;color:${color === true ? 'var(--gold)' : (color || 'var(--text)')}">${value}</div><div class="section-label">${label}</div></div>`;
  wrap.innerHTML = `
    <div class="row wrap" style="gap:20px;align-items:flex-end">
      ${big(`${lp.parts.total}/${lp.value}${lp.master ? '★' : ''}`, 'life path', true)}
      ${big(dayBorn, 'day born')}
      ${big(chinese.boundary ? '—' : animalLabel(chinese.animal), chinese.boundary ? 'animal · unresolved' : chinese.element.toLowerCase(), chinese.boundary ? null : zodiacColor(chinese.animal))}
      ${big(sun.sign, sun.cusp ? 'sun · cusp' : 'sun', signColor(sun.sign))}
      ${big(`${bn.day}/${bn.value}${bn.master ? '★' : ''}`, 'lucky number')}
    </div>
    <details style="margin-top:4px">
      <summary style="cursor:pointer;font-size:11px;color:var(--text-3);list-style:none">show working ▸</summary>
      <div class="stack mono" style="font-size:12px;color:var(--text-2);margin-top:8px;gap:4px">
        <div>Life path ${lp.parts.total}/${lp.value}${lp.master ? ' (master)' : ''} — ${lp.parts.day}→${lp.parts.dayReduced} · ${lp.parts.month}→${lp.parts.monthReduced} · ${lp.parts.year}→${lp.parts.yearReduced} · = ${lp.parts.total} → ${lp.value}</div>
        <div>Lucky number (birthday number) ${bn.day}/${bn.value}${bn.master ? ' (master)' : ''} — from day ${dayBorn}</div>
        <div>${chinese.boundary ? 'Animal year: unresolved (near lunar new year, no CNY date on file for this year)' : `${animalHtml(chinese.animal)} · ${chinese.element}`}</div>
        <div>${signHtml(sun.sign)}${sun.cusp ? ' (cusp)' : ''}</div>
      </div>
    </details>
  `;
  el.appendChild(wrap);

  return el;
}

// the profile's tabs (her redesign 2026-09-02): the case's whole workspace
// lives under the person — Evidence, Board, Relations, Import are the same
// case-level pages, mounted here so she never leaves the profile
// three she actually uses stay on the strip; the rest sit behind ⋯ and
// come out with one tap (her ask28 answers, 2026-09-07; trimmed further
// 2026-09-26 — "too many options... too hard to navigate", nine tabs down
// to three). Landing on a hidden tab (from a link, a search hit) shows them
// all so the strip never hides the tab she is on.
// the tree first (her ask, 2026-12-22: "i want relationship tree to be front
// and centre ... its the primary thing i want to see"): a person opens on
// their tree; someone alone in their case (nothing to draw yet) opens on
// Profile, and so does a person just created (the new-person steps live there)
const TABS = [
  ['relations', 'Tree'], ['profile', 'Profile'], ['evidence', 'Evidence'],
];
// the note every Wikidata pick writes ("Wikidata https://…/Q7207"): the
// Wikidata link in ⋯ already says it, so the bare address isn't shown twice
const AUTO_WIKIDATA_NOTE = /^Wikidata https?:\/\/www\.wikidata\.org\/wiki\/Q\d+$/;
const TABS_MORE = [
  ['board', 'Board'], ['commercial', 'Commercial'], ['review', 'Review'], ['questions', 'Questions'], ['fashion', 'Fashion'],
];
const TAB_MODULES = {
  review: () => import('./review.js'),
  evidence: () => import('./evidence.js'),
  questions: () => import('./questions.js'),
  board: () => import('./board.js'), relations: () => import('./relations.js'),
  commercial: () => import('./commercial.js'),
  fashion: () => import('./fashion.js'), // their own style page, inside their file (her 2026-10-25 ask)
};

export async function render(root, ctx, personId, tab = null) {
  const { store } = ctx;
  // the Import tab folded into the profile's own Paste (her pick, 2026-10-29):
  // an old #/subject/<id>/import link opens the profile with the paste box
  if (tab === 'import') sessionStorage.setItem('c7-open-add', 'paste');
  if (tab && !TAB_MODULES[tab]) tab = 'profile';

  if (!personId || !ctx.caseId) {
    const people = ctx.caseId ? await store.listPeople(ctx.caseId) : [];
    root.innerHTML = '<div class="panel"><div class="panel-title">Open a subject file</div><div id="pick-list" class="stack" style="gap:2px"></div></div>';
    const list = root.querySelector('#pick-list');
    if (!people.length) {
      list.appendChild(emptyState({ missing: 'No people in this case yet.', why: 'Add people from the Relations map.', action: 'Go to Relations', onAction: () => ctx.navigate('#/relations') }));
    }
    for (const p of people) {
      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = `<div class="main"><div class="title">${p.display_name}</div></div>`;
      row.addEventListener('click', () => ctx.navigate(`#/subject/${p.id}`));
      list.appendChild(row);
    }
    return;
  }

  const person = await store.getPerson(personId);
  if (!person) {
    root.innerHTML = '';
    root.appendChild(emptyState({ missing: 'This person could not be found.', why: 'They may have been deleted.' }));
    return;
  }
  ctx.setTitle(person.display_name);
  localStorage.setItem('c7-last-subject', person.id); // the image inbox pre-fills this person
  // a profile opened by link or bookmark makes its own case current — every
  // save on this page (family, evidence, claims) lands where the person lives
  if (person.case_id !== ctx.caseId) await ctx.setCaseId(person.case_id);
  const [aliases, addresses, rels, events, links, questions, status, summary, kase, casePeople] = await Promise.all([
    store.listAliases(person.id),
    store.listAddresses(person.id),
    store.listRelationshipsForPerson(person.id),
    store.listEventsForPerson(person.id),
    store.listLinksForTarget('person', person.id),
    store.listQuestions(ctx.caseId),
    evidenceStatusForPerson(store, person.id),
    store.caseSummary(ctx.caseId),
    store.getCase(person.case_id),
    store.listPeople(person.case_id),
  ]);
  // no tab asked for: the tree, unless there is no family to draw yet (a Fun
  // person, someone just added), a paste box is waiting, or the new-person
  // steps are about to run (both live on Profile)
  if (!tab) {
    const hasFamily = rels.some((r) => !r.theory_id && ['parent', 'spouse', 'partner', 'sibling'].includes(r.kind));
    const profileWaiting = sessionStorage.getItem('c7-open-add') || sessionStorage.getItem('c7-new-person-flow') === person.id;
    tab = hasFamily && !profileWaiting ? 'relations' : 'profile';
    // written into the address (no new history entry, no hashchange), so a
    // later re-render of this page (a save, a Look up, a sync pull) stays on
    // this tab instead of choosing again (review, 2026-12-23)
    if (location.hash.replace(/\/+$/, '') === `#/subject/${personId}`) history.replaceState(history.state, '', `#/subject/${personId}/${tab}`);
  }
  // Their Story's own milestones (met, started dating, engaged, married,
  // separated, reunited — relationship_id-scoped, never person_id) now
  // also read on this person's own Life Line (her ask, 2026-09-27, after
  // ask28: "also on each person's Life Line" — Their Story stays the one
  // place to ADD them; this only shows them here too, tapping through
  // back to Their Story rather than duplicating its edit form).
  const relEvents = (await Promise.all(rels.map((r) => store.listEventsForRelationship(r.id)))).flat();
  // "Move to People" (cases.js) hides a thin person-kind case from the
  // Cases grid without touching it — the only way back is from here,
  // since a hidden case has no tile of its own to undo it from. Only the
  // case's own subject gets the button, not a relative sharing the case.
  const movedToPeople = !!(kase && kase.hidden && isPersonKind(kase.kind) && subjectOf(kase, casePeople)?.id === person.id);
  // Commercial tab (her ask, 2026-09-15): only for people with a real
  // commercial footprint — lives in "⋯" already (2026-09-26 trim), and
  // drops out of there too when it doesn't apply, so the rare miss is
  // still two taps away when it does, not lost
  const commercialOn = isCommercialRelevant(person, events);
  const tabs = TABS;
  const tabsMore = commercialOn ? TABS_MORE : TABS_MORE.filter(([k]) => k !== 'commercial');
  const moreOpen = sessionStorage.getItem('c7-tabs-more') === '1' || tabsMore.some(([k]) => k === tab);
  // what's waiting on her in this case sits in the header as a door, the
  // same chip the Cases card shows — one tap, never a hunt (2026-09-08)
  const toReview = summary ? summary.toReview : 0;
  // her ask, 2026-09-27: "add a shortcut button to Their Story from here" —
  // asked while viewing Johnny Depp inside Amber Heard's case. A related
  // person's own case_id IS the case they're filed under (subjectOf, same
  // helper the Cases grid uses to find "the" person a case is about), so
  // the couple in question is this person + the case's own subject — never
  // shown on the subject's own page (nothing to jump to from themselves),
  // and only for spouse/partner, the two kinds Their Story is written for
  // (relLabel() above); a parent or sibling relationship has no "met,
  // engaged, married" story to tell.
  // since 2026-10-23 (her "make it easier to see the relationship timeline",
  // picks A + B + C): EVERY spouse/partner of this person gets a door to
  // Their Story, not only the case's own subject — a chip in the header and
  // under Marital (A) and a row in the Their story box (B). Oldest first.
  const couples = (await Promise.all(rels
    .filter((r) => (r.kind === 'spouse' || r.kind === 'partner') && !r.theory_id)
    .map(async (r) => ({ rel: r, other: await store.getPerson(r.a_id === person.id ? r.b_id : r.a_id) }))))
    .filter((c) => c.other)
    .sort((x, y) => String(x.rel.start_date || '9999').localeCompare(String(y.rel.start_date || '9999')));
  // the Zanda-style header (her ask, 2026-10-23: "use zanda as inspiration
  // for chip shapes and font and redesign the profile view"): a grey "since"
  // pill on top (Zanda's "Ended 4h ago"), an icon meta line under the name,
  // and count badges on the tabs (Zanda's "Appointments 13")
  const ageNow = ageText(person);
  const sincePill = person.death_date
    ? `Died ${preciseText({ precision: person.death_precision || 'day', date: person.death_date })}${ageNow !== 'unknown' ? ` · aged ${ageNow.replace('died at ', '')}` : ''}`
    : (ageNow !== 'unknown' && parseInt(ageNow.replace(/\D/g, ''), 10) <= 120 ? `Age ${ageNow}` : null); // over 120 = a death date is missing
  const bornNow = bornText(person);
  const metaBits = [
    bornNow ? `<span>${zdIcon('clock')}Born ${esc(bornNow)}</span>` : '',
    person.birth_place ? `<span>${zdIcon('pin')}${esc(person.birth_place)}</span>` : '',
    person.nationality || person.gender ? `<span>${zdIcon('flag')}${esc([person.nationality, person.gender].filter(Boolean).join(' · '))}</span>` : '',
    person.occupation ? `<span>${zdIcon('brief')}${esc(person.occupation)}</span>` : '',
  ].filter(Boolean);
  // the page rises in once per person, not on every in-place re-render (an edit, a toggle)
  const zdEnter = zdLastPerson !== person.id;
  zdLastPerson = person.id;
  const tabCounts = { relations: casePeople.length > 1 ? casePeople.length : 0, evidence: links.length, review: toReview, fashion: (await store.listStyleImagesForPerson(person.id)).length };
  const storyChip = (c, withName, arrow = true) => `<a class="story-chip" href="#/relationship/${c.rel.id}" title="Their milestones, timeline and photos together">♥ Their story${withName ? ` · ${esc(c.other.display_name.split(/\s+/)[0])}` : ''}${arrow ? ' →' : ''}</a>`;

  root.innerHTML = `
    <div class="subject-layout zd${zdEnter ? ' zd-enter' : ''}">
      <div class="zd-head">
        <!-- one slim band (2026-12-22, the tree first): photo, name, the facts
             line, and the few doors she uses; Edit, Inspo, Wikidata and the
             case status wait in ⋯ -->
        <div class="zd-who">
          <div class="avatar zd-face" id="avatar" title="${person.photo_path || person.photo_url ? 'Change picture' : 'Add a picture'}">
            <span class="initials">${person.display_name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>
            <span class="hint">${person.photo_path || person.photo_url ? 'change' : '+ picture'}</span>
          </div>
          <div class="zd-id">
            <div class="zd-name">${esc(person.display_name)}${person.ref_code ? ` <small>${esc(person.ref_code)}</small>` : ''}${person.kind !== 'person' ? ` <small>· ${esc(person.kind)}</small>` : ''}${sincePill ? ` <span class="zd-since">${esc(sincePill)}</span>` : ''}</div>
            <div class="zd-meta">${metaBits.join('')}</div>
            ${aliases.length ? `<div class="row wrap" style="margin-top:6px;gap:6px">${aliases.map((a) => `<span class="chip">${esc(a.alias)} · ${esc(a.kind)}</span>`).join('')}</div>` : ''}
          </div>
          <div class="zd-btns">
            ${tab === 'profile' ? `<button class="zb zb-fill" id="add-btn" title="Paste facts, look them up, insert family, add works">${zdIcon('plus')}Add</button>` : ''}
            ${tab === 'profile' ? `<button class="zb" id="paste-btn" title="Straight to the paste box — no lookup, no forms">${zdIcon('clip')}Paste</button>` : ''}
            ${toReview && tab !== 'review' ? `<a class="zb zb-pink" href="#/subject/${person.id}/review" title="Facts waiting for your accept or reject">${zdIcon('check')}${toReview} to review</a>` : ''}
            ${couples.length === 1 ? `<a class="zb zb-story" href="#/relationship/${couples[0].rel.id}" title="Their milestones, timeline and photos together">${zdIcon('heart')}Their story · ${esc(couples[0].other.display_name.split(/\s+/)[0])}</a>` : ''}
            ${couples.length > 1 ? `<span class="zd-menu"><button type="button" class="zb zb-story" id="story-menu-btn" aria-expanded="false">${zdIcon('heart')}Their story <span class="zb-car">▾</span></button><span class="zd-menu-list" id="story-menu" hidden>${couples.map((c) => `<a href="#/relationship/${c.rel.id}">♥ ${esc(c.other.display_name)}${c.rel.start_date ? ` <small>${c.rel.start_date.slice(0, 4)}</small>` : ''}</a>`).join('')}</span></span>` : ''}
            <span class="zd-menu">
              <button type="button" class="zb zb-more" id="more-btn" aria-label="More for ${esc(person.display_name)}" aria-expanded="false" aria-haspopup="true">⋯</button>
              <span class="zd-menu-list" id="more-menu" hidden>
                <button type="button" id="edit-person-btn">${zdIcon('pen')}Edit</button>
                <button type="button" id="inspo-btn" title="Put them on your Inspo board">${zdIcon('star')}Inspo</button>
                ${person.wikidata_id ? `<a href="https://www.wikidata.org/wiki/${esc(person.wikidata_id)}" target="_blank" rel="noopener" title="This person's Wikidata record">${zdIcon('ext')}Wikidata</a>` : ''}
                ${kase ? `<button type="button" id="shelf-btn" title="${kase.shelf === 'celebrity' ? 'Known people stay on this laptop: never synced, never looked up online' : 'A Celebrity can be looked up online and synced to your phone'}">${zdIcon('user')}${kase.shelf === 'celebrity' ? 'Move to Known' : 'Mark as Celebrity'}</button>` : ''}
                ${movedToPeople ? `<button type="button" id="unmove-person-btn" title="This case is in People, not on the Cases grid">${zdIcon('list')}Move back to Cases</button>` : ''}
                <label class="zd-status" title="Case status"><i class="zd-dot s-${esc(person.status || 'active')}"></i><select id="status-select" aria-label="Case status">${['active', 'watch', 'cold', 'archived'].map((s) => `<option value="${s}" ${s === (person.status || 'active') ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></label>
              </span>
            </span>
          </div>
        </div>
        <div id="inspo-slot"></div>
        <div class="zd-pickrow" id="traits-row"></div>
        <div id="zd-two-home"><div class="zd-two">
          <div class="zd-box">
            <h4>Demographics</h4>
            <div class="profile-grid" id="basics-strip"></div>
          </div>
          <div class="zd-box">
            <h4>Numerology &amp; zodiac</h4>
            <div class="lm-tokens sh-numerology" id="lm-tokens">${tokensHtml(person)}</div>
          </div>
        </div></div>
        ${person.notes && !AUTO_WIKIDATA_NOTE.test(person.notes.trim()) ? `<p class="sh-notes">${esc(person.notes)}</p>` : ''}
      </div>

      <div class="zd-card">
      <div class="tab-strip zd-tabs" id="tab-strip">${[...tabs, ...(moreOpen ? tabsMore : [])].map(([k, l]) => `<a href="${'#/subject/' + person.id + '/' + k}" class="${k === tab ? 'active' : ''}">${l}${tabCounts[k] ? ` <span class="zd-cnt${k === 'review' ? ' pink' : ''}">${tabCounts[k]}</span>` : ''}</a>`).join('')}<button type="button" class="tab-more" id="tab-more" title="${moreOpen ? 'Fewer tabs' : tabsMore.map(([, l]) => l).join(' · ')}">${moreOpen ? '‹ Less' : 'More ▾'}</button>${tab === 'profile' ? `<button type="button" class="zd-arrange" id="arrange-btn" title="Reorder or hide the panels on this page">${zdIcon('cog')}Arrange</button>` : ''}</div>

      <div class="subject-main stack">
      ${tab !== 'profile' ? '<div id="tab-body"></div>' : `
      <div id="pi-result"></div>

      <!-- the Profile page as widgets (her ask, 2026-09-15 — "make me
           widgets", same ⚙ Arrange pattern as Book33's Day page): every
           panel below is drag-to-reorder and on/off from one drawer, order
           and visibility remembered across every person. -->
      <div id="widget-slots" class="stack"></div>

      <!-- everything that puts information ON a person lives behind "+ Add"
           (her pick, 2026-09-07): this block is moved into the drawer when
           she taps it, so the page itself only shows what she reads -->
      <div id="add-tools" hidden>
        <div id="add-lookup">
          <div class="field">
            <label>Look up — the name to search</label>
            <div class="row wrap" style="gap:8px">
              <input type="text" id="lk-name" value="${esc(person.display_name)}" style="flex:1">
              <button class="btn btn-primary btn-sm" id="lk-search" title="Facts drafted to Review, from the record — Wikidata first; Wikipedia (and D-Addicts, for a fictional case) too, when Wikidata has nothing">Look up</button>
            </div>
          </div>
          <div id="lk-results" class="stack" style="gap:4px"></div>
        </div>
        <details id="add-import" style="margin-top:16px">
          <summary style="cursor:pointer;font-size:13px;color:var(--text-2);list-style:none">Import information ▸ paste facts, or a dated list for Review</summary>
          <div class="field" style="margin-top:8px">
            <textarea id="pi-text" placeholder="dob 15th sept 2024&#10;Russian&#10;female, married, born in Moscow&#10;aka Masha&#10;&#10;— or a dated list —&#10;1509 — becomes king&#10;1533 — marries Anne" style="min-height:64px;font-family:var(--font-mono);font-size:12px"></textarea>
          </div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="btn btn-primary btn-sm" id="pi-save">Save what's recognised</button>
            <span class="mono" style="font-size:11px;color:var(--text-3)">facts save now · two or more dated lines go to Review</span>
          </div>
        </details>
        <div id="add-byhand">
          <div class="section-label" style="margin-top:24px;margin-bottom:8px">By hand</div>
          <div class="field">
            <label>Add an event — what happened, when</label>
            <div class="row wrap" style="gap:8px">
              <input type="text" id="ev-title" placeholder="Married Debbie Rowe · won a Grammy · moved to Paris" style="flex:2 1 220px">
              <select id="ev-kind" style="flex:0 0 auto">${EVENT_KINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
              <input type="text" id="ev-date" placeholder="14 Nov 1996 · Nov 1996 · 1996" style="flex:1 1 150px">
              <button class="btn btn-primary btn-sm" id="ev-save">Add</button>
            </div>
          </div>
          <div class="field" style="margin-top:16px">
            <label>Alternate birthday — a date you're not sure about, with why</label>
            <div class="row wrap" style="gap:8px">
              <input type="text" id="alt-bday-date" placeholder="14 Nov 1996 · Nov 1996 · 1996" style="flex:1 1 150px">
              <input type="text" id="alt-bday-source" placeholder="a document, a page, a link" title="Where this comes from — a document, a page, a link" style="flex:2 1 220px">
              <button class="btn btn-primary btn-sm" id="alt-bday-save">Save as a candidate</button>
            </div>
          </div>
        </div>
      </div>
      `}
      </div>
      </div>
    </div>
  `;

  // ---- the Profile page's panels, one widget per row, her order/visibility
  // (⚙ Arrange) — every container stays in the DOM regardless of on/off so
  // every id below is always found; "off" only ever sets `hidden` ----
  if (tab === 'profile') {
    const widgetHtml = (id) => {
      if (id === 'life-line') return `
        <div class="panel">
          <div class="row between wrap" style="gap:8px">
            <span class="section-label">Life line</span>
            <span class="row" style="gap:6px">
              <button type="button" class="btn btn-ghost btn-sm" id="ll-pictures-btn">${zdIcon('img')}Collect pictures</button>
              <button type="button" class="btn btn-ghost btn-sm" id="ll-add-btn">${zdIcon('plus')}Add event</button>
              <button type="button" class="btn btn-ghost btn-sm" id="year-list-btn">${zdIcon('list')}Year list</button>
            </span>
          </div>
          <div id="life-line"></div>
          <div id="why-slot"></div>
          <div id="year-list" hidden><div id="timeline-list" class="stack" style="gap:10px;margin-top:12px"></div></div>
        </div>`;
      if (id === 'their-story') return `
        <div class="panel">
        <div class="row between wrap" style="gap:8px">
            <span class="section-label">Their story</span>
          ${couples.length === 1 ? `<a class="btn btn-ghost btn-sm" href="#/relationship/${couples[0].rel.id}" style="text-decoration:none" title="Add a milestone on their story page">${zdIcon('plus')}Milestone</a>` : ''}
        </div>
          <div class="story-rows" id="story-rows"></div>
        </div>`;
      if (id === 'family') return `
        <div class="panel">
          <div class="row between wrap" style="gap:8px">
            <span class="section-label">Family</span>
            <span class="row" style="gap:6px">
              <button type="button" class="btn btn-ghost btn-sm" id="fam-quick-btn" title="For someone private — type their name, skip the lookup">${zdIcon('plus')}Add &amp; link</button>
              <button type="button" class="btn btn-ghost btn-sm" id="fam-add-btn" title="Look ${esc(person.display_name.split(' ')[0])} up on Wikipedia — their family comes with them, if they're public">From Wikipedia</button>
              <a class="btn btn-ghost btn-sm" href="#/subject/${person.id}/relations" style="text-decoration:none">${zdIcon('tree')}Full tree</a>
            </span>
          </div>
          <div id="family-tree"></div>
        </div>`;
      if (id === 'chart') return `
        <div class="panel">
          <div class="panel-title">Chart</div>
          <div id="chart-slot"></div>
        </div>`;
      if (id === 'profile-grid') return `
        <div class="panel">
          <div class="panel-title">Profile</div>
          <div class="profile-grid" id="profile-grid"></div>
        </div>`;
      if (id === 'addresses') return `
        <div class="panel">
          <div class="panel-title">Addresses</div>
          <div id="address-list" class="stack" style="gap:6px"></div>
        </div>`;
      if (id === 'relations-list') return `
        <div class="panel">
          <div class="panel-title">Relations</div>
          <div id="rel-list" class="stack" style="gap:6px"></div>
        </div>`;
      if (id === 'questions') return `
        <div class="panel">
          <div class="row between" style="gap:8px;margin-bottom:var(--sp-3)">
            <div class="panel-title" style="margin:0">Open questions</div>
            <button class="btn btn-ghost btn-sm" id="ask-btn" title="A question about this person — it lands on the Questions tab with its theories">+ Ask about ${person.display_name.split(/\s+/)[0]}</button>
          </div>
          <div id="ask-slot"></div>
          <div id="question-list" class="stack" style="gap:2px"></div>
        </div>`;
      if (id === 'evidence') return `
        <div class="panel">
          <div class="panel-title">Attached evidence</div>
          <div id="evidence-list" class="stack" style="gap:2px"></div>
        </div>`;
      if (id === 'fashion') return `
        <div class="panel">
          <div class="row between wrap" style="gap:8px">
            <span class="section-label">Fashion</span>
            <a class="btn btn-ghost btn-sm" id="fashion-all-btn" href="#/subject/${person.id}/fashion" style="text-decoration:none">All →</a>
          </div>
          <div class="row wrap" id="fashion-strip" style="gap:8px"></div>
          <div class="inline-note" style="border-left-color:var(--text-3);margin-top:6px">Paste a picture with Ctrl+V while this tab is open to add one here.</div>
        </div>`;
      return '';
    };
    const widgetPrefs = loadWidgetPrefs();
    root.querySelector('#widget-slots').innerHTML = widgetPrefs
      // the Their story box has nothing to say for someone with no partner on the tree
      .map((w) => `<div data-widget="${w.id}" ${w.on && (w.id !== 'their-story' || couples.length) ? '' : 'hidden'}>${widgetHtml(w.id)}</div>`)
      .join('');
    root.querySelector('#arrange-btn').addEventListener('click', () => {
      ctx.openDrawer((body) => renderArrangeDrawer(body, widgetPrefs, () => render(root, ctx, personId, tab)));
    });
  }

  // ⋯ shows the quieter tabs; ‹ tucks them away again. Remembered for the session.
  root.querySelector('#tab-more').addEventListener('click', () => {
    sessionStorage.setItem('c7-tabs-more', moreOpen ? '0' : '1');
    render(root, ctx, personId, tab);
  });

  // profile picture: stored asset first, remote Wikipedia URL as fallback; tap to replace
  const avatar = root.querySelector('#avatar');
  const showPhoto = (src) => {
    if (!src) return;
    const img = document.createElement('img');
    img.alt = ''; img.src = src;
    img.addEventListener('load', () => { avatar.querySelector('.initials')?.remove(); });
    img.addEventListener('error', () => img.remove());
    avatar.prepend(img);
  };
  if (person.photo_path) resolveAssetUrl(person.photo_path, 'image/jpeg').then((u) => showPhoto(u || person.photo_url));
  else if (person.photo_url) showPhoto(person.photo_url);
  avatar.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.addEventListener('change', async () => {
      const f = input.files[0];
      if (!f) return;
      const meta = await store.storeEvidenceFile(await compressImage(f));
      await store.updatePerson(person.id, { photo_path: meta.file_path, photo_url: null });
      queueUpload(meta.file_path, meta.mime);
      flushUploads();
      render(root, ctx, personId, tab); // the avatar sits on every tab — stay on the one she is on
    });
    input.click();
  });

  const openEdit = async () => {
    const tags = await store.listTagsForTarget('person', person.id);
    ctx.openDrawer((body) => renderEditForm(body, ctx, person, tags));
  };
  root.querySelector('#edit-person-btn').addEventListener('click', openEdit);
  // the "● Active ▾" pill (Zanda's "● Completed ▾") changes status in place
  root.querySelector('#status-select').addEventListener('change', async (e) => {
    await store.updatePerson(person.id, { status: e.target.value });
    root.querySelector('.zd-dot').className = `zd-dot s-${e.target.value}`;
  });
  // ⋯ : Edit, Inspo, Wikidata, Move back to Cases and the case status (2026-12-22)
  const closeMore = wireMenu(root.querySelector('#more-btn'), root.querySelector('#more-menu'));
  // an item does its job and the menu folds away (the status picker stays open while she picks)
  root.querySelectorAll('#more-menu button, #more-menu a').forEach((el) => el.addEventListener('click', () => closeMore()));
  // ⋯ → Inspo on every tab: the Tree is where a person opens now (review, 2026-12-23)
  root.querySelector('#inspo-btn').addEventListener('click', () => {
    const slot = root.querySelector('#inspo-slot');
    if (slot.childElementCount) { slot.innerHTML = ''; return; }
    paintInspo();
  });
  // several partners: one Their story button opens a small list of them
  const storyBtn = root.querySelector('#story-menu-btn');
  if (storyBtn) wireMenu(storyBtn, root.querySelector('#story-menu'));
  // ⋯ → the shelf: the whole case moves (a case with several people moves together)
  root.querySelector('#shelf-btn')?.addEventListener('click', async () => {
    await store.setCaseShelf(kase.id, kase.shelf === 'celebrity' ? 'known' : 'celebrity');
    render(root, ctx, personId, tab);
  });
  root.querySelector('#unmove-person-btn')?.addEventListener('click', async () => {
    await store.updateCase(kase.id, { hidden: 0 });
    render(root, ctx, personId, tab);
  });

  // ---- basics: strip under the name + the Profile grid (same facts, two densities) ----
  // marital status is read from the map (a spouse relationship) unless she's set an override
  let spouseName = null;
  for (const r of rels) {
    if (r.kind !== 'spouse') continue;
    const other = await store.getPerson(r.a_id === person.id ? r.b_id : r.a_id);
    if (other) { spouseName = other.display_name; break; }
  }
  const marital = person.marital_status
    ? person.marital_status + (spouseName ? ` · ${spouseName}` : '')
    : (spouseName ? `Married · ${spouseName}` : (couples.length ? `Partner · ${couples[couples.length - 1].other.display_name}` : null));
  const bornDate = bornText(person);
  const born = bornDate && person.birth_time ? `${bornDate} · ${person.birth_time_precision === 'approx' ? '~' : ''}${fmtTime12h(person.birth_time)}` : bornDate;
  const age = ageText(person);
  // a grid row per fact (candidate B, her pick 2026-09-17: "compact three-
  // zone header" — same k/v language as the Profile-details widget below,
  // just the five she reads at a glance; a blank one stays tappable, same
  // as the old dot-strip
  const basics = [
    { k: 'Born', text: born, missing: 'birth date' },
    { k: 'Age', text: age === 'unknown' ? null : age, missing: 'age' },
    { k: 'Gender', text: person.gender || null, missing: 'gender' },
    { k: 'Nationality', text: person.nationality || null, missing: 'nationality' },
    { k: 'Birthplace', text: person.birth_place || null, missing: 'birthplace' },
    { k: 'Marital', text: marital, missing: 'marital status' },
  ];
  const strip = root.querySelector('#basics-strip');
  strip.innerHTML = basics.map((b) => `<div class="k">${b.k}</div><div class="v ${b.text ? 'set' : 'missing'}" title="${b.text ? 'Tap to edit' : 'Tap to fill in'}">${b.text ? esc(b.text) : `— <span style="font-size:10px">${b.missing}</span>`}</div>`).join('');
  // every fact opens Edit in one tap: Edit itself moved into ⋯ (her pick,
  // 2026-12-23), so the facts are the writer beside what she reads (review,
  // 2026-12-23). A Their story chip under Marital still goes to the story.
  strip.querySelectorAll('.v').forEach((el) => el.addEventListener('click', (ev) => { if (!ev.target.closest('a')) openEdit(); }));
  // A: a Their story chip under the Marital row — one per partner, named
  // only when there's more than one to tell apart
  if (couples.length) {
    const maritalV = [...strip.querySelectorAll('.k')].find((k) => k.textContent === 'Marital')?.nextElementSibling;
    maritalV?.insertAdjacentHTML('beforeend', `<div class="story-chips">${couples.map((c) => storyChip(c, couples.length > 1, false)).join('')}</div>`);
  }

  // any other tab: mount that page under the header and stop here
  if (tab !== 'profile') {
    const mod = await TAB_MODULES[tab]();
    // a tab page may hand back an unmount (Review's key handler) — pass it up so the router calls it on leave
    // the Tree tab sets Demographics and Numerology & zodiac beside the tree
    const tabOpts = tab === 'relations' ? { side: root.querySelector('.zd-two'), sideHome: root.querySelector('#zd-two-home') } : undefined;
    const unmount = await mod.render(root.querySelector('#tab-body'), ctx, personId, tabOpts);
    ctx.setTitle(person.display_name);
    return typeof unmount === 'function' ? unmount : undefined;
  }

  root.querySelector('#chart-slot').appendChild(chartPanel(person, status));
  // each couple's children, read off the tree, for the story box's line (2026-10-23)
  const kidsByRel = new Map(await Promise.all(couples.map(async ({ rel, other }) => {
    const ids = coupleChildIds([...rels, ...(await store.listRelationshipsForPerson(other.id))], person.id, other.id);
    return [rel.id, (await Promise.all(ids.map((id) => store.getPerson(id)))).filter((c) => c && !c.deleted_at)];
  })));
  renderStoryRows(root.querySelector('#story-rows'), ctx, person, couples, relEvents, kidsByRel);

  // ---- the life map: the ribbon, the why of a mark, the family tree, compare ----
  const peopleInCase = await store.listPeople(ctx.caseId);
  const lifeData = buildLifeLine({ person, events: [...events, ...relEvents], rels, people: peopleInCase, outcomes: await store.listEventOutcomes() });
  const lifeEl = root.querySelector('#life-line');
  const whySlot = root.querySelector('#why-slot');
  // one mark's own event edited or deleted (her ask, 2026-09-28: "how to
  // edit" — there was no way to fix a wrong title/date, or remove one,
  // once it was already on the line) — same refresh shape as onOutcome:
  // re-read events from the store (a mutation lands on the DB row, not on
  // this closure's own `events`), rebuild the ribbon in place, no top re-render
  const refreshLifeLine = async () => {
    const freshEvents = await store.listEventsForPerson(person.id);
    Object.assign(lifeData, buildLifeLine({ person, events: [...freshEvents, ...relEvents], rels, people: peopleInCase, outcomes: await store.listEventOutcomes() }));
    await renderLifeLine(lifeEl, lifeData, { onPick: showWhy, store, people: peopleInCase });
  };
  const showWhy = async (m) => renderWhyCard(whySlot, m, lifeData, {
    person, people: peopleInCase,
    video: m.event && !m.rel && !m.cluster ? (await store.listEventVideos(m.event.id))[0] : null,
    onOutcome: async (mark, oc) => {
      // her tag wins over the record's inference; the ribbon and the card redraw in place
      await store.setEventOutcome(mark.event.id, oc);
      Object.assign(lifeData, buildLifeLine({ person, events: [...events, ...relEvents], rels, people: peopleInCase, outcomes: await store.listEventOutcomes() }));
      await renderLifeLine(lifeEl, lifeData, { onPick: showWhy, store, people: peopleInCase });
      const again = lifeData.marks.find((x) => x.id === mark.id);
      if (again) {
        lifeEl.querySelector(`.lm-mark[data-id="${CSS.escape(again.id)}"]`)?.classList.add('on');
        showWhy(again);
      }
    },
    onEdit: (mark) => ctx.openDrawer((body) => renderEventEditForm(body, ctx, mark.event, async () => {
      ctx.closeDrawer();
      await refreshLifeLine();
      const again = lifeData.marks.find((x) => x.id === mark.id);
      if (again) {
        lifeEl.querySelector(`.lm-mark[data-id="${CSS.escape(again.id)}"]`)?.classList.add('on');
        showWhy(again);
      } else whySlot.innerHTML = '';
    })),
    onDelete: async (mark) => {
      await store.deleteEvent(mark.event.id);
      await refreshLifeLine();
      whySlot.innerHTML = '';
    },
  });
  // empty states hand her straight to the + Add sheet (openAdd is declared
  // below; it only runs on a tap, long after this render has finished)
  const addFromEmpty = () => { openAdd(); setTimeout(() => tools.querySelector('#ev-title')?.focus(), 80); };
  await renderLifeLine(lifeEl, lifeData, { onPick: showWhy, onAdd: addFromEmpty, store, people: peopleInCase });
  root.querySelector('#ll-add-btn')?.addEventListener('click', addFromEmpty);
  root.querySelector('#ll-pictures-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    clearInlineNote(btn);
    // this searches Wikidata with the titles of their events (schools, places): Celebrity cases only
    if (!kase || kase.shelf !== 'celebrity') { inlineNote(btn, 'Known people are never looked up online. Mark them Celebrity first (⋯).'); return; }
    btn.disabled = true; btn.textContent = 'Collecting pictures…';
    try {
      const r = await collectEventPictures(store, events, (msg) => { btn.textContent = `Collecting pictures — ${msg}`; });
      btn.disabled = false; btn.textContent = '+ Collect pictures';
      if (!r.checked) { inlineNote(btn, 'Every award, move or school here already has one, or none is dated yet.'); return; }
      if (!r.found) { inlineNote(btn, `Checked ${r.checked} — no picture found for any of them.`); return; }
      // the pictures just landed on the DB rows, not on this closure's own
      // `events` — re-read so the redraw below actually sees them
      const freshEvents = await store.listEventsForPerson(person.id);
      Object.assign(lifeData, buildLifeLine({ person, events: [...freshEvents, ...relEvents], rels, people: peopleInCase, outcomes: await store.listEventOutcomes() }));
      await renderLifeLine(lifeEl, lifeData, { onPick: showWhy, store, people: peopleInCase });
      inlineNote(btn, `${r.found} of ${r.checked} found.`);
    } catch (err) {
      btn.disabled = false; btn.textContent = '+ Collect pictures';
      inlineNote(btn, `Couldn't reach Wikidata — ${err.message}. Are you online?`);
    }
  });

  // ---- Family widget: a compact tree, not the old circle-of-cards (her
  // ask, 2026-09-15: "I just want to see the family tree"). A fresh pan/
  // zoom state per render — never relations.js's module-level treeState —
  // so working this mini-tree can never move the real Relations-tab tree. ----
  const famTreeSlot = root.querySelector('#family-tree');
  const famTreeState = { up: 1, down: 1, scale: 1 };
  // re-fetch relationships on every rerender, not the Promise.all snapshot
  // above — a save inside this same tree (confirming a link, editing a
  // marriage/divorce year) must show up immediately, the same as it does
  // on the real Relations tab, whose own rerender re-renders the whole page
  const rerenderFamTree = async () => {
    const freshRels = await store.listRelationships(ctx.caseId);
    famTreeSlot.innerHTML = '';
    renderTree(famTreeSlot, ctx, peopleInCase, freshRels, person.id, rerenderFamTree, { compact: true, state: famTreeState });
  };
  if (famTreeSlot) rerenderFamTree();
  root.querySelector('#year-list-btn')?.addEventListener('click', () => {
    const yl = root.querySelector('#year-list');
    yl.hidden = !yl.hidden;
    root.querySelector('#year-list-btn').innerHTML = `${zdIcon('list')}${yl.hidden ? 'Year list' : 'Hide year list'}`;
  });

  // ---- "+ Add": everything that puts information on this person lives in
  // one sheet (her pick, 2026-09-07) — paste, look up, insert family, works.
  // The block is built with the page (its handlers are wired once, below)
  // and moved into the drawer when she taps; results still land on the page.
  const tools = root.querySelector('#add-tools');
  const openAdd = (opts = {}) => ctx.openDrawer((body) => {
    body.innerHTML = `<h3 class="title" style="margin-bottom:12px">${opts.pasteOnly ? 'Paste into' : 'Add to'} ${esc(person.display_name)}</h3>`;
    tools.hidden = false;
    tools.querySelector('#add-lookup').hidden = !!opts.pasteOnly;
    tools.querySelector('#add-byhand').hidden = !!opts.pasteOnly;
    tools.querySelector('#add-import').open = !!opts.pasteOnly;
    body.appendChild(tools);
    if (opts.pasteOnly) setTimeout(() => tools.querySelector('#pi-text')?.focus(), 80);
  });
  root.querySelector('#add-btn')?.addEventListener('click', openAdd);
  // her ask, 2026-09-26 ("too many options... too hard to navigate"): a
  // straight shot to the paste box for when she just has facts to drop in,
  // skipping Look up and the by-hand forms entirely — same sheet, same
  // #pi-save handler, just opened pre-expanded with the rest hidden
  root.querySelector('#paste-btn')?.addEventListener('click', () => openAdd({ pasteOnly: true }));
  // the Family widget's own "+ From Wikipedia" (her ask, 2026-09-15: "easily
  // add family") — straight to the Look-up field, already pre-filled with
  // her own name and now the sheet's first field (ask28, 2026-09-19: wiki
  // lookup moved to the top), instead of hunting for it
  root.querySelector('#fam-add-btn')?.addEventListener('click', () => { openAdd(); setTimeout(() => tools.querySelector('#lk-name')?.focus(), 80); });
  // "+ add & link" (her ask, 2026-09-28: "make it easier to add family" —
  // said right after adding a private relative by hand, which meant
  // leaving Profile for the Relations tab, since this button only ever
  // did a Wikipedia lookup of THIS person, no help at all for a private
  // one). Upgraded the same day, same ask continued: a flat form with a
  // "Their parent"/"Their child" dropdown proved genuinely easy to pick
  // backwards (her real Manuel Dad case, landing as Manuel's CHILD on the
  // tree) — renderAddFamilyMember replaces it with a short, animated,
  // one-thing-at-a-time flow whose relationship choice is a full sentence
  // with real names ("Manuel Dad is Manuel's parent"), never misreadable,
  // plus a way to remove an existing backwards link right there on step 1.
  root.querySelector('#fam-quick-btn')?.addEventListener('click', () => ctx.openDrawer((body) => renderAddFamilyMember(body, ctx, peopleInCase, {
    lockedPersonId: person.id,
    heading: `Add family to ${person.display_name}`,
  })));
  // Enter in the Look up field looks up, explicitly — there's no <form> here to do it for free
  tools.querySelector('#lk-name').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); e.stopPropagation();
    tools.querySelector('#lk-search').click();
  });

  // ---- Add an event by hand (her ask, 2026-09-07: the Board and the life
  // line read events, and nothing put any there) — her entry is the record,
  // like the paste box; the date keeps its honest precision ----
  tools.querySelector('#ev-save').addEventListener('click', async () => {
    const btn = tools.querySelector('#ev-save');
    clearInlineNote(btn);
    const title = tools.querySelector('#ev-title').value.trim();
    const kind = tools.querySelector('#ev-kind').value;
    const dateText = tools.querySelector('#ev-date').value.trim();
    if (!title) { inlineNote(btn, 'Say what happened first.'); return; }
    const d = dateText ? parseDate(dateText) : null;
    if (dateText && !d) { inlineNote(btn, 'That date didn’t read — try "14 Nov 1996", "Nov 1996" or "1996".'); return; }
    await store.createEvent({ case_id: ctx.caseId, person_id: person.id, title, kind, date: d ? d.date : null, date_precision: d ? d.precision : 'unknown', date_year_min: d ? d.year : null, date_year_max: d ? d.year : null });
    sessionStorage.setItem('c7-pi-result', `Event added — ${title} · ${d ? preciseText(d) : 'undated'}. It reads on the life line and the Board.`);
    ctx.closeDrawer();
    render(root, ctx, personId, tab);
  });
  tools.querySelector('#ev-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); tools.querySelector('#ev-date').focus(); } });
  // without this, Enter here bubbles to the drawer-wide fallback (main.js)
  // and clicks whichever .btn-primary happens to come first in the sheet —
  // found in review, 2026-09-19: that used to be #ev-save by coincidence,
  // but now that Look-up is first, it silently fired a Wikidata search instead
  tools.querySelector('#ev-kind').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); tools.querySelector('#ev-date').focus(); } });
  tools.querySelector('#ev-date').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); tools.querySelector('#ev-save').click(); } });

  // ---- Alternate birthday (her ask, 2026-09-08: "add an alternate birthday
  // and include the evidence for it") — a candidate date that does NOT
  // touch the accepted birth date. It becomes the same kind of 'birth' claim
  // the paste box and Wikidata lookup already create (so Review already
  // knows how to show it: "Born <date>"), plus a real Evidence record — a
  // note or a link, whichever she typed — linked to BOTH the claim (so it
  // sits right there when she decides) and the person (so it stays
  // browsable afterward, whichever way the decision goes; Review only ever
  // lists drafted claims, so a claim's own evidence would otherwise vanish
  // the moment it's accepted or rejected). Nothing changes on her profile
  // until she accepts it in Review.
  tools.querySelector('#alt-bday-date').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); tools.querySelector('#alt-bday-source').focus(); } });
  tools.querySelector('#alt-bday-source').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); tools.querySelector('#alt-bday-save').click(); } });
  tools.querySelector('#alt-bday-save').addEventListener('click', async () => {
    const btn = tools.querySelector('#alt-bday-save');
    clearInlineNote(btn);
    const dateText = tools.querySelector('#alt-bday-date').value.trim();
    const source = tools.querySelector('#alt-bday-source').value.trim();
    if (!dateText) { inlineNote(btn, 'Say what the alternate date is.'); return; }
    const d = parseDate(dateText);
    if (!d) { inlineNote(btn, 'That date didn’t read — try "14 Nov 1996", "Nov 1996" or "1996".'); return; }
    if (!source) { inlineNote(btn, 'Say where this date comes from — that becomes the evidence for it.'); return; }
    const claimId = await store.createClaim({
      case_id: ctx.caseId, target_type: 'person', target_id: person.id,
      field: 'birth', value: { precision: d.precision, date: d.date, year: d.year },
      origin: 'user', rationale: source,
    });
    const isLink = /^https?:\/\//i.test(source);
    const ev = await store.createEvidence({
      case_id: ctx.caseId, type: isLink ? 'clipping' : 'note',
      title: `Alternate birthday for ${person.display_name} — ${preciseText(d)}`,
      original_url: isLink ? source : null,
      notes: isLink ? null : source,
      verification: 'drafted', dated: new Date().toISOString().slice(0, 10),
    });
    await store.linkEvidence({ evidence_id: ev.id, target_type: 'claim', target_id: claimId, note: source });
    await store.linkEvidence({ evidence_id: ev.id, target_type: 'person', target_id: person.id, note: 'alternate birthday' });
    tools.querySelector('#alt-bday-date').value = '';
    tools.querySelector('#alt-bday-source').value = '';
    sessionStorage.setItem('c7-pi-result', `Alternate birthday saved as a candidate — ${preciseText(d)}, with its evidence. It won’t change ${person.display_name.split(/\s+/)[0]}’s birth date until you accept it in Review.`);
    ctx.closeDrawer();
    render(root, ctx, personId, tab);
  });
  // ---- ★ Inspo and traits, from the person's own page (her picks,
  // 2026-10-29: the Inspo board and Patterns sat almost unused, because a
  // person had to be retyped there). Chips toggle; "+" makes a new one.
  // (⋯ → Inspo is wired above the tab split, so it works on every tab;
  // paintInspo is a function declaration, so it is ready there too)
  async function paintInspo() {
    const inspoSlot = root.querySelector('#inspo-slot');
    const themes = await store.listInspoThemes();
    const inTheme = new Map();
    for (const t of themes) {
      const hit = (await store.listInspoPeople(t.id)).find((x) => x.person_id === person.id);
      if (hit) inTheme.set(t.id, hit.id);
    }
    inspoSlot.innerHTML = `<div class="zd-pickrow">
      <span class="zd-pick-label">Inspo</span>
      ${themes.map((t) => `<button type="button" class="chip zd-pick${inTheme.has(t.id) ? ' on' : ''}" data-t="${esc(t.id)}">${inTheme.has(t.id) ? '✓ ' : ''}${esc(t.name)}</button>`).join('')}
      <button type="button" class="chip zd-pick-new">+ theme</button>
      <span class="zd-pick-form" hidden><input class="input" placeholder="Theme name" autocomplete="off"><button type="button" class="btn btn-ghost btn-sm">Add</button></span>
      ${inTheme.size ? '<a class="chip zd-pick-go" href="#/inspo">Open Inspo →</a>' : ''}
    </div>`;
    const addTo = async (themeId) => {
      await store.createInspoPerson({
        theme_id: themeId, name: person.display_name, tagline: person.occupation || null,
        photo_path: person.photo_path || null, photo_url: person.photo_url || null,
        wikidata_id: person.wikidata_id || null, person_id: person.id,
      });
      try { localStorage.setItem('c7-inspo-theme', themeId); } catch (_) { /* private mode */ }
    };
    inspoSlot.querySelectorAll('.zd-pick[data-t]').forEach((b) => b.addEventListener('click', async () => {
      const t = b.dataset.t;
      if (inTheme.has(t)) await store.deleteInspoPerson(inTheme.get(t)); else await addTo(t);
      paintInspo();
    }));
    wirePickNew(inspoSlot, async (name) => { await addTo(await store.createInspoTheme(name)); paintInspo(); });
  }
  const traitsRow = root.querySelector('#traits-row');
  async function paintTraits() {
    const all = await store.listTraitTags();
    const mine = new Set((await store.listTagsForTarget('person', person.id)).map((t) => t.id));
    traitsRow.innerHTML = `
      <span class="zd-pick-label">Traits</span>
      ${all.map((t) => `<button type="button" class="chip zd-pick${mine.has(t.id) ? ' on' : ''}" data-t="${esc(t.id)}">${esc(t.name)}</button>`).join('')}
      <button type="button" class="chip zd-pick-new">+ trait</button>
      <span class="zd-pick-form" hidden><input class="input" placeholder="Trait name" autocomplete="off"><button type="button" class="btn btn-ghost btn-sm">Add</button></span>`;
    traitsRow.querySelectorAll('.zd-pick[data-t]').forEach((b) => b.addEventListener('click', async () => {
      if (mine.has(b.dataset.t)) await store.untagTarget(b.dataset.t, 'person', person.id);
      else await store.tagTarget(b.dataset.t, 'person', person.id);
      paintTraits();
    }));
    wirePickNew(traitsRow, async (name) => { await store.tagTarget(await store.ensureTag(name), 'person', person.id); paintTraits(); });
  }
  /** "+ theme" / "+ trait": opens a one-field form beside the chips; Enter or Add saves. */
  function wirePickNew(scope, onSave) {
    const form = scope.querySelector('.zd-pick-form'), input = form.querySelector('input');
    scope.querySelector('.zd-pick-new').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) input.focus(); });
    const save = () => { const v = input.value.trim(); if (!v) { input.focus(); return; } onSave(v); };
    form.querySelector('button').addEventListener('click', save);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  }
  paintTraits();

  // the Board's (or the life line's) empty state sent her here for the first event
  // ('paste' = the Cases row's Import button or an old Import link, since the
  // Import tab folded into Paste on 2026-10-29)
  const openFlag = sessionStorage.getItem('c7-open-add');
  if (openFlag && tab === 'profile') {
    sessionStorage.removeItem('c7-open-add');
    if (openFlag === 'paste') openAdd({ pasteOnly: true });
    else {
      openAdd();
      setTimeout(() => tools.querySelector('#ev-title')?.focus(), 80);
    }
  }
  // a brand-new person, just created from a cold start — her ask, 2026-09-28:
  // "when i add a person, make an animated workflow - i usually add their
  // relationships, family tree and life events." No-ops for everyone else.
  maybeStartNewPersonFlow(ctx, person, () => render(root, ctx, personId, tab));

  // ---- Life events, reached from the "more" menu on a matched record
  // (ask28, 2026-09-18 — this used to be its own flat button that re-ran
  // the same Wikidata search; SPEC §30): marriages with their dates,
  // awards, positions, homes, schools — from Wikidata, as the record; a
  // marriage also dates the relationship ----
  const whenText = (c) => (c.date ? preciseText(c.date) : '—');
  async function showLifeEventsPicker(m, slot) {
    slot.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)">Reading their life events from Wikidata…</div>';
    let list = [];
    try { list = await fetchLifeEvents(m.id); }
    catch (e) { slot.innerHTML = `<div class="inline-note">Life events could not be read — ${e.message}</div>`; return false; }
    if (!list.length) { slot.innerHTML = '<div class="inline-note">Wikidata holds no dated marriages, awards, positions, homes or schools on that record.</div>'; return false; }
    if (!person.wikidata_id) await store.updatePerson(person.id, { wikidata_id: m.id });
    const existing = await store.listEventsForCase(ctx.caseId);
    const isHere = (c) => alreadyHere(c, existing, person.id);
    const on = new Set(LIFE_GROUPS.map((g) => g.key));
    const picked = new Set(list.filter((c) => !isHere(c) && c.date).map((c) => c.key)); // undated rows start unticked
    const counts = countByGroup(list);
    const visible = (c) => on.has(c.group);
    const countNew = () => list.filter((c) => visible(c) && picked.has(c.key) && !isHere(c)).length;
    const paint = () => {
      const shown = list.filter(visible);
      const already = list.filter(isHere).length;
      const n = countNew();
      slot.innerHTML = `
        <div class="row wrap" style="gap:6px;margin:8px 0;align-items:center">
          ${LIFE_GROUPS.map((g) => (counts[g.key] ? `<button type="button" class="chip ${on.has(g.key) ? 'brass' : ''}" data-g="${g.key}" style="cursor:pointer;border:0" title="${on.has(g.key) ? 'Hide' : 'Show'} ${g.label.toLowerCase()}">${g.label} · ${counts[g.key]}</button>` : '')).join('')}
          ${already ? `<span class="mono" style="font-size:11px;color:var(--text-3);margin-left:auto">${already} already here</span>` : ''}
        </div>
        <div class="stack" style="gap:2px;max-height:320px;overflow:auto">
          ${shown.map((c) => `<label class="list-row" style="min-height:32px;padding:4px 8px;gap:8px;cursor:pointer"><input type="checkbox" data-k="${esc(c.key)}" ${isHere(c) ? 'checked disabled' : picked.has(c.key) ? 'checked' : ''}><span class="mono" style="font-size:11px;color:var(--text-3);width:92px;flex:none">${whenText(c)}</span><span class="main" style="font-size:12px">${esc(c.title)}</span>${!c.date ? '<span class="chip" title="No date on the record — it would only show in the year list">undated</span>' : ''}<span class="chip">${LIFE_GROUPS.find((g) => g.key === c.group).label.toLowerCase()}</span></label>`).join('')}
        </div>
        <div class="row wrap" style="gap:8px;margin-top:8px;align-items:center"><button class="btn btn-primary btn-sm" id="le-add" ${n ? '' : 'disabled'}>Add ${n} event${n === 1 ? '' : 's'}</button><span style="font-size:11px;color:var(--text-3)">Each lands on the life line and the Board citing Wikidata; a marriage also dates the relationship.</span></div>`;
      slot.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.g; if (on.has(k)) on.delete(k); else on.add(k); paint(); }));
      slot.querySelectorAll('[data-k]').forEach((cb) => cb.addEventListener('change', () => {
        if (cb.checked) picked.add(cb.dataset.k); else picked.delete(cb.dataset.k);
        const nn = countNew(); const ab = slot.querySelector('#le-add'); ab.disabled = !nn; ab.textContent = `Add ${nn} event${nn === 1 ? '' : 's'}`;
      }));
      slot.querySelector('#le-add').addEventListener('click', async () => {
        const chosen = list.filter((c) => visible(c) && picked.has(c.key) && !isHere(c));
        slot.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)" id="le-prog">Adding life events…</div>';
        const prog = slot.querySelector('#le-prog');
        const r = await addLifeEvents(store, ctx.caseId, person.id, chosen, (msg) => { if (prog.isConnected) prog.textContent = `Adding life events… ${msg}`; });
        paintAdded(r);
      });
    };
    // What actually got written, shown in place instead of a one-shot banner
    // she has to leave the sheet to go check (her ask, 2026-09-21: "then i
    // have to find info to review" — she'd applied the "Use this" facts'
    // Review-queue mental model to life events, which auto-accept and were
    // never queued anywhere to find; see SPEC for the full trace). The sheet
    // stays open — ctx.rerender() tears down any open drawer (main.js), so
    // it's deferred to "Done", a deliberate step after she's seen the list.
    function paintAdded(r) {
      const extras = [];
      if (r.dated) extras.push(`${r.dated} relationship${r.dated === 1 ? '' : 's'} dated`);
      if (r.skipped) extras.push(`${r.skipped} already here`);
      if (r.undated) extras.push(`${r.undated} undated`);
      const rowsHtml = r.created.map((it) => `
        <div class="list-row" data-id="${it.id}" style="min-height:32px;padding:4px 8px;gap:8px">
          <span class="mono" style="font-size:11px;color:var(--text-3);width:92px;flex:none">${it.date ? preciseText(it.date) : '—'}</span>
          <span class="main" style="font-size:12px;flex:1">${esc(it.title)}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-remove="${it.id}" data-claim="${it.claimId}" title="Remove this event">Remove</button>
        </div>`).join('');
      slot.innerHTML = `
        <div class="inline-note" style="border-left-color:var(--green)">${r.created.length ? 'From Wikidata, now on the life line and the Board — remove any that don’t belong:' : 'Nothing new — every ticked event was already here.'}</div>
        ${rowsHtml ? `<div class="stack" style="gap:2px;margin-top:8px;max-height:280px;overflow:auto">${rowsHtml}</div>` : ''}
        ${extras.length ? `<div class="mono" style="font-size:11px;color:var(--text-3);margin-top:8px">${extras.join(' · ')}</div>` : ''}
        <div class="row wrap" style="gap:8px;margin-top:8px"><button class="btn btn-primary btn-sm" id="le-done">Done</button></div>`;
      slot.querySelectorAll('[data-remove]').forEach((btn) => btn.addEventListener('click', async () => {
        btn.disabled = true;
        await store.deleteEvent(btn.dataset.remove);
        await store.deleteClaim(btn.dataset.claim);
        slot.querySelector(`[data-id="${btn.dataset.remove}"]`)?.remove();
      }));
      slot.querySelector('#le-done').addEventListener('click', () => { ctx.closeDrawer(); ctx.rerender(); });
    }
    paint();
    return true;
  }

  const grid = root.querySelector('#profile-grid');
  const row = (k, v) => `<span class="k">${k}</span><span class="v${v ? '' : ' empty'}">${v || '—'}</span>`;
  // only worth a row when it says something display_name doesn't already —
  // a stage name's real birth name, not a restatement of the same name
  const nabDiffers = person.name_at_birth && person.name_at_birth.trim().toLowerCase() !== person.display_name.trim().toLowerCase();
  grid.innerHTML = [
    row('Born', born ? `${born}${person.birth_place ? ' · ' + person.birth_place : ''}` : null),
    ...(nabDiffers ? [row('Name at birth', person.name_at_birth)] : []),
    row('Age', age === 'unknown' ? null : age),
    row('Died', person.death_date ? fmtLongDate(person.death_date) : null),
    row('Died in', person.death_place),
    row('Cause of death', person.death_manner),
    row('Gender', person.gender),
    row('Nationality', person.nationality),
    row('Marital', marital ? `${marital}${!person.marital_status && spouseName ? ' <span style="color:var(--text-3);font-size:10px">(from relationships)</span>' : ''}` : null),
    row('Occupation', person.occupation),
    row('Ref · status', `${person.ref_code || '—'} · ${person.status}`),
  ].join('');

  // ---- import information: paste, parse, save, report ----
  tools.querySelector('#pi-save').addEventListener('click', async () => {
    const btn = tools.querySelector('#pi-save');
    const text = tools.querySelector('#pi-text').value;
    clearInlineNote(btn);
    // a dated list (two or more "1509 — …" lines, a table, full dates) is a
    // timeline: it drafts to Review exactly as the old Import tab did (her
    // 2026-10-29 pick folded that tab in here); anything else is facts
    const { parseTimelinePaste, draftTimelineClaims } = await import('./import.js');
    const timeline = parseTimelinePaste(text);
    if (timeline.events.length >= 2) {
      btn.disabled = true; btn.textContent = 'Adding…';
      await draftTimelineClaims(store, person.case_id || ctx.caseId, person.id, person.display_name, timeline.events, timeline.facts);
      sessionStorage.setItem('c7-pi-result', `${timeline.events.length} dated event${timeline.events.length === 1 ? '' : 's'} drafted to Review${timeline.facts.length ? `, plus ${timeline.facts.length} undated note${timeline.facts.length === 1 ? '' : 's'}` : ''}. Open the Review tab to accept them.`);
      ctx.closeDrawer();
      render(root, ctx, personId, tab); // stay on Profile: a bare re-render would now pick the Tree
      return;
    }
    const parsed = parseProfileText(text);
    if (!parsed.recognised.length) {
      inlineNote(btn, text.trim() ? `Nothing recognised in that. Try "dob 15 Sept 2024", "Russian", "female", "married", "born in Moscow", "died 2020", "aka …".` : 'Paste something first.');
      return;
    }
    if (Object.keys(parsed.fields).length) await store.updatePerson(person.id, parsed.fields);
    for (const a of parsed.aliases) await store.createAlias({ person_id: person.id, alias: a.alias, kind: a.kind });
    const saved = parsed.recognised.map((r) => `${r.label}: ${r.value}`).join(' · ');
    const skipped = parsed.unrecognised.length ? ` Not recognised (left alone): ${parsed.unrecognised.map((u) => `“${u}”`).join(', ')}` : '';
    sessionStorage.setItem('c7-pi-result', `Saved — ${saved}.${skipped}`);
    ctx.closeDrawer(); // the sheet's job is done; the result reads on the page
    render(root, ctx, personId, tab);
  });
  // ---- Look up: one search, then one primary action on the matched
  // record — facts drafted to Review AND family inserted together, since
  // those two are the core ask — with Works and Life events one tap away
  // behind a text-labelled "more" menu instead of their own flat buttons
  // (ask28, 2026-09-18: "too many buttons to add... make that more
  // seamless" — four buttons used to each re-run the same search; she
  // picked this over per-match action chips and a pick-categories-first
  // flow; SPEC §30).
  //
  // Wikidata stays the primary, structured source (facts AND family, both
  // straight from a knowledge graph). It runs first, alone, so the common
  // case — a public figure Wikidata already has — looks exactly like it
  // always has: one row, no extra sources shown. Only when Wikidata comes
  // back with nothing does a second, looser-trust pass run: Wikipedia
  // (any subject), plus D-Addicts too when this case is marked fictional
  // (case_file.world) — her ask, 2026-09-20: "multiple sources... like
  // wikipedia", clarified to "combine multiple sources... to add relevant
  // data" and then named a drama wiki for fictional cases specifically. A
  // wiki match has no family to insert and no Works/Life-events list — a
  // prose article isn't a knowledge graph — so it only ever gets the
  // simpler "Use this ▸", nothing tucked behind a "more".
  tools.querySelector('#lk-search').addEventListener('click', async () => {
    const btn = tools.querySelector('#lk-search');
    const resultsEl = tools.querySelector('#lk-results');
    clearInlineNote(btn);
    resultsEl.innerHTML = '';
    btn.disabled = true; btn.textContent = 'Searching…';
    const name = tools.querySelector('#lk-name').value;
    let matches = [];
    const errors = [];
    try { matches = (await searchPeople(name)).map((m) => ({ ...m, source: 'wikidata' })); }
    catch (e) { errors.push(`Wikidata — ${e.message}`); }
    // the profile's own item comes first when it already knows one
    if (person.wikidata_id && !matches.some((m) => m.source === 'wikidata' && m.id === person.wikidata_id)) matches.unshift({ id: person.wikidata_id, label: person.display_name, description: 'this profile’s own Wikidata record', source: 'wikidata' });
    if (!matches.length) {
      const kase = await store.getCase(ctx.caseId);
      const wikisToTry = [WIKIS.wikipedia, ...(kase && kase.world ? [WIKIS.daddicts] : [])];
      for (const wiki of wikisToTry) {
        try { matches.push(...(await searchWiki(wiki, name)).map((m) => ({ ...m, source: wiki.id }))); }
        catch (e) { errors.push(`${wiki.label} — ${e.message}`); }
      }
    }
    btn.disabled = false; btn.textContent = 'Look up';
    if (!matches.length) {
      const reached = errors.length ? ` (${errors.join('; ')})` : '';
      if (!btn.nextElementSibling?.classList.contains('inline-note')) inlineNote(btn, `No match${reached} — likely a private person, which is fine; the paste box below still works.`);
      return;
    }
    // A wiki fallback row and a Wikidata row never both appear from one
    // search (the wiki loop above only runs when Wikidata found nothing),
    // but two wiki rows (Wikipedia + D-Addicts) both describe the SAME
    // subject she just searched — unlike two same-named Wikidata
    // candidates, which are usually different people. Tapping "Use this"
    // on one while another is still reading can draft the same date twice
    // under two different citations, since each fetch snapshots existing
    // claims before either has written anything (found in review,
    // 2026-09-20). Every "Use this" disables ALL of them, not just its own
    // row, closing that window; nothing needs to re-enable them since
    // every path below ends in ctx.rerender(), which tears the whole list
    // down anyway.
    const allUseBtns = [];
    for (const m of matches) {
      const wiki = m.source === 'wikidata' ? null : WIKIS[m.source];
      const wrap = document.createElement('div');
      wrap.className = 'stack';
      wrap.innerHTML = `
        <div class="list-row" style="cursor:default;align-items:flex-start">
          <div class="main"><div class="title" style="font-size:13px">${m.label}${wiki ? ` <span class="chip" style="font-size:10px" title="${wiki.id === 'daddicts' ? 'Fan wiki for Asian dramas' : 'Community-edited encyclopedia'}">${wiki.label}</span>` : ''}</div>${wiki ? '' : `<div class="sub">${m.description || 'no description'} · ${m.id}</div>`}</div>
          <div class="row" style="gap:6px;flex:none">
            <button type="button" class="btn btn-primary btn-sm" data-act="use" title="${wiki ? `Facts drafted to Review, from this page — ${wiki.label}` : 'Facts drafted to Review and family inserted together, from this record'}">Use this ▸</button>
            ${wiki ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-act="more" title="Works or life events from this record">more ▾</button>'}
          </div>
        </div>
        <div class="lk-more-slot"></div>
        <div class="lk-result-slot"></div>
      `;
      const useBtn = wrap.querySelector('[data-act="use"]');
      allUseBtns.push(useBtn);
      const moreBtn = wrap.querySelector('[data-act="more"]');
      const moreSlot = wrap.querySelector('.lk-more-slot');
      const resultSlot = wrap.querySelector('.lk-result-slot');
      // "Use this" and the two "more" pickers all write into the SAME
      // result slot for this match — lock both buttons around whichever
      // one is running so a stray tap can't clobber an in-progress fetch
      // or an already-painted, not-yet-added tick-list (found in review:
      // 2026-09-18)
      const lock = () => { useBtn.disabled = true; if (moreBtn) moreBtn.disabled = true; };
      const unlock = () => { useBtn.disabled = false; if (moreBtn) moreBtn.disabled = false; };

      if (moreBtn) moreBtn.addEventListener('click', () => {
        if (moreSlot.children.length) { moreSlot.innerHTML = ''; moreBtn.textContent = 'more ▾'; return; }
        moreBtn.textContent = 'more ▴';
        moreSlot.innerHTML = '<div class="row wrap" style="gap:6px;margin:6px 0"><button type="button" class="btn btn-ghost btn-sm" data-more="works" title="Albums, songs, books, paintings, buildings and other notable works with their dates — from Wikidata, as the record">+ Works</button><button type="button" class="btn btn-ghost btn-sm" data-more="life" title="Marriages with their dates, awards, positions, homes, schools — from Wikidata, as the record; a marriage also dates the relationship">+ Life events</button></div>';
        moreSlot.querySelector('[data-more="works"]').addEventListener('click', async () => {
          moreSlot.innerHTML = ''; moreBtn.textContent = 'more ▾';
          lock();
          const painted = await showWorksPicker(m, resultSlot);
          if (!painted) unlock();
        });
        moreSlot.querySelector('[data-more="life"]').addEventListener('click', async () => {
          moreSlot.innerHTML = ''; moreBtn.textContent = 'more ▾';
          lock();
          const painted = await showLifeEventsPicker(m, resultSlot);
          if (!painted) unlock();
        });
      });

      useBtn.addEventListener('click', async () => {
        if (useBtn.disabled) return; // already mid-flight from a stray double-tap or another row's "Use this"
        allUseBtns.forEach((b) => { b.disabled = true; });
        lock();
        useBtn.textContent = 'Working…';
        if (wiki) {
          resultSlot.innerHTML = `<div class="inline-note" style="border-left-color:var(--brass)" id="use-progress">Reading the page…</div>`;
          let msg; let ok = true;
          try {
            const article = await fetchWikiArticle(wiki, m.id, m.url);
            const { drafted } = await draftFromWikiText(store, ctx.caseId, person.id, wiki, article);
            const n = drafted.length;
            msg = `${n ? `${n} fact${n === 1 ? '' : 's'} drafted to Review (${drafted.join(', ')})` : 'the page had no plain birth or death date to draft'}, citing ${wiki.label}${article.photoUrl ? ', picture saved' : ''}.`;
          } catch (e) {
            msg = `Lookup failed (${e.message}).`;
            ok = false;
          }
          sessionStorage.setItem('c7-pi-result', msg);
          if (!ok) sessionStorage.setItem('c7-pi-result-ok', '0');
          ctx.rerender();
          return;
        }
        resultSlot.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)" id="use-progress">Fetching facts and their sources…</div>';
        const prog = resultSlot.querySelector('#use-progress');
        let factsMsg; let factsOk = true;
        try {
          const facts = await fetchProfile(m.id);
          const { drafted, renamed } = await draftFromLookup(store, ctx.caseId, person.id, facts);
          const n = drafted.length;
          factsMsg = `Facts — ${n ? `${n} fact${n === 1 ? '' : 's'} drafted to Review (${drafted.join(', ')})` : 'nothing new to draft'}, citing Wikidata${facts.photoUrl ? ', picture saved' : ''}${renamed ? `; the name is now spelt “${renamed}”` : ''}.`;
          if (renamed) await ctx.setCaseId(ctx.caseId); // the case chip / rail switcher may carry the corrected name too
        } catch (e) {
          factsMsg = `Facts — lookup failed (${e.message}).`;
          factsOk = false;
        }
        let feed = null; let feedWrap = null;
        if (resultSlot.isConnected) {
          feedWrap = document.createElement('div');
          feedWrap.className = 'inline-note';
          feedWrap.style.borderLeftColor = 'var(--brass)';
          resultSlot.innerHTML = '';
          resultSlot.appendChild(feedWrap);
          feed = renderWikiFeed(feedWrap);
        }
        let familyMsg; let familyOk = true;
        try {
          const r = await insertFamily(store, ctx.caseId, person.id, m.id, (msg) => feed?.addLine(msg));
          const bits = [
            r.created.length ? `${r.created.length} new ${r.created.length === 1 ? 'person' : 'people'} with their profiles` : null,
            r.linked.length ? `${r.linked.length} already here (${r.linked.join(', ')})` : null,
            `${r.relationships} relationship${r.relationships === 1 ? '' : 's'} drawn`,
            r.pictures ? `${r.pictures} picture${r.pictures === 1 ? '' : 's'}` : null,
            r.failed.length ? `couldn't read ${r.failed.join(', ')}` : null,
          ].filter(Boolean).join(' · ');
          familyMsg = r.total ? `Family — ${bits}.` : 'Family — Wikidata lists no relatives on that record.';
        } catch (e) {
          familyMsg = `Family — insert failed (${e.message}).`;
          familyOk = false;
        }
        // "maximum amount of info… all categories of life and work" (her
        // synth22, 2026-09-28) — works and life events used to need a
        // separate "more ▾" toggle and a second click each (below); "Use
        // this ▸" now pulls both straight in too, same directness as family
        // above (everything Wikidata has, cited, no picking-through first —
        // she can still remove any one item afterward from where it lands)
        let worksMsg = ''; let worksOk = true;
        try {
          feed?.addLine('Reading their works…');
          // same exclusion the case-creation "+ works" checkbox already
          // applies (works.js) — duets/covers and compilations stay a
          // manual pick from the profile's own picker, where they can be
          // judged one at a time, rather than silently landing as if solely hers
          const works = (await fetchWorks(m.id, (msg) => feed?.addLine(msg))).filter((w) => !w.shared && !w.suspect && !w.compilation);
          const wr = await addWorks(store, ctx.caseId, person.id, works, (msg) => feed?.addLine(msg));
          worksMsg = wr.added ? ` Works — ${wr.added} added${wr.undated ? ` (${wr.undated} without a release date)` : ''}.` : '';
        } catch (e) { worksMsg = ` Works could not be read (${e.message}).`; worksOk = false; }
        let eventsMsg = ''; let eventsOk = true;
        try {
          feed?.addLine('Reading their life events…');
          const lifeEvents = await fetchLifeEvents(m.id);
          const lr = await addLifeEvents(store, ctx.caseId, person.id, lifeEvents, (msg) => feed?.addLine(msg));
          eventsMsg = lr.added ? ` Life events — ${lr.added} added${lr.dated ? `, ${lr.dated} relationship${lr.dated === 1 ? '' : 's'} dated` : ''}.` : '';
        } catch (e) { eventsMsg = ` Life events could not be read (${e.message}).`; eventsOk = false; }
        const allOk = factsOk && familyOk && worksOk && eventsOk;
        feed?.finish(allOk ? 'Done — everything Wikidata has on record.' : 'Done — some of this could not be read, see below.');
        sessionStorage.setItem('c7-pi-result', `${factsMsg} ${familyMsg}${worksMsg}${eventsMsg} Everything cites Wikidata; relationships arrive unconfirmed.`);
        if (!allOk) sessionStorage.setItem('c7-pi-result-ok', '0');
        ctx.rerender();
      });

      resultsEl.appendChild(wrap);
    }
  });

  // ---- Works, reached from the "more" menu on a matched record (her ask,
  // 2026-09-04; moved off its own flat button 2026-09-18, ask28, SPEC §30):
  // albums / EPs / singles / songs for a musician, PLUS books / paintings /
  // buildings / discoveries for anyone else (her ask, 2026-09-21: "include
  // more than just musical works"), PLUS film and TV credits — acting and
  // directing — for an actor (her ask, 2026-09-28: "include wikipedia
  // music/albums in lifes works, filmography etc") — from the person's
  // Wikidata item, as the record. Pick the types, tick the works, Add;
  // each becomes a 'release' event citing whichever Wikidata property
  // actually dated it.
  async function showWorksPicker(m, slot) {
    slot.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)" id="wk-reading">Reading their works from Wikidata — up to a minute for a long catalogue when the service is busy…</div>';
    const reading = slot.querySelector('#wk-reading');
    let works = [];
    try { works = await fetchWorks(m.id, (msg) => { if (reading.isConnected) reading.textContent = `Reading their works from Wikidata — ${msg}`; }); }
    catch (e) { slot.innerHTML = `<div class="inline-note">Works could not be read — ${e.message}</div>`; return false; }
    if (!works.length) { slot.innerHTML = '<div class="inline-note">Wikidata lists no notable works — musical or otherwise — on that record.</div>'; return false; }
    const FAILED_SOURCE_LABEL = { music: 'musical', general: 'other non-musical', filmography: 'filmography' };
    const failNote = works.failedSource ? `<div class="inline-note" style="border-left-color:var(--red)">Couldn't read ${works.failedSource.split('+').map((k) => FAILED_SOURCE_LABEL[k] || k).join(' or ')} works right now — showing what did load; try again in a moment for the rest.</div>` : '';
    const existingIds = new Set((await store.listEventsForPerson(person.id)).map((e) => e.wikidata_id).filter(Boolean));
    const isHere = (w) => w.memberQids.some((q) => existingIds.has(q));
    const on = new Set(WORK_GROUPS.map((g) => g.key)); // every family on (her call); compilations & live are a sub-switch, off
    let compOn = false;
    const visible = (w) => [...w.families].some((f) => on.has(f)) && !(w.compilation && !compOn);
    // shared (duets, covers, standards) and before-career dates start unticked — their date is not hers
    const picked = new Set(works.filter((w) => !isHere(w) && !w.shared && !w.suspect).map((w) => w.qid));
    const counts = countByFamily(works);
    const countNew = () => works.filter((w) => visible(w) && picked.has(w.qid) && !isHere(w)).length;
    const paint = () => {
      const shown = works.filter(visible);
      const already = works.filter(isHere).length;
      const n = countNew();
      slot.innerHTML = `
        ${failNote}
        <div class="row wrap" style="gap:6px;margin:8px 0;align-items:center">
          ${WORK_GROUPS.map((g) => (counts[g.key] ? `<button type="button" class="chip ${on.has(g.key) ? 'brass' : ''}" data-g="${g.key}" style="cursor:pointer;border:0" title="${on.has(g.key) ? 'Hide' : 'Show'} ${g.label.toLowerCase()}">${g.label} · ${counts[g.key]}</button>` : '')).join('')}
          ${counts.compilation ? `<button type="button" class="chip ${compOn ? 'brass' : ''}" data-comp="1" style="cursor:pointer;border:0" title="Compilations, live, box sets and video albums — off by default so the studio albums stand out">Compilations &amp; live · ${counts.compilation}</button>` : ''}
          ${already ? `<span class="mono" style="font-size:11px;color:var(--text-3);margin-left:auto">${already} already here</span>` : ''}
        </div>
        <div class="stack" style="gap:2px;max-height:320px;overflow:auto">
          ${shown.map((w) => `<label class="list-row" style="min-height:32px;padding:4px 8px;gap:8px;cursor:pointer"><input type="checkbox" data-w="${w.qid}" ${isHere(w) ? 'checked disabled' : picked.has(w.qid) ? 'checked' : ''}><span class="mono" style="font-size:11px;color:var(--text-3);width:82px;flex:none">${w.display || '—'}</span><span class="main" style="font-size:12px">${w.label}</span>${w.dateSource === 'album' ? '<span class="chip" title="No release date of its own — this is the album’s">via album</span>' : ''}${w.shared ? '<span class="chip" title="Several performers on this record — the date is the song’s first release, not necessarily hers">shared</span>' : ''}${w.suspect ? '<span class="chip" style="color:var(--red)" title="Dated before the career started — Wikidata is probably wrong here">before career start?</span>' : ''}<span class="chip">${w.typeLabel}</span></label>`).join('')}
        </div>
        <div class="row wrap" style="gap:8px;margin-top:8px;align-items:center"><button class="btn btn-primary btn-sm" id="wk-add" ${n ? '' : 'disabled'}>Add ${n} work${n === 1 ? '' : 's'}</button><span style="font-size:11px;color:var(--text-3)">Each becomes a release on the timeline and the Board, citing Wikidata; the date keeps its real precision.</span></div>`;
      slot.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.g; if (on.has(k)) on.delete(k); else on.add(k); paint(); }));
      slot.querySelector('[data-comp]')?.addEventListener('click', () => { compOn = !compOn; paint(); });
      slot.querySelectorAll('[data-w]').forEach((cb) => cb.addEventListener('change', () => {
        if (cb.checked) picked.add(cb.dataset.w); else picked.delete(cb.dataset.w);
        const nn = countNew(); const ab = slot.querySelector('#wk-add'); ab.disabled = !nn; ab.textContent = `Add ${nn} work${nn === 1 ? '' : 's'}`;
      }));
      slot.querySelector('#wk-add').addEventListener('click', async () => {
        const list = works.filter((w) => visible(w) && picked.has(w.qid) && !isHere(w));
        slot.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)" id="wk-prog">Adding works…</div>';
        const prog = slot.querySelector('#wk-prog');
        const r = await addWorks(store, ctx.caseId, person.id, list, (msg) => { if (prog.isConnected) prog.textContent = `Adding works… ${msg}`; });
        sessionStorage.setItem('c7-pi-result', `${r.added} work${r.added === 1 ? '' : 's'} added from Wikidata${r.undated ? ` (${r.undated} without a release date)` : ''}${r.skipped ? ` · ${r.skipped} already here` : ''}. Each cites Wikidata; they read on the timeline and the Board.`);
        ctx.rerender();
      });
    };
    paint();
    return true;
  }

  // a brand-new person-case offers Look up once — one tap to confirm, never automatic
  if (sessionStorage.getItem('c7-offer-lookup')) {
    sessionStorage.removeItem('c7-offer-lookup');
    const offer = document.createElement('div');
    offer.className = 'inline-note';
    offer.style.borderLeftColor = 'var(--brass)';
    offer.innerHTML = `Public figure? <button class="btn btn-primary btn-sm" id="lk-offer" style="margin:0 6px">Look up ${person.display_name}</button> <span style="color:var(--text-3)">— facts go to Review first, nothing is saved blind.</span>`;
    root.querySelector('#pi-result').appendChild(offer); // on the page; the tap opens the "+ Add" sheet and looks up there
    offer.querySelector('#lk-offer').addEventListener('click', () => { offer.remove(); openAdd(); tools.querySelector('#lk-search').click(); });
  }

  const lastResult = sessionStorage.getItem('c7-pi-result');
  if (lastResult) {
    // every OTHER writer of this key is a guaranteed-success flow; "Use
    // this" (the combined Add-from-Wikidata action) is the first that can
    // report a real failure, so it also sets 'c7-pi-result-ok' — absent
    // means success, same as every call site before it (review, 2026-09-18)
    const ok = sessionStorage.getItem('c7-pi-result-ok') !== '0';
    sessionStorage.removeItem('c7-pi-result');
    sessionStorage.removeItem('c7-pi-result-ok');
    const note = document.createElement('div');
    note.className = 'inline-note';
    note.style.borderLeftColor = ok ? 'var(--green)' : 'var(--red)';
    note.textContent = lastResult;
    root.querySelector('#pi-result').appendChild(note);
  }

  // addresses
  const addrEl = root.querySelector('#address-list');
  if (!addresses.length) {
    addrEl.appendChild(emptyState({ missing: 'No addresses on file.', why: 'Nothing has been logged for this person yet.' }));
  } else {
    for (const a of addresses) {
      const row = document.createElement('div');
      row.innerHTML = `<div>${a.label}</div><div class="mono" style="color:var(--text-3);font-size:11px">${a.from_year || '?'}–${a.to_year || 'present'}</div>`;
      addrEl.appendChild(row);
    }
  }

  // relations — one line each. Confirming happens IN PLACE: the old handler
  // re-rendered the whole page, which threw her back to the top ("when I
  // confirm, the page skips to something else", 2026-09-03). "Confirm all"
  // clears the unconfirmed ones in one tap; Review takes them one by one.
  // The per-row confidence bar went: every row said 70, so it said nothing.
  const relEl = root.querySelector('#rel-list');
  if (!rels.length) {
    relEl.appendChild(emptyState({ missing: 'No relationships recorded.', why: 'Add family, household or associate links from the Relations map.', action: 'Go to Relations', onAction: () => ctx.navigate('#/relations') }));
  } else {
    const bulk = document.createElement('div');
    bulk.className = 'row wrap';
    bulk.style.cssText = 'gap:8px;margin-bottom:6px';
    bulk.innerHTML = `<button class="btn btn-ghost btn-sm" id="rel-confirm-all"></button><a class="btn btn-ghost btn-sm" href="#/review" style="text-decoration:none">Review them one by one</a>`;
    relEl.appendChild(bulk);
    const labelled = []; // [label element, relationship] — so Confirm all can repaint every row
    const refreshBulk = () => {
      const n = rels.filter((x) => !x.confirmed && !x.theory_id).length;
      bulk.hidden = !n;
      bulk.querySelector('#rel-confirm-all').textContent = `Confirm all ${n} unconfirmed`;
    };
    // the toggle is rebuilt on every flip so its listeners always match its state
    const setToggle = (label, r) => {
      const btn = document.createElement('button');
      btn.className = `linklike rel-toggle${r.confirmed ? '' : ' brass'}`;
      btn.title = r.confirmed ? 'Confirmed — tap twice to make it unconfirmed' : 'Unconfirmed — tap to confirm';
      btn.textContent = r.confirmed ? 'confirmed ✓' : 'unconfirmed · confirm';
      const old = label.querySelector('.rel-toggle');
      if (old) old.replaceWith(btn); else label.appendChild(btn);
      if (r.confirmed) {
        twoTapConfirm(btn, { confirmLabel: 'Really un-confirm?', onConfirm: async () => { await store.upsertRelationship({ id: r.id, confirmed: 0 }); r.confirmed = 0; setToggle(label, r); refreshBulk(); } });
      } else {
        btn.addEventListener('click', async () => { await store.upsertRelationship({ id: r.id, confirmed: 1 }); r.confirmed = 1; setToggle(label, r); refreshBulk(); });
      }
    };
    bulk.querySelector('#rel-confirm-all').addEventListener('click', async () => {
      for (const r of rels) if (!r.confirmed && !r.theory_id) { await store.upsertRelationship({ id: r.id, confirmed: 1 }); r.confirmed = 1; }
      for (const [label, r] of labelled) setToggle(label, r);
      refreshBulk();
    });
    for (const r of rels) {
      const otherId = r.a_id === person.id ? r.b_id : r.a_id;
      const other = await store.getPerson(otherId);
      if (!other) continue;
      const mySign = signFor(exactBirth(person));
      const otherSign = signFor(exactBirth(other));
      const unsettled = !(mySign.ok && !mySign.boundary && otherSign.ok && !otherSign.boundary);
      const kind = unsettled ? null : relation(mySign.animalIndex, otherSign.animalIndex);

      const row = document.createElement('div');
      row.className = 'row between';
      row.style.gap = '8px';
      const dirLabel = r.kind === 'parent' ? (r.a_id === person.id ? 'parent of' : 'child of')
        : r.kind === 'godparent' ? (r.a_id === person.id ? 'godparent of' : 'godchild of')
        : r.kind;
      const wrap = document.createElement('div');
      wrap.className = 'row';
      wrap.style.cssText = 'gap:8px;min-width:0;flex:1 1 auto';
      wrap.appendChild(relationGlyph(kind || 'neutral', { unsettled }));
      const label = document.createElement('span');
      label.innerHTML = `<a href="#/subject/${other.id}" style="color:var(--text)">${other.display_name}</a> <span class="mono" style="color:var(--text-3);font-size:11px">${dirLabel}${r.theory_id ? '' : ' · '}</span>`;
      if (r.theory_id) {
        // a theory link: named, never confirmed — it belongs to a theory timeline, not the record
        label.insertAdjacentHTML('beforeend', ' <span class="chip violet" title="From a theory timeline — not the record, never up for confirming">theory</span>');
      } else {
        setToggle(label, r);
        labelled.push([label, r]);
      }
      wrap.appendChild(label);
      row.appendChild(wrap);
      const conf = document.createElement('span');
      conf.className = 'mono';
      conf.style.cssText = 'font-size:11px;color:var(--text-3);flex:none';
      conf.title = 'Confidence';
      conf.textContent = r.confidence;
      row.appendChild(conf);
      relEl.appendChild(row);
    }
    refreshBulk();
  }

  // timeline: events + linked evidence, merged and sorted
  const timelineEl = root.querySelector('#timeline-list');
  const timelineItems = [];
  for (const e of events) {
    const evLinks = await store.listLinksForTarget('event', e.id);
    // a theory-timeline event shows here dimmed and marked (her call, 2026-09-04) — visible in context, never counted as the record
    // dates print at their real precision — a month-precision release must never read as the 1st of the month
    const when = e.date_precision === 'day' && e.date ? fmtLongDate(e.date)
      : e.date_precision === 'month' && e.date ? new Date(`${e.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
      : e.date_year_min ? (e.date_year_max && e.date_year_max !== e.date_year_min ? `${e.date_year_min}–${e.date_year_max}` : String(e.date_year_min))
      : (e.date ? fmtLongDate(e.date) : null);
    timelineItems.push({ kind: 'event', date: e.date || (e.date_year_min ? `${e.date_year_min}` : null), when, title: e.theory_id ? `${e.title} <span class="chip violet" title="From a theory timeline — not the record">theory</span>` : e.title, sub: e.theory_id ? (e.songs ? `♪ ${e.songs}` : 'theory') : (e.kind === 'release' ? 'release · Wikidata' : e.kind), links: evLinks, theory: !!e.theory_id, release: e.kind === 'release' });
  }
  for (const l of links) {
    timelineItems.push({ kind: 'evidence', date: null, title: l.evidence_title, sub: `${l.evidence_type} · ${verificationLabel(l.evidence_verification)}`, verification: l.evidence_verification, evidenceId: l.evidence_id });
  }
  timelineItems.sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1);

  if (!timelineItems.length) {
    timelineEl.appendChild(emptyState({ missing: 'Nothing on this timeline yet.', why: 'Add events or link evidence to this person from Evidence or Import.' }));
  } else {
    for (const item of timelineItems) {
      const card = document.createElement('div');
      card.className = 'card';
      const conf = item.evidenceId
        ? verificationConfidence(item.verification)
        : (item.links && item.links.length ? Math.max(...item.links.map((l) => verificationConfidence(l.evidence_verification))) : 0);
      card.innerHTML = `
        <div class="row between">
          <div>
            <div>${item.title}</div>
            <div class="mono" style="color:var(--text-3);font-size:11px">${item.when || item.date ? (item.when || item.date) + ' · ' : ''}${item.sub}</div>
          </div>
        </div>
      `;
      if (!item.theory && !item.release) card.appendChild(barRow({ label: 'confidence', value: conf, max: 100 })); // a theory entry is not a claim; a release already cites Wikidata
      if (item.evidenceId) card.addEventListener('click', () => ctx.navigate('#/evidence'));
      timelineEl.appendChild(card);
    }
  }

  // open questions — this person's own first; the rest of the case's are a
  // count with a door to the Questions tab. "+ Ask" adds one in place (her
  // Questions & theories, 2026-09-03).
  const qEl = root.querySelector('#question-list');
  const topLevel = questions.filter((q) => !q.parent_id && !q.resolved);
  const mine = topLevel.filter((q) => q.person_id === person.id);
  const others = topLevel.length - mine.length;
  const theoryCount = (qid) => questions.filter((q) => q.parent_id === qid).length;
  const questionRow = (q) => {
    const row = document.createElement('div');
    row.className = 'list-row';
    const n = theoryCount(q.id);
    const leaning = questions.some((t) => t.parent_id === q.id && t.pick);
    row.innerHTML = `<div class="main"><div class="title" style="font-size:12px">${q.text}</div></div><span class="chip ${leaning ? 'brass' : ''}">${leaning ? '★ leaning' : n ? `${n} theor${n === 1 ? 'y' : 'ies'}` : 'open'}</span>`;
    row.addEventListener('click', () => ctx.navigate(`#/subject/${person.id}/questions`));
    return row;
  };
  if (!mine.length && !others) {
    qEl.appendChild(emptyState({ missing: 'No open questions yet.', why: 'Ask one above, or raise one from Review — theories and their evidence live on the Questions tab.' }));
  } else {
    for (const q of mine) qEl.appendChild(questionRow(q));
    if (others) {
      const more = document.createElement('div');
      more.className = 'list-row';
      more.innerHTML = `<div class="main"><div class="sub">${others} more about ${others === 1 ? 'the case or someone else' : 'the case and others'} →</div></div>`;
      more.addEventListener('click', () => ctx.navigate(`#/subject/${person.id}/questions`));
      qEl.appendChild(more);
    }
  }
  root.querySelector('#ask-btn').addEventListener('click', () => {
    const slot = root.querySelector('#ask-slot');
    if (slot.querySelector('.inline-form')) return;
    slot.appendChild(inlineNameForm({
      placeholder: `What do you want to work out about ${person.display_name}?`,
      submitLabel: 'Ask',
      onSubmit: async (text) => {
        const id = await store.createQuestion({ case_id: ctx.caseId, person_id: person.id, text });
        slot.innerHTML = '';
        const q = { id, text, person_id: person.id, resolved: 0 };
        questions.push(q);
        qEl.querySelector('.empty-state')?.remove();
        qEl.prepend(questionRow(q));
      },
    }));
  });

  // attached evidence list
  const evEl = root.querySelector('#evidence-list');
  if (!links.length) {
    evEl.appendChild(emptyState({ missing: 'No evidence linked to this person.', why: 'Link evidence from the Evidence page.', action: 'Go to Evidence', onAction: () => ctx.navigate('#/evidence') }));
  } else {
    for (const l of links) {
      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = `<div class="main"><div class="title">${l.evidence_title}</div><div class="sub">${l.evidence_type}</div></div><span class="chip ${l.evidence_verification === 'two_plus' ? 'green' : l.evidence_verification === 'drafted' ? '' : 'brass'}">${verificationLabel(l.evidence_verification)}</span>`;
      row.addEventListener('click', () => ctx.navigate('#/evidence'));
      evEl.appendChild(row);
    }
  }

  // Fashion widget — this person's own style images inline on their Profile
  // (her ask, 2026-09-27: "include the fashion directly inside the people
  // profile"). Paste-only, same convention as the milestone photo strip
  // (2026-09-27) rather than a second, separate file-picker; "All →" jumps
  // to the full gallery pre-filtered to just this person. Skipped entirely
  // when the widget is off — nothing to catch a stray paste for.
  const fashionStrip = root.querySelector('#fashion-strip');
  if (fashionStrip && !fashionStrip.closest('[data-widget]')?.hidden) {
    const allFashionPeople = await store.listAllPeople();
    const paintFashion = async () => {
      const images = await store.listStyleImagesForPerson(person.id);
      const resolved = (await Promise.all(images.map(async (img) => ({ ...img, url: await resolveAssetUrl(img.file_path, img.mime), personName: person.display_name })))).filter((img) => img.url);
      fashionStrip.innerHTML = '';
      if (!resolved.length) {
        const hint = document.createElement('span');
        hint.className = 'dim';
        hint.style.fontSize = '12px';
        hint.textContent = 'No fashion pictures yet.';
        fashionStrip.appendChild(hint);
      }
      resolved.forEach((img, idx) => {
        const cell = document.createElement('div');
        cell.style.cssText = 'width:64px;height:64px;border-radius:var(--r-md);overflow:hidden;cursor:pointer';
        const el = document.createElement('img');
        el.alt = ''; el.src = img.url;
        el.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
        cell.appendChild(el);
        cell.addEventListener('click', () => openShotViewer({
          pictures: resolved,
          index: idx,
          onCaption: (pic, text) => { if (pic.id) store.updateStyleImage(pic.id, { caption: text }); },
          onRemove: async (pic) => { await store.softDeleteStyleImage(pic.id); },
          // her ask, 2026-09-28: "add a way to retag an existing photo" —
          // retagging one AWAY from this person here just drops it out of
          // her own strip on the next paint, same as it would from the
          // main Fashion page
          onReassignPerson: async (pic, personId) => { await store.updateStyleImage(pic.id, { person_id: personId }); },
          people: allFashionPeople,
          onClosed: paintFashion,
        }));
        fashionStrip.appendChild(cell);
      });
    };
    await paintFashion();

    root.querySelector('#fashion-all-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      ctx.navigate(`#/subject/${person.id}/fashion`); // their own Fashion tab (2026-10-25), not the all-people gallery
    });

    if (fashionPasteHandler) document.removeEventListener('paste', fashionPasteHandler);
    fashionPasteHandler = async (e) => {
      if (!fashionStrip.isConnected) {
        document.removeEventListener('paste', fashionPasteHandler);
        fashionPasteHandler = null;
        return;
      }
      if (e.target.closest?.('input, textarea, [contenteditable]')) return;
      const files = imagesFromClipboard(e.clipboardData);
      if (!files.length) return;
      e.preventDefault();
      await saveStyleFiles(ctx, files, { personId: person.id, date: null, caption: null, source: null });
      await paintFashion();
    };
    document.addEventListener('paste', fashionPasteHandler);
  }
}

// a name may hold a quote, an ampersand or an angle bracket — O'Brien is
// fine, but `Ann "Nan" Parton` closed the value attribute and swallowed the
// rest of the field (review, 2026-09-03)
/**
 * B: the Their story box (her pick, 2026-10-23) — one row per spouse/partner:
 * both faces, how long together, the milestones as a small line (evenly
 * spaced, oldest first — a glance, not a scale), and Open →. The whole row
 * opens Their Story; that page is still the one place milestones are added.
 */
function renderStoryRows(slot, ctx, person, couples, relEvents, kidsByRel = new Map()) {
  if (!slot || !couples.length) return;
  const nowY = new Date().getFullYear();
  const face = (p) => `<span class="story-face" data-pid="${p.id}">${esc(p.display_name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase())}</span>`;
  slot.innerHTML = couples.map(({ rel, other }) => {
    const { marks } = buildRelationshipLine({ relationship: rel, events: relEvents.filter((ev) => ev.relationship_id === rel.id), children: kidsByRel.get(rel.id) || [], people: [person, other] });
    const sy = rel.start_date ? +rel.start_date.slice(0, 4) : null;
    const ey = rel.end_date ? +rel.end_date.slice(0, 4) : null;
    // the years together stop at a separation, or at the first of the two deaths
    const deaths = [person, other].map((p) => (p.death_date ? +p.death_date.slice(0, 4) : null)).filter(Boolean);
    const untilY = ey || (deaths.length ? Math.min(...deaths) : nowY);
    const spouse = rel.kind === 'spouse';
    const yrs = untilY - sy; // over 90 means a death date is missing (a historical couple), so say nothing
    const sub = sy
      ? `${spouse ? 'Married' : 'Together from'} ${sy}${ey ? ` · ${deaths.includes(ey) ? 'until a death' : spouse ? 'separated' : 'ended'} ${ey}` : ''}${yrs >= 0 && yrs <= 90 ? ` · ${yrs} yrs` : ''}`
      : (spouse ? 'Married' : 'Partners');
    const shown = marks.slice(0, 5);
    const mini = shown.length
      ? `<div class="story-mini">${shown.map((m, i) => `<span class="story-mk" style="left:${shown.length === 1 ? 50 : 10 + (i * 80) / (shown.length - 1)}%" title="${esc(ZOD_ANIMALS[zodIndex(m.year)])} year"><i>${miniSvg(sceneKind(m))}<span class="st-mk-zod">${zodiacSvg(ZOD_ANIMALS[zodIndex(m.year)])}</span></i>${esc(m.title)} ’${String(m.year).slice(-2)}</span>`).join('')}</div>`
      : '<div class="story-empty">No story yet — tap to start</div>';
    return `<button type="button" class="story-row" data-rel="${rel.id}">
      <span class="story-pair">${face(person)}${face(other)}</span>
      <span class="story-who"><b>${esc(person.display_name.split(/\s+/)[0])} &amp; ${esc(other.display_name.split(/\s+/)[0])}</b><small>${esc(sub)}${marks.length > shown.length ? ` · ${marks.length} milestones` : ''}</small></span>
      ${mini}
      <span class="story-open">Open →</span>
    </button>`;
  }).join('');
  slot.querySelectorAll('.story-row').forEach((b) => b.addEventListener('click', () => ctx.navigate(`#/relationship/${b.dataset.rel}`)));
  // faces: the stored photo first, the Wikipedia one as fallback — initials stay if neither loads
  for (const p of [person, ...couples.map((c) => c.other)]) {
    const src = p.photo_path ? resolveAssetUrl(p.photo_path, 'image/jpeg').then((u) => u || p.photo_url) : Promise.resolve(p.photo_url);
    src.then((u) => {
      if (!u) return;
      slot.querySelectorAll(`.story-face[data-pid="${p.id}"]`).forEach((el) => {
        const img = document.createElement('img');
        img.alt = '';
        img.addEventListener('load', () => { el.textContent = ''; el.appendChild(img); });
        img.src = u;
      });
    });
  }
}

let zdLastPerson = null; // the profile rises in once per person (see zdEnter)

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderEditForm(body, ctx, person, tags = []) {
  body.innerHTML = `
    <h3 class="title" style="margin-bottom:16px">Edit ${esc(person.display_name)}</h3>
    <div class="field"><label>Display name</label><input type="text" id="f-name" value="${esc(person.display_name)}"></div>
    <div class="field"><label>Name at birth</label><input type="text" id="f-nab" value="${esc(person.name_at_birth)}"></div>
    <div class="row" style="gap:8px">
      <div class="field" style="flex:1"><label>Birth date — a full day, just a month, just a year, or a contested range</label><input type="text" id="f-bdate" value="${esc(bornText(person) || '')}" placeholder="15 Sept 2024 · Sept 2024 · 2024 · 1965-1966"></div>
      <div class="field" style="flex:1"><label>Time of birth</label>
        <div class="row" style="gap:6px">
          <input type="time" id="f-btime" value="${person.birth_time || ''}" style="flex:1">
          <select id="f-btime-prec" style="flex:0 0 112px" title="How sure is this time?">
            <option value="exact" ${person.birth_time_precision === 'approx' ? '' : 'selected'}>Exact</option>
            <option value="approx" ${person.birth_time_precision === 'approx' ? 'selected' : ''}>Approx.</option>
          </select>
        </div>
      </div>
    </div>
    <div class="field"><label>Traits you've noticed — physical or personality, comma separated. Feeds the Traits gallery on Patterns.</label><input type="text" id="f-traits" value="${esc(tags.map((t) => t.name).join(', '))}" placeholder="dimples, freckles"></div>
    <div class="field"><label>Birthplace</label><input type="text" id="f-bplace" value="${esc(person.birth_place)}"></div>
    <div class="field"><label>Death date (leave blank if living)</label><input type="date" id="f-ddate" value="${esc(person.death_date)}"></div>
    <div class="row" style="gap:8px">
      <div class="field" style="flex:1"><label>Died in</label><input type="text" id="f-dplace" value="${esc(person.death_place)}"></div>
      <div class="field" style="flex:1"><label>Cause of death</label><input type="text" id="f-dmanner" value="${esc(person.death_manner)}"></div>
    </div>
    <div class="row" style="gap:8px">
      <div class="field" style="flex:1"><label>Gender</label><input type="text" id="f-gender" value="${esc(person.gender)}"></div>
      <div class="field" style="flex:1"><label>Nationality</label><input type="text" id="f-nat" value="${esc(person.nationality)}"></div>
    </div>
    <div class="field"><label>Marital status — leave blank to read it from the map (a spouse relationship)</label><input type="text" id="f-marital" value="${esc(person.marital_status)}" placeholder="divorced · widowed · single…"></div>
    <div class="field"><label>Occupation</label><input type="text" id="f-occ" value="${esc(person.occupation)}"></div>
    <div class="field"><label>Commercial tab — auto-detects from occupation and any existing release/business milestone; override only if it's wrong</label>
      <select id="f-comm">
        <option value="" ${person.commercial_override == null ? 'selected' : ''}>Auto</option>
        <option value="1" ${person.commercial_override === 1 ? 'selected' : ''}>Always show</option>
        <option value="0" ${person.commercial_override === 0 ? 'selected' : ''}>Always hide</option>
      </select>
    </div>
    <div class="field"><label>Notes</label><textarea id="f-notes">${esc(person.notes)}</textarea></div>
    <button class="btn btn-primary" id="save-person-btn">Save</button>
  `;
  body.querySelector('#save-person-btn').addEventListener('click', async () => {
    const saveBtn = body.querySelector('#save-person-btn');
    clearInlineNote(saveBtn);
    const bdateRaw = body.querySelector('#f-bdate').value.trim();
    const birth = parseBirthField(bdateRaw);
    if (!birth) {
      inlineNote(saveBtn, `Didn't recognise "${bdateRaw}" as a date — try "15 Sept 2024", "Sept 2024", "2024", or a range like "1965-1966".`);
      return;
    }
    const nameInput = body.querySelector('#f-name');
    const typedName = nameInput.value.trim();
    // names (2026-09-13): capitalised the moment she saves — a name she
    // typed with any capitalisation already is left exactly as typed
    const hurried = looksHurried(typedName);
    const newName = hurried ? autoCaseName(typedName) : typedName;
    const rawNab = body.querySelector('#f-nab').value.trim();
    const nabHurried = looksHurried(rawNab);
    const ddate = body.querySelector('#f-ddate').value || null;
    const patch = {
      display_name: newName,
      name_at_birth: rawNab ? (nabHurried ? autoCaseName(rawNab) : rawNab) : null,
      name_needs_formatting: hurried ? 1 : 0,
      birth_date: birth.date,
      birth_precision: birth.precision,
      birth_time: body.querySelector('#f-btime').value || null,
      birth_time_precision: body.querySelector('#f-btime').value ? body.querySelector('#f-btime-prec').value : 'unknown',
      birth_year_min: birth.yearMin,
      birth_year_max: birth.yearMax,
      birth_place: body.querySelector('#f-bplace').value || null,
      death_date: ddate,
      death_precision: ddate ? 'day' : 'unknown',
      death_place: body.querySelector('#f-dplace').value || null,
      death_manner: body.querySelector('#f-dmanner').value || null,
      gender: body.querySelector('#f-gender').value || null,
      nationality: body.querySelector('#f-nat').value || null,
      marital_status: body.querySelector('#f-marital').value || null,
      occupation: body.querySelector('#f-occ').value || null,
      commercial_override: body.querySelector('#f-comm').value === '' ? null : parseInt(body.querySelector('#f-comm').value, 10),
      notes: body.querySelector('#f-notes').value || null,
    };
    // do not allow duplicates (her ask, 2026-09-11) — renaming into an
    // existing different person's name causes the same problem creating
    // one would. Blocks only the name itself: every other edit in this
    // pass still saves, so fixing a birthdate doesn't get lost behind a
    // name she decides not to change after all. Merging two people is a
    // bigger, deliberate action with its own two-tap confirm on the
    // People page, not a side-effect of a rename here.
    let blocked = false;
    if (newName && newName.toLowerCase() !== person.display_name.trim().toLowerCase()) {
      // null: every case, not just this one
      const collision = ctx.store.findPeopleByName(null, newName, person.kind).find((p) => p.id !== person.id);
      if (collision) {
        inlineNote(nameInput, `${collision.display_name} is already someone else, in “${collision.case_name}” — pick a different name, or merge them from the People page if they're the same person. Everything else here was saved.`);
        patch.display_name = person.display_name;
        patch.name_needs_formatting = person.name_needs_formatting ? 1 : 0;
        blocked = true;
      }
    }
    if (!blocked) clearInlineNote(nameInput);
    await ctx.store.updatePerson(person.id, patch);
    // traits ride the existing cross-case tag system (already built for
    // exactly this on Fun & Zodiac) — diffed against what she typed, so a
    // trait she deletes from the box actually comes off, not just stops
    // being added again (her ask, 2026-09-24: a "dimples" gallery needs
    // real people taggable from their own profile, not only from Fun's
    // separate sandbox case)
    const typedTraits = body.querySelector('#f-traits').value.split(',').map((t) => t.trim()).filter(Boolean);
    const before = new Set(tags.map((t) => t.name.toLowerCase()));
    const after = new Set(typedTraits.map((t) => t.toLowerCase()));
    for (const t of tags) if (!after.has(t.name.toLowerCase())) await ctx.store.untagTarget(t.id, 'person', person.id);
    for (const t of typedTraits) if (!before.has(t.toLowerCase())) await ctx.store.tagTarget(await ctx.store.ensureTag(t), 'person', person.id);
    if (blocked) return;
    ctx.closeDrawer();
    ctx.rerender();
  });
}

// Edit a single life-line event of her own — the counterpart to the "Add an
// event by hand" form above, same fields, reached from the why-card's own
// Edit button (her ask, 2026-09-28: "how to edit" — a mark like "Moved to
// USA" had no way back in once it was on the line). Only ever opened for a
// mark with m.event and no m.rel (see renderWhyCard) — a relationship
// milestone keeps its own edit form on Their Story.
function renderEventEditForm(body, ctx, event, onDone) {
  const currentDateText = event.date_precision && event.date_precision !== 'unknown'
    ? preciseText({ precision: event.date_precision, date: event.date, year: event.date_year_min })
    : '';
  const hasPhoto = !!(event.photo_path || event.photo_url);
  body.innerHTML = `
    <h3 class="title" style="margin-bottom:16px">Edit event</h3>
    <div class="field"><label>What happened</label><input type="text" id="ee-title" value="${esc(event.title)}"></div>
    <div class="row" style="gap:8px">
      <div class="field" style="flex:1"><label>Kind</label><select id="ee-kind">${EVENT_KINDS.map(([v, l]) => `<option value="${v}" ${event.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field" style="flex:1"><label>Date</label><input type="text" id="ee-date" value="${esc(currentDateText)}" placeholder="14 Nov 1996 · Nov 1996 · 1996"></div>
    </div>
    <div class="field">
      <label>Picture</label>
      <div class="row" style="gap:10px;align-items:center">
        <div class="avatar" id="ee-photo" style="width:44px;height:44px;border-radius:var(--r-md,8px);cursor:pointer" title="${hasPhoto ? 'Change picture' : 'Add a picture'}"></div>
        <button type="button" class="linkish" id="ee-photo-btn">${hasPhoto ? 'Change' : 'Add a picture'}</button>
        ${hasPhoto ? '<button type="button" class="linkish" id="ee-photo-remove">Remove</button>' : ''}
      </div>
    </div>
    <div class="field">
      <label>Video</label>
      <div id="ee-video-slot"></div>
    </div>
    <button class="btn btn-primary" id="ee-save">Save</button>
  `;
  // a hand-typed event ("Crashed Tesla," "code13 launch") had no way to
  // carry a picture at all before this — only a Wikidata-sourced award/
  // place/school event ever got one, and only auto-fetched (her ask,
  // 2026-09-28: "how do i add images to the events"). Same click-a-box,
  // pick-a-file pattern as the profile's own picture above.
  const photoBox = body.querySelector('#ee-photo');
  const showPhoto = (src) => {
    if (!src) return;
    const img = document.createElement('img');
    img.alt = ''; img.src = src;
    img.addEventListener('error', () => img.remove());
    photoBox.appendChild(img);
  };
  if (event.photo_path) resolveAssetUrl(event.photo_path, 'image/jpeg').then((u) => showPhoto(u || event.photo_url));
  else if (event.photo_url) showPhoto(event.photo_url);
  const pickPhoto = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.addEventListener('change', async () => {
      const f = input.files[0];
      if (!f) return;
      const meta = await ctx.store.storeEvidenceFile(await compressImage(f));
      await ctx.store.updateEvent(event.id, { photo_path: meta.file_path, photo_url: null });
      queueUpload(meta.file_path, meta.mime);
      flushUploads();
      await onDone();
    });
    input.click();
  };
  photoBox.addEventListener('click', pickPhoto);
  body.querySelector('#ee-photo-btn').addEventListener('click', pickPhoto);
  body.querySelector('#ee-photo-remove')?.addEventListener('click', async () => {
    await ctx.store.updateEvent(event.id, { photo_path: null, photo_url: null });
    await onDone();
  });

  // Video (her ask, 2026-09-29: "add video to the event in timeline or
  // relationship") — link-only, one slot per event (a milestone's own form
  // allows several; a plain life-line event stays to one, matching how its
  // own Picture field above is also single-slot).
  const videoSlot = body.querySelector('#ee-video-slot');
  const paintVideoSlot = (video) => {
    videoSlot.innerHTML = '';
    if (video) {
      videoSlot.appendChild(videoPosterTile(video.url, {
        onRemove: async () => { await ctx.store.deleteEventVideo(video.id); paintVideoSlot(null); },
      }));
      return;
    }
    const row = document.createElement('div');
    row.className = 'row';
    row.style.cssText = 'gap:8px;align-items:center';
    row.innerHTML = `
      <input type="text" id="ee-video-url" placeholder="Paste a video link — https://…" style="flex:1">
      <button type="button" class="btn btn-ghost btn-sm" id="ee-video-add">Add</button>
    `;
    videoSlot.appendChild(row);
    const input = row.querySelector('#ee-video-url');
    const add = row.querySelector('#ee-video-add');
    const submit = async () => {
      clearInlineNote(add);
      const url = input.value.trim();
      if (!/^https?:\/\//i.test(url)) { inlineNote(add, 'That doesn’t look like a link — paste the full https://… address.'); return; }
      const id = await ctx.store.addEventVideo({ event_id: event.id, url });
      paintVideoSlot({ id, url });
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    add.addEventListener('click', submit);
  };
  ctx.store.listEventVideos(event.id).then((rows) => paintVideoSlot(rows[0] || null));
  body.querySelector('#ee-date').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); body.querySelector('#ee-save').click(); } });
  body.querySelector('#ee-save').addEventListener('click', async () => {
    const btn = body.querySelector('#ee-save');
    clearInlineNote(btn);
    const title = body.querySelector('#ee-title').value.trim();
    const kind = body.querySelector('#ee-kind').value;
    const dateText = body.querySelector('#ee-date').value.trim();
    if (!title) { inlineNote(btn, 'Say what happened first.'); return; }
    const d = dateText ? parseDate(dateText) : null;
    if (dateText && !d) { inlineNote(btn, 'That date didn’t read — try "14 Nov 1996", "Nov 1996" or "1996".'); return; }
    await ctx.store.updateEvent(event.id, { title, kind, date: d ? d.date : null, date_precision: d ? d.precision : 'unknown', date_year_min: d ? d.year : null, date_year_max: d ? d.year : null });
    await onDone();
  });
}
