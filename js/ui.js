// In-app replacements for browser popups — STYLE.md's "Modals: none" law,
// enforced everywhere (her call, 2026-09-01). Four patterns:
//   twoTapConfirm  — destructive buttons arm on first tap, act on second
//   inlineNameForm — a one-field form that appears in place of a prompt()
//   inlineNote     — a short explanation under a control, in place of alert()
//   stampMoment    — the brass "stamp" payoff, for a genuine milestone
import { looksHurried, autoCaseName } from './names.js';

/**
 * Arm-then-act for destructive buttons. First tap turns the button red and
 * swaps its label; a second tap within resetMs runs onConfirm; doing
 * nothing resets it. Never opens anything over the page.
 */
export function twoTapConfirm(btn, { confirmLabel = 'Really? Tap again', onConfirm, resetMs = 5000 }) {
  const original = btn.textContent;
  let armed = false, timer = null;
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!armed) {
      armed = true;
      btn.classList.add('btn-armed');
      btn.textContent = confirmLabel;
      timer = setTimeout(() => {
        armed = false;
        btn.classList.remove('btn-armed');
        btn.textContent = original;
      }, resetMs);
      return;
    }
    clearTimeout(timer);
    await onConfirm();
  });
}

/**
 * A one-field form rendered in place — the prompt() replacement.
 * Enter submits, Escape cancels, ✕ cancels. Empty input refuses quietly
 * (keeps focus) rather than submitting nothing.
 */
export function inlineNameForm({ label, placeholder = '', value = '', submitLabel = 'Create', choices = null, withFictional = false, onSubmit, onCancel }) {
  const wrap = document.createElement('div');
  wrap.className = 'inline-form';
  wrap.innerHTML = `
    ${label ? `<label class="inline-form-label">${label}</label>` : ''}
    <div class="row wrap" style="gap:8px">
      <input type="text" style="flex:1 1 160px;min-width:0">
      ${choices ? `<select class="if-choice">${choices.map((c) => `<option value="${c.value}">${c.label}</option>`).join('')}</select>` : ''}
      <button type="button" class="btn btn-primary btn-sm if-submit">${submitLabel}</button>
      <button type="button" class="btn btn-ghost btn-sm if-cancel" title="Cancel">✕</button>
    </div>
    ${withFictional ? `
    <div class="row wrap" style="gap:8px;margin-top:6px;align-items:center">
      <label class="row" style="gap:4px;font-size:12px;color:var(--text-3);align-items:center"><input type="checkbox" class="if-fictional"> Fictional (a made-up world, not real research)</label>
      <input type="text" class="if-world" placeholder="World, e.g. Harry Potter" style="display:none;flex:1 1 140px;min-width:0">
    </div>` : ''}
  `;
  const input = wrap.querySelector('input');
  input.placeholder = placeholder;
  input.value = value;
  const worldCheck = wrap.querySelector('.if-fictional');
  const worldInput = wrap.querySelector('.if-world');
  worldCheck?.addEventListener('change', () => {
    worldInput.style.display = worldCheck.checked ? '' : 'none';
    if (worldCheck.checked) worldInput.focus();
  });
  const cancel = () => { wrap.remove(); onCancel?.(); };
  const submit = async () => {
    const v = input.value.trim();
    if (!v) { input.focus(); return; }
    const world = worldCheck?.checked ? (worldInput.value.trim() || 'Fictional') : null;
    await onSubmit(v, wrap.querySelector('.if-choice')?.value, world);
  };
  wrap.querySelector('.if-submit').addEventListener('click', submit);
  wrap.querySelector('.if-cancel').addEventListener('click', cancel);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
    else if (e.key === 'Escape') cancel();
  });
  worldInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
    else if (e.key === 'Escape') cancel();
  });
  queueMicrotask(() => input.focus());
  return wrap;
}

/**
 * A short explanation rendered under a control — the alert() replacement.
 * Re-calling on the same anchor replaces the note instead of stacking.
 */
