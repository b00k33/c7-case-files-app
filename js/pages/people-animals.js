// People › Animals (her ask, 2026-12-06): "make a feature to view people by
// image based on their animal e.g. rat men, rat women, face and body", then
// "do that for all animals from rat to pig". Her 8 picks, all A: a tab on
// People; one scroll Rat → Pig, each animal a band with Men / Women / Not set
// rows and the twelve animals as jump chips on top; one Face | Body switch;
// body pictures she chooses herself (her Fashion pictures of them, then their
// Wikimedia pictures, tallest first, or a paste) — an automatic pick got 3 of
// 11 wrong on her Rat people; an empty sex is filled from Wikidata, the rest
// get Man / Woman; a last "Can't place" row takes a birth date in place;
// name and birth year under each picture; a tap opens the picture big, ← →
// through that row. The grouping itself is pure, in js/animal-groups.js.
import { animalGroups, SEX_WORDS } from '../animal-groups.js';
import { animalChipHtml, animalLabel } from '../indicators.js';
import { resolveAssetUrl, preloadImage, compressImage, queueUpload, flushUploads } from '../assets.js';
import { openShotViewer } from '../ui.js';
import { fetchTallPhotos, getJSON, SPARQL } from '../lookup.js';
import { markOpened } from './cases.js';
import { getShelfView, shelfOf } from '../privacy.js';
import { peopleSex } from '../study.js';

// Animals shows the shelf she picked on People, never both in one scroll
const onShelf = (p) => shelfOf(p) === getShelfView();

// a short word beside the control it is about (no side-lined note box: her
// standing "no side lines" rule for anything new)
function note(anchor, text) {
  clearNote(anchor);
  const s = document.createElement('span');
  s.className = 'an-err';
  s.textContent = text;
  anchor.insertAdjacentElement('afterend', s);
}
function clearNote(anchor) { if (anchor.nextElementSibling && anchor.nextElementSibling.classList.contains('an-err')) anchor.nextElementSibling.remove(); }

const MODE_KEY = 'c7-animals-mode';        // Face or Body, as she left it
const TRIED_KEY = 'c7-animals-sex-tried';  // Wikidata items already asked for their sex
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let filling = null; // one Wikidata ask at a time, however often the page is opened

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function initials(name) { return String(name || '').split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase(); }
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROW_WORD = { men: 'Men', women: 'Women', unset: 'Not set' };
const CANT_WORD = { 'no date': 'no date', 'year only': 'year only', 'month only': 'month only', 'near new year': 'new year?' };

function bornText(p) {
  const d = String(p.birth_date || '');
  if (p.birth_precision === 'day' && d.length >= 10) return `${parseInt(d.slice(8, 10), 10)} ${MONTHS[parseInt(d.slice(5, 7), 10) - 1]} ${d.slice(0, 4)}`;
  if (p.birth_precision === 'month' && d.length >= 7) return `${MONTHS[parseInt(d.slice(5, 7), 10) - 1]} ${d.slice(0, 4)}`;
  return d.slice(0, 4) || (p.birth_year_min ? String(p.birth_year_min) : '');
}
function yearOf(p) { return p.birth_date ? String(p.birth_date).slice(0, 4) : (p.birth_year_min ? String(p.birth_year_min) : ''); }
// "Open profile" and a picture-less tile both mean their Profile; a bare link opens the Tree (v233)
function goToPerson(ctx, p) { markOpened(p.case_id); ctx.setCaseId(p.case_id).then(() => ctx.navigate(`#/subject/${p.id}/profile`)); }

async function faceSrc(p) { return p.photo_path ? resolveAssetUrl(p.photo_path, 'image/jpeg') : (p.photo_url || null); }
async function bodySrc(p) { return p.body_photo_path ? resolveAssetUrl(p.body_photo_path, 'image/jpeg') : null; }

/**
 * Her pick: a sex Wikidata knows fills an empty one (never overwrites), cited
 * like every other lookup fact. One query per 60 people; an item is asked
 * once per device, so someone Wikidata has no sex for is not asked again.
 */
