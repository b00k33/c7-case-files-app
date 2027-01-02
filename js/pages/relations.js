import { lifePath } from '../numerology.js';
import { signFor, ANIMALS, animalIndex } from '../chinese.js';
import { sunSign } from '../western.js';
import { numberIcons, relationGlyph, barRow, emptyState, animalChipHtml, signChipHtml, animalPicHtml, animalLabel, zodiacGroup, signElement, signGlyph } from '../indicators.js';
import { inlineNote, clearInlineNote, stampMoment, renderUnplacedPicker, twoTapConfirm, zdIcon, countUp, wireMenu } from '../ui.js';
import { searchPeople, addPeopleFromWikidata, fillFromWikidata, insertFamily } from '../lookup.js';
import { parseDate } from '../profile-parse.js';
import { resolveAssetUrl, preloadImage } from '../assets.js';
import { layoutTree, yearsText } from '../tree.js';
import { exactBirth } from '../person-dates.js';
import { buildRelationshipLine, coupleChildIds } from '../lifemap.js';
import { miniSvg, zodiacSvg, sceneKind } from '../story-art.js';
import { peopleSex } from '../study.js';

const NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const treeSeen = new Map(); // which tree each view last drew, so only a NEW tree plays its entrance
function initials(name) { return name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(); }

const VIEW_KEY = 'c7-rel-view';       // 'tree' (default) | 'map' | 'lifeline' | 'table'
const NUMBERS_KEY = 'c7-tree-numbers'; // '1' shows number · animal · sign under each face
const FIT_KEY = 'c7-tree-fit';         // '0' turns "Fit" off (on by default: she wants the whole tree)
const GRID_SORT_KEY = 'c7-grid-sort';  // 'name' (default) | 'animal' | 'trine' | 'sun' | 'element'
const GOD_KEY = 'c7-tree-god';         // '1' draws the godparent curves and tags (off by default — her call, 2026-09-03: they were most of the clutter)
const SCOPE_KEY = 'c7-tree-scope';     // 'all' shows everyone in the case around the person; default 'family': their own family only
// her ask, 2026-12-22 ("make images bigger, its the primary thing i want to
// see"): the tree's own sizes. Her pick 2026-12-23: extra large, 104px faces
// (B of three sizes). The Profile page's compact widget keeps the small ones
// (tree.js defaults). A couple's two faces stay ~72px apart so the
// "♥ 1533" pill still sits between them.
const TREE_BIG = { nodeW: 150, faceH: 104, nodeH: 164, gapX: 14, coupleGap: 26, rowGap: 48, mini: { w: 96, h: 116, gap: 8, face: 70 } };
const NUMBERS_EXTRA = 50; // the number · animal · sign row and "day N" under each face
/** The tree's sizes: the Profile widget (compact) keeps tree.js's small defaults; every other tree is TREE_BIG. */
export function treeSizes({ compact = false, numbers = false } = {}) {
  return compact ? { nodeH: 112 } : { ...TREE_BIG, nodeH: TREE_BIG.nodeH + (numbers ? NUMBERS_EXTRA : 0) };
}

// presentation order for the grid's groups: the zodiac cycle, the wheel, and her colour code
const SIGN_ORDER = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const TRINES = [
  { key: 'blue', name: 'Blue', members: 'Snake · Ox · Rooster' },
  { key: 'green', name: 'Green', members: 'Dog · Tiger · Horse' },
  { key: 'pink', name: 'Pink', members: 'Pig · Goat · Rabbit (Cat)' },
  { key: 'yellow', name: 'Yellow', members: 'Rat · Dragon · Monkey' },
];
const WESTERN_ELEMENTS = [
  { key: 'air', name: 'Air', members: 'Gemini · Libra · Aquarius' },
  { key: 'fire', name: 'Fire', members: 'Aries · Leo · Sagittarius' },
  { key: 'earth', name: 'Earth', members: 'Taurus · Virgo · Capricorn' },
  { key: 'water', name: 'Water', members: 'Cancer · Scorpio · Pisces' },
];

// per render: how far the tree is opened either side of the focus person, and the zoom
const treeState = { up: 1, down: 1, scale: 1 };
let treePageLast = null; // the page rises in once per case/person, not on every redraw
let treeViewLast = null; // the view last drawn, so only a real switch of view plays its arrival
// the view she picked on a person's page, for this visit only: any change of
// address (another page, another tab, another person) starts again on the tree
let personView = null;
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { personView = null; });
const calmMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Fit never shrinks below four-fifths — names stay readable on the phone;
// a wider tree scrolls sideways instead (her pick, 2026-09-03: "stop
// shrinking at a readable size")
const MIN_FIT = 0.8;
// a small family is drawn a little larger to fill its box (2026-12-22:
// "easy to see"), never past this
const MAX_FIT = 1.2;
const ZOOM_MIN = 0.4, ZOOM_MAX = 1.6, ZOOM_STEP = 0.15;

/**
 * The person's own family (2026-12-22): their blood line up and down, their
 * brothers and sisters (half ones too, through a shared parent), and every
 * partner of anyone kept, so a parent's other marriages still show. Cousins,
 * aunts and in-laws' families wait behind "Everyone". Godparent links come
 * along only when the Godparents switch is on (otherwise they'd float, unlinked).
 */
export function familyOf(people, rels, focusId, { godparents = false } = {}) {
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  const up = new Map(), down = new Map(), mates = new Map(), sibs = new Map(), gods = new Map();
  for (const r of rels) {
    if (r.theory_id) continue;
    if (r.kind === 'parent') { add(up, r.b_id, r.a_id); add(down, r.a_id, r.b_id); }
    else if (r.kind === 'spouse' || r.kind === 'partner') { add(mates, r.a_id, r.b_id); add(mates, r.b_id, r.a_id); }
    else if (r.kind === 'sibling') { add(sibs, r.a_id, r.b_id); add(sibs, r.b_id, r.a_id); }
    else if (r.kind === 'godparent') { add(gods, r.a_id, r.b_id); add(gods, r.b_id, r.a_id); }
  }
  // the tree's own implied rule (tree.js layoutTree): someone with no parents
  // on file hangs under a sibling's parents. A Wikidata family import writes
  // only "sibling" rows for brothers and sisters, so without this a sister
  // opened on her own tree lost both parents (review, 2026-12-23)
  for (const [id, ss] of sibs) {
    if ((up.get(id) || []).length) continue;
    const via = ss.find((s) => (up.get(s) || []).length);
    if (via) for (const p of up.get(via)) { add(up, id, p); add(down, p, id); }
  }
  const keep = new Set([focusId]);
  const walk = (map) => { const q = [focusId]; while (q.length) for (const n of map.get(q.shift()) || []) if (!keep.has(n)) { keep.add(n); q.push(n); } };
  walk(up); walk(down);
  for (const s of sibs.get(focusId) || []) keep.add(s);
  for (const p of up.get(focusId) || []) for (const c of down.get(p) || []) keep.add(c);
  // a kept child's other parent stands beside the one already kept, married
  // or not (the tree pairs two parents of one child the same way)
  for (const id of [...keep]) { const ps = up.get(id) || []; if (ps.some((p) => keep.has(p))) ps.forEach((p) => keep.add(p)); }
  for (const id of [...keep]) for (const m of mates.get(id) || []) keep.add(m);
  if (godparents) for (const g of gods.get(focusId) || []) keep.add(g);
  return people.filter((p) => keep.has(p.id));
}

/**
 * render(root, ctx, focusId?) — on a profile's Relations tab the person is
 * the focus (their row ± 1 generation to start); on the family overview
 * there is no focus and the whole tree shows, oldest generation on top.
 */
export async function render(root, ctx, focusId = null, opts = {}) {
  const { store } = ctx;
  // the router passes a 4th path part here; only a profile hands over an object
  if (!opts || typeof opts !== 'object') opts = {};
  if (!ctx.caseId) {
    root.innerHTML = '';
    root.appendChild(emptyState({ missing: 'No case open.', why: 'Pick a case from the Cases page first.', action: 'Go to Cases', onAction: () => ctx.navigate('#/cases') }));
    return;
  }
  const focus = focusId && typeof focusId === 'string' ? focusId : null;
  const [allPeople, allRels] = await Promise.all([store.listPeople(ctx.caseId), store.listRelationships(ctx.caseId)]);
  // a person's page opens on the tree (her pick, 2026-12-23); a view she
  // switches to there lasts for that visit. The family page keeps its own
  // remembered view, which a person's page no longer reads.
  const savedView = focus ? personView : localStorage.getItem(VIEW_KEY);
  const view = savedView === 'map' || savedView === 'lifeline' || (savedView === 'table' && focus) ? savedView : 'tree';

  const people = allPeople;
  const rels = allRels;

  // Zanda-style redesign (her ask, 2026-10-23: "redesign the family tree page
  // the same way" as the v200 profile / v201 Their Story): squared uppercase
  // view tabs + action buttons, a row of count pills (Zanda's badges), and
  // every view inside one titled panel. `.zd` here too, so the page matches
  // whether it's opened inside a profile or on its own.
  const couples = rels.filter((r) => (r.kind === 'spouse' || r.kind === 'partner') && !r.theory_id).length;
  const VIEW_TITLE = { tree: 'Family tree', map: 'Zodiac map', lifeline: 'Every couple’s story', table: 'Family table' };
  const enter = treePageLast !== `${ctx.caseId}:${focus}`;
  treePageLast = `${ctx.caseId}:${focus}`;
  // a redraw of the same tree (zoom, Fit, Numbers, a table edit) is not an
  // arrival: drop the person page's own arrival class too, or the number
  // panels and the facts card play their entrance again (review, 2026-12-23)
  if (!enter) root.closest('.subject-layout')?.classList.remove('zd-enter');
  // lively page (her ask, 2026-10-24: "make the family tree page more lively
  // with animations"): a view's own arrival (zodiac map, lifeline, the number
  // panels) plays when the page is new or she switched view, never on a zoom
  // or an Up/Down redraw of the same view
  const fresh = enter || treeViewLast !== view;
  treeViewLast = view;
  root.innerHTML = `
    <div class="stack zd zd-treepage${enter ? ' zd-enter' : ''}${fresh ? ' zd-fresh' : ''}">
      <div class="zd-subbar">
        <div class="zd-seg" id="rel-view" role="tablist">
          <button class="${view === 'tree' ? 'active' : ''}" data-view="tree">${zdIcon('tree')}Tree</button>
          <button class="${view === 'map' ? 'active' : ''}" data-view="map">${zdIcon('star')}Zodiac map</button>
          <button class="${view === 'lifeline' ? 'active' : ''}" data-view="lifeline" title="Every couple's own story — met, engaged, married, separated">${zdIcon('heart')}Lifeline${couples ? ` <span class="zd-cnt pink">${couples}</span>` : ''}</button>
          ${focus ? `<button class="${view === 'table' ? 'active' : ''}" data-view="table" title="This person's family, one row each — fix a wrong parent/child or add a link without the tree">${zdIcon('list')}Family table</button>` : ''}
        </div>
        <span class="zd-sp"></span>
        <span class="zd-menu">
          <button type="button" class="btn btn-primary btn-sm" id="add-menu-btn" aria-expanded="false" aria-haspopup="true" title="Add people to this family">${zdIcon('plus')}Add <span class="zb-car">▾</span></button>
          <span class="zd-menu-list" id="add-menu" hidden>
            <button type="button" id="add-wiki-btn" title="Search Wikipedia, tick who to add — their family comes with them">From Wikipedia</button>
            <button type="button" id="add-quick-btn" title="One drawer: name them, how they connect, and when — saved together">Add &amp; link</button>
            <button type="button" id="add-type-btn" title="Someone already in People">From People</button>
            <button type="button" id="add-rel-btn" title="Join two people already here">Link two</button>
          </span>
        </span>
      </div>
      ${view === 'tree' && opts.side ? '<div class="zd-tree-row">' : ''}
      <div class="panel zd-view-panel${view === 'tree' ? ' zd-tree-panel' : ''}">
        ${view === 'tree' ? '' : `<div class="row between wrap" style="gap:8px">
          <span class="section-label">${VIEW_TITLE[view]}</span>
        </div>`}
        <div id="map-slot" class="zd-view-body"></div>
      </div>
      ${view === 'tree' && opts.side ? '<aside class="zd-side" id="zd-side"></aside></div>' : ''}
      <div class="grid-2">
        <div class="panel">
          <div class="row between wrap" style="gap:8px">
            <span class="section-label">Repeating numbers — life path across this case</span>
          </div>
          <div id="repeat-slot"></div>
        </div>
        <div class="panel">
          <div class="row between wrap" style="gap:8px;align-items:center">
            <span class="section-label">Life path grid</span>
            <div id="grid-ctl"></div>
          </div>
          <div id="grid-slot"></div>
        </div>
      </div>
    </div>
  `;

  const pageEl = root.querySelector('.zd-treepage');
  // the person's facts beside the tree (2026-12-22, the tree takes the middle):
  // Demographics and Numerology & zodiac stay on screen, never behind a toggle
  // (v157). The other views give them back to the header.
  if (opts.side) (root.querySelector('#zd-side') || opts.sideHome)?.appendChild(opts.side);
  // arrival-only: off again once it has played, so a later redraw inside the
  // same view (the zodiac map's clash lines re-draw on a resize) plays nothing
  if (fresh) setTimeout(() => pageEl.classList.remove('zd-fresh'), 2600);
  // one Add button with its four ways in (2026-12-22, the tree first: four
  // buttons and a row of count pills sat between her and the tree). From
  // Wikipedia stays first — her fast path (2026-09-14: "i only add from wiki").
  const closeAdd = wireMenu(root.querySelector('#add-menu-btn'), root.querySelector('#add-menu'));
  const fromMenu = (id, open) => root.querySelector(id).addEventListener('click', () => { closeAdd(); ctx.openDrawer(open); });
  fromMenu('#add-wiki-btn', (body) => renderAddPerson(body, ctx, 'lookup'));
  // `defaultWithId: focus` starts "With" on whoever's tree she's looking at
  // (2026-09-28: a relative landed backwards from a plain "parent" option)
  fromMenu('#add-quick-btn', (body) => renderAddFamilyMember(body, ctx, allPeople, { defaultWithId: focus }));
  fromMenu('#add-type-btn', (body) => renderAddPerson(body, ctx, 'pick'));
  fromMenu('#add-rel-btn', (body) => renderAddRel(body, ctx, allPeople));
  root.querySelectorAll('#rel-view button').forEach((b) => b.addEventListener('click', () => {
    if (focus) personView = b.dataset.view; else localStorage.setItem(VIEW_KEY, b.dataset.view);
    render(root, ctx, focus, opts);
  }));

  const mapSlot = root.querySelector('#map-slot');
  if (!people.length) {
    mapSlot.appendChild(emptyState({ missing: 'No people in this case yet.', why: 'Add the first person to start the tree.', action: '+ From Wikipedia', onAction: () => ctx.openDrawer((body) => renderAddPerson(body, ctx, 'lookup')) }));
  } else if (view === 'map') {
    await renderZodiacMap(mapSlot, ctx, people, rels);
  } else if (view === 'lifeline') {
    await renderRelationshipsLifeline(mapSlot, ctx, people, rels);
  } else if (view === 'table') {
    await renderFamilyTable(mapSlot, ctx, people, rels, focus, () => render(root, ctx, focus, opts));
  } else {
    await renderTree(mapSlot, ctx, people, rels, focus, () => render(root, ctx, focus, opts));
  }

  renderNumberPanels(root, people);
}

// ------------------------------------------------------------------ tree --

function numbersFor(p) {
  // exactBirth, never p.birth_date — a month-precision date carries a
  // placeholder day the file does not hold (see js/person-dates.js)
  const d = exactBirth(p);
  return { lifePath: lifePath(d), chinese: signFor(d), sun: sunSign(d) };
}

// the calendar day itself (her ask, 2026-09-24, on a real tree screenshot:
// "show life path and day born") — bare number, same convention as the
// profile's own chart panel ("day born", no ordinal suffix)
function dayBornOf(p) {
  const d = exactBirth(p);
  return d && d.length === 10 ? parseInt(d.slice(8, 10), 10) : null;
}

// the loose birth year (her ask, 2026-09-24: "show age of marriage") — NOT
// exactBirth: most Wikidata people only carry a birth YEAR here, and a
// year-precision age is still an honest age, same looseness yearsText()
// already reads the tree's own "1987" from
function birthYearOf(p) {
  const y = p.birth_date ? p.birth_date.slice(0, 4) : (p.birth_year_min ? String(p.birth_year_min) : null);
  return y ? parseInt(y, 10) : null;
}