export function inlineNote(anchorEl, message) {
  let note = anchorEl.nextElementSibling;
  if (!note || !note.classList || !note.classList.contains('inline-note')) {
    note = document.createElement('div');
    note.className = 'inline-note';
    anchorEl.after(note);
  }
  note.textContent = message;
  return note;
}

export function clearInlineNote(anchorEl) {
  const n = anchorEl.nextElementSibling;
  if (n && n.classList && n.classList.contains('inline-note')) n.remove();
}

/**
 * Live feed for a Wikidata pull (her ask, 2026-09-28: "download info from
 * wiki - make an animated workflow for it" — insertFamily's onProgress
 * used to just swap one line of status text, e.g. "3 of 11 — Michelle
 * Obama"; this turns each of those calls into its own animated line
 * instead, so the pull reads as a running log rather than a counter).
 * Mocked as 3 concepts and picked by her (2026-09-28); this is "A — Live
 * feed". Replaces container's content; returns {addLine, finish}.
 */
export function renderWikiFeed(container) {
  container.innerHTML = '<div class="wf-feed"></div>';
  const feed = container.querySelector('.wf-feed');
  function addLine(text) {
    const line = document.createElement('div');
    line.className = 'wf-line';
    line.innerHTML = `<span class="wf-chk">✓</span><span class="wf-v"></span>`;
    line.querySelector('.wf-v').textContent = text;
    feed.appendChild(line);
    feed.scrollTop = feed.scrollHeight;
    requestAnimationFrame(() => requestAnimationFrame(() => line.classList.add('in')));
  }
  function finish(summaryText) {
    const summary = document.createElement('div');
    summary.className = 'wf-summary';
    summary.textContent = summaryText;
    feed.appendChild(summary);
    feed.scrollTop = feed.scrollHeight;
    requestAnimationFrame(() => requestAnimationFrame(() => summary.classList.add('in')));
  }
  return { addLine, finish };
}

/**
 * Someone with nowhere else yet, picked instead of typed — the "type it
 * in" replacement everywhere a case wants to add a person (her ask,
 * 2026-09-21: "remove people from the case files and just use the people
 * in people tab"). Lists everyone whose case_id is NULL; picking one
 * claims them into `ctx.caseId` (store.updatePerson).
 *
 * A quick "type a new name" field sits below the list either way (her
 * follow-up the same day: "add option to add cast easily without needing
 * to add from people" — picking-only was real friction for someone who
 * obviously belongs to nothing else). A typed name goes straight into
 * THIS case, one write, no placeless detour — same duplicate guard every
 * other "+ Person" door already uses, so someone who already exists
 * elsewhere is offered rather than doubled.
 */
export async function renderUnplacedPicker(slot, ctx, { onPicked } = {}) {
  const { store } = ctx;
  const people = await store.listUnplacedPeople();
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const claim = async (p) => { await store.updatePerson(p.id, { case_id: ctx.caseId }); onPicked?.(p); };

  slot.innerHTML = `
    ${people.length ? `
    <div class="field"><label>Someone with nowhere else yet</label></div>
    <div class="stack" style="gap:4px;max-height:280px;overflow-y:auto" id="up-list">
      ${people.map((p) => `<button type="button" class="btn btn-ghost btn-sm up-pick" data-id="${p.id}" style="justify-content:flex-start;width:100%">${esc(p.display_name)}</button>`).join('')}
    </div>
    <div style="margin:10px 0;color:var(--text-3);font-size:11px">— or —</div>` : ''}
    <div class="field"><label>${people.length ? 'Someone new' : "Nobody's waiting to be placed yet — add someone new"}</label>
      <div class="row wrap" style="gap:8px">
        <input type="text" class="up-new-name" placeholder="Their name" style="flex:1 1 160px;min-width:0">
        <button type="button" class="btn btn-primary btn-sm up-new-add">Add</button>
      </div>
    </div>
  `;
  slot.querySelectorAll('.up-pick').forEach((btn) => {
    btn.addEventListener('click', () => claim(people.find((x) => x.id === btn.dataset.id)));
  });

  const nameInput = slot.querySelector('.up-new-name');
  const addBtn = slot.querySelector('.up-new-add');
  const doAdd = async () => {
    const typedName = nameInput.value.trim();
    if (!typedName) { nameInput.focus(); return; }
    const hurried = looksHurried(typedName);
    const name = hurried ? autoCaseName(typedName) : typedName;
    // do not allow duplicates (her ask, 2026-09-11) — every case, not just
    // this one, since the same real person shouldn't exist twice
    const matches = store.findPeopleByName(null, name, 'person');
    if (matches.length) {
      duplicateNameBlock(nameInput, matches, async (p) => {
        if (p.case_id === ctx.caseId) { onPicked?.(p); return; }
        if (!p.case_id) { await claim(p); return; }
        // already homed in a different case — go see them where they
        // live, the same rule every other "can't be wired in" door uses
        ctx.setCaseId(p.case_id).then(() => ctx.navigate(`#/subject/${p.id}`));
      });
      return;
    }
    clearInlineNote(addBtn);
    const p = await store.createPerson({ case_id: ctx.caseId, display_name: name, kind: 'person', name_needs_formatting: hurried ? 1 : 0 });
    onPicked?.(p);
  };
  addBtn.addEventListener('click', doAdd);
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });
}

