PRAGMA foreign_keys = ON;

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
-- meta('schema_version','1')

CREATE TABLE case_file (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'research',   -- research | history
  description TEXT,
  era_start INTEGER, era_end INTEGER,      -- years, for the board strip
  owner_id TEXT NOT NULL DEFAULT 'local',  -- always 'local' now; the seam for accounts later
  world TEXT,                              -- set at creation only: the fictional world this case is about ('Harry Potter'); null = real research
  wikidata_id TEXT,                        -- series/company cases: the franchise or business's own Wikidata item, so a re-check can be re-run without duplicating rows
  hidden INTEGER DEFAULT 0,                -- "Move to People" on a thin person-kind case (2026-09-22)
  shelf TEXT,                              -- 'celebrity' (public figures) | 'known' (people she knows) | null = not sorted yet, treated as known: private, never synced, never looked up (2026-12-30, js/privacy.js)

  -- a company/corporation case's own facts (2026-09-29, her ask: "add an
  -- option for me to add corporations/businesses including founding date,
  -- franchise founding date, founder, location opening etc"). Founding date
  -- and founding location (P571/P740 on Wikidata) are one clean historical
  -- fact each; franchise_date ("when franchising began") has no matching
  -- Wikidata property — always typed by hand — see js/company-facts.js.
  founding_date TEXT, founding_date_precision TEXT DEFAULT 'unknown',
  founding_year_min INTEGER, founding_year_max INTEGER,
  founding_city TEXT, founding_country TEXT,
  -- headquarters (2026-09-30, her ask re: Anytime Fitness): a distinct fact
  -- from founding location — Wikidata's P159, not P740 — shown only as a
  -- labeled fallback when founding_city/country above are blank, since a
  -- company's HQ can genuinely differ from (and even disagree with other
  -- sources about) where it was founded.
  headquarters_city TEXT, headquarters_country TEXT,
  -- a manual "look this up here" link (2026-10-01, Songmont: a brand with no
  -- usable Wikidata entry) — for when the only good source she's found is a
  -- plain web page, not a structured one this app's own Wikidata pulls can
  -- read. Shown as a plain outbound link next to the Wikidata controls;
  -- never fetched, parsed or auto-filled from — see company.js.
  reference_url TEXT,
  franchise_date TEXT, franchise_date_precision TEXT DEFAULT 'unknown',
  franchise_year_min INTEGER, franchise_year_max INTEGER,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE person (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'person',     -- person | household | org
  display_name TEXT NOT NULL,
  name_at_birth TEXT,                      -- drives expression/soul-urge
  ref_code TEXT,                           -- REF-0142

  -- birth, held honestly
  birth_date TEXT,                         -- ISO 'YYYY-MM-DD' when known
  birth_precision TEXT NOT NULL DEFAULT 'unknown',
                                           -- day | month | year | range | unknown
  birth_year_min INTEGER, birth_year_max INTEGER,   -- for 'range'
  birth_time TEXT,                         -- 'HH:MM'
  birth_time_precision TEXT DEFAULT 'unknown',      -- exact | approx | unknown
  birth_place TEXT, birth_lat REAL, birth_lng REAL, birth_tz TEXT,

  death_date TEXT, death_precision TEXT DEFAULT 'unknown',
  death_place TEXT, death_manner TEXT,     -- "maximum info" (2026-09-28): P20/P1196, only for the deceased
  gender TEXT, nationality TEXT,           -- profile basics (2026-09-02), free text
  marital_status TEXT,                     -- override only; normally derived from spouse relationships
  photo_path TEXT, photo_url TEXT,         -- profile picture: stored asset + where it came from
  body_photo_path TEXT, body_photo_url TEXT, -- People › Animals (2026-12-06): the full-length picture she chose + its Commons page
  wikidata_id TEXT,                        -- 'Q38370': the item a lookup matched; relatives match on this before the name
  occupation TEXT, status TEXT DEFAULT 'active',    -- active|watch|cold|archived
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE person_alias (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  kind TEXT DEFAULT 'other'                -- handle|maiden|title|nickname|other
);

CREATE TABLE address (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  label TEXT NOT NULL, from_year INTEGER, to_year INTEGER, notes TEXT
);

CREATE TABLE relationship (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  a_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  b_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- parent|spouse|sibling|business|associate|household
  start_date TEXT, end_date TEXT,
  confidence INTEGER DEFAULT 50,           -- 0..100
  confirmed INTEGER DEFAULT 0,             -- 0 = unconfirmed, drawn dashed
  notes TEXT
);
-- 'parent' means a_id is the parent of b_id. Direction matters.

-- Two same-named people in one case that are NOT the same real person (her
-- 2026-09-11 ask, alongside "do not allow duplicates" — a grandfather and
-- grandson can share a name). The opposite of a merge: recording a pair
-- here means the duplicate flag on the People page never asks about it
-- again. person_a_id is always the lexicographically smaller id, so a pair
-- has exactly one row no matter which side of it she marked.
CREATE TABLE distinct_pair (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT NOT NULL REFERENCES case_file(id) ON DELETE CASCADE,
  person_a_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  person_b_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE(person_a_id, person_b_id)
);
CREATE INDEX idx_distinct_pair_case ON distinct_pair(case_id);

CREATE TABLE event (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  person_id TEXT REFERENCES person(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT,                               -- birth|death|marriage|move|business|other|location (a company case's own locations)|shelf_item (a company case's Products tab, 2026-10-01 — distinct from the Commercial tab's own 'product' milestone kind: that's the brand launching something, this is her owning something)
  date TEXT, date_precision TEXT DEFAULT 'day',
  date_year_min INTEGER, date_year_max INTEGER,
  place TEXT, notes TEXT,                  -- kind='shelf_item': `place` holds its category (Skincare|Makeup|Perfume|Other), reusing the column rather than adding one — see js/pages/shelf.js
  city TEXT, country TEXT                  -- structured place, for a company case's Locations tab only (2026-09-29); every other kind keeps using the plain `place` text above
);

-- extra pictures on one milestone (2026-09-27, her ask: "let multiple photos
-- per milestone"). event.photo_path stays the cover — every card thumbnail
-- and life-line "why card" keeps reading it untouched; these are the rest,
-- same split as evidence/evidence_shot below.
CREATE TABLE event_photo (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  event_id TEXT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  file_path TEXT, sha256 TEXT, bytes INTEGER, mime TEXT,
  caption TEXT,
  ord INTEGER DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX idx_event_photo_event ON event_photo(event_id);

-- a video on an event or milestone (2026-09-29, her ask: "i want to be
-- able to add video to the event in timeline or relationship"). Link-only,
-- never downloaded or re-hosted — her call, since there's no compression
-- or documented storage limit for video the way there is for a photo, and
-- this app is otherwise offline-first. A life-line event keeps one row
-- (its own edit form enforces that); a milestone allows several, same
-- one-slot-vs-several split as event_photo above.
CREATE TABLE event_video (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  event_id TEXT NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT,
  ord INTEGER DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX idx_event_video_event ON event_video(event_id);

CREATE TABLE source (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  name TEXT NOT NULL,
  kind TEXT NOT NULL,   -- state|primary|secondary|hostile|dramatisation|own|lecture|documentary
  agenda_note TEXT,
  counts_as_evidence INTEGER NOT NULL DEFAULT 1   -- dramatisation = 0
);

CREATE TABLE evidence (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                      -- screenshot|photo|clipping|document|note|video|audio
  title TEXT NOT NULL,
  source_id TEXT REFERENCES source(id),
  original_url TEXT, archive_url TEXT,
  captured_at TEXT, captured_by TEXT,
  file_path TEXT,                          -- relative to data/assets/
  sha256 TEXT, bytes INTEGER, mime TEXT,
  duration_ms INTEGER,                     -- video/audio
  dated TEXT, date_precision TEXT DEFAULT 'day',   -- when the CONTENT is from
  verification TEXT NOT NULL DEFAULT 'drafted',
      -- two_plus | single | disputed | dead_link | drafted
  extracted_text TEXT,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

-- file_path: an optional picture of the moment (a screenshot), stored like any asset
CREATE TABLE video_moment (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  t_ms INTEGER NOT NULL,
  label TEXT, note TEXT, quote TEXT,
  conflicts INTEGER DEFAULT 0,
  file_path TEXT
);

-- the pages after the cover. evidence.file_path is picture one (and stays the
-- card thumbnail everywhere); every further shot of the same record — page 2
-- of a decree, the next post in a set — is a row here, in `ord` order.
CREATE TABLE evidence_shot (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  file_path TEXT, sha256 TEXT, bytes INTEGER, mime TEXT,
  caption TEXT,                            -- what this page shows, in her words
  ord INTEGER DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX idx_evidence_shot_ev ON evidence_shot(evidence_id);

CREATE TABLE evidence_link (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  moment_id TEXT REFERENCES video_moment(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,               -- person|event|relationship|claim
  target_id TEXT NOT NULL,
  note TEXT
);

CREATE TABLE tag (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, colour TEXT);
CREATE TABLE tagging (
  tag_id TEXT NOT NULL REFERENCES tag(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL, target_id TEXT NOT NULL,
  PRIMARY KEY (tag_id, target_type, target_id)
);

-- the review queue: every drafted fact before it is believed
CREATE TABLE claim (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL, target_id TEXT,
  field TEXT NOT NULL,                     -- 'birth_date', 'relationship', ...
  value TEXT NOT NULL,                     -- JSON
  origin TEXT NOT NULL,                    -- import|paste|lookup|user
  state TEXT NOT NULL DEFAULT 'drafted',   -- drafted|accepted|rejected|question
  rationale TEXT,
  created_at TEXT NOT NULL, decided_at TEXT
);

-- a question, or (with parent_id) one theory answering it. person_id null =
-- about the world / the case. pick = her ★ on a theory (many allowed).
-- answer_id on a question = the theory that settled it (with resolved=1);
-- the evidence that settled it is an evidence_link on the question itself.
CREATE TABLE question (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  text TEXT NOT NULL, resolved INTEGER DEFAULT 0, notes TEXT,
  parent_id TEXT, person_id TEXT, pick INTEGER DEFAULT 0, answer_id TEXT, created_at TEXT
);

CREATE TABLE finding (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  kind TEXT,                               -- clash|trine|harmony|same|number|seasonal
  observed REAL, expected REAL,
  kept INTEGER DEFAULT 0,                  -- she pressed "keep this"
  notes TEXT, created_at TEXT NOT NULL
);

-- "this vs that": two pieces of evidence (each optionally pinned to a video
-- moment or a quote) that contradict each other about one person. Purely
-- descriptive — never changes verification or confidence (her rule).
CREATE TABLE contradiction (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  case_id TEXT REFERENCES case_file(id) ON DELETE CASCADE,
  person_id TEXT REFERENCES person(id) ON DELETE SET NULL,
  a_evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  a_moment_id TEXT, a_quote TEXT,
  b_evidence_id TEXT NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  b_moment_id TEXT, b_quote TEXT,
  note TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

-- Fashion gallery (her ask, 2026-09-26: "collect images of people's fashion
-- for personal inspo and also have a timeline of their style, without
-- copy-pasting"). person_id null = pure inspiration, nobody named; set =
-- one photo in that person's own style timeline. Not case-scoped like
-- evidence — a person's style spans every case, same as their photo or
-- their traits already do.
CREATE TABLE style_image (
  id TEXT PRIMARY KEY,                     -- uuid v4, generated client-side
  person_id TEXT REFERENCES person(id) ON DELETE CASCADE,
  file_path TEXT, sha256 TEXT, bytes INTEGER, mime TEXT,
  source_url TEXT,                         -- where it came from, if known
  dated TEXT, date_precision TEXT DEFAULT 'unknown',   -- day|month|year|unknown
  caption TEXT,
  origin TEXT NOT NULL DEFAULT 'upload',   -- upload|commons — how it got in
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX idx_style_image_person ON style_image(person_id);

-- the Inspo board (2026-10-08, her ask: "an inspo board where i can add
-- people, with their quotes and accomplishments for different themes e.g.
-- productivity"). Each theme has its OWN people (her pick) — the same
-- admired person under two themes is two rows. `quotes` and
-- `accomplishments` are plain text, one per line. Free-standing: not tied
-- to a case or a C7 person.
CREATE TABLE inspo_theme (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, ord INTEGER DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE TABLE inspo_person (
  id TEXT PRIMARY KEY, theme_id TEXT NOT NULL REFERENCES inspo_theme(id) ON DELETE CASCADE,
  name TEXT NOT NULL, tagline TEXT, quotes TEXT, accomplishments TEXT,
  photo_path TEXT, photo_url TEXT, wikidata_id TEXT, person_id TEXT,  -- photo (upload or Wikipedia), Wikidata match, optional link to a C7 person (added 2026-10-08)
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX idx_inspo_person_theme ON inspo_person(theme_id);

-- the Learn page (2026-10-15, her ask: "list people as part of my education
-- journey so i can post links of their video lectures and include
-- timestamps of significant things they say and quotes"). Three levels:
-- teacher → lecture (a link, with a Queued/Watching/Watched status) →
-- moment (seconds into the video + kind + text). Separate from the Inspo
-- Board (people who lift her up); a teacher can optionally link to a C7
-- person and a Wikidata item the same way. `kind` = quote | point |
-- question | action; `done` only means something for an action.
CREATE TABLE learn_teacher (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, subject TEXT, tagline TEXT,
  photo_path TEXT, photo_url TEXT, wikidata_id TEXT, person_id TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE TABLE learn_lecture (
  id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES learn_teacher(id) ON DELETE CASCADE,
  title TEXT NOT NULL, url TEXT, status TEXT NOT NULL DEFAULT 'queued',  -- queued | watching | watched
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE TABLE learn_moment (
  id TEXT PRIMARY KEY, lecture_id TEXT NOT NULL REFERENCES learn_lecture(id) ON DELETE CASCADE,
  seconds INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL DEFAULT 'point', text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX idx_learn_lecture_teacher ON learn_lecture(teacher_id);
CREATE INDEX idx_learn_moment_lecture ON learn_moment(lecture_id);

-- append-only history: undo today, sync between devices later
CREATE TABLE change_log (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL, entity_id TEXT NOT NULL,
  op TEXT NOT NULL,                        -- insert | update | delete
  payload TEXT NOT NULL,                   -- JSON of the change
  at TEXT NOT NULL, device TEXT
);

CREATE INDEX idx_person_case ON person(case_id);
CREATE INDEX idx_relationship_case ON relationship(case_id);
CREATE INDEX idx_event_case_date ON event(case_id, date);
CREATE INDEX idx_evidence_case ON evidence(case_id);
CREATE INDEX idx_link_target ON evidence_link(target_type, target_id);
CREATE INDEX idx_claim_state ON claim(case_id, state);
CREATE INDEX idx_changelog_at ON change_log(at);
CREATE INDEX idx_contradiction_person ON contradiction(person_id);