/**
 * The tree itself. opts.full = drawn inside the full-screen overlay (✕ to
 * close instead of Expand). Fit shrinks the tree to the box (never below
 * four-fifths); − / + zoom by hand; dragging pans.
 *
 * opts.compact = the Profile page's Family widget (2026-09-15): a small,
 * toolbar-less slice — fixed ±1 generation around the focus, no numbers/
 * godparent chrome, always fit — with one "Expand ⤢" door to the same full
 * tree everything else here uses. opts.state, when given, is a fresh
 * {up,down,scale} object the widget owns instead of the module-level
 * `treeState` singleton below — panning/zooming a mini-tree must never
 * move the real Relations-tab tree underneath it.
 */
export async function renderTree(slot, ctx, people, rels, focus, rerender, opts = {}) {
  const { full = false, compact = false, state = null } = opts;
  const ts = state || treeState;
  const numbers = !compact && localStorage.getItem(NUMBERS_KEY) === '1';
  const godparents = !compact && localStorage.getItem(GOD_KEY) === '1';
  const fit = compact ? true : localStorage.getItem(FIT_KEY) !== '0';
  const up = compact ? 1 : (focus ? ts.up : Infinity);
  const down = compact ? 1 : (focus ? ts.down : Infinity);
  // whose tree: the person's own family (default), or everyone in the case around them
  const everyone = compact || !focus || localStorage.getItem(SCOPE_KEY) === 'all';
  const drawn = everyone ? people : familyOf(people, rels, focus, { godparents });
  const L = layoutTree(drawn, rels, { focusId: focus, up, down, ...treeSizes({ compact, numbers }) });
  const shownGens = new Set(L.nodes.map((n) => n.gen)).size;
  // a sibling block is one node but many people — the count must say people
  const shownCount = L.nodes.reduce((n, x) => n + (x.group ? x.items.length : 1), 0);

  const wrap = document.createElement('div');
  wrap.className = compact ? 'tree-wrap compact' : 'tree-wrap big';
  wrap.innerHTML = compact ? `
    <div class="row between" style="gap:8px;margin-bottom:6px">
      <span class="mono" style="font-size:11px;color:var(--text-3)">${shownCount} of ${people.length} shown</span>
      <button class="btn btn-ghost btn-sm" id="tree-expand" title="The tree on the whole screen">Expand ⤢</button>
    </div>
    <div class="tree-scroll"><div class="tree-scale"><div class="tree" style="width:${L.width}px;height:${L.height}px"></div></div></div>
  ` : `
    <div class="tree-bar">
      ${focus && !everyone
        ? `<button type="button" class="tree-count mono" id="tree-count-all" title="${shownGens} generation${shownGens === 1 ? '' : 's'} shown · everyone in this case">${shownCount} of ${people.length}</button>`
        : `<span class="tree-count mono" title="${shownGens} generation${shownGens === 1 ? '' : 's'} shown">${shownCount} of ${people.length}</span>`}
      <div class="tree-bar-groups">
        ${L.hiddenAbove ? `<button class="tree-switch" id="tree-more-up" title="Open one more generation above">+ ${L.hiddenAbove} above</button>` : ''}
        ${focus ? `<span class="tree-grp" role="group" aria-label="Whose tree">
          <button id="tree-scope-family" class="${everyone ? '' : 'active'}" aria-pressed="${!everyone}" title="Parents, brothers and sisters, partners, children and their lines">Family</button>
          <button id="tree-scope-all" class="${everyone ? 'active' : ''}" aria-pressed="${everyone}" title="Everyone in this case, around this person">Everyone</button>
        </span>` : ''}
        <button class="tree-switch ${numbers ? 'on' : ''}" id="tree-numbers" aria-pressed="${numbers}" title="Number, animal and sign under each face">Numbers</button>
        <span class="tree-grp">
          <button id="tree-fit" class="${fit ? 'active' : ''}" title="Shrink the tree to fit this box">Fit</button>
          <button id="tree-zoom-out" title="Zoom out (or Ctrl + scroll)">−</button>
          <button id="tree-zoom-in" title="Zoom in (or Ctrl + scroll)">+</button>
        </span>
        ${full
          ? '<button class="tree-switch" id="tree-close">✕ Close</button>'
          : '<button class="tree-switch" id="tree-expand" title="The tree on the whole screen">Expand ⤢</button>'}
        <span class="zd-menu">
          <button type="button" class="tree-switch tree-more-btn" id="tree-more-btn" aria-label="More tree options" aria-expanded="false" aria-haspopup="true">⋯</button>
          <span class="zd-menu-list" id="tree-more-menu" hidden>
            <button type="button" id="tree-god" aria-pressed="${godparents}" title="Godparent links — the dotted curves and the godchild/godparent tags">Godparents <span class="tree-onoff${godparents ? ' on' : ''}">${godparents ? 'on' : 'off'}</span></button>
          </span>
        </span>
      </div>
    </div>
    <div class="tree-scroll"><div class="tree-scale"><div class="tree" style="width:${L.width}px;height:${L.height}px"></div></div></div>
    ${L.hiddenBelow ? `<button class="tree-more" id="tree-more-down">+ ${L.hiddenBelow} below</button>` : ''}
  `;
  slot.appendChild(wrap);
  // declared before any face is on screen: the photo loop below awaits, and
  // a tap that landed in that window found scrollBox not yet declared
  const scrollBox = wrap.querySelector('.tree-scroll');
  const scaleBox = wrap.querySelector('.tree-scale');

  // one door out of the tree: never open a profile at the end of a pan, and
  // when the tree is full-screen, leave the overlay on the way out
  const openProfile = (id) => {
    if (scrollBox.dataset.dragged) return;
    if (full && opts.onClose) opts.onClose({ skipRerender: true });
    // named: a bare person link opens their Tree now (v233), and on the
    // person's own tree that was the same page, so nothing happened
    ctx.navigate(`#/subject/${id}/profile`);
  };

  const tree = wrap.querySelector('.tree');
  const svg = svgEl('svg', { class: 'tree-lines', width: L.width, height: L.height, viewBox: `0 0 ${L.width} ${L.height}` });
  svg.style.pointerEvents = 'none'; // lines never block taps on faces; the confirm dots opt back in
  tree.appendChild(svg);
  const stroke = (confirmed) => (confirmed ? 'var(--text-3)' : 'var(--ink-3)');
  const relById = new Map(rels.map((r) => [r.id, r]));
  const peopleById = new Map(people.map((p) => [p.id, p]));
  // 2026-10-19 tidy-up (her picks from the mock): every line is straight or a
  // rounded elbow — no nested arcs. A person with several marriages is ONE
  // rail with numbered beads (e.nth, in marriage order); each child hangs from
  // its parents in a single rounded elbow (so the separate trunk and bus edges
  // are not drawn). The long across-the-tree links (far / godparent / theory)
  // stay faint until a family line is lit. Every drawn line carries
  // data-ids (the people it joins) so hover can light it.
  const elbow = (e) => {
    if (Math.abs(e.x - e.trunkX) < 1) return `M${e.x},${e.trunkY1} V${e.y2}`;
    const dir = e.x > e.trunkX ? 1 : -1;
    const r = Math.max(0, Math.min(9, Math.abs(e.x - e.trunkX) / 2, (e.busY - e.trunkY1) / 2, (e.y2 - e.busY) / 2));
    return `M${e.trunkX},${e.trunkY1} V${e.busY - r} Q${e.trunkX},${e.busY} ${e.trunkX + dir * r},${e.busY} H${e.x - dir * r} Q${e.x},${e.busY} ${e.x},${e.busY + r} V${e.y2}`;
  };
  for (const e of L.edges) {
    if (e.kind === 'trunk' || e.kind === 'bus') continue;
    let el = null;
    // a couple line runs face-centre to face-centre, behind the faces — a rail the beads sit on
    const cx1 = e.kind === 'couple' ? (e.arc ? e.x1 : e.x1 - L.nodeW / 2) : 0;
    const cx2 = e.kind === 'couple' ? (e.arc ? e.x2 : e.x2 + L.nodeW / 2) : 0;
    if (e.kind === 'couple') el = svgEl('line', { x1: cx1, y1: e.y, x2: cx2, y2: e.y, stroke: stroke(e.confirmed), 'stroke-width': 1.5 });
    else if (e.kind === 'drop') el = svgEl('path', { d: elbow(e), fill: 'none', stroke: stroke(e.confirmed), 'stroke-width': 1.5 });
    else if (e.kind === 'far') el = svgEl('path', { d: `M${e.x1},${e.y1} C${e.x1},${(e.y1 + e.y2) / 2} ${e.x2},${(e.y1 + e.y2) / 2} ${e.x2},${e.y2}`, fill: 'none', stroke: stroke(e.confirmed), 'stroke-width': 1.5 });
    else if (e.kind === 'god' && godparents) el = svgEl('path', { d: `M${e.x1},${e.y1} C${e.x1},${(e.y1 + e.y2) / 2} ${e.x2},${(e.y1 + e.y2) / 2} ${e.x2},${e.y2}`, fill: 'none', stroke: 'var(--brass)', 'stroke-width': 1 });
    else if (e.kind === 'theory') { el = svgEl('path', { d: `M${e.x1},${e.y1} C${(e.x1 + e.x2) / 2},${e.y1} ${(e.x1 + e.x2) / 2},${e.y2} ${e.x2},${e.y2}`, fill: 'none', stroke: 'var(--violet)', 'stroke-width': 1.2, 'stroke-dasharray': '1.5,4' }); const t = svgEl('title'); t.textContent = e.label; el.appendChild(t); }
    if (!el) continue;
    el.setAttribute('class', `tree-edge${e.kind === 'far' || e.kind === 'god' || e.kind === 'theory' ? ' tree-soft' : ''}`);
    el.dataset.ids = (e.ids || []).join(',');
    el.dataset.y = String(e.kind === 'drop' ? e.trunkY1 : (e.y ?? e.y1 ?? 0));
    if ((e.kind === 'couple' || e.kind === 'drop') && !e.confirmed) el.setAttribute('stroke-dasharray', '4,4');
    if (e.kind === 'far') el.setAttribute('stroke-dasharray', e.confirmed ? '6,3' : '3,4'); // always broken: it reaches across the tree
    if (e.kind === 'god') el.setAttribute('stroke-dasharray', '2,4');
    if (!el.hasAttribute('stroke-dasharray')) el.dataset.draw = '1'; // solid lines draw themselves in; broken ones fade in
    svg.appendChild(el);
    // the marriage number: a small bead on the rail beside the spouse it belongs to
    if (e.kind === 'couple' && e.nth) {
      const g = svgEl('g', { class: 'tree-bead', transform: `translate(${e.badgeX},${e.y})` });
      g.dataset.ids = (e.ids || []).join(',');
      const gi = svgEl('g', { class: 'tree-pop' }); // pops in on its own group (see the story pill)
      g.appendChild(gi);
      gi.appendChild(svgEl('circle', { r: 8 }));
      const bt = svgEl('text', { y: 3.5, 'text-anchor': 'middle' }); bt.textContent = String(e.nth);
      const btt = svgEl('title'); btt.textContent = `Marriage ${e.nth} · ${(e.label || '').replace(' · spouse', '')} — tap for their story`;
      if (e.relId) g.addEventListener('click', (ev) => { ev.stopPropagation(); if (scrollBox.dataset.dragged) return; ctx.navigate(`#/relationship/${e.relId}`); });
      gi.appendChild(bt); g.appendChild(btt);
      svg.appendChild(g);
    }
    // a recorded-but-unconfirmed link gets a small brass dot at its midpoint: one tap confirms it
    const ids = e.relIds || (e.relId ? [e.relId] : []);
    if (!e.confirmed && !e.implied && ids.length) {
      const mx = e.kind === 'couple' ? (e.nth ? e.badgeX + 15 : (cx1 + cx2) / 2) : (e.kind === 'drop' ? e.x : (e.x1 + e.x2) / 2);
      const my = e.kind === 'couple' ? e.y : (e.y1 + e.y2) / 2;
      const dot = svgEl('circle', { cx: mx, cy: my, r: 5, class: 'tree-confirm' });
      const t = svgEl('title'); t.textContent = `Confirm — ${e.label || 'this link'}`; dot.appendChild(t);
      dot.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (scrollBox.dataset.dragged) return; // a pan that happened to end here must not confirm
        for (const id of ids) await ctx.store.upsertRelationship({ id, confirmed: 1 });
        rerender();
      });
      svg.appendChild(dot);
    }
    // the year they married (her ask, 2026-09-07): a real, recorded couple
    // gets a small tap target at the same midpoint the confirm dot uses,
    // offset above the line so the two never overlap — a known year shows
    // as "m. 2005"; an unset one is a quiet dot rather than a blank
    // invitation, since most couples on a tree will never have this filled
    // in and the tree already has enough on it. Reuses relationship.start_date
    // (already the schema's field for this, already used to order multiple
    // marriages below) rather than inventing a new column — stored as
    // YYYY-01-01, same "day is a placeholder" convention as a month-precision
    // birth date, but only ever the year is displayed.
    if (e.kind === 'couple' && e.relId && !e.implied) {
      const rel = relById.get(e.relId);
      if (rel) {
        const mx = e.nth ? e.badgeX : (cx1 + cx2) / 2;
        const lineY = e.y; // the rail is always straight now — labels sit above (m.) and below (age, d.) it, clear of the bead
        const my = lineY - (e.nth ? 13 : 8);
        const year = rel.start_date ? rel.start_date.slice(0, 4) : null;
        const endYear = rel.end_date ? rel.end_date.slice(0, 4) : null;
        const openEditor = (ev) => {
          ev.stopPropagation();
          if (scrollBox.dataset.dragged) return;
          ctx.openDrawer((body) => renderEditMarriageYear(body, ctx, rel, e.label.replace(' · spouse', ''), rerender));
        };
        // Their Story pill (her pick C, 2026-10-23: "make it easier to see the
        // relationship timeline"): a one-marriage couple's quiet year label or
        // empty dot becomes a pink "♥ 1988" pill ON the rail — tap opens Their
        // Story, hover lists its milestones. Sized to sit in the ~74px between
        // two faces, so the words "Their story" live in the hover tip, not the
        // pill. Numbered beads (several marriages) already open it, so they keep
        // their own look. The year itself is still edited from Their Story.
        if (!e.nth) {
          const label = year ? `♥ ${year}` : '♥ story';
          const w = 16 + label.length * 6.2;
          const g = svgEl('g', { class: 'tree-story-pill', transform: `translate(${mx},${lineY})` });
          g.dataset.ids = (e.ids || []).join(',');
          // the pill's own pop / heartbeat runs on this inner group: a CSS
          // transform on the outer one would replace its translate()
          const gi = svgEl('g', { class: 'tree-pop' });
          gi.appendChild(svgEl('rect', { x: -w / 2, y: -9, width: w, height: 18, rx: 9 }));
          const pt = svgEl('text', { y: 3.5, 'text-anchor': 'middle' }); pt.textContent = label;
          gi.appendChild(pt);
          const hf = svgEl('text', { class: 'tree-heart-float', y: -12, 'text-anchor': 'middle' }); hf.textContent = '♥';
          g.appendChild(gi); g.appendChild(hf);
          let tip = null;
          g.addEventListener('mouseenter', async () => {
            tip?.remove();
            tip = document.createElement('div');
            tip.className = 'tree-story-tip';
            tip.style.left = `${mx}px`; tip.style.top = `${lineY + L.faceH / 2 + (compact ? 36 : 56)}px`; // below the names and years under the two faces
            tip.innerHTML = '<b>Their story</b> · tap to open';
            tree.appendChild(tip);
            const evs = await ctx.store.listEventsForRelationship(rel.id);
            const { marks } = buildRelationshipLine({ relationship: rel, events: evs });
            if (tip && marks.length) tip.innerHTML = `<b>Their story</b> · ${marks.slice(0, 6).map((m) => `${esc(m.title)} ’${String(m.year).slice(-2)}`).join(' → ')}${marks.length > 6 ? ` → +${marks.length - 6}` : ''}`;
          });
          g.addEventListener('mouseleave', () => { tip?.remove(); tip = null; });
          g.addEventListener('click', (ev) => { ev.stopPropagation(); if (scrollBox.dataset.dragged) return; if (full && opts.onClose) opts.onClose({ skipRerender: true }); ctx.navigate(`#/relationship/${rel.id}`); });
          svg.appendChild(g);
          if (year && !endYear) {
            const aBy = birthYearOf(peopleById.get(rel.a_id));
            const bBy = birthYearOf(peopleById.get(rel.b_id));
            if (aBy && bBy) {
              const yearNum = parseInt(year, 10);
              const at = svgEl('text', { x: mx, y: lineY + 21, class: 'tree-marriage-age', 'text-anchor': 'middle' });
              at.textContent = `${yearNum - aBy} & ${yearNum - bBy}`;
              const title = svgEl('title'); title.textContent = `Married at ${yearNum - aBy} and ${yearNum - bBy}`; at.appendChild(title);
              svg.appendChild(at);
            }
          }
          if (year && endYear) {
            const et = svgEl('text', { x: mx, y: lineY + 21, class: 'tree-marriage-year tree-divorce-year', 'text-anchor': 'middle' });
            et.textContent = `d. ${endYear}`;
            svg.appendChild(et);
          }
          continue;
        }
        if (year) {
          const t = svgEl('text', { x: mx, y: my, class: 'tree-marriage-year', 'text-anchor': 'middle' });
          t.textContent = `m. ${year}`;
          t.addEventListener('click', openEditor);
          svg.appendChild(t);
          // age at marriage (her ask, 2026-09-24, on a real "m. 2009" screenshot:
          // "show age of marriage") — its own line so it never has to share
          // horizontal room with the year: a couple's two node faces sit only
          // ~74px apart at this zoom, and "m. 2015 · 30 & 25" run together
          // measured ~102px, wide enough to visibly run under the avatars
          // (found live, testing this exact change). Skipped when there's
          // also a divorce year, since that already owns this same spot below
          // the line — the age is still one tap away, in the year editor.
          if (!endYear) {
            const aBy = birthYearOf(peopleById.get(rel.a_id));
            const bBy = birthYearOf(peopleById.get(rel.b_id));
            if (aBy && bBy) {
              const yearNum = parseInt(year, 10);
              const at = svgEl('text', { x: mx, y: e.nth ? lineY - 25 : lineY + 16, class: 'tree-marriage-age', 'text-anchor': 'middle' });
              at.textContent = `${yearNum - aBy} & ${yearNum - bBy}`;
              const title = svgEl('title'); title.textContent = `Married at ${yearNum - aBy} and ${yearNum - bBy}`; at.appendChild(title);
              at.addEventListener('click', openEditor);
              svg.appendChild(at);
            }
          }
        } else {
          const dot2 = svgEl('circle', { cx: mx, cy: my, r: 4, class: 'tree-marriage-empty' });
          const t = svgEl('title'); t.textContent = `Add the year they married — ${e.label.replace(' · spouse', '')}`;
          dot2.appendChild(t);
          dot2.addEventListener('click', openEditor);
          svg.appendChild(dot2);
        }
        // the year they separated (her ask, 2026-09-15), mirrored below the
        // line so it never collides with the marriage-year label above it.
        // Only drawn once a marriage year exists AND an end date is on
        // record — no quiet "add" dot for this one, since the overwhelming
        // majority of married couples on a tree never divorce and a second
        // empty-state target under the first would just be clutter.
        if (year && endYear) {
          const et = svgEl('text', { x: mx, y: lineY + (e.nth ? 20 : 16), class: 'tree-marriage-year tree-divorce-year', 'text-anchor': 'middle' });
          et.textContent = `d. ${endYear}`;
          et.addEventListener('click', openEditor);
          svg.appendChild(et);
        }
      }
    }
  }

  // godparent tags per person — every link, not just the last one written
  const godLinks = new Map();
  for (const r of rels) {
    if (r.kind !== 'godparent') continue;
    const a = people.find((p) => p.id === r.a_id), b = people.find((p) => p.id === r.b_id);
    if (!a || !b) continue;
    if (!godLinks.has(r.b_id)) godLinks.set(r.b_id, { of: [], to: [] });
    if (!godLinks.has(r.a_id)) godLinks.set(r.a_id, { of: [], to: [] });
    godLinks.get(r.b_id).of.push(a.display_name.split(' ')[0]);
    godLinks.get(r.a_id).to.push(b.display_name.split(' ')[0]);
  }
  const godTag = new Map();
  for (const [id, g] of godLinks) {
    const parts = [];
    if (g.of.length) parts.push(`godchild of ${g.of.join(', ')}`);
    if (g.to.length) parts.push(`godparent of ${g.to.join(', ')}`);
    godTag.set(id, parts.join(' · '));
  }

  // faces are decoded before they go on a node, so the tree arrives with its
  // pictures instead of them popping in one by one (her one "not smooth",
  // 2026-09-07). All faces load side by side and the tree waits for the
  // batch — at most preloadImage's 800 ms, never per face.
  const faceJobs = [];
  const loadFace = async (host, p) => {
    const src = p.photo_path ? await resolveAssetUrl(p.photo_path, 'image/jpeg') : p.photo_url;
    if (!src || !(await preloadImage(src))) return;
    const face = host.querySelector('.face');
    if (!face) return;
    const img = document.createElement('img');
    img.alt = ''; img.src = src;
    img.addEventListener('error', () => img.remove());
    const initialsEl = face.querySelector('.initials');
    if (img.complete && img.naturalWidth) initialsEl?.remove();
    else img.addEventListener('load', () => initialsEl?.remove());
    face.appendChild(img);
  };

  for (const n of L.nodes) {
    if (n.group) {
      // the sibling block: small faces in rows of four, one tap each opens the profile
      const g = document.createElement('div');
      g.className = 'tree-group';
      g.dataset.ids = n.items.map((it) => it.id).join(',');
      g.style.setProperty('--d', (n.gen * 0.14).toFixed(2) + 's');
      g.style.left = `${n.x}px`; g.style.top = `${n.y}px`; g.style.width = `${n.w}px`; g.style.height = `${n.h}px`;
      g.innerHTML = `<div class="glabel">${n.items.length} siblings</div>`;
      for (const it of n.items) {
        const p = it.person;
        const m = document.createElement('div');
        m.className = 'mini';
        m.style.left = `${it.x}px`; m.style.top = `${it.y}px`; m.style.width = `${L.mini.w}px`;
        const years = yearsText(p);
        // the number is never omitted for a missing date — hollow dash, always (STYLE §5)
        const lp = numbers ? lifePath(exactBirth(p)) : null;
        const day = numbers ? dayBornOf(p) : null;
        m.innerHTML = `<div class="face" style="width:${L.mini.face}px;height:${L.mini.face}px"><span class="initials">${esc(initials(p.display_name))}</span></div>
          <div class="name">${esc(p.display_name.split(' ')[0])}${lp ? ` <span class="lp${lp.ok ? '' : ' unknown'}" title="${lp.ok ? 'Life path ' + lp.value : 'Life path — needs a full birth date'}">${lp.ok ? lp.value + (lp.master ? '★' : '') : '—'}</span>` : ''}</div>
          ${years ? `<div class="years">${years.slice(0, 4)}${day ? ` · day ${day}` : ''}</div>` : (day ? `<div class="years">day ${day}</div>` : '')}`;
        m.title = `${p.display_name}${years ? ' · ' + years : ''} — open profile`;
        m.dataset.id = p.id;
        m.style.setProperty('--d', (n.gen * 0.14 + 0.05 + it.col * 0.03).toFixed(2) + 's');
        wireNode(m, p);
        g.appendChild(m);
        faceJobs.push(loadFace(m, p));
      }
      tree.appendChild(g);
      continue;
    }
    const p = n.person;
    const el = document.createElement('div');
    el.className = `tree-node${n.id === focus ? ' focus' : ''}`;
    el.style.left = `${n.x}px`;
    el.style.top = `${n.y}px`;
    el.style.width = `${L.nodeW}px`;
    const years = yearsText(p);
    el.innerHTML = `
      <div class="face" style="width:${L.faceH}px;height:${L.faceH}px"><span class="initials">${esc(initials(p.display_name))}</span></div>
      <div class="name">${esc(p.display_name)}</div>
      ${years ? `<div class="years">${esc(years)}</div>` : ''}
      ${godparents && godTag.has(p.id) ? `<div class="tag">${esc(godTag.get(p.id))}</div>` : ''}
    `;
    if (numbers) {
      const icons = numberIcons(numbersFor(p), { size: compact ? 'sm' : 'lg' }); // the big tree's faces get the big icons
      icons.style.justifyContent = 'center';
      icons.style.marginTop = '4px';
      el.appendChild(icons);
      const day = dayBornOf(p);
      if (day) {
        const dayEl = document.createElement('div');
        dayEl.className = 'years';
        dayEl.title = `Born on the ${day}`;
        dayEl.textContent = `day ${day}`;
        el.appendChild(dayEl);
      }
    }
    el.title = `${p.display_name} — open profile`;
    el.dataset.id = p.id;
    el.style.setProperty('--d', (n.gen * 0.14 + 0.05).toFixed(2) + 's');
    wireNode(el, p);
    tree.appendChild(el);
    faceJobs.push(loadFace(el, p));
  }
  await Promise.all(faceJobs);

  // ---- 2026-10-19 tidy-up: a family line you can light, a card you can open ----
  // Hover (or tap) a person → their ancestors, descendants, spouses and
  // siblings stay bright, everyone else fades, and only the lines between lit
  // people glow. A tap also opens a small card (Open profile) and glides the
  // tree to centre them; a double-tap goes straight to the profile. The Profile
  // page's compact widget keeps its old one-tap-opens behaviour (no room for a card).
  const addTo = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  const upOf = new Map(), downOf = new Map(), mateOf = new Map();
  for (const r of rels) {
    if (r.kind === 'parent') { addTo(downOf, r.a_id, r.b_id); addTo(upOf, r.b_id, r.a_id); }
    else if (r.kind === 'spouse' || r.kind === 'partner' || r.kind === 'sibling') { addTo(mateOf, r.a_id, r.b_id); addTo(mateOf, r.b_id, r.a_id); }
  }
  const kinOf = (id) => {
    const s = new Set([id]);
    const walk = (map) => { const q = [id]; while (q.length) for (const n of map.get(q.shift()) || []) if (!s.has(n)) { s.add(n); q.push(n); } };
    walk(upOf); walk(downOf);
    for (const n of mateOf.get(id) || []) s.add(n);
    return s;
  };
  let selectedId = null;
  const peek = compact ? null : document.createElement('div');
  if (peek) { peek.className = 'tree-peek'; wrap.appendChild(peek); }
  function light(id) {
    const kin = id ? kinOf(id) : null;
    wrap.classList.toggle('lit', !!id);
    tree.querySelectorAll('.tree-node, .mini').forEach((n) => {
      n.classList.toggle('dim', !!kin && !kin.has(n.dataset.id));
      n.classList.toggle('sel', !!selectedId && n.dataset.id === selectedId);
    });
    tree.querySelectorAll('.tree-group').forEach((g) => g.classList.toggle('dim', !!kin && !g.dataset.ids.split(',').some((x) => kin.has(x))));
    svg.querySelectorAll('.tree-edge, .tree-bead, .tree-story-pill').forEach((e) => {
      const ids = (e.dataset.ids || '').split(',').filter(Boolean);
      const hot = !!kin && ids.length > 0 && ids.every((x) => kin.has(x));
      e.classList.toggle('hot', hot);
      if (!e.classList.contains('tree-story-pill')) e.classList.toggle('dim', !!kin && !hot);
    });
    // a soft light runs along the lit family line, parents down to children
    // (each drop path is drawn top to bottom); a copy of each lit line, so the
    // real lines keep their solid / broken look underneath
    flow.replaceChildren();
    if (kin && !calmMotion()) {
      svg.querySelectorAll('.tree-edge.hot').forEach((e) => {
        const c = e.cloneNode(false);
        c.removeAttribute('class'); c.removeAttribute('stroke-dasharray'); c.removeAttribute('style');
        c.setAttribute('class', 'tree-flow-line');
        flow.appendChild(c);
      });
    }
  }
  const flow = svgEl('g', { class: 'tree-flow' });
  svg.appendChild(flow);
  // above the lines, below the beads, pills, labels and confirm dots
  [...svg.children].forEach((n) => { if (n !== flow && !n.classList.contains('tree-edge')) svg.appendChild(n); });
  // a tap ripples a ring out of the face, and their family answers with a
  // small wave, nearest first (only on a tap, never on a hover)
  function greet(id) {
    if (calmMotion()) return;
    const kin = kinOf(id), c0 = nodeCentre(id);
    tree.querySelectorAll('.tree-node, .mini').forEach((n) => {
      if (n.dataset.id === id) {
        const f = n.querySelector('.face');
        f?.classList.remove('ping'); void f?.offsetWidth; f?.classList.add('ping');
        setTimeout(() => f?.classList.remove('ping'), 900);
        return;
      }
      if (!kin.has(n.dataset.id)) return;
      const c = nodeCentre(n.dataset.id);
      const far = c && c0 ? Math.hypot(c.x - c0.x, c.y - c0.y) : 0;
      n.style.setProperty('--w', `${Math.min(0.6, far / 900).toFixed(2)}s`);
      n.classList.remove('wave'); void n.offsetWidth; n.classList.add('wave');
      setTimeout(() => n.classList.remove('wave'), 1300);
    });
  }
  function nodeCentre(id) {
    for (const n of L.nodes) {
      if (n.group) { const it = n.items.find((i) => i.id === id); if (it) return { x: n.x + it.x + L.mini.w / 2, y: n.y + it.y + L.mini.h / 2 }; }
      else if (n.id === id) return { x: n.x + L.nodeW / 2, y: n.y + L.faceH / 2 };
    }
    return null;
  }
  function showPeek(p) {
    const names = (ids) => ids.map((i) => peopleById.get(i)).filter(Boolean).map((x) => x.display_name);
    const parents = names(upOf.get(p.id) || []);
    const spouses = names((mateOf.get(p.id) || []).filter((i) => rels.some((r) => (r.kind === 'spouse' || r.kind === 'partner') && ((r.a_id === p.id && r.b_id === i) || (r.b_id === p.id && r.a_id === i)))));
    // one chip per recorded marriage or partnership: it opens that couple's own page (milestones, timeline, photos)
    const storyRels = rels.filter((r) => (r.kind === 'spouse' || r.kind === 'partner') && (r.a_id === p.id || r.b_id === p.id)).map((r) => ({ id: r.id, name: (peopleById.get(r.a_id === p.id ? r.b_id : r.a_id) || {}).display_name })).filter((s) => s.name);
    const kids = (downOf.get(p.id) || []).length;
    const years = yearsText(p);
    peek.innerHTML = `
      <b>${esc(p.display_name)}</b>
      ${years ? `<span class="mono">${esc(years)}</span>` : ''}
      ${parents.length ? `<p>Child of ${esc(parents.join(' & '))}</p>` : ''}
      ${spouses.length ? `<p>${spouses.length > 1 ? 'Married to' : 'With'} ${esc(spouses.join(', '))}</p>` : ''}
      ${kids ? `<p>${kids} child${kids === 1 ? '' : 'ren'}</p>` : ''}
      ${storyRels.length ? `<p class="tree-peek-label">Their story</p><div class="tree-peek-actions wrap">${storyRels.map((s) => `<button class="tree-switch" data-story="${esc(s.id)}">${esc(s.name)}</button>`).join('')}</div>` : ''}
      <div class="tree-peek-actions"><button class="tree-switch on" data-peek="open">Open profile</button><button class="tree-switch" data-peek="close">Close</button></div>`;
    peek.querySelector('[data-peek="open"]').addEventListener('click', () => openProfile(p.id));
    peek.querySelectorAll('[data-story]').forEach((b) => b.addEventListener('click', () => { if (full && opts.onClose) opts.onClose({ skipRerender: true }); ctx.navigate(`#/relationship/${b.dataset.story}`); }));
    peek.querySelector('[data-peek="close"]').addEventListener('click', () => deselect());
    peek.classList.add('on');
  }
  function deselect() { selectedId = null; peek?.classList.remove('on'); light(null); }
  function wireNode(elm, p) {
    elm.addEventListener('mouseenter', () => light(p.id));
    elm.addEventListener('mouseleave', () => light(selectedId));
    if (compact) { elm.addEventListener('click', () => openProfile(p.id)); return; }
    elm.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (scrollBox.dataset.dragged) return;
      if (selectedId === p.id) { deselect(); return; }
      selectedId = p.id; light(p.id); showPeek(p); greet(p.id);
      const c = nodeCentre(p.id), s = parseFloat(wrap.dataset.scale) || 1;
      if (c) scrollBox.scrollTo({ left: Math.max(0, c.x * s - scrollBox.clientWidth / 2), top: Math.max(0, c.y * s - scrollBox.clientHeight / 2), behavior: 'smooth' });
    });
    elm.addEventListener('dblclick', (ev) => { ev.stopPropagation(); openProfile(p.id); });
  }
  scrollBox.addEventListener('click', () => { if (selectedId && !scrollBox.dataset.dragged) deselect(); });
  // Ctrl / ⌘ + scroll (and a trackpad pinch) zooms, one step per notch
  let wheelAt = 0;
  scrollBox.addEventListener('wheel', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey)) return;
    ev.preventDefault();
    if (Date.now() - wheelAt < 220) return;
    wheelAt = Date.now();
    wrap.querySelector(ev.deltaY < 0 ? '#tree-zoom-in' : '#tree-zoom-out')?.click();
  }, { passive: false });

  // ---- entrance: rows rise in generation by generation, solid lines draw themselves ----
  // Only when the tree is NEW (another person or case) — never on a zoom or an
  // Up/Down click, which re-draw the same tree and would replay it every time.
  const animKey = `${compact ? 'c' : full ? 'f' : 't'}`;
  const seen = `${ctx.caseId}|${focus}|${L.nodes.length}`;
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animate = !calm && treeSeen.get(animKey) !== seen;
  treeSeen.set(animKey, seen);
  if (animate) {
    wrap.classList.add('tree-animate');
    svg.querySelectorAll('[data-draw]').forEach((el) => {
      const len = el.getTotalLength ? el.getTotalLength() : 0;
      if (!len) return;
      const delay = (0.1 + (parseFloat(el.dataset.y) / (L.height || 1)) * 0.6).toFixed(2);
      el.style.strokeDasharray = len;
      el.style.strokeDashoffset = len;
      el.getBoundingClientRect(); // commit the hidden start before the transition
      el.style.transition = `stroke-dashoffset .7s ease ${delay}s`;
      el.style.strokeDashoffset = 0;
      setTimeout(() => { el.style.strokeDasharray = ''; el.style.strokeDashoffset = ''; el.style.transition = ''; }, 1700);
    });
    setTimeout(() => wrap.classList.remove('tree-animate'), 2000);
  }

  // ---- scale: Fit, or the hand-set zoom ----
  const applyScale = () => {
    const boxW = scrollBox.clientWidth || L.width;
    const s = fit ? Math.max(MIN_FIT, Math.min(compact ? 1 : MAX_FIT, boxW / (L.width || 1))) : ts.scale;
    tree.style.transform = `scale(${s})`;
    scaleBox.style.width = `${Math.round(L.width * s)}px`;
    scaleBox.style.height = `${Math.round(L.height * s)}px`;
    scaleBox.style.margin = L.width * s < boxW ? '0 auto' : '0';
    wrap.dataset.scale = s.toFixed(2);
    return s;
  };
  const s0 = applyScale();
  if (fit && typeof ResizeObserver !== 'undefined') {
    // re-fit only when the box's width really changed (window resized, rail
    // collapsed) — never on its own content changes, which would loop
    let lastW = scrollBox.clientWidth;
    const ro = new ResizeObserver(() => {
      if (!document.contains(scrollBox)) { ro.disconnect(); return; }
      const w = scrollBox.clientWidth;
      if (Math.abs(w - lastW) > 1) { lastW = w; applyScale(); }
    });
    ro.observe(wrap);
  }
  // keep the focus in view when the tree is wider than the box
  const fn = L.nodes.find((n) => n.id === focus);
  if (fn) requestAnimationFrame(() => { scrollBox.scrollLeft = Math.max(0, fn.x * s0 - scrollBox.clientWidth / 2 + (L.nodeW * s0) / 2); });

  // ---- drag to pan (mouse or touch); a real drag never opens a profile ----
  let drag = null;
  scrollBox.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    drag = { x: ev.clientX, y: ev.clientY, left: scrollBox.scrollLeft, top: scrollBox.scrollTop, moved: false };
    delete scrollBox.dataset.dragged;
  });
  scrollBox.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    scrollBox.classList.add('dragging');
    scrollBox.dataset.dragged = '1';
    scrollBox.scrollLeft = drag.left - dx;
    scrollBox.scrollTop = drag.top - dy;
  });
  const endDrag = () => { drag = null; scrollBox.classList.remove('dragging'); setTimeout(() => delete scrollBox.dataset.dragged, 50); };
  scrollBox.addEventListener('pointerup', endDrag);
  scrollBox.addEventListener('pointercancel', endDrag);
  scrollBox.addEventListener('pointerleave', endDrag);

  // ---- controls ----
  // ⋯ on the tree's own bar: the switches she rarely touches (Godparents, off by default since 2026-09-03)
  const treeMoreBtn = wrap.querySelector('#tree-more-btn');
  if (treeMoreBtn) wireMenu(treeMoreBtn, wrap.querySelector('#tree-more-menu'));
  const setScope = (v) => { localStorage.setItem(SCOPE_KEY, v); rerender(); };
  wrap.querySelector('#tree-scope-family')?.addEventListener('click', () => { if (everyone) setScope('family'); });
  wrap.querySelector('#tree-scope-all')?.addEventListener('click', () => { if (!everyone) setScope('all'); });
  wrap.querySelector('#tree-count-all')?.addEventListener('click', () => setScope('all'));
  wrap.querySelector('#tree-more-up')?.addEventListener('click', () => { ts.up += 1; rerender(); });
  wrap.querySelector('#tree-more-down')?.addEventListener('click', () => { ts.down += 1; rerender(); });
  wrap.querySelector('#tree-numbers')?.addEventListener('click', () => { localStorage.setItem(NUMBERS_KEY, numbers ? '0' : '1'); rerender(); });
  wrap.querySelector('#tree-god')?.addEventListener('click', () => { localStorage.setItem(GOD_KEY, godparents ? '0' : '1'); rerender(); });
  wrap.querySelector('#tree-fit')?.addEventListener('click', () => { localStorage.setItem(FIT_KEY, fit ? '0' : '1'); if (fit) ts.scale = parseFloat(wrap.dataset.scale) || 1; rerender(); });
  const zoom = (dir) => {
    const current = parseFloat(wrap.dataset.scale) || 1;
    ts.scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((current + dir * ZOOM_STEP) * 100) / 100));
    localStorage.setItem(FIT_KEY, '0');
    rerender();
  };
  wrap.querySelector('#tree-zoom-out')?.addEventListener('click', () => zoom(-1));
  wrap.querySelector('#tree-zoom-in')?.addEventListener('click', () => zoom(1));
  wrap.querySelector('#tree-expand')?.addEventListener('click', () => openFullTree(ctx, people, rels, focus, rerender));
  wrap.querySelector('#tree-close')?.addEventListener('click', () => opts.onClose && opts.onClose({}));
}