/**
 * The brass "stamp" payoff — first built for Review's "Case Reviewed"
 * (the queue clearing), pulled out here so a genuine milestone anywhere
 * else in the app can reuse the same look (her ask, 2026-09-13: "i like
 * the case stamp. i want more of that in the app"). `text` can carry a
 * `<br>` for the two-line stamp itself; `detail` and `note` are the two
 * lines under it; `actionLabel`/`onAction` add a button below those.
 * Reserve this for something that actually finishes — a queue that just
 * emptied, an import that just landed, every question just answered.
 * Anything more frequent than that wants a lighter touch, not this.
 */
export function stampMoment({ text, detail, note, actionLabel, onAction }) {
  const el = document.createElement('div');
  el.className = 'stamp-moment';
  el.innerHTML = `
    <div class="stamp">${text}</div>
    ${detail ? `<div class="stamp-detail mono">${detail}</div>` : ''}
    ${note ? `<div class="stamp-note">${note}</div>` : ''}
    ${actionLabel ? `<button class="btn btn-primary" type="button">${actionLabel}</button>` : ''}
  `;
  if (actionLabel && onAction) el.querySelector('button').addEventListener('click', onAction);
  return el;
}

/**
 * The hard block behind "do not allow duplicates" (her ask, 2026-09-11) —
 * same slot as inlineNote (an existing note right after `anchorEl` is
 * replaced, not stacked), but for "someone by this name is already here"
 * instead of a plain validation message. One button per existing match —
 * using one is never destructive, so it's a single tap, not a two-tap
 * confirm. No "create anyway": she edits the name above for someone new.
 */
