// Relatives and family cases (her asks, 2026-12-31: "include their family members
// to generate family cases", then "Everything Wikipedia lists").
// packs/wiki-families.json: { rel: [[qid, name, birth date or ""]], edges: [[a, b, kind]] }
// kind: "p" = a is the parent of b, "s" = spouses, "b" = siblings. Pulled once from
// Wikidata for the people in packs/wiki-people.json. Nothing is fetched online here.
//
// A family = people joined by parent and sibling links; a spouse joins the partner's
// family when the spouse has no family of their own in the list. Each family of two
// or more becomes ONE case, because a family tree lives inside one case:
//  - a member already in one of her own cases (more than one person in it, or not a
//    person case) is never moved: that case is the family's home;
//  - a member who only sits in People (alone in a person case) is moved in, with
//    everything attached to them;
//  - a relative not here yet is added there; a relative already here is linked.
// Left alone, and counted: Known people, families that span two of her own cases,
// families over 150 people, a relative whose name is already taken by someone else.
import { foldName, shelfOf, KNOWN } from './privacy.js';

const KIND = { p: 'parent', s: 'spouse', b: 'sibling' };
/** True while an add or a build is running: only one at a time (see openWikiPack). */
export const wikiJob = { running: false };
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

let famCache = null;
export async function loadFamilies() {
  if (!famCache) {
    const res = await fetch('packs/wiki-families.json');
    famCache = res.ok ? await res.json() : { rel: [], edges: [] };
  }
  return famCache;
}

/**
 * Work out what would be built. Pure: no database, nothing changed.
 * people: listAllPeople rows; cases: listCases rows; countByCase: Map(case id -> people in it).
 */
export function planFamilies(pack, people, cases, countByCase, { maxSize = 150, hasLink = () => false, taken = [] } = {}) {
  const caseById = new Map(cases.map((c) => [c.id, c]));
  const stats = { families: 0, newCases: 0, newPeople: 0, moved: 0, links: 0, giants: 0, spans: 0, nameTaken: 0, known: 0 };
  const isFixed = (p) => { const c = caseById.get(p.case_id); return !(c && c.kind === 'person' && (countByCase.get(p.case_id) || 0) <= 1); };

  // who can take part: existing public people with a Wikidata id, and relatives from the pack
  const node = new Map(); // qid -> { q, person } or { q, create: { n, b } }
  const byName = new Map();
  for (const p of people) { const k = foldName(p.display_name); if (!byName.has(k)) byName.set(k, p); }
  for (const p of people) {
    if (!p.wikidata_id || node.has(p.wikidata_id)) continue;
    if (!p.case_id || !caseById.has(p.case_id)) continue;
    if (shelfOf(p) === KNOWN) { stats.known += 1; continue; }
    node.set(p.wikidata_id, { q: p.wikidata_id, person: p });
  }
  // taken: everyone else (Fun & Zodiac people), never doubled and never moved
  for (const p of taken) { const k = foldName(p.display_name); if (!byName.has(k)) byName.set(k, p); }
  const hereQ = new Set([...people, ...taken].map((p) => p.wikidata_id).filter(Boolean));
  const takenNames = new Set();
  for (const [q, n, b] of pack.rel) {
    if (hereQ.has(q)) continue; // already here: taken above (or deliberately left out)
    const k = foldName(n);
    if (!k || byName.has(k) || takenNames.has(k)) { stats.nameTaken += 1; continue; }
    takenNames.add(k);
    node.set(q, { q, create: { n, b } });
  }

  // families: blood first, then spouses who have nobody else
  const par = new Map();
  const find = (x) => { let r = x; while (par.get(r) !== r) r = par.get(r); let c = x; while (par.get(c) !== r) { const nx = par.get(c); par.set(c, r); c = nx; } return r; };
  const size = new Map();
  const add = (x) => { if (!par.has(x)) { par.set(x, x); size.set(x, 1); } };
  const uni = (a, b) => { const ra = find(a); const rb = find(b); if (ra === rb) return; par.set(ra, rb); size.set(rb, size.get(ra) + size.get(rb)); };
  const edges = pack.edges.filter(([a, b]) => node.has(a) && node.has(b));
  for (const [a, b, t] of edges) { add(a); add(b); if (t !== 's') uni(a, b); }
  for (const [a, b, t] of edges) {
    if (t !== 's') continue;
    const ra = find(a); const rb = find(b);
    if (ra !== rb && (size.get(ra) === 1 || size.get(rb) === 1)) uni(a, b);
  }
  const groups = new Map();
  for (const q of par.keys()) { const r = find(q); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(q); }
  const edgesOf = new Map();
  for (const e of edges) { const ra = find(e[0]); if (ra !== find(e[1])) continue; if (!edgesOf.has(ra)) edgesOf.set(ra, []); edgesOf.get(ra).push(e); }

  const families = [];
  for (const [root, qs] of groups) {
    if (qs.length < 2) continue;
    const members = qs.map((q) => node.get(q));
    const existing = members.filter((m) => m.person);
    if (!existing.length) continue; // nobody of hers in it: nothing to attach to
    if (qs.length > maxSize) { stats.giants += 1; continue; }
    const fixedCases = new Set(existing.filter((m) => isFixed(m.person)).map((m) => m.person.case_id));
    if (fixedCases.size > 1) { stats.spans += 1; continue; }
    const home = fixedCases.size ? [...fixedCases][0] : null;
    // links already made (a second run) are left out; a family with nothing left to do is not listed
    const here = new Map(existing.filter((m) => home && m.person.case_id === home).map((m) => [m.q, m.person.id]));
    const edgeList = (edgesOf.get(root) || []).filter(([a, b, t]) => !(here.has(a) && here.has(b) && hasLink(home, here.get(a), here.get(b), KIND[t])));
    const fam = { home, name: `${existing[0].person.display_name} family`, members, edges: edgeList };
    if (!edgeList.length && !members.some((m) => m.create) && !existing.some((m) => m.person.case_id !== home)) continue;
    families.push(fam);
    stats.families += 1;
    if (!home) stats.newCases += 1;
    stats.newPeople += members.filter((m) => m.create).length;
    stats.moved += existing.filter((m) => m.person.case_id !== home).length;
    stats.links += fam.edges.length;
  }
  return { families, stats };
}