// the tree on the whole screen: its own overlay, same controls, ✕ or Escape to leave
function openFullTree(ctx, people, rels, focus, rerenderPage) {
  // one overlay at a time: the Expand button keeps keyboard focus under the
  // overlay, and a second copy opened with Enter left the page unscrollable
  if (document.querySelector('.tree-full')) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const overlay = document.createElement('div');
  overlay.className = 'tree-full zd'; // zd: the full-screen toolbar matches the page (2026-10-23)
  document.body.appendChild(overlay);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  const close = (o = {}) => {
    overlay.remove();
    document.body.style.overflow = prevOverflow;
    document.removeEventListener('keydown', onKey);
    if (!o.skipRerender) rerenderPage(); // skipped when we are leaving for a profile
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  const draw = async () => {
    overlay.innerHTML = '';
    const [freshPeople, freshRels] = await Promise.all([ctx.store.listPeople(ctx.caseId), ctx.store.listRelationships(ctx.caseId)]);
    await renderTree(overlay, ctx, freshPeople, freshRels, focus, draw, { full: true, onClose: close });
  };
  draw();
}

// ---------------------------------------------------------------- table --

// The family table (her ask, 2026-09-28, from a screenshot of Manuel's own
// tree — Manuel Dad still sitting as his child, unfixed: "allow me to edit
// Manuel's family tree through a family table"). One row per direct family
// link, sorted by name; the Relationship cell is the same real-word select
// as the add-family wizard's "Already connected" list, so the exact bug
// that put Manuel Dad in the wrong spot (a "parent"/"child" pair only
// legible if you already know which side it means) is now a one-click fix
// in place — no remove-and-readd through the wizard. Only meaningful
// anchored on one person, so the tab only appears from a profile's own
// Relations tab (focus set); the case-wide tree already has the picture for
// everyone at once.
const FAM_TABLE_WORDS = [
  { value: 'parent', word: 'Parent', lockedIsB: true },
  { value: 'parent', word: 'Child', lockedIsB: false },
  { value: 'sibling', word: 'Sibling', lockedIsB: false },
  { value: 'spouse', word: 'Spouse', lockedIsB: false },
  { value: 'partner', word: 'Partner', lockedIsB: false },
  { value: 'godparent', word: 'Godparent', lockedIsB: true },
  { value: 'godparent', word: 'Godchild', lockedIsB: false },
];
const FAM_TABLE_KINDS = new Set(FAM_TABLE_WORDS.map((k) => k.value));

// which word describes the OTHER person, from the focus person's side
function famTableRowWord(rel, focusId) {
  const lockedIsA = rel.a_id === focusId;
  if (rel.kind === 'parent') return lockedIsA ? 'Child' : 'Parent';
  if (rel.kind === 'godparent') return lockedIsA ? 'Godchild' : 'Godparent';
  return rel.kind[0].toUpperCase() + rel.kind.slice(1);
}

async function renderFamilyTable(slot, ctx, people, rels, focus, rerender) {
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const byId = new Map(people.map((p) => [p.id, p]));
  const focusPerson = focus ? byId.get(focus) : null;
  const panel = document.createElement('div');
  panel.className = 'panel';
  if (!focusPerson) {
    panel.appendChild(emptyState({ missing: 'Open one person’s Relations tab to edit their family table.', why: 'The table works on one person at a time — open anyone from People, then Relations.' }));
    slot.appendChild(panel);
    return;
  }
  const wordToKind = (w) => FAM_TABLE_WORDS.find((k) => k.word === w);
  const rows = rels
    .filter((r) => FAM_TABLE_KINDS.has(r.kind) && (r.a_id === focus || r.b_id === focus))
    .map((r) => {
      const other = byId.get(r.a_id === focus ? r.b_id : r.a_id);
      return other ? { rel: r, other, word: famTableRowWord(r, focus) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.other.display_name.localeCompare(b.other.display_name));

  panel.innerHTML = `
    <div class="panel-title">${esc(focusPerson.display_name)}’s family table</div>
    <table class="dense" id="fam-table" style="margin-top:8px">
      <thead><tr><th>Person</th><th>Relationship</th><th style="text-align:center">Confirmed</th><th></th></tr></thead>
      <tbody>
        ${rows.length ? rows.map((r, i) => `
          <tr>
            <td><span data-open="${r.other.id}" style="cursor:pointer">${esc(r.other.display_name)}</span></td>
            <td><select data-kind="${i}">${FAM_TABLE_WORDS.map((k) => `<option value="${esc(k.word)}" ${k.word === r.word ? 'selected' : ''}>${esc(k.word)}</option>`).join('')}</select></td>
            <td style="text-align:center"><input type="checkbox" data-confirm="${i}" ${r.rel.confirmed ? 'checked' : ''}></td>
            <td><button type="button" class="btn btn-ghost btn-sm" data-rm="${i}">Remove</button></td>
          </tr>`).join('') : `<tr><td colspan="4" class="dim" style="padding:12px 8px;cursor:default">No family links yet — add one below.</td></tr>`}
      </tbody>
    </table>
    <div class="row wrap" style="gap:8px;align-items:flex-end;margin-top:16px;padding-top:12px;border-top:1px solid var(--ink-3)">
      <div class="field" style="flex:1 1 160px;margin:0"><label>Link an existing person</label>
        <select id="ft-person"><option value="">Pick someone…</option>${people.filter((p) => p.id !== focus).map((p) => `<option value="${p.id}">${esc(p.display_name)}</option>`).join('')}</select>
      </div>
      <div class="field" style="flex:0 1 130px;margin:0"><label>as</label>
        <select id="ft-kind">${FAM_TABLE_WORDS.map((k) => `<option value="${esc(k.word)}">${esc(k.word)}</option>`).join('')}</select>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="ft-add">Add</button>
    </div>
    <p style="font-size:11px;color:var(--text-3);margin:8px 0 0">Adding someone new to the case? Use "+ add &amp; link" above — it can look them up on Wikipedia too.</p>
  `;
  slot.appendChild(panel);

  panel.querySelectorAll('[data-open]').forEach((el) => el.addEventListener('click', () => ctx.navigate(`#/subject/${el.dataset.open}`)));
  panel.querySelectorAll('[data-kind]').forEach((sel) => sel.addEventListener('change', async () => {
    const r = rows[+sel.dataset.kind];
    const k = wordToKind(sel.value);
    const aId = k.lockedIsB ? r.other.id : focus;
    const bId = k.lockedIsB ? focus : r.other.id;
    await ctx.store.upsertRelationship({ id: r.rel.id, a_id: aId, b_id: bId, kind: k.value });
    rerender();
  }));
  panel.querySelectorAll('[data-confirm]').forEach((cb) => cb.addEventListener('change', () => {
    const r = rows[+cb.dataset.confirm];
    ctx.store.upsertRelationship({ id: r.rel.id, confirmed: cb.checked ? 1 : 0 });
  }));
  panel.querySelectorAll('[data-rm]').forEach((btn) => twoTapConfirm(btn, {
    confirmLabel: 'Remove — tap again',
    onConfirm: async () => {
      const r = rows[+btn.dataset.rm];
      await ctx.store.deleteRelationship(r.rel.id);
      rerender();
    },
  }));
  panel.querySelector('#ft-add').addEventListener('click', async () => {
    const addBtn = panel.querySelector('#ft-add');
    const otherId = panel.querySelector('#ft-person').value;
    if (!otherId) { inlineNote(addBtn, 'Pick who to link.'); return; }
    const k = wordToKind(panel.querySelector('#ft-kind').value);
    const aId = k.lockedIsB ? otherId : focus;
    const bId = k.lockedIsB ? focus : otherId;
    if (ctx.store.relationshipExists(ctx.caseId, aId, bId, k.value)) { inlineNote(addBtn, 'That relationship is already recorded.'); return; }
    clearInlineNote(addBtn);
    await ctx.store.upsertRelationship({ case_id: ctx.caseId, a_id: aId, b_id: bId, kind: k.value, confidence: 50, confirmed: 0 });
    rerender();
  });
}

// -------------------------------------------------------------- lifeline --

// every couple's own story, browsable case-wide (her ask, 2026-09-24:
// "relations have tree and zodiac map. what about Lifeline for
// relationships e.g. she met husband in year x and got engaged in year x")
// — "Their Story" (relationship.js) already draws met/engaged/married/
// separated as its own poster, but until now the only door into it was two
// taps deep on the tree (tap "m. 2009" → a drawer → "Their Story →"), and
// that door only ever opened for a spouse. Widened 2026-09-26 to "partner"
// too (her ask, on Princess Anne: "who she dated, when it ended" — a
// relationship that was never a marriage still gets the same timeline,
// just without a tree marker of its own since it never joins the two
// people as a couple unit there). This is the same data, surfaced as a
// browsable list, one tap to the full page.
async function renderRelationshipsLifeline(slot, ctx, people, rels) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const couples = rels.filter((r) => (r.kind === 'spouse' || r.kind === 'partner') && !r.theory_id);
  const panel = document.createElement('div');
  panel.className = 'panel';
  if (!couples.length) {
    panel.appendChild(emptyState({ missing: 'No relationships yet.', why: 'A spouse or partner gets their own story here — met, engaged, married, separated.', action: 'link two people', onAction: () => ctx.openDrawer((body) => renderAddRel(body, ctx, people)) }));
    slot.appendChild(panel);
    return;
  }
  panel.innerHTML = `<div class="panel-title">Their stories</div><div class="stack" style="gap:2px" id="lifeline-list"></div>`;
  const list = panel.querySelector('#lifeline-list');
  const allEvents = await ctx.store.listEventsForCase(ctx.caseId);
  const eventsByRel = new Map();
  for (const ev of allEvents) {
    if (!ev.relationship_id) continue;
    if (!eventsByRel.has(ev.relationship_id)) eventsByRel.set(ev.relationship_id, []);
    eventsByRel.get(ev.relationship_id).push(ev);
  }
  for (const r of couples) {
    const a = byId.get(r.a_id), b = byId.get(r.b_id);
    if (!a || !b) continue;
    const children = coupleChildIds(rels, a.id, b.id).map((id) => byId.get(id)).filter(Boolean);
    const { marks } = buildRelationshipLine({ relationship: r, events: eventsByRel.get(r.id) || [], children, people: [a, b] });
    const row = document.createElement('div');
    row.className = 'list-row st-ll';
    row.style.setProperty('--i', Math.min(list.children.length, 20)); // arrival order (CSS, .zd-fresh)
    const preview = marks.length
      ? marks.map((m) => `<span class="st-ll-mk" title="${esc(m.title)} · ${ANIMALS[animalIndex(m.year)]} year">${miniSvg(sceneKind(m))}<span class="mono">${m.year}</span>${zodiacSvg(ANIMALS[animalIndex(m.year)])}</span>`).join('<span class="st-ll-arrow">→</span>')
      : '<span class="dim">No story yet — tap to start</span>';
    row.innerHTML = `<div class="main"><div class="title" style="font-size:13px">${a.display_name} &amp; ${b.display_name}</div><div class="sub" style="margin-top:2px">${preview}</div></div>${!r.confirmed ? '<span class="chip" title="Unconfirmed on the tree">unconfirmed</span>' : ''}`;
    row.addEventListener('click', () => ctx.navigate(`#/relationship/${r.id}`));
    list.appendChild(row);
  }
  slot.appendChild(panel);
}

// ------------------------------------------------------------ zodiac map --

// Her redesign (2026-09-03, eight popup answers): four trine zones, each
// grouped by exact animal with counts, no connection lines — the picture
// is simply who shares a trine. Inside a zone everyone is in harmony by
// definition; the zones sit so the clashing trines are diagonal (Blue ↔
// Pink, Yellow ↔ Green). A face (photo, initials fallback) and a short
// name per person; tap opens the profile. People without a settled birth
// year sit in a tray below, never placed by guesswork. Plain HTML, so on
// the phone the four zones simply stack as bands.
const MAP_ZONES = ['blue', 'yellow', 'green', 'pink'];

// "Catherine of Aragon" → "Catherine A." · "Henry VIII" → "Henry VIII" · "Dolly" → "Dolly"
function shortName(name) {
  const words = String(name || '').replace(/[(),]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] || '';
  const last = words[words.length - 1];
  return /^[IVXLC]+$/.test(last) || /^\d/.test(last) ? `${words[0]} ${last}` : `${words[0]} ${last[0]}.`;
}

function mapPersonNode(p, ctx) {
  const node = document.createElement('div');
  node.className = 'zmap-person';
  node.dataset.id = p.id;
  node.title = p.display_name;
  node.innerHTML = `<div class="zmap-face">${initials(p.display_name)}</div><div class="nm">${shortName(p.display_name)}</div>`;
  const face = node.querySelector('.zmap-face');
  if (p.photo_path || p.photo_url) {
    (p.photo_path ? resolveAssetUrl(p.photo_path, 'image/jpeg') : Promise.resolve(null)).then((u) => {
      const src = u || p.photo_url;
      if (!src) return;
      const img = document.createElement('img');
      img.alt = ''; img.src = src;
      img.addEventListener('load', () => { face.textContent = ''; face.appendChild(img); });
    });
  }
  node.addEventListener('click', () => ctx.navigate(`#/subject/${p.id}`));
  return node;
}

async function renderZodiacMap(mapSlot, ctx, people, rels) {
  const facts = people.map((p) => { const ch = signFor(exactBirth(p)); return { p, animal: ch.ok && !ch.boundary ? ch.animal : null }; });
  const byName = (a, b) => a.p.display_name.localeCompare(b.p.display_name);
  const wrap = document.createElement('div');
  wrap.className = 'zmap';
  for (const z of MAP_ZONES) {
    const t = TRINES.find((x) => x.key === z);
    const members = facts.filter((f) => f.animal && zodiacGroup(f.animal) === z);
    const zone = document.createElement('div');
    zone.className = 'zmap-zone';
    zone.dataset.zone = z;
    zone.innerHTML = `<div class="zmap-zone-title">${t.name} · ${t.members} <span class="n">· <b data-count="${members.length}">${members.length}</b>${peopleSex(members.map((f) => f.p))}</span></div><div class="zmap-animals"></div>`;
    const cols = zone.querySelector('.zmap-animals');
    for (const [j, a] of ANIMALS.filter((x) => zodiacGroup(x) === z).entries()) {
      const mem = members.filter((f) => f.animal === a).sort(byName);
      const col = document.createElement('div');
      // the living cartoon face (story-art), one per animal; an empty animal stays still and faded
      col.innerHTML = `<div class="zmap-animal-head ${mem.length ? '' : 'empty'}" data-animal="${a}" style="--j:${j}">${zodiacSvg(a, 'zmap-zod') || animalPicHtml(a)}${animalLabel(a)}${mem.length ? `<span class="n">· ${mem.length}</span>` : ''}</div><div class="zmap-people"></div>`;
      const list = col.querySelector('.zmap-people');
      for (const f of mem) { const n = mapPersonNode(f.p, ctx); n.dataset.zone = z; n.dataset.animal = a; list.appendChild(n); }
      cols.appendChild(col);
    }
    wrap.appendChild(zone);
  }
  const unsettled = facts.filter((f) => !f.animal).sort(byName);
  if (unsettled.length) {
    const tray = document.createElement('div');
    tray.className = 'zmap-tray';
    tray.innerHTML = `<div class="zmap-zone-title">Birth year unsettled — no animal yet <span class="n">· ${unsettled.length}</span></div><div class="zmap-people"></div>`;
    const list = tray.querySelector('.zmap-people');
    for (const f of unsettled) list.appendChild(mapPersonNode(f.p, ctx));
    wrap.appendChild(tray);
  }
  mapSlot.appendChild(wrap);
  wrap.querySelectorAll('.zmap-zone, .zmap-tray').forEach((z, i) => z.style.setProperty('--i', i)); // arrival order (CSS, .zd-fresh)
  wrap.querySelectorAll('.zmap-person').forEach((n, i) => n.style.setProperty('--i', Math.min(i, 40)));
  // the clash lines follow the layout (2×2 on the desktop, bands on the phone)
  drawClashLines(wrap, facts, rels);
  new ResizeObserver(() => drawClashLines(wrap, facts, rels)).observe(wrap);
  if (mapSlot.closest('.zd-fresh')) countUp(wrap);
  // point at a face: their zone (harmony) stays lit, their clash partners ring red,
  // a spark runs along each clash line and their animal hops; everyone else steps back
  const lightMap = (node) => {
    wrap.querySelectorAll('.zm-on, .zm-kin, .zm-foe, .zm-hot, .zm-hop').forEach((e) => e.classList.remove('zm-on', 'zm-kin', 'zm-foe', 'zm-hot', 'zm-hop'));
    wrap.querySelectorAll('.zm-spark').forEach((e) => e.remove());
    wrap.classList.toggle('zm-focus', !!node);
    if (!node) return;
    const id = node.dataset.id;
    node.classList.add('zm-on');
    if (node.dataset.zone) wrap.querySelectorAll(`.zmap-person[data-zone="${node.dataset.zone}"]`).forEach((n) => n !== node && n.classList.add('zm-kin'));
    if (node.dataset.animal) wrap.querySelector(`.zmap-animal-head[data-animal="${node.dataset.animal}"]`)?.classList.add('zm-hop');
    const svg = wrap.querySelector('.zmap-lines');
    wrap.querySelectorAll(`.zmap-lines line[data-a="${id}"], .zmap-lines line[data-b="${id}"]`).forEach((ln) => {
      ln.classList.add('zm-hot');
      const other = ln.dataset.a === id ? ln.dataset.b : ln.dataset.a;
      wrap.querySelector(`.zmap-person[data-id="${other}"]`)?.classList.add('zm-foe');
      wrap.querySelector(`.zmap-clash[data-pair="${ln.dataset.pair}"]`)?.classList.add('zm-hot');
      if (calmMotion() || !svg) return;
      const sp = ln.cloneNode(false);
      sp.removeAttribute('opacity');
      sp.setAttribute('class', 'zm-spark');
      if (ln.dataset.b === id) { sp.setAttribute('x1', ln.getAttribute('x2')); sp.setAttribute('y1', ln.getAttribute('y2')); sp.setAttribute('x2', ln.getAttribute('x1')); sp.setAttribute('y2', ln.getAttribute('y1')); }
      svg.appendChild(sp); // the spark leaves the face being pointed at
    });
  };
  wrap.querySelectorAll('.zmap-person').forEach((n) => {
    n.addEventListener('mouseenter', () => lightMap(n));
    n.addEventListener('mouseleave', () => lightMap(null));
  });
  const key = document.createElement('div');
  key.className = 'zmap-key';
  key.textContent = 'Inside a zone everyone is in harmony with each other · a red ✕ line joins two people in a direct family relationship whose animals clash — a Pig married to a Snake, a Rat with a Horse child · tap a face to open the profile';
  mapSlot.appendChild(key);
}

/**
 * Her call (2026-09-03, "show opposites in direct relationships e.g. Henry
 * pig married Catherine snake"): a red line between two PEOPLE who are in a
 * direct family relationship (parent, spouse, sibling) and whose animals
 * clash — the six opposite pairs — with the clash glyph at its midpoint.
 * Only related pairs, so the lines stay few and each one means something.
 */
function drawClashLines(wrap, facts, rels) {
  wrap.querySelectorAll('.zmap-clash').forEach((e) => e.remove());
  let svg = wrap.querySelector('.zmap-lines');
  if (!svg) { svg = svgEl('svg', { class: 'zmap-lines' }); wrap.appendChild(svg); }
  svg.innerHTML = '';
  const W = wrap.clientWidth, H = wrap.clientHeight;
  if (!W || !H) return;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  // measured from the layout (offsets), not the screen, so a zone still rising in or a face still
  // popping in does not pull the lines and ✕ off their places
  const boxIn = (el) => {
    let l = 0, t = 0, n = el;
    while (n && n !== wrap) { l += n.offsetLeft; t += n.offsetTop; n = n.offsetParent; }
    return { l, t, r: l + el.offsetWidth, b: t + el.offsetHeight };
  };
  const centre = (el) => { const b = boxIn(el); return [(b.l + b.r) / 2, (b.t + b.b) / 2]; };
  const animalOf = new Map(facts.map((f) => [f.p.id, f.animal]));
  const nameOf = new Map(facts.map((f) => [f.p.id, f.p.display_name]));
  const seen = new Set();
  const blocked = [...wrap.querySelectorAll('.zmap-zone-title, .zmap-animal-head, .zmap-person')].map((el) => ({ ...boxIn(el), head: el.classList.contains('zmap-animal-head') }));
  for (const r of rels || []) {
    if (r.theory_id || !['parent', 'spouse', 'sibling'].includes(r.kind)) continue; // the record only — a theory link draws no clash line
    const a = animalOf.get(r.a_id), b = animalOf.get(r.b_id);
    if (!a || !b || Math.abs(ANIMALS.indexOf(a) - ANIMALS.indexOf(b)) !== 6) continue;
    const key = [r.a_id, r.b_id].sort().join(':');
    if (seen.has(key)) continue;
    seen.add(key);
    const fa = wrap.querySelector(`.zmap-person[data-id="${r.a_id}"] .zmap-face`);
    const fb = wrap.querySelector(`.zmap-person[data-id="${r.b_id}"] .zmap-face`);
    if (!fa || !fb) continue;
    const [x1, y1] = centre(fa), [x2, y2] = centre(fb);
    svg.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: 'var(--red)', 'stroke-width': 1.5, opacity: 0.7, pathLength: 1, 'data-a': r.a_id, 'data-b': r.b_id, 'data-pair': key }));
    // the ✕ sits on the line where it covers no title, animal, face or another ✕ — the middle when that is free
    let [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
    const steps = [0.5]; for (let d = 0.04; d <= 0.34; d += 0.04) steps.push(0.5 - d, 0.5 + d);
    const free = (list, px, py) => !list.some((b) => px + 10 > b.l && px - 10 < b.r && py + 10 > b.t && py - 10 < b.b);
    // first everything, then only titles, faces and other ✕ (an animal row is the one thing it may sit beside)
    found: for (const list of [blocked, blocked.filter((b) => !b.head)]) {
      for (const t of steps) {
        const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
        if (free(list, px, py)) { [cx, cy] = [px, py]; break found; }
      }
    }
    blocked.push({ l: cx - 10, r: cx + 10, t: cy - 10, b: cy + 10 });
    const g = document.createElement('div');
    g.className = 'zmap-clash';
    g.dataset.pair = key;
    g.style.left = `${cx}px`;
    g.style.top = `${cy}px`;
    g.title = `${nameOf.get(r.a_id)} (${animalLabel(a)}) × ${nameOf.get(r.b_id)} (${animalLabel(b)}) — ${r.kind}, clash`;
    g.appendChild(relationGlyph('clash'));
    wrap.appendChild(g);
  }
}

