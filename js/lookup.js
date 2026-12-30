// Wikipedia / Wikidata lookup — the app's first third-party read (her rule
// change, 2026-09-02: read-only public lookups, user-triggered, nothing sent
// but the name). Facts never touch a profile directly: each becomes a
// drafted claim in Review citing its Wikidata property, and one Wikipedia
// evidence item is linked to the person so the citation exists regardless.

import { looksHurried } from './names.js';
import { assertPublicUrl, assertPublicPerson } from './privacy.js';

const WD = 'https://www.wikidata.org/w/api.php';
const WP_SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary/';

const P = {
  birth: 'P569', death: 'P570', birthPlace: 'P19', citizenship: 'P27', gender: 'P21', spouse: 'P26', occupation: 'P106',
  // "maximum info… all categories of life and work" (her synth22, 2026-09-28)
  birthName: 'P1477', nobleTitle: 'P97', deathPlace: 'P20', deathManner: 'P1196',
};
// relatives (her ask, 2026-09-03): each arrives as one claim — accept it and
// the person AND the relationship exist. Godchildren are recorded on the
// child's side in Wikidata, so they need the reverse query below.
const REL = { father: 'P22', mother: 'P25', sibling: 'P3373', child: 'P40', godparent: 'P1290', spouse: 'P26' };
export const SPARQL = 'https://query.wikidata.org/sparql';

// Wikidata gives country names; a nationality field reads better as a demonym
const DEMONYM = {
  'United States of America': 'American', 'United States': 'American', 'United Kingdom': 'British', 'England': 'English', 'Scotland': 'Scottish', 'Wales': 'Welsh', 'Australia': 'Australian', 'Mexico': 'Mexican',
  'France': 'French', 'Germany': 'German', 'Italy': 'Italian', 'Spain': 'Spanish', 'Canada': 'Canadian', 'Russia': 'Russian',
  'China': 'Chinese', 'Japan': 'Japanese', 'India': 'Indian', 'Brazil': 'Brazilian', 'Ireland': 'Irish', 'New Zealand': 'New Zealander',
  'Netherlands': 'Dutch', 'Sweden': 'Swedish', 'Norway': 'Norwegian', 'Denmark': 'Danish', 'Poland': 'Polish', 'Greece': 'Greek',
  'Portugal': 'Portuguese', 'Argentina': 'Argentine', 'South Korea': 'Korean', 'Vietnam': 'Vietnamese', 'Philippines': 'Filipino',
  'Turkey': 'Turkish', 'Israel': 'Israeli', 'Egypt': 'Egyptian', 'South Africa': 'South African', 'Kingdom of England': 'English',
  'Kingdom of Great Britain': 'British', 'Kingdom of France': 'French', 'Russian Empire': 'Russian', 'Soviet Union': 'Soviet',
};

/**
 * True when a name is still eligible for Wikidata's own spelling — either
 * it looks hurried right now (see names.js), or it did when it was FIRST
 * typed and the app's own capitaliser cased it since (person.
 * name_needs_formatting, set at the typed-name chokepoint and cleared the
 * moment Wikidata's label lands, 2026-09-13). Without the second half,
 * "jk rowling" would arrive here already as "Jk Rowling" — properly
 * capitalised-looking, mixed case — and a lookup could never correct it to
 * "J. K. Rowling" as she asked.
 */
function looksUnformatted(nameOrPerson) {
  if (nameOrPerson && typeof nameOrPerson === 'object') {
    return looksHurried(nameOrPerson.display_name) || !!nameOrPerson.name_needs_formatting;
  }
  return looksHurried(nameOrPerson);
}