/** Build the planned families. */
export async function addFamilies(store, plan, onProgress = () => {}) {
  let done = 0; const failed = [];
  for (const fam of plan.families) {
    try {
      const home = fam.home || (await store.createCase({ name: fam.name, kind: 'family', shelf: 'celebrity' })).id;
      const idOf = new Map();
      for (const m of fam.members) {
        if (m.person) {
          if (m.person.case_id !== home) await store.moveCaseInto(home, m.person.case_id);
          idOf.set(m.q, m.person.id);
        } else {
          const p = await store.createPerson({
            case_id: home, kind: 'person', display_name: m.create.n, wikidata_id: m.q,
            birth_date: m.create.b || null, birth_precision: m.create.b ? 'day' : 'unknown',
            notes: `Wikidata https://www.wikidata.org/wiki/${m.q}`,
          });
          idOf.set(m.q, p.id);
        }
      }
      for (const [a, b, t] of fam.edges) {
        const A = idOf.get(a); const B = idOf.get(b);
        if (!A || !B || store.relationshipExists(home, A, B, KIND[t])) continue;
        await store.upsertRelationship({ case_id: home, a_id: A, b_id: B, kind: KIND[t], confidence: 90, confirmed: 1, notes: 'Wikidata' });
      }
    } catch (e) { failed.push(fam.name); }
    done += 1;
    if (done % 10 === 0 || done === plan.families.length) { onProgress(done, plan.families.length); await new Promise((res) => setTimeout(res, 0)); }
  }
  return { built: plan.families.length - failed.length, failed };
}