// --------------------------------------------------------- number panels --

function renderNumberPanels(root, people) {
  const repeatSlot = root.querySelector('#repeat-slot');
  const withLifePath = people.map((p) => lifePath(exactBirth(p))).filter((r) => r.ok);
  if (!withLifePath.length) {
    repeatSlot.appendChild(emptyState({ missing: 'No life paths to compare yet.', why: 'Nobody in this case has a full birth date on file.' }));
  } else {
    const counts = {};
    for (const r of withLifePath) counts[r.value] = (counts[r.value] || 0) + 1;
    const values = Object.keys(counts).map(Number).sort((a, b) => b - a);
    const maxCount = Math.max(...Object.values(counts), 1);
    for (const v of values) {
      const br = barRow({ label: `Life path ${v}`, value: counts[v], max: maxCount });
      br.style.setProperty('--i', Math.min(repeatSlot.children.length, 12)); // the bars grow in, in turn (CSS, .zd-fresh)
      repeatSlot.appendChild(br);
    }
  }

  renderGrid(root.querySelector('#grid-slot'), root.querySelector('#grid-ctl'), people);
}

/**
 * The life-path grid. Sorted by name by default; the control above it can
 * group the rows by animal or sun sign — exact (colour by colour in the
 * key's order: a header per animal/sign that repeats, bigger first, then
 * that colour's one-offs right after it under a quiet "No repeats") or by
 * the colour group (trine /
 * element, in the key's order; inside each colour the repeats run first,
 * bigger run first, then the one-offs together after them). The choice
 * sticks, like the tree's own toggles. Her ask, 2026-09-03.
 */
