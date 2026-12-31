// Inspo Board — people she admires, with their quotes and accomplishments,
// one page per theme (her ask, 2026-10-08: "an inspo board where i can add
// people, with their quotes and accomplishments for different themes e.g.
// productivity inspo page"). Her picks: lives inside C7; each theme has its
// OWN people (the same person under two themes is added twice — simple over
// clever); a toggle between a wall of person cards and a quote-first feed.
//
// Free-standing data (inspo_theme / inspo_person, see schema.sql), not a
// case — nothing here needs a research file. Quotes and accomplishments are
// typed one per line in a plain textarea. No photo or Wikidata pull yet:
// each person gets a coloured initial instead (deliberate scope, disclosed).
import { emptyState } from '../indicators.js';
import { resolveAssetUrl, compressImage } from '../assets.js';
import { searchPeople, fetchItemPhoto } from '../lookup.js';
import { countUp, twoTapConfirm, inlineNameForm } from '../ui.js';

// lively (her 2026-10-25 "make the inspo page more lively with animations"): motion only on a
// real change. The header shines and counts once a session; a brass marker glides between theme
// tabs; cards rise in turn only when the theme or the view changes; photos develop over the
// initial; a person just saved pops with a glow and a ✦; feed quotes rise as they scroll in.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let inspoSeen = false;
let lastShown = null;  // theme + view last drawn, so a plain repaint plays no entrance
let lastInk = null;    // where the tab marker sat, so it glides from there
let freshId = null;    // the person just added or saved

function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
const lines = (t) => String(t || '').split('\n').map((l) => l.trim()).filter(Boolean);

const VIEW_KEY = 'c7-inspo-view';   // 'cards' | 'quotes'
const THEME_KEY = 'c7-inspo-theme'; // last theme she was on
const SUGGESTED = ['Productivity', 'Confidence', 'Money', 'Health', 'Creativity'];
const TINTS = ['green', 'red', 'violet', 'teal']; // the app's own chip colours, cycled per person