/** The second panel under "From Wikipedia": the counts, then one button. */
export async function renderFamiliesPanel(panel, ctx, onDone) {
  panel.innerHTML = '<div class="wp-note">Working out the families.</div>';
  // people added twice come out first, or one copy would move into the family and one stay behind
  let dbl = { removed: 0 };
  try { dbl = await ctx.store.removePackDoubles({ dryRun: true }); } catch (e) { /* the count is a help, not a gate */ }
  if (dbl.removed) {
    panel.innerHTML = `
      <div class="panel-title">People added twice</div>
      <div class="wp-note"><b>${dbl.removed}</b> people from the Wikipedia list are here twice. The second copy is empty (nothing attached to it). Remove the empty copies, then the families can be built.</div>
      <div class="row wrap" style="gap:8px"><button class="btn btn-primary btn-sm" id="wf-dbl">Remove ${dbl.removed} empty copies</button></div>`;
    panel.querySelector('#wf-dbl').addEventListener('click', async (e) => {
      if (wikiJob.running) return;
      wikiJob.running = true; e.target.disabled = true; e.target.textContent = 'Removing';
      try { ctx.store.setBulkImport(true); await ctx.store.removePackDoubles(); } finally { wikiJob.running = false; ctx.store.setBulkImport(false); }
      renderFamiliesPanel(panel, ctx, onDone);
    });
    return;
  }
  let plan;
  const compute = async () => {
    const pack = await loadFamilies();
    return planFamilies(pack, await ctx.store.listAllPeople(), await ctx.store.listCases(), ctx.store.peopleCountByCase(), { hasLink: ctx.store.relationshipExists, taken: ctx.store.listPeopleKeys() });
  };
  try { plan = await compute(); } catch (e) { panel.innerHTML = `<div class="inline-note">${esc(e.message)}</div>`; return; }
  const s = plan.stats;
  const left = [
    s.giants ? `${s.giants} very large families (over 150 people)` : '',
    s.spans ? `${s.spans} that span two of your own cases` : '',
    s.nameTaken ? `${s.nameTaken} relatives whose name is already taken` : '',
  ].filter(Boolean);
  panel.innerHTML = `
    <div class="panel-title">Relatives and family cases</div>
    <div class="wp-note">Add the people above first. Each family of two or more becomes one family case with its tree. People who only sit in People move into their family case with everything attached. People in your own cases are never moved: relatives are added there. Known people are never touched.</div>
    <div class="wp-fam-counts"><span><b>${s.families}</b> families</span><span><b>${s.newCases}</b> new family cases</span><span><b>${s.newPeople}</b> relatives to add</span><span><b>${s.moved}</b> people to move in</span><span><b>${s.links}</b> family links</span></div>
    ${left.length ? `<div class="wp-note">Left alone: ${left.join(', ')}.</div>` : ''}
    <div class="row wrap wp-fam-actions" style="gap:8px"><button class="btn btn-primary btn-sm" id="wf-go"${s.families ? '' : ' disabled'}>Build ${s.families} families</button></div>
    <div class="wp-fam-progress"></div>`;
  panel.querySelector('#wf-go').addEventListener('click', async () => {
    const prog = panel.querySelector('.wp-fam-progress');
    if (wikiJob.running) return;
    wikiJob.running = true;
    panel.querySelector('#wf-go').disabled = true;
    prog.innerHTML = '<div class="pt-now mono"></div><div class="pt-bar"><i></i></div>';
    let res;
    try { ctx.store.setBulkImport(true); res = await addFamilies(ctx.store, plan, (i, n) => {
      prog.querySelector('.pt-now').textContent = `${i} of ${n} families`;
      prog.querySelector('.pt-bar i').style.width = `${Math.round((i / n) * 100)}%`;
    }); } finally { wikiJob.running = false; ctx.store.setBulkImport(false); }
    prog.innerHTML = `<div class="inline-note" style="border-left-color:var(--green)">Built ${res.built} families.${res.failed.length ? ` Could not build ${res.failed.length}: ${res.failed.slice(0, 8).map(esc).join(', ')}.` : ''}</div>`;
    panel.querySelector('.wp-fam-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="wf-done">Done</button>';
    panel.querySelector('#wf-done').addEventListener('click', () => onDone());
  });
}