function renderGrid(gridSlot, ctlSlot, people, swap = false) {
  gridSlot.innerHTML = '';
  ctlSlot.innerHTML = '';
  if (!people.length) {
    gridSlot.appendChild(emptyState({ missing: 'No people yet.', why: 'Add people to populate this grid.' }));
    return;
  }
  const saved = localStorage.getItem(GRID_SORT_KEY);
  const mode = ['animal', 'trine', 'sun', 'element'].includes(saved) ? saved : 'name';
  const primary = mode === 'name' ? 'name' : (mode === 'animal' || mode === 'trine') ? 'animal' : 'sun';
  const grouped = mode === 'trine' || mode === 'element';

  ctlSlot.innerHTML = `
    <div class="ctl-col">
      <span class="seg">
        <button data-p="name" class="${primary === 'name' ? 'active' : ''}">Name</button>
        <button data-p="animal" class="${primary === 'animal' ? 'active' : ''}">Animal</button>
        <button data-p="sun" class="${primary === 'sun' ? 'active' : ''}">Sun sign</button>
      </span>
      ${primary === 'name' ? '' : `<span class="ctl-sub"><button data-s="exact" class="${grouped ? '' : 'active'}">exact</button> · <button data-s="group" class="${grouped ? 'active' : ''}">${primary === 'animal' ? 'trine' : 'element'}</button></span>`}
    </div>`;
  const setMode = (m) => { localStorage.setItem(GRID_SORT_KEY, m); renderGrid(gridSlot, ctlSlot, people, true); };
  ctlSlot.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.p)));
  ctlSlot.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.s === 'exact' ? primary : (primary === 'animal' ? 'trine' : 'element'))));

  const facts = people.map((p) => {
    const d = exactBirth(p);
    const lp = lifePath(d), sun = sunSign(d), ch = signFor(d);
    return { p, lp, ch, animal: ch.ok && !ch.boundary ? ch.animal : null, sign: sun.ok ? sun.sign : null };
  });
  const byName = (a, b) => a.p.display_name.localeCompare(b.p.display_name);
  const row = (f) => `<tr><td>${f.p.display_name}</td><td class="num">${f.lp.ok ? f.lp.value + (f.lp.master ? '★' : '') : '—'}</td><td>${f.sign ? signChipHtml(f.sign) : '—'}</td><td>${f.animal ? animalChipHtml(f.animal) : f.ch.boundary ? 'boundary' : '—'}</td></tr>`;
  const head = (cls, pic, label, sub, n, ps) => `<tr class="grp-head"><td colspan="4"><div class="grp-bar ${cls}">${pic}${label}${sub ? `<span class="grp-sub">${sub}</span>` : ''}<span class="grp-count">· ${n}${ps ? peopleSex(ps.map((f) => f.p)) : ''}</span></div></td></tr>`;
  const block = (rows) => `<tbody>${rows}</tbody>`;

  const isAnimal = primary === 'animal';
  const keyOf = isAnimal ? (f) => f.animal : (f) => f.sign;
  const order = isAnimal ? ANIMALS : SIGN_ORDER;
  let body = '';
  if (mode === 'name') {
    body = block(facts.slice().sort(byName).map(row).join(''));
  } else if (!grouped) {
    const groups = new Map();
    for (const f of facts) { const k = keyOf(f); if (k) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); } }
    // colour by colour, in the key's order (her call, 2026-09-03: "group the
    // fire signs one after another … leo shown near the aries and sag"):
    // each repeat under its own header, bigger first, then that colour's
    // one-offs right after it — never banished to a block at the bottom
    const buckets = isAnimal ? TRINES : WESTERN_ELEMENTS;
    const colourOf = isAnimal ? (k) => zodiacGroup(k) : (k) => signElement(k);
    for (const b of buckets) {
      const repeats = [...groups.keys()].filter((k) => colourOf(k) === b.key && groups.get(k).length > 1)
        .sort((a, c) => groups.get(c).length - groups.get(a).length || order.indexOf(a) - order.indexOf(c));
      for (const k of repeats) {
        const pic = isAnimal ? animalPicHtml(k, 'grp-pic') : `<span class="grp-pic">${signGlyph(k)}</span>`;
        body += block(head(`gb-${b.key}`, pic, isAnimal ? animalLabel(k) : k, null, groups.get(k).length, groups.get(k)) + groups.get(k).slice().sort(byName).map(row).join(''));
      }
      const singles = facts.filter((f) => keyOf(f) && colourOf(keyOf(f)) === b.key && groups.get(keyOf(f)).length === 1)
        .sort((x, y) => order.indexOf(keyOf(x)) - order.indexOf(keyOf(y)) || byName(x, y));
      if (singles.length) body += block(head(`gb-${b.key} soft`, '', 'No repeats', null, singles.length, singles) + singles.map(row).join(''));
    }
    const unknown = facts.filter((f) => !keyOf(f)).sort(byName);
    if (unknown.length) body += block(head('gb-none', '', 'Unknown', null, unknown.length, unknown) + unknown.map(row).join(''));
  } else {
    const buckets = isAnimal ? TRINES : WESTERN_ELEMENTS;
    const bucketOf = isAnimal ? (f) => (f.animal ? zodiacGroup(f.animal) : null) : (f) => (f.sign ? signElement(f.sign) : null);
    for (const b of buckets) {
      const inBucket = facts.filter((f) => bucketOf(f) === b.key);
      // inside a colour: the repeats first (bigger run first, then the wheel),
      // then every one-off together after them (her call, 2026-09-03: "the
      // no repeats group in animal trine one after another")
      const count = new Map();
      for (const f of inBucket) count.set(keyOf(f), (count.get(keyOf(f)) || 0) + 1);
      const members = inBucket.sort((x, y) => {
        const cx = count.get(keyOf(x)), cy = count.get(keyOf(y));
        return ((cy > 1) - (cx > 1)) || (cx > 1 && cy > 1 ? cy - cx : 0) || order.indexOf(keyOf(x)) - order.indexOf(keyOf(y)) || byName(x, y);
      });
      if (members.length) body += block(head(`gb-${b.key}`, '', b.name, b.members, members.length, members) + members.map(row).join(''));
    }
    const unknown = facts.filter((f) => !bucketOf(f)).sort(byName);
    if (unknown.length) body += block(head('gb-none', '', 'Unknown', null, unknown.length, unknown) + unknown.map(row).join(''));
  }

  const table = document.createElement('table');
  table.className = swap ? 'dense lp-swap' : 'dense'; // a new sort shuffles the rows in
  table.innerHTML = `<thead><tr><th>Person</th><th>Life path</th><th>Sun sign</th><th>Animal</th></tr></thead>${body}`;
  gridSlot.appendChild(table);
  const key = document.createElement('div');
  key.className = 'zc-key';
  key.innerHTML = `<span><span class="zc zc-blue">Snake · Ox · Rooster</span></span><span><span class="zc zc-green">Dog · Tiger · Horse</span></span><span><span class="zc zc-pink">Pig · Goat · Rabbit (Cat)</span></span><span><span class="zc zc-yellow">Rat · Dragon · Monkey</span></span>
    <span><span class="zc ws-air">air</span> · <span class="zc ws-fire">fire</span> · <span class="zc ws-earth">earth</span> · <span class="zc ws-water">water</span></span>`;
  gridSlot.appendChild(key);
}