export function duplicateNameBlock(anchorEl, matches, onUse) {
  let note = anchorEl.nextElementSibling;
  if (!note || !note.classList || !note.classList.contains('inline-note')) {
    note = document.createElement('div');
    note.className = 'inline-note';
    anchorEl.after(note);
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (p) => p.created_at ? new Date(p.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  // matches can come from any case (2026-09-11: "the app should not allow
  // any duplicates" — not even split across two different cases), so each
  // one names where it lives rather than assuming "this case"
  note.innerHTML = `
    <div>${matches.length === 1 ? 'Someone by this name already exists' : `${matches.length} people by this name already exist`} — use one of them, or change the name above for someone new.</div>
    <div class="row wrap" style="gap:6px;margin-top:6px">
      ${matches.map((p) => `<button type="button" class="btn btn-ghost btn-sm dnb-use" data-id="${p.id}">Use ${esc(p.display_name)}${when(p) ? ` (added ${when(p)})` : ''}${p.case_name ? ` — in “${esc(p.case_name)}”` : ''} →</button>`).join('')}
    </div>
  `;
  note.querySelectorAll('.dnb-use').forEach((btn) => btn.addEventListener('click', () => onUse(matches.find((p) => p.id === btn.dataset.id))));
  return note;
}

/**
 * Full-screen picture viewer with arrows through a set (2026-09-08). Built
 * for the pictures on one evidence item, but takes any list.
 *
 * `pictures` is [{ url, caption, id, cover }] — URLs already resolved by the
 * caller, so the viewer never waits on storage. onCaption/onRemove are
 * optional; without them the viewer is read-only.
 *
 * Follows the full-tree overlay: appended to <body>, Escape closes, the
 * page underneath is frozen while it is up and restored exactly on close.
 */
export function openShotViewer({ pictures, index = 0, onCaption, onRemove, onReassignPerson, people = [], onClosed, actions = [] }) {
  if (!pictures.length || document.querySelector('.shot-view')) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  let list = pictures.slice();
  let i = Math.max(0, Math.min(index, list.length - 1));
  // People › Animals (2026-12-06): a read-only viewer can carry a line of
  // words per picture (`label`) instead of the caption box, and buttons
  // (`actions`: { label, onClick(picture, close) }) beside it
  const labelled = !onCaption && list.some((p) => p.label);

  const overlay = document.createElement('div');
  overlay.className = 'shot-view';
  overlay.innerHTML = `
    <button class="close" type="button">‹ Close</button>
    <button class="drop" type="button" ${onRemove ? '' : 'hidden'}>Remove</button>
    <button class="nav prev" type="button" aria-label="Previous picture">‹</button>
    <div class="frame"><img alt=""></div>
    <button class="nav next" type="button" aria-label="Next picture">›</button>
    <div class="bar">
      <span class="count"></span>
      <span class="label" ${labelled ? '' : 'hidden'}></span>
      <input type="text" class="cap-input" placeholder="What does this picture show? (optional)" ${onCaption ? '' : 'disabled'} ${labelled ? 'hidden' : ''}>
      ${actions.map((a, k) => `<button type="button" class="act" data-k="${k}">${String(a.label).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))}</button>`).join('')}
    </div>
    <div class="bar" ${onReassignPerson ? '' : 'hidden'}>
      <input type="text" class="person-input" list="shot-view-people" placeholder="Tag a person — type a name already in the app, or clear it for Inspiration">
    </div>
    <datalist id="shot-view-people"></datalist>
  `;
  document.body.appendChild(overlay);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  if (onReassignPerson) {
    const dl = overlay.querySelector('#shot-view-people');
    people.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.display_name;
      dl.appendChild(opt);
    });
  }

  const img = overlay.querySelector('img');
  const cap = overlay.querySelector('.cap-input');
  const personInput = overlay.querySelector('.person-input');
  const count = overlay.querySelector('.count');
  const prev = overlay.querySelector('.prev');
  const next = overlay.querySelector('.next');
  const dropBtn = overlay.querySelector('.drop');
  const labelEl = overlay.querySelector('.bar .label');
  // `close` is declared further down; these only run on a tap, by which time it exists
  overlay.querySelectorAll('.bar .act').forEach((b) => b.addEventListener('click', () => {
    const a = actions[Number(b.dataset.k)];
    if (a && a.onClick) a.onClick(list[i], close);
  }));
  let armed = false, armTimer = null;
  const disarm = () => {
    armed = false;
    clearTimeout(armTimer);
    dropBtn.textContent = 'Remove';
  };

  const paint = () => {
    const p = list[i];
    img.src = p.url;
    if (labelled) labelEl.textContent = p.label || '';
    cap.value = p.caption || '';
    // the cover picture has no caption of its own to save into — say so
    // rather than letting her type into a box that quietly forgets
    cap.disabled = !onCaption || !!p.cover;
    cap.placeholder = p.cover
      ? 'The cover picture is described by the item’s own title'
      : 'What does this picture show? (optional)';
    // the cover is the card thumbnail everywhere else, so say so rather than
    // letting her wonder why picture 1 behaves differently
    count.textContent = `${i + 1} of ${list.length}${p.cover ? ' · cover' : ''}`;
    prev.disabled = i === 0;
    next.disabled = i === list.length - 1;
    if (onReassignPerson) personInput.value = p.personName || '';
    disarm();
  };
  const go = (d) => {
    // the caption (and the person tag, if this viewer offers one) is saved
    // before moving, or typing then arrowing loses it
    saveCaption();
    savePersonTag();
    i = Math.max(0, Math.min(i + d, list.length - 1));
    paint();
  };
  const saveCaption = () => {
    const p = list[i];
    if (!onCaption || !p || p.cover) return;
    const text = cap.value.trim();
    if (text === (p.caption || '')) return;
    p.caption = text;
    onCaption(p, text);
  };
  // her ask, 2026-09-28 ("add a way to retag an existing photo"): typing a
  // name already in the app re-tags this one picture; clearing the field
  // untags it back to Inspiration. An unmatched name falls through to
  // untagged too — the same rule Fashion's own "+ Add" form already uses
  // for a name it doesn't recognise, never a new person created from here.
  const savePersonTag = () => {
    const p = list[i];
    if (!onReassignPerson || !p) return;
    const typed = personInput.value.trim();
    const current = p.personName || '';
    if (typed === current) return;
    const match = typed ? people.find((x) => x.display_name.trim().toLowerCase() === typed.toLowerCase()) : null;
    p.personName = match ? match.display_name : '';
    onReassignPerson(p, match ? match.id : null);
  };

  const close = () => {
    saveCaption();
    savePersonTag();
    clearTimeout(armTimer);
    overlay.remove();
    document.body.style.overflow = prevOverflow;
    document.removeEventListener('keydown', onKey);
    if (onClosed) onClosed();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { close(); return; }
    if (e.target === cap || e.target === personInput) return;   // typing, not paging
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  };
  document.addEventListener('keydown', onKey);

  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  overlay.querySelector('.close').addEventListener('click', close);
  cap.addEventListener('blur', saveCaption);
  cap.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveCaption(); cap.blur(); } });
  personInput.addEventListener('blur', savePersonTag);
  personInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); savePersonTag(); personInput.blur(); } });
  // tapping the dark space around the picture closes, like any lightbox —
  // but not a tap on the picture itself, which is what she is reading
  overlay.querySelector('.frame').addEventListener('click', (e) => { if (e.target !== img) close(); });

  // Arm-then-act, written out rather than twoTapConfirm: that helper keeps
  // `armed` in a closure that outlives the picture on screen, so arming on
  // page 1 and then arrowing to page 2 would delete page 2 on a single tap.
  // Here paging calls disarm(), and the flag and the label move together.
  if (onRemove) {
    dropBtn.addEventListener('click', async () => {
      if (!armed) {
        armed = true;
        dropBtn.textContent = 'Really remove?';
        clearTimeout(armTimer);
        armTimer = setTimeout(disarm, 5000);
        return;
      }
      disarm();
      const p = list[i];
      await onRemove(p);
      list.splice(i, 1);
      if (!list.length) { close(); return; }
      i = Math.min(i, list.length - 1);
      paint();
    });
  }

  paint();
  return { close };
}