export async function render(root, ctx) {
  const { store } = ctx;
  let themes = await store.listInspoThemes();
  let themeId = null;
  try { themeId = localStorage.getItem(THEME_KEY); } catch (_) { /* private mode */ }
  if (!themes.find((t) => t.id === themeId)) themeId = themes[0]?.id || null;
  let view = 'cards';
  try { view = localStorage.getItem(VIEW_KEY) === 'quotes' ? 'quotes' : 'cards'; } catch (_) { /* private mode */ }
  let editing = null; // person id, 'new', or null
  // her C7 people, for the optional link (and their photo as a fallback)
  let c7People = [];
  try { c7People = await store.listAllPeople(); } catch (_) { /* the board still works without the link */ }
  const c7ById = new Map(c7People.map((x) => [x.id, x]));

  /** Her own photo first, then the linked C7 person's, else null (initial shows). */
  async function photoSrc(p) {
    const own = p.photo_path ? await resolveAssetUrl(p.photo_path, 'image/jpeg') : p.photo_url;
    if (own) return own;
    const c7 = p.person_id ? c7ById.get(p.person_id) : null;
    if (!c7) return null;
    return c7.photo_path ? resolveAssetUrl(c7.photo_path, 'image/jpeg') : c7.photo_url;
  }
  /** Lay each avatar's photo over its initial; a failed load just leaves the initial. */
  function hydratePhotos(scope, people) {
    const byId = new Map(people.map((p) => [p.id, p]));
    scope.querySelectorAll('.inspo-avatar[data-pid]').forEach(async (el) => {
      const p = byId.get(el.dataset.pid);
      const src = p && await photoSrc(p);
      if (!src) return;
      const img = new Image();
      img.alt = ''; img.className = 'inspo-photo';
      img.onload = () => { el.appendChild(img); if (!calm()) img.classList.add('in'); };
      img.src = src;
    });
  }
  /** A picture URL → compressed asset in the store. Null if it can't be fetched (CORS/offline). */
  async function downloadPhoto(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await savePhotoFile(new File([blob], 'inspo.jpg', { type: blob.type || 'image/jpeg' }));
    } catch (_) { return null; }
  }
  async function savePhotoFile(file) {
    const meta = await store.storeEvidenceFile(await compressImage(file));
    const { queueUpload, flushUploads } = await import('../assets.js');
    queueUpload(meta.file_path, meta.mime); flushUploads();
    return meta.file_path;
  }

  async function reload() { themes = await store.listInspoThemes(); paint(); }

  async function paint() {
    const people = themeId ? await store.listInspoPeople(themeId) : [];
    const theme = themes.find((t) => t.id === themeId);
    root.innerHTML = `
      <div class="inspo-page">
        <div class="shelf-topbar">
          <div>
            <p class="shelf-eyebrow">Who lifts me up</p>
            <h1 class="shelf-h1">Inspo Board</h1>
            <p class="shelf-stat">${theme ? `<span data-count="${people.length}">${people.length}</span> ${people.length === 1 ? 'person' : 'people'} in ${esc(theme.name)}` : 'Start with a theme'}</p>
          </div>
          ${theme ? `<div class="shelf-segctrl" id="inspo-seg" role="group" aria-label="View">
            <span class="shelf-seg-thumb" style="transform:translateX(${view === 'quotes' ? '100%' : '0%'})"></span>
            <button type="button" class="shelf-seg-btn ${view === 'cards' ? 'active' : ''}" data-v="cards">Cards</button>
            <button type="button" class="shelf-seg-btn ${view === 'quotes' ? 'active' : ''}" data-v="quotes">Quotes</button>
          </div>` : ''}
        </div>
        <div class="inspo-themes">
          <span class="inspo-ink" aria-hidden="true"></span>
          ${themes.map((t) => `<button type="button" class="inspo-theme-tab ${t.id === themeId ? 'active' : ''}" data-t="${esc(t.id)}">${esc(t.name)}</button>`).join('')}
          <button type="button" class="inspo-theme-tab inspo-theme-add" id="inspo-add-theme">+ New theme</button>
        </div>
        <div id="inspo-body"></div>
      </div>`;

    root.querySelectorAll('.inspo-theme-tab[data-t]').forEach((b) => b.addEventListener('click', () => {
      themeId = b.dataset.t; editing = null;
      try { localStorage.setItem(THEME_KEY, themeId); } catch (_) { /* private mode */ }
      paint();
    }));
    root.querySelector('#inspo-add-theme').addEventListener('click', () => themeForm());
    moveInk();
    if (!inspoSeen) {
      inspoSeen = true;
      const top = root.querySelector('.shelf-topbar');
      top.classList.add('shelf-shine');
      countUp(top);
      setTimeout(() => top.classList.remove('shelf-shine'), 1800);
    }
    root.querySelectorAll('#inspo-seg .shelf-seg-btn').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.v === view) return;
      view = b.dataset.v;
      try { localStorage.setItem(VIEW_KEY, view); } catch (_) { /* private mode */ }
      paint();
    }));

    const body = root.querySelector('#inspo-body');
    if (!theme) {
      body.appendChild(emptyState({
        missing: 'No themes yet.',
        why: 'A theme is a page of people who inspire you for one thing — Productivity, Confidence, Money…',
        action: 'Add your first theme', onAction: () => themeForm(),
      }));
      return;
    }
    paintBody(body, theme, people);
  }

  /** The brass marker behind the open theme tab glides from where it last sat. */
  function moveInk() {
    const ink = root.querySelector('.inspo-ink');
    const tab = root.querySelector('.inspo-theme-tab.active');
    if (!ink || !tab) { lastInk = null; return; }
    const at = { x: tab.offsetLeft, y: tab.offsetTop, w: tab.offsetWidth, h: tab.offsetHeight };
    const place = (r) => { ink.style.transform = `translate(${r.x}px, ${r.y}px)`; ink.style.width = `${r.w}px`; ink.style.height = `${r.h}px`; };
    if (lastInk && !calm()) {
      ink.classList.add('still'); place(lastInk);
      void ink.offsetWidth; // lay out the old spot before gliding
      ink.classList.remove('still');
    }
    place(at);
    ink.classList.add('on');
    lastInk = at;
  }

  function themeForm() {
    const body = root.querySelector('#inspo-body');
    body.innerHTML = `
      <div class="card inspo-form">
        <h3>New theme</h3>
        <input type="text" class="input" id="th-name" placeholder="Productivity" maxlength="40" autocomplete="off">
        <div class="inspo-suggest">${SUGGESTED.filter((s) => !themes.some((t) => t.name.toLowerCase() === s.toLowerCase())).map((s) => `<button type="button" class="chip" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <div class="inspo-form-actions"><button class="btn btn-primary btn-sm" id="th-save">Add theme</button><button class="btn btn-ghost btn-sm" id="th-cancel">Cancel</button></div>
      </div>`;
    const input = body.querySelector('#th-name');
    input.focus();
    body.querySelectorAll('[data-s]').forEach((c) => c.addEventListener('click', () => { input.value = c.dataset.s; input.focus(); }));
    const save = async () => {
      const name = input.value.trim();
      if (!name) return;
      themeId = await store.createInspoTheme(name);
      try { localStorage.setItem(THEME_KEY, themeId); } catch (_) { /* private mode */ }
      await reload();
    };
    body.querySelector('#th-save').addEventListener('click', save);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    body.querySelector('#th-cancel').addEventListener('click', paint);
  }

  function paintBody(body, theme, people) {
    const tint = (i) => TINTS[i % TINTS.length];
    const card = (p, i) => {
      const q = lines(p.quotes); const a = lines(p.accomplishments);
      return `
      <article class="inspo-card card${p.id === freshId ? ' fresh' : ''}" style="--i:${Math.min(i, 16)}">${p.id === freshId ? '<span class="fs-new" aria-hidden="true">✦</span>' : ''}
        <div class="inspo-head">
          <span class="inspo-avatar cat-${tint(i)}" data-pid="${esc(p.id)}">${esc((p.name || "?")[0].toUpperCase())}</span>
          <div class="inspo-who"><h3>${esc(p.name)}</h3>${p.tagline ? `<p>${esc(p.tagline)}</p>` : ''}</div>
          ${p.person_id && c7ById.has(p.person_id) ? `<button type="button" class="btn btn-ghost btn-sm" data-open="${esc(p.person_id)}" title="Open their C7 profile">C7 ↗</button>` : ""}
          <button type="button" class="btn btn-ghost btn-sm" data-edit="${esc(p.id)}">Edit</button>
        </div>
        ${q[0] ? `<blockquote class="inspo-quote">“${esc(q[0])}”</blockquote>` : ''}
        ${q.length > 1 ? `<details class="inspo-more"><summary>${q.length - 1} more quote${q.length === 2 ? '' : 's'}</summary>${q.slice(1).map((x) => `<blockquote class="inspo-quote small">“${esc(x)}”</blockquote>`).join('')}</details>` : ''}
        ${a.length ? `<ul class="inspo-wins">${a.map((x, j) => `<li style="--j:${Math.min(j, 10)}">${esc(x)}</li>`).join('')}</ul>` : ''}
      </article>`;
    };
    const quoteFeed = () => {
      const all = [];
      people.forEach((p, i) => lines(p.quotes).forEach((q) => all.push({ q, p, i })));
      if (!all.length) return '<p class="shelf-stat">No quotes yet — add some to a person.</p>';
      return `<div class="inspo-feed">${all.map((x, n) => `
        <figure class="inspo-feed-item${x.p.id === freshId ? ' fresh' : ''}" style="--i:${Math.min(n, 6)}">
          <blockquote class="inspo-quote big">“${esc(x.q)}”</blockquote>
          <figcaption><span class="inspo-avatar sm cat-${tint(x.i)}" data-pid="${esc(x.p.id)}">${esc(x.p.name[0].toUpperCase())}</span>${esc(x.p.name)}${x.p.tagline ? ` <span class="inspo-tag">· ${esc(x.p.tagline)}</span>` : ''}</figcaption>
        </figure>`).join('')}</div>`;
    };

    body.innerHTML = `
      <div class="inspo-toolbar">
        <button class="btn btn-primary btn-sm" id="inspo-add-person">+ Add person</button>
        <button class="btn btn-ghost btn-sm" id="inspo-rename">Rename theme</button>
        <button class="btn btn-ghost btn-sm" id="inspo-del-theme">Delete theme</button>
      </div>
      <div id="inspo-form-slot"></div>
      ${people.length ? (view === 'quotes' ? quoteFeed() : `<div class="inspo-grid">${people.map(card).join('')}</div>`)
        : '<p class="shelf-stat">Nobody here yet. Add the first person who inspires you for this.</p>'}`;

    body.querySelector('#inspo-add-person').addEventListener('click', () => personForm(body, null));
    // rename in place (no browser popup): the one-field form opens under the toolbar; a second tap closes it.
    // It stays out of the form slot, so an open person form keeps what she typed.
    body.querySelector('#inspo-rename').addEventListener('click', () => {
      const open = body.querySelector('.inspo-rename-form');
      if (open) { open.remove(); return; }
      const form = inlineNameForm({
        label: 'Theme name', value: theme.name, submitLabel: 'Save',
        onSubmit: async (n) => {
          if (n === theme.name) { form.remove(); return; }
          await store.renameInspoTheme(theme.id, n); reload();
        },
      });
      form.classList.add('inspo-rename-form');
      form.style.marginBottom = 'var(--sp-4)';
      body.querySelector('.inspo-toolbar').after(form);
    });
    // two taps to delete; this button is rebuilt with the body, so its theme never changes
    twoTapConfirm(body.querySelector('#inspo-del-theme'), {
      confirmLabel: people.length ? `Really delete it and its ${people.length} ${people.length === 1 ? 'person' : 'people'}?` : 'Really delete this theme?',
      onConfirm: async () => {
        await store.deleteInspoTheme(theme.id);
        themeId = null; await reload();
        themeId = themes[0]?.id || null; paint();
      },
    });
    body.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => personForm(body, people.find((p) => p.id === b.dataset.edit))));
    body.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
      const c7 = c7ById.get(b.dataset.open);
      if (c7) ctx.setCaseId(c7.case_id).then(() => ctx.navigate(`#/subject/${c7.id}`));
    }));
    hydratePhotos(body, people);

    // entrances only when the theme or the view changed (or on first sight), never on a repaint
    const shown = `${theme.id}|${view}`;
    const entering = shown !== lastShown && !calm();
    if (entering) body.classList.add('inspo-enter');
    lastShown = shown;
    if (freshId) {
      freshId = null;
      setTimeout(() => {
        body.querySelectorAll('.fresh').forEach((el) => el.classList.remove('fresh'));
        body.querySelectorAll('.fs-new').forEach((el) => el.remove());
      }, 3500);
    }
    // the quote feed: quotes below the first screen rise as they scroll into view, once
    const items = [...body.querySelectorAll('.inspo-feed-item')];
    if (items.length && entering && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('seen'); io.unobserve(e.target);
      }), { rootMargin: '0px 0px -8% 0px' });
      items.forEach((it) => { it.classList.add('wait'); io.observe(it); });
      setTimeout(() => { items.forEach((it) => it.classList.add('seen')); io.disconnect(); }, 6000); // a hidden tab still shows them
    }
    // "n more quotes" opens with its quotes sliding in
    body.querySelectorAll('.inspo-more').forEach((d) => d.addEventListener('toggle', () => {
      if (!d.open || calm()) return;
      d.classList.remove('opening'); void d.offsetWidth; d.classList.add('opening');
    }));
  }

  function personForm(body, p) {
    const slot = body.querySelector('#inspo-form-slot');
    // photo/match/link changes wait here until Save
    const pend = { photoFile: null, photoUrl: p?.photo_url || null, keepPath: p?.photo_path || null, wikidata_id: p?.wikidata_id || null, person_id: p?.person_id || null };
    slot.innerHTML = `
      <div class="card inspo-form">
        <h3>${p ? 'Edit person' : 'Add person'}</h3>
        <label>Name<input type="text" class="input" id="ip-name" value="${esc(p?.name || '')}" autocomplete="off"></label>
        <div class="inspo-lookup">
          <button type="button" class="btn btn-ghost btn-sm" id="ip-find">Find on Wikidata</button>
          <label class="btn btn-ghost btn-sm inspo-upload">Upload photo<input type="file" accept="image/*" id="ip-file" hidden></label>
          <span class="inspo-photo-state shelf-stat" id="ip-photo-state">${pend.keepPath || pend.photoUrl ? 'Photo set' : 'No photo'}</span>
        </div>
        <div id="ip-results" class="inspo-results"></div>
        <label>Known for <span class="shelf-stat">(optional, one line)</span><input type="text" class="input" id="ip-tag" value="${esc(p?.tagline || '')}" autocomplete="off"></label>
        <label>Quotes <span class="shelf-stat">(one per line)</span><textarea class="input" id="ip-quotes" rows="4">${esc(p?.quotes || '')}</textarea></label>
        <label>Accomplishments <span class="shelf-stat">(one per line)</span><textarea class="input" id="ip-wins" rows="4">${esc(p?.accomplishments || '')}</textarea></label>
        <label>Same person in C7? <span class="shelf-stat">(optional — shares their photo, adds a link)</span>
          <select class="input" id="ip-link"><option value="">Not linked</option>${c7People.map((x) => `<option value="${esc(x.id)}" ${x.id === pend.person_id ? 'selected' : ''}>${esc(x.display_name)}${x.case_name ? ' — ' + esc(x.case_name) : ''}</option>`).join('')}</select>
        </label>
        <div class="inspo-form-actions">
          <button class="btn btn-primary btn-sm" id="ip-save">Save</button>
          <button class="btn btn-ghost btn-sm" id="ip-cancel">Cancel</button>
          ${p ? '<button class="btn btn-ghost btn-sm inspo-del" id="ip-del">Delete</button>' : ''}
        </div>
      </div>`;
    const $ = (s) => slot.querySelector(s);
    const state = (t) => { $('#ip-photo-state').textContent = t; };
    $('#ip-name').focus();
    $('#ip-cancel').addEventListener('click', () => { slot.innerHTML = ''; });

    $('#ip-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      pend.photoFile = f; pend.photoUrl = null; pend.keepPath = null;
      state(`Photo: ${f.name}`);
    });
    $('#ip-link').addEventListener('change', (e) => {
      pend.person_id = e.target.value || null;
      const c7 = pend.person_id ? c7ById.get(pend.person_id) : null;
      if (c7 && !$('#ip-name').value.trim()) $('#ip-name').value = c7.display_name;
    });

    $('#ip-find').addEventListener('click', async () => {
      const q = $('#ip-name').value.trim();
      const out = $('#ip-results');
      if (!q) { $('#ip-name').focus(); return; }
      out.textContent = 'Searching…';
      let hits = [];
      try { hits = await searchPeople(q); } catch (_) { out.textContent = 'Couldn’t reach Wikidata — check your connection, or upload a photo instead.'; return; }
      if (!hits.length) { out.textContent = 'No match on Wikidata. You can still upload a photo.'; return; }
      out.innerHTML = hits.map((h) => `<button type="button" class="inspo-hit" data-q="${esc(h.id)}" data-l="${esc(h.label)}" data-d="${esc(h.description)}"><b>${esc(h.label)}</b> <span>${esc(h.description)}</span></button>`).join('');
      out.querySelectorAll('.inspo-hit').forEach((b) => b.addEventListener('click', async () => {
        out.textContent = 'Getting their photo…';
        pend.wikidata_id = b.dataset.q;
        $('#ip-name').value = b.dataset.l;
        if (!$('#ip-tag').value.trim() && b.dataset.d) $('#ip-tag').value = b.dataset.d.replace(/^./, (c) => c.toUpperCase());
        let photoUrl = null;
        try { photoUrl = (await fetchItemPhoto(b.dataset.q)).photoUrl; } catch (_) { /* name and tagline still applied */ }
        if (photoUrl) { pend.photoUrl = photoUrl; pend.photoFile = null; pend.keepPath = null; }
        state(photoUrl ? 'Photo from Wikipedia' : 'Matched — no Wikipedia photo found');
        out.innerHTML = '';
      }));
    });

    $('#ip-save').addEventListener('click', async () => {
      const name = $('#ip-name').value.trim();
      if (!name) { $('#ip-name').focus(); return; }
      let photo_path = pend.keepPath; let photo_url = pend.photoUrl;
      if (pend.photoFile) { photo_path = await savePhotoFile(pend.photoFile); photo_url = null; }
      else if (pend.photoUrl && pend.photoUrl !== p?.photo_url) { photo_path = await downloadPhoto(pend.photoUrl); /* null → the remote url renders live */ }
      const data = {
        name, tagline: $('#ip-tag').value.trim() || null, quotes: $('#ip-quotes').value.trim() || null, accomplishments: $('#ip-wins').value.trim() || null,
        photo_path: photo_path || null, photo_url: photo_url || null, wikidata_id: pend.wikidata_id, person_id: pend.person_id,
      };
      if (p) { await store.updateInspoPerson(p.id, data); freshId = p.id; } else freshId = await store.createInspoPerson({ ...data, theme_id: themeId });
      paint();
    });
    if (p) twoTapConfirm($('#ip-del'), {
      confirmLabel: 'Really remove from this theme?',
      onConfirm: async () => { await store.deleteInspoPerson(p.id); paint(); },
    });
    slot.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  paint();
}