// ----------------------------------------------------------------- forms --

/**
 * The "Add people" drawer: Wikipedia lookup by default (her ask,
 * 2026-09-14: "i only add from wiki" — every entry point into this drawer
 * now opens straight to search), with "Pick from People" a click away for
 * someone already added there with nowhere else yet.
 * `prefillName` (the family door, 2026-09-13: the case's own name, e.g.
 * "Kardashian") starts the search immediately — one tap from an empty
 * family page to a pick list.
 */
export function renderAddPerson(body, ctx, mode = 'lookup', prefillName = null) {
  body.innerHTML = `
    <h3 class="title" style="margin-bottom:12px">Add people</h3>
    <span class="seg" style="margin-bottom:16px"><button data-m="lookup" class="${mode === 'lookup' ? 'active' : ''}">Look up on Wikipedia</button><button data-m="pick" class="${mode === 'pick' ? 'active' : ''}">Pick from People</button></span>
    <div id="ap-body"></div>
  `;
  body.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => renderAddPerson(body, ctx, b.dataset.m)));
  const slot = body.querySelector('#ap-body');
  if (mode === 'lookup') renderLookupBatch(slot, ctx, prefillName);
  else renderUnplacedPicker(slot, ctx, { onPicked: () => { ctx.closeDrawer(); ctx.rerender(); } });
}

/**
 * A one-tap "+ family" per person already in this case with a Wikidata
 * record (her ask, 2026-09-27: "how do i add more people from wiki to the
 * tree? make it easier" — the only way before this was retyping a name
 * already sitting in the tree into the search box below, which isn't
 * obvious at all). Reuses insertFamily exactly as the case-level Family
 * page's own "+ family" button does, just without that button's "only
 * while they have zero relationships" gate — pulling a parent is just as
 * useful once someone's already married in.
 */
async function renderExistingFamilyPicks(box, ctx) {
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const people = (await ctx.store.listPeople(ctx.caseId)).filter((p) => p.wikidata_id);
  if (!people.length || !box.isConnected) return;
  box.innerHTML = `
    <div class="field"><label>Already in this case — pull their family too</label></div>
    <div class="row wrap" style="gap:8px;margin-bottom:16px">
      ${people.map((p) => `
        <span class="chip" style="padding:3px 4px;gap:6px;align-items:center">
          <span class="face" id="wk-face-${p.id}" style="width:22px;height:22px;border-radius:50%;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;background:var(--ink-3);font-size:8px"><span class="initials">${esc(initials(p.display_name))}</span></span>
          ${esc(p.display_name.split(' ')[0])}
          <button type="button" class="btn btn-primary btn-sm" data-pull="${p.id}" style="padding:2px 8px;min-height:auto;font-size:10px;border-radius:999px">+ family</button>
        </span>`).join('')}
    </div>
  `;
  people.forEach(async (p) => {
    if (!(p.photo_path || p.photo_url)) return;
    const src = p.photo_path ? await resolveAssetUrl(p.photo_path, 'image/jpeg') : p.photo_url;
    const face = box.querySelector(`#wk-face-${p.id}`);
    if (src && face && await preloadImage(src)) face.innerHTML = `<img src="${esc(src)}" alt="" style="width:100%;height:100%;object-fit:cover">`;
  });
  box.querySelectorAll('[data-pull]').forEach((btn) => btn.addEventListener('click', async () => {
    const p = people.find((x) => x.id === btn.dataset.pull);
    btn.disabled = true;
    btn.textContent = '…';
    try {
      const r = await insertFamily(ctx.store, ctx.caseId, p.id, p.wikidata_id, (msg) => { btn.textContent = msg; });
      btn.textContent = r.total ? `${r.created.length + r.linked.length} pulled, ${r.relationships} link${r.relationships === 1 ? '' : 's'} drawn` : 'no relatives on Wikidata';
      btn.style.background = 'var(--ink-3)'; btn.style.color = 'var(--text-2)';
      ctx.rerender();
    } catch (e) {
      btn.textContent = `failed — ${e.message}`;
      btn.disabled = false;
    }
  }));
}

/**
 * Look-up mode: many names at once (a line or a comma each). Each name gets
 * its best Wikidata match pre-picked with the description and item number
 * to check it by, "change" for the other candidates, and a "+ family" tick
 * that pulls their relatives too. A name with no record is reported and
 * not added (her call). Nothing is saved until "Add N people".
 */
function renderLookupBatch(slot, ctx, prefillName = null) {
  slot.innerHTML = `
    <div id="wk-existing"></div>
    <div class="field"><label>Names — one per line, or separated by commas</label><textarea id="wk-names" placeholder="Daniel Radcliffe, Emma Watson…"></textarea></div>
    <div class="row wrap" style="gap:12px"><button class="btn btn-primary" id="wk-search">Search Wikipedia</button><span style="font-size:11px;color:var(--text-3)">Nothing is saved yet — you check each match first.</span></div>
    <div id="wk-results" style="margin-top:16px"></div>
  `;
  renderExistingFamilyPicks(slot.querySelector('#wk-existing'), ctx);
  const textarea = slot.querySelector('#wk-names');
  if (prefillName) textarea.value = prefillName;
  const names = () => [...new Set(textarea.value.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean))];
  const runSearch = async () => {
    const btn = slot.querySelector('#wk-search');
    const results = slot.querySelector('#wk-results');
    clearInlineNote(btn);
    results.innerHTML = '';
    const list = names();
    if (!list.length) { inlineNote(btn, 'Type at least one name.'); textarea.focus(); return; }
    btn.disabled = true;
    const rows = [];
    for (let i = 0; i < list.length; i++) {
      btn.textContent = `Searching ${i + 1} of ${list.length}…`;
      let matches = [];
      try { matches = await searchPeople(list[i]); }
      catch (e) { btn.disabled = false; btn.textContent = 'Search Wikipedia'; inlineNote(btn, `Couldn't reach Wikidata — ${e.message}. Are you online?`); return; }
      // arriving with a name already filled in (the family door's empty-page
      // offer) means she typed the case's own name wanting the WHOLE family —
      // tick "+ family" up front rather than making her find it per row
      rows.push({ name: list[i], matches, pick: matches[0] || null, family: !!prefillName, include: !!matches[0], open: false });
    }
    btn.disabled = false; btn.textContent = 'Search Wikipedia';
    paintMatches(results, rows, ctx);
  };
  slot.querySelector('#wk-search').addEventListener('click', runSearch);
  queueMicrotask(() => { textarea.focus(); if (prefillName) runSearch(); });
}

// the family door (2026-09-13): a person named exactly like the case, with
// nothing on them yet, was a placeholder for "the family arrives later" —
// once a real batch add has run, drop it rather than leave a hollow entry
// sitting alongside the people who actually came in. A person who WAS the
// match (filled in by this batch) now carries a wikidata_id and is never
// touched here.
async function dropCaseNamePlaceholder(ctx) {
  const kase = await ctx.store.getCase(ctx.caseId);
  if (!kase) return;
  const people = await ctx.store.listPeople(ctx.caseId);
  const stub = people.find((p) =>
    p.display_name.trim().toLowerCase() === kase.name.trim().toLowerCase() &&
    !p.wikidata_id && !p.birth_date && !p.birth_year_min && !p.photo_path && !p.notes
  );
  if (stub) await ctx.store.softDeletePerson(stub.id);
}

function paintMatches(results, rows, ctx) {
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const paint = () => {
    // the same item picked twice is one person — only the first row counts
    const seen = new Set();
    rows.forEach((r) => { r.dup = !!(r.pick && seen.has(r.pick.id)); if (r.pick) seen.add(r.pick.id); });
    const found = rows.filter((r) => r.pick).length, missing = rows.length - found;
    const chosen = rows.filter((r) => r.include && r.pick && !r.dup);
    results.innerHTML = `
      <div class="field"><label>${rows.length} name${rows.length === 1 ? '' : 's'} · ${found} matched${missing ? ` · ${missing} not on Wikidata` : ''}</label></div>
      ${rows.map((r, i) => (r.pick ? `
        <div class="wk-match ${r.include && !r.dup ? '' : 'skip'}">
          <div class="wk-typed">${esc(r.name)}</div>
          <div class="list-row">
            <input type="checkbox" data-inc="${i}" ${r.include && !r.dup ? 'checked' : ''} ${r.dup ? 'disabled' : ''} title="Add this person">
            <div class="main"><div class="title" style="font-size:13px">${esc(r.pick.label)}</div><div class="sub">${esc(r.pick.description) || 'no description'} · ${r.pick.id}${r.matches.length > 1 ? ` · <button class="linkish" data-alt="${i}">${r.open ? '✕ close' : 'change'}</button>` : ''}</div></div>
            <span class="chip ${r.dup ? '' : 'brass'}">${r.dup ? 'same as above' : 'will add'}</span>
          </div>
          ${r.open ? `<div class="wk-alt">${r.matches.filter((m) => m.id !== r.pick.id).map((m) => `<div class="list-row" data-use="${i}:${m.id}"><div class="main"><div class="title" style="font-size:13px">${esc(m.label)}</div><div class="sub">${esc(m.description) || 'no description'} · ${m.id}</div></div><span class="chip">use this instead</span></div>`).join('')}</div>` : ''}
          ${r.dup ? '' : `<div class="wk-opts"><label><input type="checkbox" data-fam="${i}" ${r.family ? 'checked' : ''}> + family — their relatives too, like Insert family</label></div>`}
        </div>` : `
        <div class="wk-match skip">
          <div class="wk-typed">${esc(r.name)}</div>
          <div class="list-row"><div class="main"><div class="title" style="font-size:13px">No match on Wikidata</div><div class="sub">Likely a private person — not added here; "Type it in" still works for them</div></div></div>
        </div>`)).join('')}
      <div class="row wrap" style="gap:12px;margin-top:16px"><button class="btn btn-primary" id="wk-add" ${chosen.length ? '' : 'disabled'}>Add ${chosen.length} ${chosen.length === 1 ? 'person' : 'people'}</button><span style="font-size:11px;color:var(--text-3)">Dates, birthplace, nationality, picture and a Wikipedia evidence item come with each, citing Wikidata.</span></div>
      <div id="wk-progress"></div>
    `;
    results.querySelectorAll('[data-inc]').forEach((cb) => cb.addEventListener('change', () => { rows[+cb.dataset.inc].include = cb.checked; paint(); }));
    results.querySelectorAll('[data-fam]').forEach((cb) => cb.addEventListener('change', () => { rows[+cb.dataset.fam].family = cb.checked; }));
    results.querySelectorAll('[data-alt]').forEach((b) => b.addEventListener('click', () => { const r = rows[+b.dataset.alt]; r.open = !r.open; paint(); }));
    results.querySelectorAll('[data-use]').forEach((el) => el.addEventListener('click', () => {
      const [i, id] = el.dataset.use.split(':');
      const r = rows[+i];
      r.pick = r.matches.find((m) => m.id === id); r.open = false; r.include = true;
      paint();
    }));
    results.querySelector('#wk-add').addEventListener('click', async () => {
      const picks = chosen.map((r) => ({ name: r.name, qid: r.pick.id, label: r.pick.label, family: r.family }));
      results.querySelectorAll('button, input').forEach((el) => { el.disabled = true; });
      const prog = results.querySelector('#wk-progress');
      prog.innerHTML = '<div class="inline-note" style="border-left-color:var(--brass)">Adding people…</div>';
      const note = prog.firstElementChild;
      const r = await addPeopleFromWikidata(ctx.store, ctx.caseId, picks, (msg) => { note.textContent = `Adding people… ${msg}`; });
      await dropCaseNamePlaceholder(ctx);
      const ok = r.created.length + r.filled.length;
      const headline = [
        r.created.length ? `${r.created.length} ${r.created.length === 1 ? 'person' : 'people'} added` : null,
        r.filled.length ? `${r.filled.length} already here, now filled in (${r.filled.join(', ')})` : null,
      ].filter(Boolean).join(', ');
      const bits = [
        r.created.length ? `with their profile${r.created.length === 1 ? '' : 's'}` : null,
        r.pictures ? `${r.pictures} picture${r.pictures === 1 ? '' : 's'}` : null,
        r.families ? `${r.families} famil${r.families === 1 ? 'y' : 'ies'} inserted` : null,
        r.failed.length ? `couldn't read ${r.failed.join(', ')}` : null,
      ].filter(Boolean).join(' · ');
      results.innerHTML = `
        ${r.families ? '<div id="wk-stamp"></div>' : ''}
        <div class="inline-note" style="border-left-color:${ok ? 'var(--green)' : 'var(--red)'}">${ok ? `${headline}${bits ? ` — ${bits}` : ''}. Everything cites Wikidata.` : `Nothing added — ${bits || 'the lookup failed'}.`} The tree and the grid behind this drawer are updated.</div>
        <div class="row wrap" style="gap:12px;margin-top:16px"><button class="btn btn-primary" id="wk-done">Done</button><button class="btn btn-ghost" id="wk-more">Add more</button></div>
      `;
      if (r.families) {
        results.querySelector('#wk-stamp').appendChild(stampMoment({
          text: 'Family<br>Added',
          note: `${r.families} famil${r.families === 1 ? 'y' : 'ies'} pulled in from Wikipedia, with everyone's own profile.`,
        }));
      }
      results.querySelector('#wk-done').addEventListener('click', () => ctx.closeDrawer());
      results.querySelector('#wk-more').addEventListener('click', () => renderLookupBatch(results.closest('#ap-body'), ctx));
      ctx.rerender();
    });
  };
  paint();
}