export async function getJSON(url) {
  assertPublicUrl(url); // Known people are never looked up online (privacy.js)
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Lookup failed (${res.status})`);
  return res.json();
}

/** Name → short list of candidate people to choose from. */
export async function searchPeople(name) {
  const q = String(name || '').trim();
  if (!q) return [];
  const data = await getJSON(`${WD}?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&type=item&limit=6&format=json&origin=*`);
  return (data.search || []).map((s) => ({ id: s.id, label: s.label, description: s.description || '' }));
}

// "+1966-09-02T00:00:00Z" + precision 11/10/9 → honest {date, precision, year}
function parseWdTime(v) {
  if (!v || !v.time) return null;
  const m = v.time.match(/^([+-])(\d{4,})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const year = parseInt(m[2], 10) * (m[1] === '-' ? -1 : 1);
  if (v.precision >= 11 && m[3] !== '00' && m[4] !== '00') return { date: `${m[2]}-${m[3]}-${m[4]}`, precision: 'day', year };
  if (v.precision === 10 && m[3] !== '00') return { date: `${m[2]}-${m[3]}-01`, precision: 'month', year };
  return { date: null, precision: 'year', year };
}

function values(claims, prop) {
  const usable = (claims[prop] || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak && c.mainsnak.datavalue);
  // Wikidata marks the statement it considers current as "preferred"; when
  // any exist, the normal-rank ones are superseded and must not be read
  // (review, 2026-09-03: a corrected birth date could lose to the old one)
  const preferred = usable.filter((c) => c.rank === 'preferred');
  return (preferred.length ? preferred : usable).map((c) => c.mainsnak.datavalue.value);
}

// a parsed Wikidata time -> the schema's ISO text, year-precision synthesized
// as "YYYY-01-01" (the same "day is a placeholder" convention the tree's own
// hand-typed "m. 2005" already uses — see renderEditMarriageYear)
function wdTimeToISO(parsed) {
  if (!parsed) return null;
  if (parsed.date) return parsed.date;
  if (parsed.year) return `${String(parsed.year).padStart(4, '0')}-01-01`;
  return null;
}

// when a marriage started/ended lives as a QUALIFIER on the P26 (spouse)
// claim itself — P580 start time, P582 end time — not as its own statement,
// so it needs the claim's own qualifiers block, never just values()'s bare
// mainsnak (her ask, 2026-09-24: "i want the retrieval of info from
// wikipedia to be more extensive" — until now a relationship's start/end
// date was never pulled from Wikidata at all, only ever hand-typed into the
// tree's "m. 2005" tap target). Keyed by spouse qid; a remarriage to the
// same person would carry two P26 claims for that qid — keeps the earliest
// start, since this file draws one relationship per pair, not one per marriage.
function spouseDatesFromClaims(claims) {
  const out = {};
  for (const c of (claims[P.spouse] || [])) {
    if (c.rank === 'deprecated' || !c.mainsnak || !c.mainsnak.datavalue) continue;
    const id = c.mainsnak.datavalue.value && c.mainsnak.datavalue.value.id;
    if (!id) continue;
    const q = c.qualifiers || {};
    const start = q.P580 && q.P580[0] && q.P580[0].datavalue ? parseWdTime(q.P580[0].datavalue.value) : null;
    const end = q.P582 && q.P582[0] && q.P582[0].datavalue ? parseWdTime(q.P582[0].datavalue.value) : null;
    if (!start && !end) continue;
    if (!out[id] || (start && (!out[id].start || wdTimeToISO(start) < wdTimeToISO(out[id].start)))) out[id] = { start, end };
  }
  return out;
}

// a growing share of items (J. K. Rowling's own among them) carry their
// label only under "mul" — the same name in every language, so Wikidata
// stops duplicating it per-language — never under "en" at all (2026-09-04,
// the reason a lookup's own subject came back unlabelled)
function pickLabel(labelsObj, fallbackId) {
  if (!labelsObj) return fallbackId;
  return (labelsObj.en && labelsObj.en.value) || (labelsObj.mul && labelsObj.mul.value) || fallbackId;
}

/** One Wikidata item → the facts we know how to draft, labels resolved. */
export async function fetchProfile(qid) {
  const data = await getJSON(`${WD}?action=wbgetentities&ids=${qid}&props=claims|sitelinks|labels|descriptions&languages=en|mul&format=json&origin=*`);
  const ent = data.entities && data.entities[qid];
  if (!ent || ent.missing !== undefined) throw new Error('That record could not be read.');
  const claims = ent.claims || {};
  const ids = new Set();
  const idOf = (v) => v && v.id;
  const birthPlaceId = idOf(values(claims, P.birthPlace)[0]);
  const genderId = idOf(values(claims, P.gender)[0]);
  const citizenIds = values(claims, P.citizenship).map(idOf).filter(Boolean);
  const spouseIds = values(claims, P.spouse).map(idOf).filter(Boolean);
  const spouseDates = spouseDatesFromClaims(claims);
  const occupationIds = values(claims, P.occupation).map(idOf).filter(Boolean).slice(0, 4);
  const nobleTitleId = idOf(values(claims, P.nobleTitle)[0]);
  const deathPlaceId = idOf(values(claims, P.deathPlace)[0]);
  const deathMannerId = idOf(values(claims, P.deathManner)[0]);
  // P1477 (birth name) is a plain string (monolingual text), not an item —
  // no label lookup needed, unlike everything else here
  const birthNameVal = values(claims, P.birthName)[0];
  const birthName = birthNameVal && birthNameVal.text ? birthNameVal.text : null;
  [birthPlaceId, genderId, ...citizenIds, ...spouseIds, ...occupationIds, nobleTitleId, deathPlaceId, deathMannerId].filter(Boolean).forEach((id) => ids.add(id));

  // relatives by role, straight off the item
  const relRefs = [];
  for (const [role, prop] of Object.entries(REL)) {
    for (const v of values(claims, prop)) { const id = idOf(v); if (id && !relRefs.some((r) => r.qid === id && r.role === role)) relRefs.push({ qid: id, role }); }
  }
  // godchildren: the child's item names the godparent, so ask the other way round
  try {
    const sq = await getJSON(`${SPARQL}?format=json&query=${encodeURIComponent(`SELECT ?c WHERE { ?c wdt:P1290 wd:${qid} } LIMIT 50`)}`);
    for (const b of (sq.results && sq.results.bindings) || []) {
      const m = /Q\d+$/.exec(b.c && b.c.value || '');
      if (m && !relRefs.some((r) => r.qid === m[0] && r.role === 'godchild')) relRefs.push({ qid: m[0], role: 'godchild' });
    }
  } catch (_) { /* the query service is optional; everything else still works */ }
  relRefs.forEach((r) => ids.add(r.qid));

  const labels = {};
  const relClaims = {};
  const idList = [...ids];
  for (let i = 0; i < idList.length; i += 50) {
    const chunk = idList.slice(i, i + 50);
    const ld = await getJSON(`${WD}?action=wbgetentities&ids=${chunk.join('|')}&props=labels|claims&languages=en|mul&format=json&origin=*`);
    for (const [id, e] of Object.entries(ld.entities || {})) {
      labels[id] = pickLabel(e.labels, id);
      relClaims[id] = e.claims || {};
    }
  }
  const L = (id) => (id ? labels[id] || id : null);

  const wikiTitle = ent.sitelinks && ent.sitelinks.enwiki ? ent.sitelinks.enwiki.title : null;
  let summary = null, wikiUrl = null, photoUrl = null;
  if (wikiTitle) {
    try {
      const s = await getJSON(WP_SUMMARY + encodeURIComponent(wikiTitle));
      // A "notable relative" item often has no standalone article — English
      // Wikipedia redirects it straight to the more famous person's own page
      // (Andrea Finlay's own item sitelinks to "Andrea Swift", which
      // redirects to "Taylor Swift"). The REST summary API silently follows
      // that redirect and returns the DESTINATION page's own url, photo and
      // description — found live, 2026-09-27: "Insert family" gave Taylor
      // Swift's mother, father AND spouse her exact MTV VMAs photo (and a
      // Wikipedia citation link reading "wiki/Taylor_Swift" on THEIR OWN
      // profile) because all three of their Wikipedia links redirect to
      // her article. s.wikibase_item is the QID of whichever page the
      // redirect actually landed on; when it isn't the item just asked
      // about, that page is about someone else — its photo and description
      // are dropped, and the link stays the ORIGINAL requested title (which
      // still genuinely redirects there in a browser) rather than the
      // resolved destination, so the citation reads as this person's own
      // Wikipedia coverage, not as a link to someone else's article.
      const redirectedElsewhere = s.wikibase_item && s.wikibase_item !== qid;
      wikiUrl = redirectedElsewhere
        ? `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}`
        : (s.content_urls && s.content_urls.desktop && s.content_urls.desktop.page) || `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}`;
      if (!redirectedElsewhere) {
        summary = s.extract || null;
        const src = (s.originalimage && s.originalimage.source) || (s.thumbnail && s.thumbnail.source) || null;
        photoUrl = src ? src.replace(/\/(\d+)px-/, '/640px-') : null;
      }
    } catch (_) { wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}`; }
  }

  return {
    qid,
    label: pickLabel(ent.labels, qid),
    description: ent.descriptions && ent.descriptions.en ? ent.descriptions.en.value : '',
    wikidataUrl: `https://www.wikidata.org/wiki/${qid}`,
    wikiUrl, summary, photoUrl,
    birth: parseWdTime(values(claims, P.birth)[0]),
    death: parseWdTime(values(claims, P.death)[0]),
    birthPlace: L(birthPlaceId),
    gender: L(genderId),
    nationality: citizenIds.map((id) => DEMONYM[L(id)] || L(id)).filter((v, i, a) => a.indexOf(v) === i),
    spouses: spouseIds.map((id) => ({ qid: id, name: L(id) })),
    relatives: relRefs.map((r) => ({
      qid: r.qid, role: r.role, name: L(r.qid),
      birth: parseWdTime(values(relClaims[r.qid] || {}, P.birth)[0]),
      death: parseWdTime(values(relClaims[r.qid] || {}, P.death)[0]),
      marriageStart: r.role === 'spouse' && spouseDates[r.qid] ? spouseDates[r.qid].start : null,
      marriageEnd: r.role === 'spouse' && spouseDates[r.qid] ? spouseDates[r.qid].end : null,
    })),
    occupations: occupationIds.map(L),
    birthName, nobleTitle: L(nobleTitleId), deathPlace: L(deathPlaceId), deathManner: L(deathMannerId),
  };
}

