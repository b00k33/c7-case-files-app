// Add famous people by occupation (her ask, 2026-12-31: "add people from
// wikipedias database specifically of these occupations, actors, scientists,
// inventors etc"; her picks: all four groups, 500 each, most famous of any era).
// The list was pulled from Wikidata once and ships with the app as
// packs/wiki-people.json (public figures only: name, full birth date, up to four
// occupations, Wikidata id), ranked by how many language Wikipedias have a page
// on them. Nothing is fetched online here and nothing is added until she taps Add.
// People born before 1583 (old calendar) or with two birth dates on Wikidata are
// left out of the pack: their numbers could not be trusted.
import { foldName } from './privacy.js';
import { renderFamiliesPanel, wikiJob } from './wiki-families.js';

export const PACK_GROUPS = [
  ['actors', 'Actors'], ['scientists', 'Scientists'], ['inventors', 'Inventors'], ['founders', 'Founders and business'],
  ['politicians', 'Politicians and leaders'], ['singers', 'Singers and musicians'], ['athletes', 'Athletes'], ['writers', 'Writers'],
  ['directors', 'Directors and producers'], ['artists', 'Artists, architects, designers'], ['composers', 'Composers and rappers'], ['thinkers', 'Philosophers, historians, economists'],
  ['media', 'Journalists, presenters, comedians, models'], ['doctors', 'Doctors and lawyers'], ['military', 'Military and astronauts'], ['sports2', 'More sports'],
];

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

let packCache = null;
export async function loadPack() {
  if (!packCache) {
    const res = await fetch('packs/wiki-people.json');
    if (!res.ok) throw new Error('The list could not be opened.');
    packCache = await res.json();
  }
  return packCache;
}

/**
 * Split pack rows into new people and people already in the file (same Wikidata
 * id, or same name, on either shelf: no duplicates, ever). Pure: no database.
 */
export function planPack(rows, existing) {
  const qids = new Set(existing.map((p) => p.wikidata_id).filter(Boolean));
  const names = new Set(existing.map((p) => foldName(p.display_name)));
  const toAdd = []; const have = [];
  for (const r of rows) {
    const key = foldName(r.n);
    if (qids.has(r.q) || names.has(key)) { have.push(r); continue; }
    qids.add(r.q); names.add(key);
    toAdd.push(r);
  }
  return { toAdd, have };
}

/** Add the rows: each person gets their own Celebrity case, kept off the Cases page (in People). */
export async function addPack(store, rows, onProgress = () => {}) {
  let done = 0; const failed = [];
  for (const r of rows) {
    try {
      const kase = await store.createCase({ name: r.n, kind: 'person', wikidata_id: r.q, shelf: 'celebrity' });
      await store.updateCase(kase.id, { hidden: 1 });
      await store.createPerson({
        case_id: kase.id, kind: 'person', display_name: r.n, wikidata_id: r.q,
        birth_date: r.b, birth_precision: 'day', occupation: r.o,
        notes: `Wikidata https://www.wikidata.org/wiki/${r.q}`,
      });
    } catch (e) { failed.push(r.n); }
    done += 1;
    if (done % 20 === 0 || done === rows.length) { onProgress(done, rows.length); await new Promise((res) => setTimeout(res, 0)); }
  }
  return { added: rows.length - failed.length, failed };
}


// Companies, brands and cryptos with a full founding date (her ask, 2026-12-31:
// "add 1000 birthdays/founding dates for companies cryptos businesses etc").
// packs/wiki-companies.json rows { q, n, b, t }: Wikidata id, name, founding date,
// kind of business. Each becomes a company case with its founding date filled in.
let coCache = null;
export async function loadCompanies() {
  if (!coCache) {
    const res = await fetch('packs/wiki-companies.json');
    coCache = res.ok ? await res.json() : [];
  }
  return coCache;
}

/** New companies against the cases already here (same Wikidata id, or same name on a company case). Pure. */
export function planCompanies(rows, cases) {
  const qids = new Set(cases.map((c) => c.wikidata_id).filter(Boolean));
  const names = new Set(cases.filter((c) => c.kind === 'company').map((c) => foldName(c.name)));
  const toAdd = []; const have = [];
  for (const r of rows) {
    const key = foldName(r.n);
    if (qids.has(r.q) || names.has(key)) { have.push(r); continue; }
    qids.add(r.q); names.add(key);
    toAdd.push(r);
  }
  return { toAdd, have };
}