/**
 * A progressive, animated way to add ONE family member — three short
 * screens (who, how they connect, when) instead of one dense form, and a
 * relationship-kind picker phrased as a real sentence with real names
 * instead of the abstract "parent"/"child" pair that her real case proved
 * easy to pick backwards (her ask, 2026-09-28, from a screenshot showing
 * "Manuel Dad" under Manuel on the tree instead of above it: "the process
 * is confusing... use a progressive animated process"). A dropdown reading
 * "parent" relies on already knowing which side of the pair it means; a
 * button reading "Manuel Dad is Manuel's parent" cannot be misread.
 * Shares renderQuickRelationship's save logic (person match-or-create,
 * dedup, optional "Met" date) below — only the interaction is different.
 */
export async function renderAddFamilyMember(body, ctx, people, opts = {}) {
  const { lockedPersonId = null, defaultWithId = null, heading = null, onSaved = null } = opts;
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const kase = await ctx.store.getCase(ctx.caseId);
  const anchor = (defaultWithId && people.find((p) => p.id === defaultWithId))
    || (kase && people.find((p) => p.display_name.trim().toLowerCase() === kase.name.trim().toLowerCase()))
    || people[0] || null;
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const withOpts = people.map((p) => `<option value="${p.id}" ${anchor && p.id === anchor.id ? 'selected' : ''}>${esc(p.display_name)}</option>`).join('');

  // sibling/spouse/partner read the same either way; parent doesn't — the
  // schema stores "A is the parent of B," so the two parent-flavoured
  // options here differ only in which side the TYPED name lands on
  const FAMILY_KINDS = [
    { value: 'parent', word: 'parent', lockedIsB: true },
    { value: 'parent', word: 'child', lockedIsB: false },
    { value: 'sibling', word: 'sibling', lockedIsB: false },
    { value: 'spouse', word: 'spouse', lockedIsB: false },
    { value: 'partner', word: 'partner', lockedIsB: false },
  ];

  let withId = lockedPersonId || (anchor ? anchor.id : null);
  let typedName = '';
  let pick = null; // a chosen Wikidata match, or null to just save the typed name
  let kindChoice = null;
  let step = 0;

  body.innerHTML = `
    <h3 class="title" style="margin-bottom:2px">${heading || 'Add family'}</h3>
    <div class="npf-dots" style="margin:10px 0">${[0, 1, 2].map(() => '<span></span>').join('')}</div>
    <div class="npf-body" id="fm-body" style="min-height:150px"></div>
    <div class="npf-foot" id="fm-foot">
      <button type="button" class="btn btn-ghost" id="fm-back" style="visibility:hidden">Back</button>
      <button type="button" class="btn btn-primary" id="fm-next">Next</button>
    </div>
  `;
  const dots = [...body.querySelectorAll('.npf-dots span')];
  const stepBody = body.querySelector('#fm-body');
  const backBtn = body.querySelector('#fm-back');
  const nextBtn = body.querySelector('#fm-next');
  const paintDots = () => dots.forEach((d, i) => { d.classList.toggle('done', i < step); d.classList.toggle('active', i === step); });

  function setPanel(builder) {
    const panel = document.createElement('div');
    panel.className = 'npf-panel';
    stepBody.innerHTML = '';
    stepBody.appendChild(panel);
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('in')));
    builder(panel);
  }

  function withName() { return withId ? (peopleById.get(withId)?.display_name || '') : ''; }

  // shown right on step 1 (her real blocker, not a hypothetical): a
  // backwards link from before this fix has no self-service repair
  // otherwise, since re-adding it correctly only ever dedupes against the
  // wrong one rather than fixing it — it has to be removed first
  async function renderExisting(container) {
    if (!withId) { container.innerHTML = ''; return; }
    const rels = await ctx.store.listRelationshipsForPerson(withId);
    const rows = rels.map((r) => {
      const otherId = r.a_id === withId ? r.b_id : r.a_id;
      const other = peopleById.get(otherId);
      if (!other) return null;
      const lockedIsA = r.a_id === withId;
      const word = r.kind === 'parent' ? (lockedIsA ? 'child' : 'parent') : r.kind;
      return { relId: r.id, text: `${esc(other.display_name)} — ${esc(word)}` };
    }).filter(Boolean);
    if (!rows.length) { container.innerHTML = ''; return; }
    container.innerHTML = `
      <details style="margin-top:14px">
        <summary style="cursor:pointer;font-size:11px;color:var(--text-3)">▸ Already connected (${rows.length}) — spot one that's backwards?</summary>
        <div class="stack" style="gap:2px;margin-top:8px">
          ${rows.map((r) => `<div class="list-row" data-rel="${r.relId}" style="min-height:30px;padding:4px 8px"><span class="main" style="font-size:12px">${r.text}</span><button type="button" class="btn btn-ghost btn-sm" data-rm="${r.relId}">Remove</button></div>`).join('')}
        </div>
      </details>`;
    container.querySelectorAll('[data-rm]').forEach((btn) => twoTapConfirm(btn, {
      confirmLabel: 'Remove — tap again',
      onConfirm: async () => {
        await ctx.store.deleteRelationship(btn.dataset.rm);
        btn.closest('[data-rel]')?.remove();
      },
    }));
  }

  function renderWho() {
    setPanel((panel) => {
      panel.innerHTML = `
        <p class="npf-step-desc">Who are you adding?</p>
        ${lockedPersonId ? '' : `<div class="field"><label>With</label><select id="fm-with">${withOpts}</select></div>`}
        <div class="field"><label>Their name</label>
          <div class="row wrap" style="gap:8px">
            <input type="text" id="fm-name" style="flex:1 1 160px" value="${esc(typedName)}" placeholder="Andrew Parker Bowles">
            <button type="button" class="btn btn-ghost btn-sm" id="fm-lookup">Look up on Wikipedia</button>
          </div>
        </div>
        <div id="fm-matches"></div>
        <div id="fm-existing-slot"></div>
      `;
      queueMicrotask(() => panel.querySelector('#fm-name')?.focus());
      const nameInput = panel.querySelector('#fm-name');
      const matchesSlot = panel.querySelector('#fm-matches');
      const existingSlot = panel.querySelector('#fm-existing-slot');
      renderExisting(existingSlot);
      if (!lockedPersonId) panel.querySelector('#fm-with').addEventListener('change', (e) => { withId = e.target.value; renderExisting(existingSlot); });
      const runLookup = async () => {
        const q = nameInput.value.trim();
        const btn = panel.querySelector('#fm-lookup');
        clearInlineNote(btn);
        if (!q) { inlineNote(btn, 'Type their name first.'); return; }
        btn.disabled = true; btn.textContent = 'Searching…';
        let matches = [];
        try { matches = await searchPeople(q); }
        catch (e) { btn.disabled = false; btn.textContent = 'Look up on Wikipedia'; inlineNote(btn, `Couldn't reach Wikidata — ${e.message}.`); return; }
        btn.disabled = false; btn.textContent = 'Look up on Wikipedia';
        if (!matches.length) { matchesSlot.innerHTML = `<div class="inline-note">No match on Wikidata — that's fine, just the name will be saved.</div>`; pick = null; return; }
        matchesSlot.innerHTML = matches.map((m, i) => `
          <div class="list-row" data-pick="${i}">
            <div class="main"><div class="title" style="font-size:13px">${esc(m.label)}</div><div class="sub">${esc(m.description) || 'no description'} · ${m.id}</div></div>
            <span class="chip">use this</span>
          </div>`).join('') + `<div class="list-row" data-pick="none"><div class="main"><div class="title" style="font-size:13px">Just the name — not this person</div></div></div>`;
        matchesSlot.querySelectorAll('[data-pick]').forEach((row) => row.addEventListener('click', () => {
          if (row.dataset.pick === 'none') { pick = null; matchesSlot.innerHTML = `<div class="inline-note">Saving just the typed name.</div>`; return; }
          pick = matches[+row.dataset.pick];
          nameInput.value = pick.label;
          matchesSlot.innerHTML = `<div class="inline-note" style="border-left-color:var(--green)">✓ ${esc(pick.label)} — their profile will be filled in from Wikidata.</div>`;
        }));
      };
      panel.querySelector('#fm-lookup').addEventListener('click', runLookup);
      nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); nextBtn.click(); } });
    });
  }

  function renderHow() {
    setPanel((panel) => {
      const wName = esc(withName());
      const tName = esc(typedName);
      panel.innerHTML = `
        <p class="npf-step-desc">How is <b>${tName}</b> related to <b>${wName}</b>?</p>
        <div class="stack" style="gap:6px">
          ${FAMILY_KINDS.map((k, i) => `<button type="button" class="btn btn-ghost" data-i="${i}" style="text-align:left;justify-content:flex-start;padding:10px 12px;font-size:13px">${tName} is ${wName}&rsquo;s <b style="color:var(--brass);margin-left:4px">${k.word}</b></button>`).join('')}
        </div>
      `;
      panel.querySelectorAll('[data-i]').forEach((btn) => btn.addEventListener('click', () => {
        kindChoice = FAMILY_KINDS[+btn.dataset.i];
        goTo(2);
      }));
    });
  }

  // parent/sibling have no "met" moment — you don't meet family you're
  // born into. Her real case (2026-09-28, "his brother was born in 2005,
  // they didnt 'meet'"): a sibling added with a date typed here got a
  // "Met · 2005" milestone on the relationship, which reads as a factual
  // error on family. For these two kinds the date instead fills the NEW
  // person's own birth date (they're the one whose birth date she's
  // giving, whichever side of "parent" they're on) — real information,
  // saved where it actually belongs, instead of a wrong milestone.
  const BIRTH_DATE_KINDS = new Set(['parent', 'sibling']);
  function renderWhen() {
    const asBirth = BIRTH_DATE_KINDS.has(kindChoice.value);
    setPanel((panel) => {
      panel.innerHTML = `
        <p class="npf-step-desc"><b>${esc(typedName)}</b> is <b>${esc(withName())}</b>&rsquo;s <b style="color:var(--brass)">${kindChoice.word}</b>. ${asBirth ? `When was <b>${esc(typedName)}</b> born?` : 'When did this happen?'} <span style="color:var(--text-3);font-weight:400">(optional)</span></p>
        <div class="field"><input type="text" id="fm-when" placeholder="1970 · Nov 1996 · 14 Nov 1996"></div>
      `;
      queueMicrotask(() => panel.querySelector('#fm-when')?.focus());
      panel.querySelector('#fm-when').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); nextBtn.click(); } });
    });
  }

  function renderDone() {
    setPanel((panel) => {
      panel.innerHTML = `
        <div class="npf-done" id="fm-done">
          <div class="npf-done-circle">✓</div>
          <h4>Added</h4>
          <p>${esc(typedName)} is on ${esc(withName())}&rsquo;s tree now.</p>
        </div>`;
      requestAnimationFrame(() => requestAnimationFrame(() => panel.querySelector('#fm-done')?.classList.add('pop')));
    });
  }

  async function save() {
    const fresh = await ctx.store.listPeople(ctx.caseId);
    const byName = (n) => fresh.find((p) => p.display_name.trim().toLowerCase() === n.trim().toLowerCase());
    let person = (pick && ctx.store.findPersonByWikidata(ctx.caseId, pick.id)) || byName(typedName);
    if (person) {
      if (pick && !person.wikidata_id) await ctx.store.updatePerson(person.id, { wikidata_id: pick.id });
    } else {
      person = await ctx.store.createPerson({ case_id: ctx.caseId, kind: 'person', display_name: pick ? pick.label : typedName, wikidata_id: pick ? pick.id : null });
    }
    if (pick) { try { await fillFromWikidata(ctx.store, ctx.caseId, person.id, pick.id); } catch { /* profile fill is a bonus, not required to save the link */ } }
    const aId = kindChoice.lockedIsB ? person.id : withId;
    const bId = kindChoice.lockedIsB ? withId : person.id;
    const rels = await ctx.store.listRelationships(ctx.caseId);
    let rel = rels.find((r) => r.kind === kindChoice.value && ((r.a_id === aId && r.b_id === bId) || (r.a_id === bId && r.b_id === aId)));
    if (!rel) {
      const relId = await ctx.store.upsertRelationship({ case_id: ctx.caseId, a_id: aId, b_id: bId, kind: kindChoice.value, confidence: 50, confirmed: 0 });
      rel = { id: relId };
    }
    const whenRaw = (stepBody.querySelector('#fm-when')?.value || '').trim();
    const d = whenRaw ? parseDate(whenRaw) : null;
    if (d && BIRTH_DATE_KINDS.has(kindChoice.value)) {
      // never overwrite a birth date fillFromWikidata may have just set —
      // re-read fresh rather than trust the pre-fetch `person` in scope
      const freshPerson = await ctx.store.getPerson(person.id);
      if (freshPerson && !freshPerson.birth_date && !freshPerson.birth_year_min) {
        const patch = { birth_precision: d.precision };
        if (d.precision === 'day' || d.precision === 'month') patch.birth_date = d.date;
        else if (d.precision === 'year') { patch.birth_year_min = d.year; patch.birth_year_max = d.year; }
        await ctx.store.updatePerson(person.id, patch);
      }
    } else if (d) {
      await ctx.store.createEvent({ case_id: ctx.caseId, relationship_id: rel.id, title: 'Met', kind: 'met', date: d.date, date_precision: d.precision, date_year_min: d.year, date_year_max: d.year });
    }
    return person;
  }

  function goTo(n) {
    step = n;
    paintDots();
    if (n === 0) {
      backBtn.style.visibility = 'hidden';
      nextBtn.style.display = ''; nextBtn.disabled = false; nextBtn.textContent = 'Next';
      nextBtn.onclick = () => {
        typedName = stepBody.querySelector('#fm-name').value.trim();
        if (!lockedPersonId) withId = stepBody.querySelector('#fm-with')?.value || withId;
        if (!typedName) { inlineNote(nextBtn, 'Type their name first.'); return; }
        if (!withId) { inlineNote(nextBtn, 'Pick who they connect to.'); return; }
        clearInlineNote(nextBtn);
        goTo(1);
      };
      renderWho();
    } else if (n === 1) {
      backBtn.style.visibility = 'visible';
      nextBtn.style.display = 'none'; // step 2's own buttons carry the action
      renderHow();
    } else if (n === 2) {
      backBtn.style.visibility = 'visible';
      nextBtn.style.display = ''; nextBtn.disabled = false; nextBtn.textContent = 'Add';
      nextBtn.onclick = async () => {
        clearInlineNote(nextBtn);
        nextBtn.disabled = true; nextBtn.textContent = 'Saving…';
        const savedPerson = await save();
        if (onSaved) { onSaved(savedPerson); return; }
        goTo(3);
        setTimeout(() => { ctx.closeDrawer(); ctx.rerender(); }, 900);
      };
      renderWhen();
    } else {
      dots.forEach((d) => d.classList.add('done'));
      backBtn.style.visibility = 'hidden';
      nextBtn.style.display = 'none';
      renderDone();
    }
  }

  backBtn.addEventListener('click', () => { if (step > 0) goTo(step - 1); });
  goTo(0);
}