function readTried() {
  try { return new Set(JSON.parse(localStorage.getItem(TRIED_KEY) || '[]')); } catch { return new Set(); } // private window
}
/** The people Wikidata may still know the sex of. */
function sexTodo(people) {
  const tried = readTried();
  return people.filter((p) => !p.gender && p.wikidata_id && !tried.has(p.wikidata_id));
}
function fillOnce(store, todo) {
  if (!filling) filling = fillSexFromWikidata(store, todo).finally(() => { filling = null; });
  return filling;
}
async function fillSexFromWikidata(store, todo) {
  const tried = readTried();
  const qids = [...new Set(todo.map((p) => p.wikidata_id))];
  let filled = 0;
  for (let i = 0; i < qids.length; i += 60) {
    const chunk = qids.slice(i, i + 60);
    const query = `SELECT ?item ?sex WHERE { VALUES ?item { ${chunk.map((q) => `wd:${q}`).join(' ')} } ?item wdt:P21 ?sex . }`;
    let data;
    try { data = await getJSON(`${SPARQL}?format=json&query=${encodeURIComponent(query)}`); } catch { break; } // offline or busy: asked again next time
    const word = new Map();
    for (const b of (data.results && data.results.bindings) || []) {
      const q = b.item.value.split('/').pop();
      const s = b.sex.value.split('/').pop();
      if (SEX_WORDS[s] && !word.has(q)) word.set(q, SEX_WORDS[s]);
    }
    for (const p of todo.filter((x) => chunk.includes(x.wikidata_id))) {
      const w = word.get(p.wikidata_id);
      if (!w) continue;
      const fresh = await store.getPerson(p.id);
      if (!fresh || fresh.gender) continue;
      await store.updatePerson(p.id, { gender: w });
      if (p.case_id) await store.createAcceptedClaim({ case_id: p.case_id, target_type: 'person', target_id: p.id, field: 'gender', value: w, origin: 'lookup', rationale: `Source: Wikidata https://www.wikidata.org/wiki/${p.wikidata_id} (P21)` });
      filled++;
    }
    chunk.forEach((q) => tried.add(q));
  }
  try { localStorage.setItem(TRIED_KEY, JSON.stringify([...tried])); } catch { /* private window */ }
  return filled;
}

/** The count on the People tab: everyone whose birth date settles their animal, once each. */
export function animalsCount(people) { return animalGroups(people).placed; }