const COMMONS = 'https://commons.wikimedia.org/w/api.php';

// EXIF-style "2019:05:01 12:00:00", a plain ISO date, or just a bare year in
// some free-text caption — Commons' own extmetadata is inconsistent, so this
// takes whatever precision it can actually find rather than guessing the rest.
function parseCommonsDate(raw) {
  if (!raw) return null;
  const s = String(raw);
  let m = s.match(/(\d{4})[-:](\d{2})[-:](\d{2})/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, precision: 'day' };
  m = s.match(/(\d{4})[-:](\d{2})/);
  if (m) return { date: `${m[1]}-${m[2]}-01`, precision: 'month' };
  m = s.match(/\b(\d{4})\b/);
  if (m) return { date: `${m[1]}-01-01`, precision: 'year' };
  return null;
}

/** The person's own Commons category, from Wikidata's P373 claim, or their commons sitelink as a fallback. */
async function commonsCategoryFor(qid) {
  const data = await getJSON(`${WD}?action=wbgetentities&ids=${qid}&props=claims|sitelinks&sitefilter=commonswiki&format=json&origin=*`);
  const ent = data.entities && data.entities[qid];
  if (!ent || ent.missing !== undefined) return null;
  const claims = ent.claims || {};
  const p373 = values(claims, 'P373');
  if (p373.length) return String(p373[0]);
  const site = ent.sitelinks && ent.sitelinks.commonswiki ? ent.sitelinks.commonswiki.title : null;
  return site ? site.replace(/^Category:/, '') : null;
}

async function commonsCategoryMembers(categoryTitle, type, limit) {
  const cat = categoryTitle.replace(/^Category:/, '');
  const url = `${COMMONS}?action=query&generator=categorymembers&gcmtitle=${encodeURIComponent(`Category:${cat}`)}&gcmtype=${type}&gcmlimit=${limit}&prop=imageinfo&iiprop=url|extmetadata&format=json&origin=*`;
  const data = await getJSON(url);
  return data.query && data.query.pages ? Object.values(data.query.pages) : [];
}

/**
 * Best-effort fashion-photo pull for a well-documented public figure (her
 * ask, 2026-09-26): Wikimedia Commons often organises a famous person's own
 * photos under their root category, sometimes split into "<Name> in <year>"
 * sub-categories — royals and A-list celebrities usually have this, most
 * other people have no Commons category at all, in which case this returns
 * no photos and the Fashion gallery falls back to adding them by hand. A
 * one-level crawl (root category's own files, plus each direct sub-
 * category's files), capped so one pull can never flood the gallery with
 * hundreds of near-duplicate press photos. Read-only — returns candidates;
 * the caller downloads and stores whichever ones it wants.
 */