/**
 * The fast path for "someone new, and how they connect, in one go" (her
 * ask, 2026-09-26: "that takes too long make it faster" — the old way was
 * search-and-add, then a separate drawer to link two people, then Their
 * Story, then +Milestone, four screens for one fact like "met Richard Meade
 * in 1970"). This collapses all of it: type a name, optionally tick a
 * Wikidata match (skip it — plenty of people, like Andrew Parker Bowles,
 * aren't on Wikidata at all), pick how they connect, and note when — one
 * save creates the person (with a Wikidata profile if picked), the
 * relationship, and — if a date parsed — the first milestone on Their
 * Story, all at once.
 */
export async function renderQuickRelationship(body, ctx, people, opts = {}) {
  const { lockedPersonId = null, kinds: kindsOverride = null, heading = null, subheading = null, onSaved = null } = opts;
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const kase = await ctx.store.getCase(ctx.caseId);
  const anchor = (kase && people.find((p) => p.display_name.trim().toLowerCase() === kase.name.trim().toLowerCase())) || people[0] || null;
  const aOpts = people.map((p) => `<option value="${p.id}" ${anchor && p.id === anchor.id ? 'selected' : ''}>${p.display_name}</option>`).join('');
  // a kind entry is either a plain string (today's list — "With" is always A,
  // the typed name always B) or, when a caller locks "With" to a fixed person,
  // an { value, label, lockedIsB } — the schema only ever reads "A is the
  // parent of B," so adding THIS person's *parent* needs the typed name to
  // land on A instead of the usual B; adding their *child* doesn't
  const kindList = (kindsOverride || ['partner', 'spouse', 'parent', 'sibling', 'godparent', 'business', 'associate', 'household'])
    .map((k) => (typeof k === 'string' ? { value: k, label: k, lockedIsB: false } : { lockedIsB: false, ...k }));
  let pick = null; // a chosen Wikidata match, or null to just save the typed name
  body.innerHTML = `
    <h3 class="title" style="margin-bottom:4px">${heading || 'Add & link, in one step'}</h3>
    <p style="font-size:12px;color:var(--text-3);margin:0 0 16px">${subheading || "For someone new — met, dated, worked with. Skip the lookup if they're not on Wikipedia."}</p>
    ${lockedPersonId ? '' : `<div class="field"><label>With</label><select id="qr-a">${aOpts}</select></div>`}
    <div class="field"><label>Their name</label>
      <div class="row wrap" style="gap:8px">
        <input type="text" id="qr-name" style="flex:1 1 160px" placeholder="Andrew Parker Bowles">
        <button type="button" class="btn btn-ghost btn-sm" id="qr-lookup">Look up on Wikipedia</button>
      </div>
    </div>
    <div id="qr-matches"></div>
    <div class="row wrap" style="gap:8px">
      <div class="field" style="flex:1 1 140px"><label>Kind</label><select id="qr-kind">${kindList.map((k) => `<option value="${esc(k.value)}" data-locked-is-b="${k.lockedIsB ? '1' : '0'}">${esc(k.label)}</option>`).join('')}</select></div>
      <div class="field" style="flex:1 1 160px"><label>When they met</label><input type="text" id="qr-when" placeholder="1970 · Nov 1996 · 14 Nov 1996"></div>
    </div>
    <div class="field"><label>Notes</label><input type="text" id="qr-notes" placeholder="optional — a quote, a source"></div>
    <button class="btn btn-primary" id="qr-save">Add</button>
  `;
  const nameInput = body.querySelector('#qr-name');
  const matchesSlot = body.querySelector('#qr-matches');
  queueMicrotask(() => nameInput.focus());
  const runLookup = async () => {
    const q = nameInput.value.trim();
    const lookupBtn = body.querySelector('#qr-lookup');
    clearInlineNote(lookupBtn);
    if (!q) { inlineNote(lookupBtn, 'Type their name first.'); return; }
    lookupBtn.disabled = true; lookupBtn.textContent = 'Searching…';
    let matches = [];
    try { matches = await searchPeople(q); }
    catch (e) { lookupBtn.disabled = false; lookupBtn.textContent = 'Look up on Wikipedia'; inlineNote(lookupBtn, `Couldn't reach Wikidata — ${e.message}.`); return; }
    lookupBtn.disabled = false; lookupBtn.textContent = 'Look up on Wikipedia';
    if (!matches.length) { matchesSlot.innerHTML = `<div class="inline-note">No match on Wikidata — that's fine, just the name will be saved.</div>`; pick = null; return; }
    matchesSlot.innerHTML = matches.map((m, i) => `
      <div class="list-row" data-pick="${i}">
        <div class="main"><div class="title" style="font-size:13px">${esc(m.label)}</div><div class="sub">${esc(m.description) || 'no description'} · ${m.id}</div></div>
        <span class="chip">use this</span>
      </div>`).join('') + `<div class="list-row" data-pick="none"><div class="main"><div class="title" style="font-size:13px">Just the name — not this person</div></div></div>`;
    matchesSlot.querySelectorAll('[data-pick]').forEach((row) => row.addEventListener('click', () => {
      if (row.dataset.pick === 'none') { pick = null; matchesSlot.innerHTML = `<div class="inline-note">Saving just the typed name.</div>`; return; }
      pick = matches[+row.dataset.pick];
      nameInput.value = pick.label;
      matchesSlot.innerHTML = `<div class="inline-note" style="border-left-color:var(--green)">✓ ${esc(pick.label)} — their profile will be filled in from Wikidata.</div>`;
    }));
  };
  body.querySelector('#qr-lookup').addEventListener('click', runLookup);
  body.querySelector('#qr-save').addEventListener('click', async () => {
    const saveBtn = body.querySelector('#qr-save');
    const name = nameInput.value.trim();
    const withId = lockedPersonId || body.querySelector('#qr-a').value;
    const kindSelect = body.querySelector('#qr-kind');
    const kind = kindSelect.value;
    const kindLockedIsB = kindSelect.selectedOptions[0]?.dataset.lockedIsB === '1';
    const whenRaw = body.querySelector('#qr-when').value.trim();
    const notes = body.querySelector('#qr-notes').value.trim();
    if (!name) { inlineNote(saveBtn, 'Type their name.'); nameInput.focus(); return; }
    if (!withId) { inlineNote(saveBtn, 'Pick who they connect to.'); return; }
    clearInlineNote(saveBtn);
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    const fresh = await ctx.store.listPeople(ctx.caseId);
    const byName = (n) => fresh.find((p) => p.display_name.trim().toLowerCase() === n.trim().toLowerCase());
    let person = (pick && ctx.store.findPersonByWikidata(ctx.caseId, pick.id)) || byName(name);
    if (person) {
      if (pick && !person.wikidata_id) await ctx.store.updatePerson(person.id, { wikidata_id: pick.id });
    } else {
      person = await ctx.store.createPerson({ case_id: ctx.caseId, kind: 'person', display_name: pick ? pick.label : name, wikidata_id: pick ? pick.id : null });
    }
    if (pick) { try { await fillFromWikidata(ctx.store, ctx.caseId, person.id, pick.id); } catch { /* profile fill is a bonus, not required to save the link */ } }
    const aId = kindLockedIsB ? person.id : withId;
    const bId = kindLockedIsB ? withId : person.id;
    if (aId === bId) {
      inlineNote(saveBtn, 'That\'s the same person as "With" — pick someone else, or a different name.');
      saveBtn.disabled = false; saveBtn.textContent = 'Add';
      return;
    }
    const rels = await ctx.store.listRelationships(ctx.caseId);
    let rel = rels.find((r) => r.kind === kind && ((r.a_id === aId && r.b_id === bId) || (r.a_id === bId && r.b_id === aId)));
    if (!rel) {
      const relId = await ctx.store.upsertRelationship({ case_id: ctx.caseId, a_id: aId, b_id: bId, kind, confidence: 50, confirmed: 0 });
      rel = { id: relId };
    }
    const d = whenRaw ? parseDate(whenRaw) : null;
    // parent/sibling have no "met" moment (her real case, 2026-09-28: "his
    // brother was born in 2005, they didnt 'meet'" — same fix as
    // renderAddFamilyMember above). The date is the new person's own birth
    // date instead, written only if they don't already have one.
    if (d && (kind === 'parent' || kind === 'sibling')) {
      const freshPerson = await ctx.store.getPerson(person.id);
      if (freshPerson && !freshPerson.birth_date && !freshPerson.birth_year_min) {
        const patch = { birth_precision: d.precision };
        if (d.precision === 'day' || d.precision === 'month') patch.birth_date = d.date;
        else if (d.precision === 'year') { patch.birth_year_min = d.year; patch.birth_year_max = d.year; }
        await ctx.store.updatePerson(person.id, patch);
      }
    } else if (d) {
      await ctx.store.createEvent({
        case_id: ctx.caseId, relationship_id: rel.id, title: 'Met', kind: 'met',
        date: d.date, date_precision: d.precision, date_year_min: d.year, date_year_max: d.year,
        notes: notes || null,
      });
    } else if (whenRaw) {
      // person + relationship are already saved above — only the date needs
      // another try, so keep the drawer open rather than lose the rest.
      // ctx.rerender() tears down any open drawer (main.js — see subject.js's
      // life-events sheet for the same trap), so it's deliberately skipped
      // here; the background catches up once the drawer actually closes.
      saveBtn.disabled = false; saveBtn.textContent = 'Add';
      inlineNote(saveBtn, `${person.display_name} and the link are saved. "${whenRaw}" isn't a date I recognise — try "1970" or "14 Nov 1996" and Add again, or add it later from Their Story.`);
      return;
    }
    if (onSaved) { onSaved(person); return; }
    ctx.closeDrawer();
    ctx.rerender();
  });
}

function renderAddRel(body, ctx, people) {
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const byId = new Map(people.map((p) => [p.id, p]));
  const opts = people.map((p) => `<option value="${p.id}">${p.display_name}</option>`).join('');
  const DIRECTIONAL = { parent: 'is the parent of', godparent: 'is the godparent of' };
  body.innerHTML = `
    <h3 class="title" style="margin-bottom:16px">Add a relationship</h3>
    <div class="field"><label>A</label><select id="r-a">${opts}</select></div>
    <div class="field"><label>Kind</label><select id="r-kind">${['parent', 'spouse', 'partner', 'sibling', 'godparent', 'business', 'associate', 'household'].map((k) => `<option value="${k}">${k}</option>`).join('')}</select></div>
    <div class="field"><label>B</label><select id="r-b">${opts}</select></div>
    <p class="npf-step-desc" id="r-hint" style="margin-top:-8px"></p>
    <button class="btn btn-primary" id="r-save">Add</button>
  `;
  // her real Manuel Dad case — added backwards through this exact form,
  // relying on a static label's "A is the parent of B" wording rather than
  // seeing it spelled out with the actual two names picked. This line
  // updates live so a directional kind like "parent" can't be misread the
  // way "Their parent"/"Their child" turned out to be (2026-09-28).
  const paintHint = () => {
    const a = byId.get(body.querySelector('#r-a').value);
    const b = byId.get(body.querySelector('#r-b').value);
    const kind = body.querySelector('#r-kind').value;
    const hint = body.querySelector('#r-hint');
    if (!a || !b) { hint.textContent = ''; return; }
    hint.innerHTML = DIRECTIONAL[kind]
      ? `→ <b>${esc(a.display_name)}</b> ${DIRECTIONAL[kind]} <b>${esc(b.display_name)}</b>`
      : `→ <b>${esc(a.display_name)}</b> and <b>${esc(b.display_name)}</b> — ${esc(kind)}`;
  };
  body.querySelectorAll('#r-a, #r-kind, #r-b').forEach((el) => el.addEventListener('change', paintHint));
  paintHint();
  body.querySelector('#r-save').addEventListener('click', async () => {
    const a = body.querySelector('#r-a').value, b = body.querySelector('#r-b').value;
    const kind = body.querySelector('#r-kind').value;
    const saveBtn = body.querySelector('#r-save');
    if (a === b) { inlineNote(saveBtn, 'Pick two different people — A and B are the same person.'); return; }
    // do not allow duplicates: this exact pair + kind is already recorded
    // — using this form twice for the same relationship used to silently
    // double it on the tree (her real Michael Jackson case, 2026-09-12)
    if (ctx.store.relationshipExists(ctx.caseId, a, b, kind)) {
      inlineNote(saveBtn, 'This relationship is already recorded — nothing new to add.');
      return;
    }
    clearInlineNote(saveBtn);
    await ctx.store.upsertRelationship({ case_id: ctx.caseId, a_id: a, b_id: b, kind, confidence: 50, confirmed: 0 });
    ctx.closeDrawer();
    ctx.rerender();
  });
}

/** The tiny "m. 2005" editor a tap on the tree's marriage marker opens — just the year, nothing else. */
function renderEditMarriageYear(body, ctx, rel, coupleLabel, rerender) {
  const current = rel.start_date ? rel.start_date.slice(0, 4) : '';
  const currentEnd = rel.end_date ? rel.end_date.slice(0, 4) : '';
  body.innerHTML = `
    <h3 class="title" style="margin-bottom:16px">${coupleLabel}</h3>
    <div class="row" style="gap:8px">
      <div class="field" style="flex:1"><label>Year married</label><input type="number" id="my-year" value="${current}" placeholder="2005"></div>
      <div class="field" style="flex:1"><label>Year separated</label><input type="number" id="my-end-year" value="${currentEnd}" placeholder="2008"></div>
    </div>
    <div class="row" style="gap:8px">
      <button class="btn btn-primary" id="my-save">Save</button>
      ${current || currentEnd ? '<button class="btn btn-ghost" id="my-clear">Clear both</button>' : ''}
    </div>
    <button type="button" class="linklike brass" id="my-story" style="margin-top:16px">Their Story — met, engaged, milestones and evidence →</button>
  `;
  body.querySelector('#my-story').addEventListener('click', () => { ctx.closeDrawer(); ctx.navigate(`#/relationship/${rel.id}`); });
  body.querySelector('#my-save').addEventListener('click', async () => {
    const btn = body.querySelector('#my-save');
    const raw = body.querySelector('#my-year').value.trim();
    const rawEnd = body.querySelector('#my-end-year').value.trim();
    const y = raw ? parseInt(raw, 10) : null;
    const yEnd = rawEnd ? parseInt(rawEnd, 10) : null;
    if (raw && (!Number.isInteger(y) || y < 1000 || y > 3000)) { inlineNote(btn, 'Enter a year married, like 2005.'); return; }
    if (rawEnd && (!Number.isInteger(yEnd) || yEnd < 1000 || yEnd > 3000)) { inlineNote(btn, 'Enter a year separated, like 2008.'); return; }
    await ctx.store.upsertRelationship({ id: rel.id, start_date: y ? `${y}-01-01` : null, end_date: yEnd ? `${yEnd}-01-01` : null });
    ctx.closeDrawer();
    rerender();
  });
  body.querySelector('#my-clear')?.addEventListener('click', async () => {
    await ctx.store.upsertRelationship({ id: rel.id, start_date: null, end_date: null });
    ctx.closeDrawer();
    rerender();
  });
}