/**
 * A video, link-only (her ask, 2026-09-29). Same overlay class and
 * escape/backdrop-close conventions as openShotViewer above, but no
 * paging/caption/tag bar — a video plays with its own native controls, and
 * there's only ever one open at a time. The url is never fetched or stored
 * locally; the browser's own <video> element streams it from wherever she
 * pasted it from.
 */
export function openVideoViewer(url, { onClosed } = {}) {
  if (!url || document.querySelector('.shot-view')) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

  const overlay = document.createElement('div');
  overlay.className = 'shot-view';
  overlay.innerHTML = `
    <button class="close" type="button">‹ Close</button>
    <div class="frame"><video controls autoplay playsinline></video></div>
  `;
  overlay.querySelector('video').src = url; // set as a property, not interpolated into the template — a url can carry quotes
  document.body.appendChild(overlay);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  const video = overlay.querySelector('video');
  const close = () => {
    video.pause();
    overlay.remove();
    document.body.style.overflow = prevOverflow;
    document.removeEventListener('keydown', onKey);
    if (onClosed) onClosed();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  overlay.querySelector('.close').addEventListener('click', close);
  // tapping the dark space around the video closes, like any lightbox — but
  // not a tap on the video itself, which is its own set of controls
  overlay.querySelector('.frame').addEventListener('click', (e) => { if (e.target !== video) close(); });

  return { close };
}

/**
 * A small dark poster tile with a play glyph — tapping it opens
 * openVideoViewer above. Shared by the event edit form and the milestone
 * form so a link-only video looks and behaves the same in both places.
 * `onRemove`, if passed, adds a ✕ button under the tile (same small-button
 * shape as the photo strip's own remove button).
 */
export function videoPosterTile(url, { size = 64, onRemove } = {}) {
  const cell = document.createElement('div');
  cell.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px';
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.title = 'Watch';
  tile.style.cssText = `width:${size}px;height:${size}px;border:1px solid var(--line);border-radius:var(--r-md,8px);background:var(--ink-2);display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--text);font-size:${Math.round(size * 0.32)}px;padding:0`;
  tile.textContent = '▶';
  tile.addEventListener('click', () => openVideoViewer(url));
  cell.appendChild(tile);
  if (onRemove) {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'btn btn-ghost btn-sm'; x.textContent = '✕';
    x.style.cssText = 'padding:2px 8px;min-height:auto';
    x.addEventListener('click', onRemove);
    cell.appendChild(x);
  }
  return cell;
}

// line icons for the Zanda-style header and buttons (2026-10-23) — drawn in
// currentColor so each takes its button's colour on both themes
const ZD_ICONS = {
  star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-7 8-7s7 2.5 8 7"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3v3l5 6-5 6v3M17 3v3l-5 6 5 6v3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9z"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  img: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-6-6-9 8"/>',
  tree: '<circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M12 7.5V12M6 15.5V12h12v3.5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
};
export function zdIcon(name) {
  return `<svg class="zd-ic" viewBox="0 0 24 24" aria-hidden="true">${ZD_ICONS[name] || ''}</svg>`;
}

// every <b data-count="N"> under `scope` counts up from 0 once (People page,
// family tree page); the real number always lands, even in a hidden tab
export function countUp(scope) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  scope.querySelectorAll('[data-count]').forEach((el, k) => {
    const to = +el.dataset.count;
    if (!to) return;
    const t0 = performance.now() + k * 90, dur = 700 + Math.min(to, 60) * 10;
    el.textContent = '0';
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / dur));
      el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.textContent = String(to); }, dur + k * 90 + 600);
  });
}