// `animate`: the People page says when this is an arrival or a tab change
// (the bands rise in), never on a redraw after a change
export async function renderAnimals(body, ctx, { animate = false } = {}) {
  const { store } = ctx;
  let mode = 'face';
  try { mode = localStorage.getItem(MODE_KEY) === 'body' ? 'body' : 'face'; } catch { /* private window */ }

  let people = (await store.listAllPeople()).filter(onShelf);
  // Wikidata's answer comes first, so nobody jumps rows under her eyes; a
  // slow answer never holds the page: after 5 s it is drawn, then redrawn
  // in place when the answer arrives
  const asking = sexTodo(people);
  let late = null;
  if (asking.length) {
    body.innerHTML = '<div class="an-wait">Reading Wikipedia…</div>';
    const fill = fillOnce(store, asking);
    const n = await Promise.race([fill, new Promise((r) => setTimeout(() => r(-1), 5000))]);
    if (n > 0) people = (await store.listAllPeople()).filter(onShelf);
    else if (n === -1) late = fill;
  }

  const wrap = document.createElement('div');
  wrap.className = 'an-wrap';
  let groups = null;
  const byId = new Map(); // id → the merged person shown

  // every picture the current mode needs, resolved and decoded before the
  // bands are shown, so faces arrive with the page instead of popping in
  async function resolvePictures() {
    const all = [...groups.bands.flatMap((b) => b.rows.flatMap((r) => r.people)), ...groups.cant];
    await Promise.all(all.map(async (p) => {
      p._face = await faceSrc(p);
      p._body = await bodySrc(p);
      const src = mode === 'body' && !p._cant ? p._body : p._face;
      if (src) await preloadImage(src);
    }));
    byId.clear();
    for (const p of all) byId.set(p.id, p);
  }

  const tileHtml = (p, rowKey) => {
    const src = mode === 'body' ? p._body : p._face;
    let pic;
    if (src) pic = `<img alt="" src="${esc(src)}">`;
    else if (mode === 'body') pic = '<span class="an-pick">+ Choose</span>';
    else pic = `<span class="an-ini">${esc(initials(p.display_name))}</span>`;
    return `<div class="an-t" data-id="${esc(p.id)}">
      <button type="button" class="an-pic${!src && mode === 'body' ? ' empty' : ''}" data-act="pic" title="${esc(p.display_name)}">${pic}</button>
      <span class="an-nm">${esc(p.display_name)}</span>
      <span class="an-yr">${esc(yearOf(p))}</span>
      ${rowKey === 'unset' ? '<span class="an-mf" role="radiogroup" aria-label="Sex"><button type="button" role="radio" aria-checked="false" data-sex="Male">Man</button><button type="button" role="radio" aria-checked="false" data-sex="Female">Woman</button></span>' : ''}
    </div>`;
  };
  const bandInner = (band) => {
    const n = band.rows.reduce((a, r) => a + r.people.length, 0);
    return `<div class="an-head">${animalChipHtml(band.animal)}<small>${n}${peopleSex(band.rows.flatMap((r) => r.people))}</small></div>
      ${band.rows.map((r) => `<div class="an-row" data-row="${esc(r.key)}"><div class="an-lab">${esc(ROW_WORD[r.key] || r.key)}<b>${r.people.length}</b></div><div class="an-tiles">${r.people.map((p) => tileHtml(p, r.key)).join('')}</div></div>`).join('')}`;
  };
  const cantInner = () => `<div class="an-head"><span class="an-cant-word">Can't place</span><small>${groups.cant.length}</small></div>
    <div class="an-tiles">${groups.cant.map((p) => `<div class="an-t" data-id="${esc(p.id)}">
      <button type="button" class="an-pic" data-act="date" title="Add their birth date">${p._face ? `<img alt="" src="${esc(p._face)}">` : `<span class="an-ini">${esc(initials(p.display_name))}</span>`}</button>
      <span class="an-nm">${esc(p.display_name)}</span>
      <span class="an-yr">${esc(CANT_WORD[p._cant] || p._cant)}</span>
    </div>`).join('')}</div>`;
  const barHtml = () => `
    <nav class="an-jumps" aria-label="Animals">${groups.bands.map((b) => { const n = b.rows.reduce((a, r) => a + r.people.length, 0); return n ? `<button type="button" class="an-jump" data-jump="${esc(b.animal)}" title="Go to ${esc(animalLabel(b.animal))}">${animalChipHtml(b.animal)}<b>${n}</b></button>` : ''; }).join('')}</nav>
    <span class="zd-seg an-seg"><button type="button" data-mode="face" aria-pressed="${mode === 'face'}" class="${mode === 'face' ? 'active' : ''}">Face</button><button type="button" data-mode="body" aria-pressed="${mode === 'body'}" class="${mode === 'body' ? 'active' : ''}">Body</button></span>`;

  async function paint({ animate = false, keepScroll = false, glowId = null } = {}) {
    const y = window.scrollY;
    groups = animalGroups(people);
    await resolvePictures();
    wrap.className = `an-wrap an-mode-${mode}${animate && !calm() ? ' an-in' : ''}`;
    wrap.innerHTML = `<div class="an-bar">${barHtml()}</div>
      ${groups.bands.map((b, i) => (b.rows.length ? `<section class="an-band" data-animal="${esc(b.animal)}" style="--i:${i}">${bandInner(b)}</section>` : '')).join('')}
      ${groups.cant.length ? `<section class="an-band an-cant" data-animal="cant" style="--i:12">${cantInner()}</section>` : ''}`;
    if (!wrap.isConnected) body.replaceChildren(wrap);
    if (keepScroll) window.scrollTo(0, y);
    if (animate) setTimeout(() => wrap.classList.remove('an-in'), 1400);
    if (glowId) {
      const tile = [...wrap.querySelectorAll('.an-t')].find((t) => t.dataset.id === glowId);
      if (tile) {
        tile.classList.add('fresh');
        const r = tile.getBoundingClientRect();
        // a far move (a date that sends them up to their animal) jumps, so
        // the glow is still on when she gets there; a near one glides
        const far = Math.abs(r.top - window.innerHeight / 2) > window.innerHeight * 1.5;
        if (!keepScroll || r.top < 0 || r.bottom > window.innerHeight) tile.scrollIntoView({ block: 'center', behavior: calm() || far ? 'auto' : 'smooth' });
        setTimeout(() => tile.classList.remove('fresh'), 1800);
      }
    }
  }

  const reload = async (glowId) => { people = (await store.listAllPeople()).filter(onShelf); await paint({ keepScroll: true, glowId }); };

  // ---- the big view: ← → through the row the tapped picture is in
  function openViewer(p, rowEl) {
    const ids = [...rowEl.querySelectorAll('.an-t')].map((t) => t.dataset.id);
    const list = ids.map((id) => byId.get(id)).filter((x) => x && (mode === 'body' ? x._body : x._face));
    const pics = list.map((x) => ({ url: mode === 'body' ? x._body : x._face, label: `${x.display_name} · ${bornText(x)} · ${x._element} ${animalLabel(x._animal)}`, person: x }));
    const index = Math.max(0, list.findIndex((x) => x.id === p.id));
    const actions = [{ label: 'Open profile', onClick: (pic, close) => { if (!pic.person.case_id) return; close(); goToPerson(ctx, pic.person); } }];
    if (mode === 'body') actions.push({ label: 'Change', onClick: (pic, close) => { close(); openPicker(pic.person); } });
    openShotViewer({ pictures: pics, index, actions });
  }

  // ---- the one open box (a body picker or a birth date) goes on the line
  // under the person tapped, where she is looking, not at the band's end
  let pickerPaste = null;
  function closePicker() {
    wrap.querySelectorAll('.an-picker, .an-date').forEach((el) => el.remove());
    if (pickerPaste) { document.removeEventListener('paste', pickerPaste); pickerPaste = null; }
  }
  function placeUnder(tile, box) {
    let last = tile;
    for (let n = tile.nextElementSibling; n && n.classList.contains('an-t') && n.offsetTop === tile.offsetTop; n = n.nextElementSibling) last = n;
    last.insertAdjacentElement('afterend', box);
    box.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  }

  // ---- choosing a body picture: her Fashion pictures of them first, then
  // their Wikimedia pictures, tallest first; or a paste
  async function saveBody(p, { file, filePath, sourceUrl, thumb }, picker) {
    picker.classList.add('busy');
    try {
      let path = filePath || null;
      if (!path) {
        let f = file;
        if (!f) {
          const res = await fetch(thumb);
          if (!res.ok) throw new Error(String(res.status));
          const blob = await res.blob();
          f = new File([blob], 'body.jpg', { type: blob.type || 'image/jpeg' });
        }
        const meta = await store.storeEvidenceFile(await compressImage(f));
        path = meta.file_path;
        queueUpload(meta.file_path, meta.mime);
        flushUploads();
      }
      await store.updatePerson(p.id, { body_photo_path: path, body_photo_url: sourceUrl || null });
      await reload(p.id); // the redraw takes the box away with the new picture in place
      closePicker(); // and this lets go of its paste listener
    } catch (e) {
      picker.classList.remove('busy');
      note(picker.querySelector('[data-act="paste"]'), 'Not saved. Try another.');
    }
  }
  async function openPicker(p) {
    closePicker();
    const tile = [...wrap.querySelectorAll('.an-t')].find((t) => t.dataset.id === p.id);
    if (!tile) return;
    const picker = document.createElement('div');
    picker.className = 'an-picker';
    picker.innerHTML = `<div class="an-picker-top"><b>${esc(p.display_name)}</b><span class="an-sp"></span><button type="button" class="zb" data-act="paste">Paste</button><button type="button" class="zb" data-act="close" aria-label="Close">×</button></div>
      <div class="an-strip"><span class="an-wait">Wikimedia…</span></div>`;
    placeUnder(tile, picker);
    const fromFile = (f) => { if (f && /^image\//.test(f.type)) saveBody(p, { file: f }, picker); };
    pickerPaste = (e) => {
      if (!picker.isConnected) { document.removeEventListener('paste', pickerPaste); pickerPaste = null; return; }
      const item = [...(e.clipboardData ? e.clipboardData.items : [])].find((it) => it.kind === 'file' && /^image\//.test(it.type));
      if (!item) return;
      e.preventDefault();
      fromFile(item.getAsFile());
    };
    document.addEventListener('paste', pickerPaste);
    picker.querySelector('[data-act="close"]').addEventListener('click', closePicker);
    const pasteBtn = picker.querySelector('[data-act="paste"]');
    pasteBtn.addEventListener('click', async () => {
      clearNote(pasteBtn);
      try {
        const items = await navigator.clipboard.read();
        for (const it of items) {
          const type = it.types.find((t) => /^image\//.test(t));
          if (type) { const blob = await it.getType(type); fromFile(new File([blob], 'body.png', { type })); return; }
        }
        note(pasteBtn, 'No picture copied.');
      } catch { note(pasteBtn, 'Use Ctrl+V.'); }
    });

    const cands = [];
    for (const s of await store.listStyleImagesForPerson(p.id)) {
      const src = await resolveAssetUrl(s.file_path, s.mime || 'image/jpeg');
      if (src) cands.push({ src, filePath: s.file_path });
    }
    let failed = false;
    if (p.wikidata_id) {
      try { for (const w of await fetchTallPhotos(p.wikidata_id)) cands.push({ src: w.thumb, thumb: w.thumb, sourceUrl: w.sourceUrl }); }
      catch { failed = true; }
    }
    if (!picker.isConnected) return;
    const strip = picker.querySelector('.an-strip');
    if (!cands.length) {
      strip.innerHTML = `<span class="an-wait">${failed ? 'Wikimedia unreachable.' : 'No pictures found.'}</span>`;
      return;
    }
    strip.innerHTML = cands.map((c, i) => `<button type="button" class="an-cand" data-i="${i}" aria-label="Picture ${i + 1}"><img alt="" loading="lazy" src="${esc(c.src)}"></button>`).join('');
    strip.addEventListener('click', (e) => {
      const b = e.target.closest('.an-cand');
      if (!b || picker.classList.contains('busy')) return;
      b.classList.add('on');
      saveBody(p, cands[Number(b.dataset.i)], picker);
    });
  }

  // ---- "Can't place": a birth date, typed or picked, places them
  function openDate(p, tile) {
    closePicker();
    const row = document.createElement('div');
    row.className = 'an-date';
    row.innerHTML = `<b>${esc(p.display_name)}</b><input type="date" class="an-date-in" aria-label="Birth date"><button type="button" class="zb zb-fill" data-act="save">Save</button><button type="button" class="zb" data-act="close" aria-label="Close">×</button>`;
    placeUnder(tile, row);
    const input = row.querySelector('.an-date-in');
    const saveBtn = row.querySelector('[data-act="save"]');
    let saving = false;
    const save = async () => {
      if (saving) return;
      clearNote(saveBtn);
      const iso = input.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) { note(saveBtn, 'Needs a full date.'); return; }
      saving = true;
      await store.updatePerson(p.id, { birth_date: iso, birth_precision: 'day', birth_year_min: null, birth_year_max: null });
      row.remove();
      await reload(p.id);
    };
    saveBtn.addEventListener('click', save);
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    row.querySelector('[data-act="close"]').addEventListener('click', closePicker);
    setTimeout(() => (row.querySelector('input:not([type="date"])') || input).focus({ preventScroll: true }), 60);
  }

  wrap.addEventListener('click', async (e) => {
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      const band = wrap.querySelector(`.an-band[data-animal="${jump.dataset.jump}"]`);
      if (band) band.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
      return;
    }
    const modeBtn = e.target.closest('[data-mode]');
    if (modeBtn) {
      if (modeBtn.dataset.mode === mode) return;
      mode = modeBtn.dataset.mode;
      try { localStorage.setItem(MODE_KEY, mode); } catch { /* private window */ }
      closePicker();
      await reload(); // re-read first: a redraw never trusts the list the page opened with
      return;
    }
    const tile = e.target.closest('.an-t');
    if (!tile) return;
    const p = byId.get(tile.dataset.id);
    if (!p) return;
    const sexBtn = e.target.closest('[data-sex]');
    if (sexBtn) {
      // every record that is this person gets it, so the duplicate agrees
      for (const id of p._ids || [p.id]) await store.updatePerson(id, { gender: sexBtn.dataset.sex });
      await reload(p.id);
      return;
    }
    // the whole tile answers, picture, name or year alike
    const act = e.target.closest('[data-act]') || tile.querySelector('.an-pic');
    if (!act) return;
    if (act.dataset.act === 'date') { openDate(p, tile); return; }
    if (act.dataset.act === 'pic') {
      if (mode === 'body' && !p._body) { openPicker(p); return; }
      if ((mode === 'body' ? p._body : p._face)) { openViewer(p, tile.closest('.an-row')); return; }
      if (p.case_id) goToPerson(ctx, p); // no picture yet: their profile is where one goes
    }
  });

  await paint({ animate });
  if (late) late.then((n) => { if (n > 0 && wrap.isConnected) reload(); });
}