export async function fetchStylePhotos(qid, { maxImages = 40, maxSubcats = 15 } = {}) {
  const category = await commonsCategoryFor(qid);
  if (!category) return { category: null, photos: [] };
  const photos = [];
  const seen = new Set();
  const addFilePages = (pages) => {
    for (const pg of pages) {
      const info = pg && pg.imageinfo && pg.imageinfo[0];
      // Commons' own imageinfo URLs carry a trailing "?utm_source=…" query
      // string — an extension test anchored to end-of-string never matches
      // a real file here, found live testing this against a real category
      // (Elizabeth II's own, which returned 0 photos before this fix despite
      // having a dozen usable ones)
      if (!info || !info.url || seen.has(info.url) || !/\.(jpe?g|png|webp)(\?|$)/i.test(info.url)) continue;
      seen.add(info.url);
      const parsed = parseCommonsDate(info.extmetadata && info.extmetadata.DateTimeOriginal && info.extmetadata.DateTimeOriginal.value);
      photos.push({
        url: info.url,
        sourceUrl: pg.title ? `https://commons.wikimedia.org/wiki/${encodeURIComponent(pg.title)}` : info.url,
        date: parsed ? parsed.date : null,
        datePrecision: parsed ? parsed.precision : 'unknown',
      });
    }
  };
  try {
    addFilePages(await commonsCategoryMembers(category, 'file', 50));
    if (photos.length < maxImages) {
      const subcats = await commonsCategoryMembers(category, 'subcat', maxSubcats);
      for (const sc of subcats) {
        if (photos.length >= maxImages || !sc.title) continue;
        addFilePages(await commonsCategoryMembers(sc.title, 'file', 20));
      }
    }
  } catch (_) { /* Commons unreachable, or the category doesn't exist — best effort */ }
  return { category, photos: photos.slice(0, maxImages) };
}

/**
 * People › Animals' body picker (her pick, 2026-12-06): every picture in the
 * person's Commons category (and a few of its sub-categories), tallest first,
 * since a full-length picture is taller than it is wide. Candidates only, for
 * her to choose from: an automatic pick by shape and file name got 3 of 11
 * wrong on her Rat people (another man called Potter, a husband, wax figures
 * share a category too). `thumb` is the API's own 480px rendering.
 */