// every date box in the app (her 2026-10-25 "let me type in the date and pick date"): the
// native <input type="date"> stays in place, unseen, and keeps its id and ISO value (so every
// page reads it as before); beside it sits a text box she types into as dd/mm/yyyy (also
// 25.10.26, 25102026, 2026-10-25, 25 Oct 2026) and a calendar button that opens the picker.
const DT_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dtPad = (n, w = 2) => String(n).padStart(w, '0');
export function dtShow(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
export function dtParse(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  let d, mo, y, m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) [, y, mo, d] = m;
  else if ((m = /^(\d{1,2})[-/. ]+(\d{1,2})[-/. ]+(\d{2}|\d{4})$/.exec(s))) [, d, mo, y] = m;
  else if ((m = /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(s))) [, d, mo, y] = m;
  else if ((m = /^(\d{1,2})[ -/.]*([a-z]{3})[a-z]*\.?[ -/.,]*(\d{2}|\d{4})$/.exec(s))) { d = m[1]; mo = DT_MONTHS.indexOf(m[2]) + 1; y = m[3]; }
  else if ((m = /^([a-z]{3})[a-z]*\.?[ -/.]*(\d{1,2})(?:st|nd|rd|th)?[ ,/.-]*(\d{2}|\d{4})$/.exec(s))) { mo = DT_MONTHS.indexOf(m[1]) + 1; d = m[2]; y = m[3]; }
  else return null;
  const short = String(y).length <= 2;
  d = +d; mo = +mo; y = +y;
  if (short) { const now = new Date().getFullYear() % 100; y += y > now ? 1900 : 2000; }
  const t = new Date(y, mo - 1, d);
  if (!mo || t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d) return null;
  return `${dtPad(y, 4)}-${dtPad(mo)}-${dtPad(d)}`;
}
function enhanceDate(native) {
  if (native.dataset.dt) return;
  native.dataset.dt = '1';
  const wrap = document.createElement('span');
  wrap.className = 'dt-field';
  native.replaceWith(wrap);
  wrap.innerHTML = `<input type="text" class="dt-text" inputmode="numeric" autocomplete="off" placeholder="dd/mm/yyyy" aria-label="Date, dd/mm/yyyy"><button type="button" class="dt-pick" title="Pick from a calendar" aria-label="Pick from a calendar">${zdIcon('cal')}</button>`;
  wrap.appendChild(native);
  native.tabIndex = -1;
  native.setAttribute('aria-hidden', 'true');
  const text = wrap.querySelector('.dt-text');
  text.value = dtShow(native.value);
  let selfPush = false;
  const push = (iso) => {
    if (native.value === iso) return;
    native.value = iso;
    selfPush = true; // her typing stays as typed; only a calendar pick rewrites the box
    native.dispatchEvent(new Event('input', { bubbles: true }));
    native.dispatchEvent(new Event('change', { bubbles: true }));
    selfPush = false;
  };
  text.addEventListener('input', (e) => {
    // digits only: the slashes come by themselves (25 → 25/, 2510 → 25/10/)
    if (e.inputType === 'insertText' && /^\d{2}$|^\d{2}\/\d{2}$/.test(text.value)) text.value += '/';
    wrap.classList.remove('dt-bad');
    const iso = dtParse(text.value);
    push(iso || '');
  });
  text.addEventListener('blur', () => {
    const iso = dtParse(text.value);
    if (iso) text.value = dtShow(iso);
    wrap.classList.toggle('dt-bad', iso === null);
  });
  text.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); openPick(); } });
  const openPick = () => {
    try { native.showPicker(); } catch (_) { native.focus(); native.click(); }
  };
  wrap.querySelector('.dt-pick').addEventListener('click', openPick);
  native.addEventListener('change', () => { if (selfPush) return; text.value = dtShow(native.value); wrap.classList.remove('dt-bad'); });
}
export function enhanceDateInputs(scope = document) {
  scope.querySelectorAll('input[type="date"]:not([data-dt])').forEach(enhanceDate);
}
// one watcher for the whole app, so every page's date box (now and later) gets the same field
export function watchDateInputs() {
  enhanceDateInputs();
  new MutationObserver(() => enhanceDateInputs()).observe(document.body, { childList: true, subtree: true });
}

/**
 * A ▾ or ⋯ menu (the tree page's + Add, the person's ⋯, the tree's ⋯, Their
 * story ▾). The button opens and closes its list. A tap anywhere else closes
 * it, even on something that stops its own click (a tree face): the listener
 * runs in the capture phase. Escape closes it, hands focus back to the button
 * and stops there, so a full-screen tree stays open. A right-anchored list
 * that would start past the screen's left edge (its button wrapped to a new
 * line on a phone) opens to the right instead. Returns close(), for items
 * that do their job and fold the list away. (2026-12-23)
 */
export function wireMenu(btn, list) {
  const host = btn.parentElement;
  const onDoc = (ev) => { if (!host.contains(ev.target)) close(); };
  function close() {
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', onDoc, true);
  }
  btn.addEventListener('click', () => {
    if (!list.hidden) { close(); return; }
    list.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    list.style.left = ''; list.style.right = '';
    if (list.getBoundingClientRect().left < 8) { list.style.left = '0'; list.style.right = 'auto'; }
    document.addEventListener('click', onDoc, true);
  });
  host.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || list.hidden) return;
    ev.stopPropagation();
    close();
    btn.focus();
  });
  return close;
}