export async function addCompanies(store, rows, onProgress = () => {}) {
  let done = 0; const failed = [];
  for (const r of rows) {
    try {
      const kase = await store.createCase({ name: r.n, kind: 'company', wikidata_id: r.q, shelf: 'celebrity', description: r.t || null });
      await store.updateCase(kase.id, { founding_date: r.b, founding_date_precision: 'day' });
    } catch (e) { failed.push(r.n); }
    done += 1;
    if (done % 20 === 0 || done === rows.length) { onProgress(done, rows.length); await new Promise((res) => setTimeout(res, 0)); }
  }
  return { added: rows.length - failed.length, failed };
}
/** The panel under the People buttons: pick groups, see the counts, tap Add. */
export async function openWikiPack(slot, ctx, onDone) {
  // one run at a time: a second run started while the first is still adding would add people twice
  if (wikiJob.running) {
    if (!slot.querySelector('.wp-panel')) slot.innerHTML = '<div class="panel wp-wait"><div class="inline-note">Still adding from Wikipedia. Please wait until it finishes, then open this again.</div></div>';
    return;
  }
  if (slot.querySelector('.wp-panel, .wp-wait')) { slot.innerHTML = ''; return; }
  slot.innerHTML ='<div class="panel wp-panel"><div class="wp-note">Opening the list.</div></div><div class="panel wp-fam"></div>';
  renderFamiliesPanel(slot.querySelector('.wp-fam'), ctx, onDone);
  const panel = slot.querySelector('.wp-panel');
  let pack; let existing; let cos; let cases;
  try {
    pack = await loadPack(); existing = ctx.store.listPeopleKeys();
    cos = await loadCompanies(); cases = await ctx.store.listCases();
  } catch (e) { panel.innerHTML = `<div class="inline-note">${esc(e.message)}</div>`; return; }
  const inPack = new Set(pack.map((r) => r.g));
  const groups = PACK_GROUPS.filter(([k]) => inPack.has(k));
  const picked = new Set(groups.map(([k]) => k));
  let withCos = cos.length > 0;
  const coPlan = planCompanies(cos, cases);
  const paint = () => {
    const plan = planPack(pack.filter((r) => picked.has(r.g)), existing);
    const coAdd = withCos ? coPlan.toAdd : [];
    const total = plan.toAdd.length + coAdd.length;
    panel.innerHTML = `
      <div class="panel-title">Add from Wikipedia</div>
      <div class="wp-note">The most famous in each group, with a full birth date. Anyone already here is skipped. They go on the Celebrities shelf. No pictures are added: use Find photos after.</div>
      <div class="wp-groups">${groups.map(([k, l]) => {
        const rows = pack.filter((r) => r.g === k);
        const p = planPack(rows, existing);
        return `<label class="wp-group"><input type="checkbox" data-g="${k}"${picked.has(k) ? ' checked' : ''}><span><b>${l}</b> ${rows.length}, ${p.have.length} here</span></label>`;
      }).join('')}${cos.length ? `<label class="wp-group"><input type="checkbox" id="wp-cos"${withCos ? ' checked' : ''}><span><b>Companies, brands and cryptos</b> ${cos.length}, ${coPlan.have.length} here</span></label>` : ''}</div>
      <div class="row wrap wp-actions" style="gap:8px"><button class="btn btn-primary btn-sm" id="wp-go"${total ? '' : ' disabled'}>Add ${plan.toAdd.length} people${coAdd.length ? ` and ${coAdd.length} companies` : ''}</button><button class="btn btn-ghost btn-sm" id="wp-cancel">Cancel</button></div>
      <div class="wp-progress"></div>`;
    panel.querySelectorAll('[data-g]').forEach((c) => c.addEventListener('change', () => { if (c.checked) picked.add(c.dataset.g); else picked.delete(c.dataset.g); paint(); }));
    panel.querySelector('#wp-cos')?.addEventListener('change', (e) => { withCos = e.target.checked; paint(); });
    panel.querySelector('#wp-cancel').addEventListener('click', () => { slot.innerHTML = ''; });
    panel.querySelector('#wp-go').addEventListener('click', async () => {
      const prog = panel.querySelector('.wp-progress');
      if (wikiJob.running) return;
      wikiJob.running = true;
      panel.querySelectorAll('input, button').forEach((b) => { b.disabled = true; });
      slot.querySelector('#wf-go')?.setAttribute('disabled', '');
      prog.innerHTML = '<div class="pt-now mono"></div><div class="pt-bar"><i></i></div>';
      const tick = (base) => (i) => {
        prog.querySelector('.pt-now').textContent = `${base + i} of ${total}`;
        prog.querySelector('.pt-bar i').style.width = `${Math.round(((base + i) / total) * 100)}%`;
      };
      let res; let coRes;
      try {
        ctx.store.setBulkImport(true);
        res = await addPack(ctx.store, plan.toAdd, tick(0));
        coRes = await addCompanies(ctx.store, coAdd, tick(plan.toAdd.length));
      } finally { wikiJob.running = false; ctx.store.setBulkImport(false); }
      res.failed.push(...coRes.failed);
      prog.innerHTML = `<div class="inline-note" style="border-left-color:var(--green)">Added ${res.added} people${coAdd.length ? ` and ${coRes.added} companies` : ''}.${res.failed.length ? ` Could not add ${res.failed.length}: ${res.failed.slice(0, 10).map(esc).join(', ')}.` : ''}</div>`;
      panel.querySelector('.wp-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="wp-done">Done</button>';
      panel.querySelector('#wp-done').addEventListener('click', () => onDone());
    });
  };
  paint();
}