export async function fetchTallPhotos(qid, { maxSubcats = 8, max = 36 } = {}) {
  const category = await commonsCategoryFor(qid);
  if (!category) return [];
  const members = async (title, type, limit) => {
    const cat = title.replace(/^Category:/, '');
    const data = await getJSON(`${COMMONS}?action=query&generator=categorymembers&gcmtitle=${encodeURIComponent(`Category:${cat}`)}&gcmtype=${type}&gcmlimit=${limit}&prop=imageinfo&iiprop=url|size&iiurlwidth=480&format=json&origin=*`);
    return data.query && data.query.pages ? Object.values(data.query.pages) : [];
  };
  const list = [];
  const seen = new Set();
  const take = (pages) => {
    for (const pg of pages) {
      const i = pg && pg.imageinfo && pg.imageinfo[0];
      if (!i || !i.url || !i.width || !i.height || seen.has(i.url) || !/\.(jpe?g|png|webp)(\?|$)/i.test(i.url)) continue;
      seen.add(i.url);
      list.push({ thumb: i.thumburl || i.url, ratio: i.height / i.width, sourceUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(pg.title)}` });
    }
  };
  take(await members(category, 'file', 50));
  if (list.length < 24) {
    for (const sc of await members(category, 'subcat', maxSubcats)) {
      if (list.length >= max * 2) break;
      if (sc.title) take(await members(sc.title, 'file', 20));
    }
  }
  return list.sort((a, b) => b.ratio - a.ratio).slice(0, max);
}

/** Download a remote picture into the asset store and set it as the person's photo. */
export async function savePhotoFromUrl(store, personId, url) {
  if (!url) return false;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const { compressImage, queueUpload, flushUploads } = await import('./assets.js');
    const file = await compressImage(new File([blob], 'wikipedia.jpg', { type: blob.type || 'image/jpeg' }));
    const meta = await store.storeEvidenceFile(file);
    await store.updatePerson(personId, { photo_path: meta.file_path, photo_url: url });
    queueUpload(meta.file_path, meta.mime);
    flushUploads();
    return true;
  } catch (_) {
    await store.updatePerson(personId, { photo_url: url }); // remote fallback, rendered live
    return false;
  }
}

/**
 * The poster's "picture of the thing" (2026-09-13): a bare Wikidata item's
 * own picture — the place, school or award a life event points at, not a
 * person. Same Wikipedia-lead-image trick as fetchProfile (a sitelink, then
 * its REST summary's lead image), without pulling everything else a full
 * profile reads. Unlike fetchProfile, this keeps the API's own thumbnail
 * size instead of asking Commons to render a new 640px variant on the fly —
 * a poster picture only ever shows at 44px, and a batch of many events each
 * requesting a fresh on-demand resize concurrently was tripping Commons'
 * thumbnail scaler (some sizes 404 under that concurrent load, others don't).
 */
export async function fetchItemPhoto(qid) {
  const data = await getJSON(`${WD}?action=wbgetentities&ids=${qid}&props=sitelinks|labels&languages=en|mul&format=json&origin=*`);
  const ent = data.entities && data.entities[qid];
  if (!ent || ent.missing !== undefined) return { label: null, photoUrl: null };
  const label = pickLabel(ent.labels, qid);
  const wikiTitle = ent.sitelinks && ent.sitelinks.enwiki ? ent.sitelinks.enwiki.title : null;
  if (!wikiTitle) return { label, photoUrl: null };
  try {
    const s = await getJSON(WP_SUMMARY + encodeURIComponent(wikiTitle));
    const photoUrl = (s.thumbnail && s.thumbnail.source) || (s.originalimage && s.originalimage.source) || null;
    return { label, photoUrl };
  } catch (_) {
    return { label, photoUrl: null };
  }
}

/** Download a remote picture into the asset store and set it as an event's photo — same pipeline as savePhotoFromUrl, landing on the event row instead. */
export async function saveEventPhotoFromUrl(store, eventId, url) {
  if (!url) return false;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const { compressImage, queueUpload, flushUploads } = await import('./assets.js');
    const file = await compressImage(new File([blob], 'wikipedia.jpg', { type: blob.type || 'image/jpeg' }));
    const meta = await store.storeEvidenceFile(file);
    await store.updateEvent(eventId, { photo_path: meta.file_path, photo_url: url });
    queueUpload(meta.file_path, meta.mime);
    flushUploads();
    return true;
  } catch (_) {
    await store.updateEvent(eventId, { photo_url: url });
    return false;
  }
}

/** One "Wikipedia: <name>" evidence item per article per case, linked to the person. */
async function ensureWikipediaEvidence(store, caseId, personId, facts) {
  const sources = await store.listSources();
  let src = sources.find((s) => s.name === 'Wikipedia');
  if (!src) src = await store.createSource({ name: 'Wikipedia', kind: 'secondary', agenda_note: 'Crowd-edited encyclopaedia; check the article\'s own citations for anything contested.' });
  const url = facts.wikiUrl || facts.wikidataUrl;
  let ev = (await store.listEvidence(caseId)).find((e) => !e.deleted_at && e.original_url === url && /^Wikipedia:/.test(e.title || ''));
  if (!ev) {
    ev = await store.createEvidence({
      case_id: caseId, type: 'document', title: `Wikipedia: ${facts.label}`, source_id: src.id,
      original_url: url, verification: 'single',
      notes: [facts.description, facts.summary].filter(Boolean).join('\n\n') || null,
      dated: new Date().toISOString().slice(0, 10),
    });
  }
  const links = await store.listLinksForTarget('person', personId);
  if (!links.some((l) => l.evidence_id === ev.id)) {
    await store.linkEvidence({ evidence_id: ev.id, target_type: 'person', target_id: personId, note: 'from lookup' });
  }
  return ev;
}

const ROLE_PROP_ALL = { father: 'P22', mother: 'P25', sibling: 'P3373', child: 'P40', spouse: 'P26', godparent: 'P1290', godchild: 'P1290, reverse' };
// [kind, a, b] for a relative of `subject` — for parent/godparent, A is the parent/godparent of B
function directedRelationship(role, subject, other) {
  return ({
    father: ['parent', other, subject], mother: ['parent', other, subject], child: ['parent', subject, other],
    sibling: ['sibling', subject, other], spouse: ['spouse', subject, other],
    godparent: ['godparent', other, subject], godchild: ['godparent', subject, other],
  })[role] || ['associate', subject, other];
}

/**
 * "Insert family" (her ask, 2026-09-03 — straight in, no Review): every
 * direct relative on the Wikidata item becomes a person in the case (or is
 * matched to the person already there by name), gets the relationship,
 * and — for anyone new or still bare — their own profile: dates,
 * birthplace, nationality, gender, occupation, picture, and their
 * Wikipedia article linked as evidence. Every applied fact is recorded as
 * an accepted claim citing its Wikidata property, so the audit trail is
 * the same as if she had accepted each one in Review.
 */
export async function insertFamily(store, caseId, personId, qid, onProgress = () => {}) {
  onProgress('Reading the family…');
  const facts = await fetchProfile(qid);
  const relatives = (facts.relatives || []).filter((r) => r.name && !/^Q\d+$/.test(r.name));
  const people = await store.listPeople(caseId);
  const byName = (n) => people.find((p) => p.display_name.trim().toLowerCase() === n.trim().toLowerCase());
  // the subject is this item from now on ONLY when this record plausibly
  // IS them — Insert Family is also used to graft a different public
  // figure's family onto an unrelated profile (found live, 2026-09-18: a
  // fictional case's own anchor silently inherited an unrelated searched
  // celebrity's wikidata_id, then its death date, gender and photo, purely
  // because the anchor had no wikidata_id yet — this qid is someone whose
  // FAMILY she wants, not necessarily who she is, so both the identity
  // link and the demographic backfill are gated on the same check)
  const subject = await store.getPerson(personId);
  const looksLikeSelf = subject && facts.label && subject.display_name.trim().toLowerCase() === facts.label.trim().toLowerCase();
  if (subject && !subject.wikidata_id && looksLikeSelf) await store.updatePerson(personId, { wikidata_id: qid });
  // she flagged (ask28, 2026-09-18) that the profile she's importing family
  // FOR can stay half-blank even though the same Wikidata item that supplies
  // the relatives also has her own dates/birthplace/nationality/gender —
  // backfill the anchor the same way each relative gets filled below
  if (looksLikeSelf) {
    try { await fillFromWikidata(store, caseId, personId, qid); } catch (e) { /* leave blanks if Wikidata has nothing usable here */ }
  }
  const result = { created: [], linked: [], relationships: 0, pictures: 0, failed: [], total: relatives.length };
  let i = 0;
  for (const rel of relatives) {
    i += 1;
    onProgress(`${i} of ${relatives.length} — ${rel.name}`);
    // the same Wikidata item first (a name can be spelt many ways — "Henry
    // VIII" and "Henry VIII of England" became two kings), the name second
    let person = store.findPersonByWikidata(caseId, rel.qid) || byName(rel.name);
    const existed = !!person;
    if (!person) {
      person = await store.createPerson({ case_id: caseId, kind: 'person', display_name: rel.name, ...dateFields(rel.birth, rel.death), wikidata_id: rel.qid, notes: `Wikidata https://www.wikidata.org/wiki/${rel.qid}` });
      people.push(person);
      result.created.push(rel.name);
    } else {
      if (!person.wikidata_id) { await store.updatePerson(person.id, { wikidata_id: rel.qid }); person.wikidata_id = rel.qid; }
      result.linked.push(rel.name);
    }
    const cite = (prop) => `Source: Wikidata ${facts.wikidataUrl} (${prop})${facts.wikiUrl ? ` · Wikipedia ${facts.wikiUrl}` : ''}`;
    const [kind, a, b] = directedRelationship(rel.role, personId, person.id);
    if (!store.relationshipExists(caseId, a, b, kind)) {
      const relPatch = { case_id: caseId, a_id: a, b_id: b, kind, confidence: 70, confirmed: 0, notes: cite(ROLE_PROP_ALL[rel.role] || '') };
      // the marriage's own start/end, read straight off Wikidata's P26
      // qualifiers above — she no longer has to hand-type "m. 2005" for
      // every couple a lookup already knows the year of
      if (kind === 'spouse') {
        const start = wdTimeToISO(rel.marriageStart);
        const end = wdTimeToISO(rel.marriageEnd);
        if (start) relPatch.start_date = start;
        if (end) relPatch.end_date = end;
      }
      await store.upsertRelationship(relPatch);
      result.relationships += 1;
    }
    await store.createAcceptedClaim({ case_id: caseId, target_type: 'case', target_id: caseId, field: 'relative', value: { display_name: rel.name, qid: rel.qid, role: rel.role, of: personId, birth: rel.birth || null, death: rel.death || null }, origin: 'lookup', rationale: cite(ROLE_PROP_ALL[rel.role] || '') });

    // their own profile — skipped when the case already holds a filled-in person
    if (existed && (person.birth_place || person.photo_path || person.nationality)) continue;
    try {
      const { picture } = await fillFromWikidata(store, caseId, person.id, rel.qid);
      if (picture) result.pictures += 1;
    } catch (e) {
      result.failed.push(rel.name);
    }
  }
  return result;
}

// Wikidata's honest date shape → the person columns (no day/month invented)
function dateFields(b, d) {
  return {
    birth_date: b && (b.precision === 'day' || b.precision === 'month') ? b.date : null,
    birth_precision: b ? b.precision : 'unknown',
    birth_year_min: b && b.precision === 'year' ? b.year : null, birth_year_max: b && b.precision === 'year' ? b.year : null,
    death_date: d && d.precision === 'day' ? d.date : null, death_precision: d && d.precision === 'day' ? 'day' : 'unknown',
  };
}

/**
 * Fill one person straight from their Wikidata item — dates, birthplace,
 * nationality, gender, occupation, picture, and their Wikipedia article
 * linked as evidence — touching only fields still blank, every applied
 * fact recorded as an accepted claim citing its property. Shared by Insert
 * family and the family page's batch add.
 */
export async function fillFromWikidata(store, caseId, personId, qid) {
  // she chose this Wikidata item for this person, so it is a public figure: a
  // case not sorted yet becomes Celebrity; one she marked Known is refused
  const own0 = await store.getPerson(personId);
  const cs = own0 && own0.case_id ? await store.getCase(own0.case_id) : null;
  if (cs && cs.shelf === 'known') throw new Error('Known people are never looked up online. Mark them Celebrity first.');
  if (cs && !cs.shelf) await store.promoteCaseIfAllPublic(cs.id, personId); // only when everyone in the case has a Wikidata link
  const f = await fetchProfile(qid);
  const own = (prop) => `Source: Wikidata ${f.wikidataUrl} (${prop})${f.wikiUrl ? ` · Wikipedia ${f.wikiUrl}` : ''}`;
  const patch = {};
  const applied = [];
  const fresh = await store.getPerson(personId);
  // a name typed in a hurry ("jk rowling") gets Wikidata's own spelling —
  // an already-cased name that's just shorter ("Henry VIII", "King Charles")
  // is a deliberate choice and stays untouched (her ask, 2026-09-04)
  if (f.label && f.label !== fresh.display_name && looksUnformatted(fresh)) { patch.display_name = f.label; patch.name_needs_formatting = 0; applied.push(['display_name', f.label, 'label']); }
  if (f.birth && !fresh.birth_date && !fresh.birth_year_min) { Object.assign(patch, dateFields(f.birth, null), { death_date: fresh.death_date, death_precision: fresh.death_precision }); applied.push(['birth', f.birth, P.birth]); }
  if (f.death && f.death.precision === 'day' && !fresh.death_date) { patch.death_date = f.death.date; patch.death_precision = 'day'; applied.push(['death', f.death, P.death]); }
  if (f.birthPlace && !fresh.birth_place) { patch.birth_place = f.birthPlace; applied.push(['birth_place', f.birthPlace, P.birthPlace]); }
  if (f.nationality.length && !fresh.nationality) { patch.nationality = f.nationality.join(', '); applied.push(['nationality', patch.nationality, P.citizenship]); }
  if (f.gender && !fresh.gender) { patch.gender = f.gender.charAt(0).toUpperCase() + f.gender.slice(1); applied.push(['gender', patch.gender, P.gender]); }
  if (f.occupations.length && !fresh.occupation) { patch.occupation = f.occupations.join(', '); applied.push(['occupation', patch.occupation, P.occupation]); }
  if (f.birthName && !fresh.name_at_birth) { patch.name_at_birth = f.birthName; applied.push(['name_at_birth', f.birthName, P.birthName]); }
  if (f.deathPlace && !fresh.death_place) { patch.death_place = f.deathPlace; applied.push(['death_place', f.deathPlace, P.deathPlace]); }
  if (f.deathManner && !fresh.death_manner) { patch.death_manner = f.deathManner; applied.push(['death_manner', f.deathManner, P.deathManner]); }
  if (!fresh.wikidata_id) patch.wikidata_id = qid;
  if (Object.keys(patch).length) await store.updatePerson(personId, patch);
  for (const [field, value, prop] of applied) {
    await store.createAcceptedClaim({ case_id: caseId, target_type: 'person', target_id: personId, field, value, origin: 'lookup', rationale: own(prop) });
  }
  // a noble/royal title is a name variant, not a single-value fact — it goes
  // on person_alias (kind:'title', already shown as a chip under the name),
  // same as a maiden name or handle, never overwriting anything
  if (f.nobleTitle) {
    const existingAliases = await store.listAliases(personId);
    if (!existingAliases.some((a) => a.alias === f.nobleTitle && a.kind === 'title')) {
      await store.createAlias({ person_id: personId, alias: f.nobleTitle, kind: 'title' });
    }
  }
  await ensureWikipediaEvidence(store, caseId, personId, f);
  let picture = false;
  if (f.photoUrl && !fresh.photo_path) picture = await savePhotoFromUrl(store, personId, f.photoUrl);
  return { applied: applied.map(([field]) => field), picture };
}

/**
 * Batch add from the family page (her ask, 2026-09-03: "add multiple, e.g.
 * Daniel Radcliffe, Emma Watson"): every pick is a name she has already
 * matched to a Wikidata item. Someone already in the case — same item, or
 * same name — is filled in rather than duplicated; a pick with `family`
 * set also pulls their relatives, exactly as Insert family does. Facts go
 * straight in (her call), each recorded as an accepted claim citing Wikidata.
 */
export async function addPeopleFromWikidata(store, caseId, picks, onProgress = () => {}) {
  const result = { created: [], filled: [], pictures: 0, families: 0, failed: [], total: picks.length };
  let i = 0;
  for (const pick of picks) {
    i += 1;
    onProgress(`${i} of ${picks.length} — ${pick.label}`);
    try {
      const people = await store.listPeople(caseId);
      const byName = (n) => people.find((p) => p.display_name.trim().toLowerCase() === String(n || '').trim().toLowerCase());
      let person = store.findPersonByWikidata(caseId, pick.qid) || byName(pick.label) || byName(pick.name);
      if (person) {
        if (!person.wikidata_id) await store.updatePerson(person.id, { wikidata_id: pick.qid });
        result.filled.push(person.display_name);
      } else {
        person = await store.createPerson({ case_id: caseId, kind: 'person', display_name: pick.label, ...dateFields(null, null), wikidata_id: pick.qid, notes: `Wikidata https://www.wikidata.org/wiki/${pick.qid}` });
        result.created.push(pick.label);
      }
      const { picture } = await fillFromWikidata(store, caseId, person.id, pick.qid);
      if (picture) result.pictures += 1;
      if (pick.family) {
        const fam = await insertFamily(store, caseId, person.id, pick.qid, (msg) => onProgress(`${i} of ${picks.length} — ${pick.label} · family: ${msg}`));
        if (fam.total) result.families += 1; // "family inserted" only when Wikidata actually listed relatives
      }
    } catch (e) {
      result.failed.push(pick.label);
    }
  }
  return result;
}

// A musician's works (albums, EPs, singles, songs with release dates) live in
// js/works.js — fetchWorks / addWorks / WORK_GROUPS.

/**
 * A show or film's billed cast, straight off its Wikidata item — the actual
 * actors, not the characters (her ask, 2026-09-21: "how to add cast from
 * wikipedia" on a series case that already had "+ installments" working,
 * cast still typed by hand one at a time). P161 "cast member" on the show,
 * with its P453 "character role" qualifier kept per row so a recast actor
 * lists every part they played. Flat, no GROUP BY, paired directly with the
 * label service — safe by the same rule works.js documents (only
 * GROUP BY + SERVICE wikibase:label together triggers the query service's
 * StackOverflowError, found live 2026-09-21). Rows: { qid, label, characters (string[]) }.
 */
export async function fetchCast(qid) {
  const query = `SELECT ?actor ?actorLabel ?characterLabel WHERE {
    wd:${qid} p:P161 ?st . ?st ps:P161 ?actor .
    OPTIONAL { ?st pq:P453 ?character }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
  } LIMIT 500`;
  const ask = async () => { const url = `${SPARQL}?format=json&query=${encodeURIComponent(query)}`; try { return await getJSON(url); } catch (e) { if (!/\((429|500|502|503|504)\)/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 2000)); return getJSON(url); } };
  const data = await ask();
  const bindings = (data.results && data.results.bindings) || [];
  const byQid = new Map();
  for (const b of bindings) {
    const q = /Q\d+$/.exec(b.actor.value)[0];
    const label = b.actorLabel ? b.actorLabel.value : q;
    const character = b.characterLabel ? b.characterLabel.value : null;
    const ex = byQid.get(q);
    if (!ex) byQid.set(q, { qid: q, label, characters: character ? [character] : [] });
    else if (character && !ex.characters.includes(character)) ex.characters.push(character);
  }
  return [...byQid.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Turn fetched facts into drafted claims on `personId` (through Review), plus
 * one linked Wikipedia evidence item. Returns what was drafted.
 */
export async function draftFromLookup(store, caseId, personId, facts) {
  const drafted = [];
  const cite = (prop) => `Source: Wikidata ${facts.wikidataUrl} (${prop})${facts.wikiUrl ? ` · Wikipedia ${facts.wikiUrl}` : ''}`;
  // running the lookup twice must not draft everything twice (2026-09-02:
  // Dolly arrived with 14 claims for 7 facts) — an identical drafted
  // claim already in the queue is left alone
  // …and a fact she has already accepted (or rejected) is not asked again
  const existing = await store.listClaims(caseId);
  const already = (targetType, targetId, field, value) => existing.some((c) => c.target_type === targetType && c.target_id === targetId && c.field === field && c.value === JSON.stringify(value));
  const claim = async (field, value, prop) => {
    if (already('person', personId, field, value)) return;
    await store.createClaim({ case_id: caseId, target_type: 'person', target_id: personId, field, value, origin: 'lookup', rationale: cite(prop) });
    drafted.push(field);
  };

  // the citation exists even before anything is accepted
  const ev = await ensureWikipediaEvidence(store, caseId, personId, facts);

  // the article's picture: an identification aid, not a fact, so it's saved
  // directly — fetched once, stored as an asset (syncs, works offline), with
  // its Wikipedia origin kept; if the bytes can't be read, the URL alone
  // a picture she chose herself is never replaced by the article's one
  const current = await store.getPerson(personId);
  if (facts.photoUrl && !(current && current.photo_path)) await savePhotoFromUrl(store, personId, facts.photoUrl);
  // and the item itself: identity, not a fact, so it is kept directly — a
  // relative's lookup then recognises this person however the name is spelt
  if (current && !current.wikidata_id && facts.qid) await store.updatePerson(personId, { wikidata_id: facts.qid });
  // a noble/royal title, same treatment as fillFromWikidata: a name variant
  // (person_alias, kind:'title'), not a single-value fact — kept directly,
  // never drafted, deduped against whatever's already there
  if (facts.nobleTitle) {
    const existingAliases = await store.listAliases(personId);
    if (!existingAliases.some((a) => a.alias === facts.nobleTitle && a.kind === 'title')) {
      await store.createAlias({ person_id: personId, alias: facts.nobleTitle, kind: 'title' });
    }
  }
  // a name typed in a hurry ("andrew bustamante") takes Wikidata's own
  // spelling here too — the rule fillFromWikidata already applies (v61),
  // which this path had missed (her report, 2026-09-07). Identity, not a
  // fact, so it's corrected directly, with an accepted claim as the audit
  // trail; a properly-cased shorter name is still left alone.
  let renamed = null;
  // do not allow duplicates (her ask, 2026-09-11): skip the auto-relabel if
  // Wikidata's spelling would land on someone ELSE already in this case —
  // rare (needs a same-cased collision with a third, unrelated person) but
  // an automatic background correction is the wrong moment to create one
  // silently; the name just stays as typed instead
  const relabelCollides = current && facts.label
    && store.findPeopleByName(caseId, facts.label, current.kind).some((p) => p.id !== personId);
  if (current && facts.label && facts.label !== current.display_name && looksUnformatted(current) && !relabelCollides) {
    await store.updatePerson(personId, { display_name: facts.label, name_needs_formatting: 0 });
    await store.createAcceptedClaim({ case_id: caseId, target_type: 'person', target_id: personId, field: 'display_name', value: facts.label, origin: 'lookup', rationale: cite('label') });
    // a person-case named after them follows, so the card and the profile agree
    const kase = await store.getCase(caseId);
    // mirrors dashboard.js's isPersonKind (not imported — that would cycle
    // back through new-person-flow.js, which already imports from here)
    const kaseIsPersonKind = kase && !['family', 'event', 'series'].includes(kase.kind);
    if (kaseIsPersonKind && kase.name.trim().toLowerCase() === current.display_name.trim().toLowerCase()) await store.updateCase(caseId, { name: facts.label });
    renamed = facts.label;
  }

  if (facts.birth) await claim('birth', facts.birth, P.birth);
  if (facts.death && facts.death.precision === 'day') await claim('death', facts.death, P.death);
  if (facts.birthPlace) await claim('birth_place', facts.birthPlace, P.birthPlace);
  if (facts.nationality.length) await claim('nationality', facts.nationality.join(', '), P.citizenship);
  if (facts.gender) await claim('gender', facts.gender.charAt(0).toUpperCase() + facts.gender.slice(1), P.gender);
  if (facts.occupations.length) await claim('occupation', facts.occupations.join(', '), P.occupation);
  if (facts.birthName) await claim('name_at_birth', facts.birthName, P.birthName);
  if (facts.deathPlace) await claim('death_place', facts.deathPlace, P.deathPlace);
  if (facts.deathManner) await claim('death_manner', facts.deathManner, P.deathManner);
  // every relative is one claim: accept it and the person (or the existing
  // person with that name) gets the relationship, dates included
  const ROLE_PROP = { ...REL, godchild: 'P1290, reverse' };
  const relatives = facts.relatives || facts.spouses.map((sp) => ({ ...sp, role: 'spouse', birth: null, death: null }));
  for (const rel of relatives) {
    if (!rel.name || /^Q\d+$/.test(rel.name)) continue; // an unlabelled item is nothing she can judge
    const value = { display_name: rel.name, qid: rel.qid, role: rel.role, of: personId, birth: rel.birth || null, death: rel.death || null };
    if (already('case', caseId, 'relative', value)) continue;
    await store.createClaim({ case_id: caseId, target_type: 'case', target_id: caseId, field: 'relative', value, origin: 'lookup', rationale: cite(ROLE_PROP[rel.role] || '') });
    drafted.push(rel.role);
  }
  return { drafted, evidenceId: ev.id, renamed };
}
