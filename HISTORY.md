# C7 build history (moved out of CLAUDE.md, 2026-11-30)

Word for word. How each build came about, with its lessons and traps. The standing rules drawn from it are in
`CLAUDE.md`; `SPEC.md` says how the app works. Search here by date, version (v123) or SPEC section.
Entries run oldest to newest at the top (09-07 to 09-13), then newest first.

---

**2026-09-07 — the ask28 redesign is in flight (SPEC §13f).** Stage 1
(quick wins on the current layout) shipped as v73; Stage 2 (People as
home, one-screen person page with numbers + ±1 tree slice, 4-slot tab
bar, instant tabs, scroll memory, one layout for both devices) is
approved from the mock and still to build. Don't re-ask the 28 — the
answers are in §13f; build Stage 2 to the mock.

**2026-09-07, later — two grounds and the life map (SPEC §13g).** "It
looks too dark, the gold is too light, too plain, too many words." Sixteen
answers against a mock: paper by day / ink by night (v74, Follow phone ·
Day · Night in the sync drawer), antique gold on ink / old gold on paper,
and the person page becomes a *life map* (ribbon of years coloured by
personal year, marks for what they did with ✓/✕ outcomes, the "why" line
from personal year + year-animal + the pair's animals and GG33 life-path
tier, spouse/family cards with glyph + word verdicts). Build the life map
to §13g and show a preview first; don't re-ask. STYLE §1 now has both
palettes — never a raw hex in app.css, every colour through a token.

**2026-09-07, later still — "i dont know how the board works. its all
empty for everyone" (v76, SPEC §13h).** The Board and the life line only
*read* events, and nothing in the app *wrote* one for a person — Look up
filled the profile, + Works added releases, and that was it. Every reading
surface needs a one-tap writer beside it, or it is a dead surface: + Add
now opens on an event form (what happened · kind · when, at honest
precision), "+ Life events" pulls marriages/awards/positions/homes/
schools from Wikidata as a tick list, and every empty state on Board /
life line / circle lands in that sheet. Same-kind same-year marks
collapse to one counted mark ("★ ×9") — a tower of nine Grammys pushed
the ribbon off the screen on the first real pull.

**2026-09-07, night — depth (v77, SPEC §13i, STYLE §1 "Depth").** "i like
the dark theme more than light but just wish it had more dimension
instead of being too plain and flat." Lifted layers on neutral charcoal,
brighter night gold #e0a33a, every shadow a token (`--lift-1/2`,
`--lift-btn`, `--press`, `--lift-face`, `--lift-mark`, `--sink`,
`--ground`, `--rail-edge`) — never write an rgba shadow in app.css. Two
asking rules learned the same night: **the mock goes inside the popup**
(each AskUserQuestion option's `preview`, inline-styled HTML — she
answered "show" to two rounds whose mocks sat in a sent file), and
**"show" after the shape questions means stop asking** and build with
the recommended options.

**2026-09-08 — "i click on hp to review and i cant find it" (v78, SPEC
§13j).** A count on a card ("11 to review") is a promise: tapping it must
land on those eleven, not on the profile. Every attention chip is a door
(`.rv-open`, `.q-open`), and whatever a chip counts must also be
reachable from the page it opens — Review is now a tab on the person,
with the same chip in the header. Rule to carry: **if the app shows a
number, the number is tappable and leads to the things it counts.**

**2026-09-08 — picture rows (v80, SPEC §13k).** Cases and People are one
row each: face · name · the three tokens; attention chips stay, Import
and ⋯ stay; no kind or count text. One layout for phone and desktop —
the v62 Table/Cards and Table/List toggles are gone (her Q15 of §13g
overrides "change cases to database"; recent overrides old). Rule to
carry: **a list row shows the same three tokens as the person page, or
the honest "needs a full birth date" — never a sign read from a
placeholder date.**

**2026-09-08 — the day palette, redesigned (v81, SPEC §13l).** "redesign
the day palette. i dont like it" — all four parts of the cream-and-gold
day look bothered her. Her eight picks: cool-white page, white rail /
top bar / tab bar floating on a soft grey shadow, TEAL as the day
accent (`--brass` is teal by day; the token keeps its name for its job),
near-black ink, neutral shadows, gold only on the life path number
(`--gold`), solid zodiac pills with white text (`--on-code`; every day
shade re-picked to ≥ 4.5:1). Night untouched. Rules to carry: **a theme
is tokens, never a second rule set** — app.css gained one appended block
that reads tokens night sets to no-ops; and **when she asks a visual
question, the page she is shown must be static HTML** — her viewer runs
no scripts, so a JS-drawn guide showed her empty headings. Generate
static mocks with `cscript //E:JScript` (no node or python on her
machine); keep each mock to rail + header + one row + one button.

**2026-09-08 — fiction after the fact (v82, SPEC §13m).** "where can i
save him as fiction?" The Fictional tick box lived only in the "+ New"
form, so `case_file.world` could never change: a case created as real
research was stuck as real forever. The ⋯ menu on a case row now has
Mark as fiction / Edit the world / Mark as real, beside the kind
switches. Rule to carry: **anything the app asks at creation must be
changeable afterwards.** A question asked once, at the moment a thing is
made, is asked when she knows least — so every creation-time choice needs
an edit path, and when she asks "where do I change X" the first thing to
check is whether X was ever writable twice.

**2026-09-08 — alternate birthday, with its evidence (v83, SPEC §13n).**
"add an alternate birthday and include the evidence for it" turned out to
be a UI gap over machinery that already existed: `claim.field='birth'`
and `evidence_link(target_type='claim')` were both already in the
schema and already used elsewhere for `'birth'`, just never combined,
and Review never rendered a claim's evidence. + Add → Alternate birthday
now creates both, linked to the claim AND the person (a claim's evidence
would otherwise vanish once decided — Review only lists drafted claims).
Building this surfaced two DORMANT bugs — real, but unreachable before,
because no earlier source of a `birth` claim ever produced month
precision: `describeClaim` misread "June 1958" as "1958 (year only)",
and `applyClaim` accepted a month-precision claim without ever writing
the new `birth_date`, silently leaving the old one under a changed
precision label. Rule to carry: **when a form becomes the first path to
reach a value shape an older function only half-handled, that function's
other branches are suspect — read every branch of what you're about to
call, not just the one your new input takes.**

**2026-09-08 — paste a picture into Evidence (v84, SPEC §13o).** "in
evidence, allow me to paste pictures." A fourth way into the same
`addImages()` the picker, drag-drop and share sheet already use — it lands
in the Inbox to be titled and given a person there. The feature is four
lines; its **lifetime** is the whole job, because the listener has to live
on the document: held at module scope so re-renders replace rather than
stack it (this page re-renders on every tab and filter change, outside the
router), and guarded on `#evidence-body` so it stops firing once she
navigates away — `render()` returns early on two of three paths, so a
returned unmount would not always be reached. Rule to carry: **a
document-level listener added inside a render() is a bug unless you can
say exactly what removes it, on every path out of that function.**

**2026-09-08 — pictures live on the evidence item (v85, SPEC §13p).** "I
want these screenshots added to the relevant evidence mentioned in
transcript", then "allow for pasting images into evidence". The same ask
twice: v84 had put paste at the page layer, where it could only ever make a
*new* inbox item, and the detail panel had never shown a picture at all —
it printed the stored filename as text. Now the panel opens with a
**Pictures** strip (cover, then pages, then a `+` tile), and where a paste
lands depends on what is in front of her: with an item open it goes ONTO
that item, with nothing open it goes to the Inbox as before. One listener
decides between them, because two document-level listeners cannot agree
which wins — registration order decides, and the panel's would always be
second. Extra pictures are `evidence_shot` rows; sync needed no cloud
change because every entity is already a row in one generic `c7_records`
table. Tapping a picture opens a viewer that arrows through the set and is
the only place removing happens.

Rules to carry:
- **The second time she asks for something she already has, the feature is
  at the wrong layer.** Don't re-explain it; find what she is standing in
  front of when she asks, and put it there.
- **Never wait on an image's `load` event to un-hide the box that image is
  in.** A `loading="lazy"` image inside a `display:none` parent never
  starts loading, so the reveal can never fire. This had blanked every
  evidence card thumbnail on a cold open since v1 and was invisible in
  testing, because a picture decoded earlier in the session loads anyway.
  `preloadImage()` first, then append and reveal.
- **`twoTapConfirm` is only safe on a button whose meaning never changes.**
  It keeps `armed` in a closure; if the thing the button acts on can change
  underneath it (paging a viewer, switching rows), arming on one target and
  moving to another leaves it primed to fire on a single tap. Write the
  arm/disarm out so the flag and the label move together.

**2026-09-13 — Public Sans everywhere, and the same font bug found twice
more (v96, SPEC §14).** Once the Newsreader fix let her actually see the
typeface, her verdict was "i dont like the font" — a real taste call, not
a continuation of the bug. Built 5 real candidates in a sandbox artifact
against her own case names before asking; she picked Public Sans bold,
no serif. `--font-title` now shares `--font-body`'s stack; bumped the
shared `h1, h2, h3, .title` rule to `font-weight: 700` so the bold call
lands on every title-styled element app-wide, not just the one page title
she saw in the mock — she'd approved "bold, for titles too," and the mock's
own tile-name example was bold, so a global bump was what she'd actually
seen and picked, not scope creep. **Before touching `tokens.css`, checked
whether the OTHER declared fonts had the same never-loaded bug Newsreader
had — they did, both of them.** `--font-body` (Public Sans) and
`--font-mono` (JetBrains Mono) had been named in `tokens.css` since v1 and
never linked, exactly like Newsreader — caught with the same canvas
glyph-width test, this time run against the full real fallback stack
rather than a single isolated bogus name (an earlier, sloppier version of
this test against a made-up font name would have "confirmed" loading by
falling to the browser's absolute default rather than the next real name
in the stack — a false pass). This is a much bigger miss than the title
font: `--font-body` is nearly all running text, `--font-mono` is every
number/date/hash in the app — both silently on system fallbacks the whole
project's life. Fixed alongside the title change (one `<link>` edit) since
they're the same class of bug and the same file. **The lesson to keep:**
finding one undeclared-but-unlinked font in a token file is a reason to
check every other font token in that same file before calling the job
done — this bug does not travel alone, it happened three times in one
project because nothing had ever verified the OTHERS. Also hit, again,
the local dev server's stale-service-worker trap (`reference_stale_
service_worker_sandbox`): a plain reload kept serving the OLD cached
`index.html` because `js/version.js` still said `c7-v95` — the cache name
itself hadn't changed, so the SW never considered its cache stale. Had to
bump the version number BEFORE the fix would even show up in the sandbox,
not after — bump-then-verify, not verify-then-bump, whenever a fix touches
anything the service worker caches.

**2026-12-30, Sheet Chinese fills and column widths (v237).** Her words via 33: "what happend to the chinese zodiac animal colors", then "make the width of columns appropriate". My first flat lilac came from a Cat-only screenshot of her Excel; the file (read from a copy) colours every animal by trine. Widths read from her file's column widths and applied as a fixed-layout `<colgroup>`; the space freed went to Occupation. 67/67; looked at 1220 and 360 on a deleted test copy.

**2026-12-30, life path is never 2 (v236).** Her words via 33, on a Sheet screenshot: "no such thing as 2 life path, its 11 - master number". Rows with Total 29, 38 and 20 printed 2 while others printed 11★. Cause: C7 reduces day, month and year one by one, sums them (20 for example), and only then keeps masters, so 20 gave 2; the Sheet's Total column adds every digit (29), which gave a different answer. Fix at the one source, `lifePath()` (a 2 becomes 11, master, `fromTwo`), and the 2 chip left the Sheet; 17 of 512 Celebrity people with a full date changed (2 to 11). Her digit-total method would also move 21 people 6 to 33, 14 people 4 to 22 and 5 people 22 to 4 (Known: none); not applied, waiting for her word. 67/67.

**2026-12-30, the People Sheet (v235; SPEC §119).** Her words via 33: "i wish this was more like my excel database sheet so i can see many people all at once", then, after seeing the People page, "build the list now". Her four picks from the mock pictures: her Excel colours (magenta life path, on the Sheet only), as tight as her Excel, digit columns, Cat. Built as a first People tab (the tiles are now "Faces"). Lessons: the page header card above the table means only 22 rows show on the first screen; the table fills a 900px window (48 rows) once the page is scrolled to it, so the report to her says both numbers. The 44px phone button floor made the life path chips a wall of tall pills: they are one swipeable row at 360. A test copy of her data was loaded into the test browser from a page that is not the app and deleted afterwards. Not built from the mock: per-column filters. Faces are not on the rows (her "as tight as Excel").

**2026-12-30, two shelves, Known and Celebrities (v234; SPEC §118).** Her batch (via 33, code synth22): "i wish this was more like my excel database sheet so i can see many people all at once. in fact add data from my excel database. keep my personaly known people separate from celebrities"; "i want to be able to see families with their horoscopes and members and timelines and screenshots of the data source"; "i would love to scroll through the database easily". Approved plan and order: Sheet pictures (done, local mocks only), shelves with the privacy machinery (this build), Excel import on a copy (counts only, no lookup until she confirms Celebrities, imported people go to People), Families with timelines, source screenshots last. Her four picks via 33: one person in two families stays one home with a linked row; her numbers import as they are and any differences are listed, nothing overwritten; date rows become timeline events; Known people stay on the laptop. Her OneDrive answer, relayed by 33 on 30 Dec: "Leave it in OneDrive" (nothing moves; recorded here, not as a rule). Built: `case_file.shelf`, `js/privacy.js`, the sync and picture-upload filters, the lookup net in `getJSON`, the Celebrities | Known switch on People and Cases, a ⋯ item to move a case, the one-time backfill. Traps found while building: `source` has no `case_id` (a first draft treated it as private and would have stopped every source syncing; it is shared and public now); the test database made from `schema.sql` alone lacks columns the app adds on open (`event.photo_path`), so the test adds them; a page tab served a stale `store.js` until the service worker and caches were cleared AND the files re-fetched with `cache: 'reload'`. Not done on purpose: any Sheet UI, the Excel import (needs the copy check first), a filter on global search. Lesson: put the privacy decision at the single exit (the outbox push, the upload queue, `getJSON`), never at each caller.

**2026-12-23, the tree first: a person opens on their family tree (v233, pushed; SPEC §117).** Her ask (2026-12-22, with a screenshot of Elizabeth I's profile): "i want relationship tree to be front and centre and easy to see, make images bigger, its the primary thing i want to see. i feel like alot of the app efatures i dont really use". Mocks on her own Tudors page (the private artifact "C7 tree first"; pictures in `mocks/c7-tree-first/`), then 8 popup picks: the facts in a column LEFT of the tree (B); extra large 104px faces (B); their own family by default with an Everyone switch (A); opens on the tree (A); one "+ Add ▾" menu (A); Edit, Inspo, Wikidata and the status into ⋯, the bare Wikidata notes line dropped (A); trim both: the 4 count chips and Up 1 / Down 1 / Expand all gone, Godparents into the tree's ⋯ (A). My calls, told her: the number panels stay under the tree; the Profile tab's compact Family widget stays. Built: `TABS` Tree · Profile · Evidence · More with the default-tab rule, the slim header and its ⋯ (subject.js); `TREE_BIG`, `treeSizes()` and `familyOf()` (relations.js); `layoutTree`'s `mini` option (tree.js, defaults unchanged); `wireMenu()` (ui.js). An adversarial review (5 lenses: tree lifecycle, routing and tabs, CSS and phone, menus and access, rules and data; each lens's findings re-checked by a verifier, every one confirmed) found, all fixed before the push: the Add and ⋯ lists drew UNDER the tree and the tab card on a person's first visit (arrival animations held a transform with fill `both`, which makes a stacking context; my own checks missed it because the test style turned animation off; fill is `backwards` now, as the v212 Code trap already said); a paste save or Look up › Use this redrew with no tab and jumped from Profile to the Tree, losing the result note (the picked tab now goes into the address with `replaceState`, and the paste saves pass it); every "Open profile" (tree card, double-click, compact widget, Commercial's Go to Profile, People › Animals) landed on the Tree, and for the tree's own person did nothing (all name `/profile` now); the remembered `c7-rel-view` overrode tree-first (a person's view now lasts one visit; the family page keeps its own); `familyOf` dropped the parents of anyone linked only by sibling rows (a Wikidata family import writes those) and any unmarried co-parent (now the tree's implied-parent rule first, then the other parent of every child drawn; Edmund Tudor shows Henry VII and Elizabeth of York); ⋯ → Inspo was dead on the Tree tab (wired before the tab split now); on a phone the ⋯ lists opened off the left edge when ⋯ wrapped to a new row (`wireMenu` flips them; the header buttons sit right); menus stayed open after taps the tree swallows and had no Escape (closing on a capture-phase tap; Escape gives focus back to the button); the People header's brass arrival edge floated outside its card once the header's side line went (removed); the new header rules leaked onto Cases, Inbox, Review and Their Story (scoped to the person page); 721 to 900px squeezed the Profile name column to 0 (it wraps now: 582px at 768); on a first visit the facts column and the number panels replayed their entrance on every redraw (zoom, Fit, a table edit), because the person page kept its arrival class for the whole visit (the tree's first redraw now drops it); notes, alias chips, names and Demographics values went into the page unescaped; two CSS rules never applied (one made honest, one removed); Godparents had no hover; the "N of M" count did nothing (now a button to Everyone); SPEC 7b still named the family page's Questions button; a size test could pass with the big tree wired wrong (new `treeSizes` test); a filled Demographics fact had no one-tap writer once Edit moved into ⋯ (every fact opens Edit now). Kept on purpose: the Traits row stays on the Profile tab, as it always was off Profile (the picked mock has none on the tree page). Checked by clicking through a copy of her data in the test window at 1220, 1024, 768 and 360 wide: tree first with the facts left, faces about 83px at the fitted scale, Family 26 of 45 and Everyone 45, the Add menu's four doors, ⋯ Edit and status, Godparents, Numbers, zoom, Fit, Expand, the other views putting the facts back, the family page 45 of 45, a person with no family opening on Profile, no page wider than the window at 360, no console errors. Tests 54/54 (new: `treeSizes`, `layoutTree` mini). Not seen: folder mode, real sync, the arrival motion running, a mouse hover. Lesson: a test style that turns animation off also hides what a held animation does to stacking, so check menus once with the animations finished (`document.getAnimations().forEach(a => a.finish())`), not removed.

**2026-12-06 — People › Animals: everyone by their Chinese zodiac animal, face or body (v232, pushed; SPEC §116).** Her ask: "make a feature to view people by image based on their animal e.g. rat men, rat women, face and body", then, mid-build, "do that for all animals from rat to pig". A static mock first (`mocks/c7-animals-mock.html`, her real people), then 8 popup questions, each answered with the recommended option: a People tab; one scroll Rat → Pig, each animal a band with Men / Women / Not set rows and 12 jump pills on top; one Face | Body switch; body pictures she chooses herself (an automatic tallest-photo pick got 3 of 11 wrong on her Rat people, wax figures among them); an empty sex filled from Wikidata, then Man / Woman for the rest; a last "Can't place" row that takes a birth date in place; name and birth year under each picture; a tap opens the big view, ← → through that row. Built: `js/animal-groups.js` (pure: `animalOf`, `sexRow`, `animalGroups`; 3 new tests), `js/pages/people-animals.js`, `fetchTallPhotos` (lookup.js), per-picture labels and action buttons in `openShotViewer` (ui.js), person columns `body_photo_path` / `body_photo_url` (db.js `ADDED_COLUMNS` + schema.sql; a pull writes only the columns a device has, so older devices are safe). Found while clicking through on a copy of her data (397 people: 313 placed, 82 can't place) and fixed in the same build: `preloadImage` cleared its time limit at `onload`, so in a window the browser was not drawing every list waited forever on `decode()` (People's grid too); the limit now stays on through decode. "Reading Wikipedia…" showed on every visit (7 people Wikidata has no sex for) and stayed up while the pictures loaded; now only when there is something to ask, at most 5 s. The date box and the body chooser opened at the band's end, far from the tapped person; now on the line under them. Tapping a name did nothing; the whole tile taps now. The Face | Body switch redrew from the list the page opened with; it re-reads now. On a phone the 12 pills took 5 lines (C7's 44px phone buttons) and rows held 3 faces with a gap; now one sideways line under the switch, and tiles fill each row (4 at 375px). Checked on that copy in the local test browser (her folder untouched; the copy and its pictures deleted after; nothing signed in there, so nothing synced): 12 bands and Can't place; Man / Woman moved a Not set person to Ox › Women and saved "Female"; a date (24 Jul 1998) moved Bindi Irwin to Tiger › Women; King Charles's chooser listed 36 Commons pictures, a pick saved and showed; Ctrl+V saved a pasted picture, and the Paste button said "Use Ctrl+V." where the browser blocks reading the clipboard; the big view read "King Charles · 14 Nov 1948 · Earth Rat" with Open profile / Change and no Remove; → stepped to JFK Jr.; Open profile opened his file; jump pills landed each band at the top; 375 and 360 px no sideways scroll; LCM's voice, space, side-line and row checks empty at 1220 and 360 with the boxes open (its size, type and colour lines measure LCM's look against C7's own pills and switches, so not applied); no console errors; 51/51 tests. Not seen: folder mode, real sync, the arrival motion and smooth scrolling (the test window was hidden, which also freezes animation).

**2026-11-11, latest — the worker reads its version number fresh too (v230, pushed).** Second half of the v229 find: after v229 installed in her Chrome, its files were fresh but its cache was still named 'c7-v228'. sw.js reads `C7_VERSION` through `importScripts('js/version.js')`, and by default (`updateViaCache: 'imports'`) an imported script comes from the browser's HTTP cache, so a new worker could take the PREVIOUS version's number. main.js now registers with `{ updateViaCache: 'none' }`. Checked locally: the registration reports 'none', the cache is named 'c7-v230'; no console errors; 48/48 tests. The option takes hold the first time v230's main.js runs, so the v229 → v230 step itself may still read an old number once; from then on it reads fresh.

**2026-11-11 — an update could keep an old file under the new version (v229, pushed).** Found putting v228 on her Chrome: after "Force update" the app said v228, but Their Story still ran v227's lifemap.js. Cause, sw.js install: `cache.addAll(SHELL)` goes through the browser's own HTTP cache, and GitHub Pages sends `max-age=600`, so a new version installed within ten minutes of her last visit stored the OLD copy of each changed file under the new version name, and the cache-first fetch served it until the next release. Now the install asks the network for every file (`new Request(u, { cache: 'reload' })`). Checked: the same install code filled a test cache with all 64 shell files, lifemap.js fresh; 48/48 tests. Her other devices that installed v228 within ten minutes of an earlier visit get the fix by tapping the v229 "update ready" chip.

**2026-11-11 — "Became friends" is its own relationship milestone (v228, pushed; v231 moved the two friends left so the zodiac badge no longer covers the second one's head).** Her ask, on Bindi Irwin & Chandler Powell: "add the friendship as a milestone too", then "i want the relationship milestones like meeting and becoming friends to be included". Met already existed; becoming friends had no kind, so it could only be "Other". New kind `friends` ("Became friends", ✉ — not ✿, which a child's birth already uses) in `REL_KINDS` (lifemap.js, between Met and Started dating), with MARK_GLYPH / MARK_LABEL, `markKind`, and the spouse-picture list in `resolveMarkPicture`, so it also shows on each person's own life line. Its scene (story-art.js `SCENES.friends` + `MINI.friends`): two friends a little apart, a letter going back and forth (`.a-letter`, `st-letter` in app.css; reduced motion already stops `.st-scene *`). Fun & Zodiac's scene gallery lists it. Paste many guesses it from "friend / friends / friendship / pen pal" (checked after dating, separated and the rest, before met), and it is one-per-couple like met (`SINGLE_KINDS`). Also: a milestone dated as a span of years now reads as the span ("2013–2015") on the cards, not only its first year (`fmtWhen`). Her record: "Friends by letter and phone", 2013–2015, on Bindi & Chandler, linked to the same four sources. Checked on a local test couple (since removed): three cards (Met Nov 2013 · Friends 2013–2015 · Started dating Jul 2015), no repeat start card, the letter scene playing, "Became friends" in the + Milestone list, a 3-line paste guessed met / friends / dating, the Fun gallery shows it; no console errors; 48/48 tests.

**2026-11-10 — a couple's start year no longer repeats "Started dating" (v227, pushed).** Found adding Bindi Irwin & Chandler Powell to her Steve Irwin case: with the couple's start year set (2015) and a "Started dating" milestone in July 2015, Their Story drew a second card, "Together 2015", repeating it. Cause, `buildRelationshipLine` (lifemap.js): for a couple who never married, the start mark made from `relationship.start_date` had kind 'met' and was skipped only by a 'met' milestone that year, so a real 'dating' milestone never matched. Each person's own life line already used 'dating' for this (its partner start mark, ~line 170). Now the start mark of a non-spouse couple is kind 'dating' (the two-hearts scene, ♡), and a 'dating' OR 'met' milestone in the start year covers it; spouses unchanged ('married' only). Her words: "put the 2015 start year back but include the prerequisite" — the fix first, then the year back on her record. Also: "Edit the year" on an unmarried couple's start or end card titled its box "Year married" / "Year separated"; it now says "Year together" / "Year it ended" (relationship.js `renderEditYear`). Checked: six cases on `buildRelationshipLine` (Bindi's shape → no repeat; Met in the start year → no repeat; no milestones → "Together" stays; Met in another year → "Together" stays; spouse with Married → unchanged; spouse with a dating milestone the same year → still "Married", as before); a test couple in the local app (two cards and "Together from 2015", the other couple's "Together 2010" card with the dating scene, the box "Year together"), since removed; no console errors; 48/48 tests; three independent readers found nothing that relied on the old 'met' kind.

**2026-10-29 — the least-used pages, made easy to start (v226, pushed).** Her follow-up: "“least work” as the pages you use least". Measured from her own `data/c7.db` (read-only copy opened in sql.js, nothing written), counting the days in `change_log` she added or changed something, 31 Aug to 25 Oct: Review 24, People 23, Family tree 22, Evidence 22, Cases 19, Life line 14; Their Story 3, Import paste 3, Fun & Zodiac 2, Fashion 2, Patterns 1, Inspo 1, Questions 1; Board, My Shelf, Learn and Business products / locations 0. Her 8 picks (popups with a mock each, all the recommended option; memory note project_c7_least_used_pages_2026_10_29): (1) Board: with no theories it pins the case's people (`pinnedColumns`, up to 8, the ones with most to show first) with their linked evidence, and two birth dates that disagree get a red string between them (`col.strings`); a note says a theory takes their place. The board now draws "columns" (head card + items + strings) from either source. (2) Questions: an "Unclear: birth / death for X" question shows the competing dates as chips (`js/date-options.js`: `dateOptions` = on record + every non-rejected claim, one per distinct date, with its source word; `unclearDate` reads the question text). One tap answers it; a date not on record is accepted through `decideClaim` so it lands on the person; "Still unsure" folds the card. Review's "raise a question" now stores the person on the question (`decideClaim` sets `person_id`). (3) Learn: with no teachers the page is one box (`startBox`): paste a YouTube or Vimeo link and the teacher is made from the channel name (oEmbed `author_name`, `fetchOEmbed`) with the lecture under them; "Add a teacher by name" keeps the old form. (4) My Shelf: a "+ Product" row on the page (brand chips, "+ brand", product name, category chips, Add); the new product glows once. (5) A ★ Inspo button on every profile opens theme chips (tap to add or remove this person, "+ theme", "Open Inspo →"); the Inspo row keeps their photo, occupation and C7 link. (6) A Traits row on every profile: every trait used on a person (`store.listTraitTags`) as a chip, tap to tag / untag, "+ trait" for a new one. (7) Fun & Zodiac: when two Fun cases exist, the fullest is kept and an EMPTY one is soft-deleted (`getOrCreateFunCase`); one holding anybody is never touched. Her real data has this duplicate; it folds the next time she opens Fun & Zodiac. (8) Import folded into the profile: the tab is gone from the More menu; the profile's Paste takes facts as before, and two or more dated lines (or a table) draft to Review as the old Import did (`draftTimelineClaims`, now shared, in import.js); the Cases row's Import button and old `/import` links open the Paste box (`c7-open-add` = 'paste'). The case-level `#/import` page stays for family / series cases. Also removed the one "e.g." left in the Edit form (her no-"e.g." rule). Tested with a test person, brand, teacher, theme and Fun cases (since removed): Board pins the person, both dates with a red string and the evidence; one tap on 1507 answered the question and set the birth year; a 2-line paste drafted 2 events, a fact paste saved; a pasted YouTube link made teacher + lecture; a new brand and product on My Shelf; ★ Inspo add / remove / re-add; traits add and toggle (one early test run saved the trait but not the tag; it did not happen again in five later tries, including three cold opens of new people); the empty Fun duplicate folded with the person kept; 375px no sideways scroll on 5 pages; no console errors; 48/48 tests. NOT tested on her own data: the usage numbers come from the 25 Oct database file, so anything she did on another device after that is not counted.

**2026-10-29 — the quiet pages made lively (v225, pushed).** Her ask: "audit the app and find what i least work and improve the ui to make it more interactive". Read as: measure which pages have the least motion and hover, then fix them all in one pass. Counting animation hooks per `js/pages/*.js` put nine pages at 0 to 4 (Company, Event, Series, Family, Import, Commercial, Board, Learn, Questions), against 20 to 63 on the pages done in v205 to v222. All nine now follow the same rules as the rest of the app (one appended app.css block "The quiet pages made lively"): motion on arrival (`.zd-arrive`) or on a real change, never on a redraw; hover gives a lift; reduced motion turns it off. What moves: faces (key figures, cast, founders, family members) rise in turn, pop, and their photos develop; hover lifts a face with a brass ring. Dated rows (Event timeline, Company locations and products, Series installments and seasons) rise in turn and their dot pops; hover slides a row and grows its dot. The Event / Series / Business badge pops. Commercial chips pop in and lift on hover. Questions: cards, theories and theory-timeline rows rise; the star turns on hover and pops when tapped (`justStar`). Board: cards drop onto the cork left to right (`--c`), each pin pushes in, each solid string draws down (`pathLength=1`, only on solid strings, because pathLength rescales a dashed line's dashes), the red contradiction strings draw last; hovering a card re-pushes its pin. Learn: header shine and counts once a session (`learnSeen`); lectures and moments rise only when the teacher or view changed (`lastLearn` -> `.learn-enter`; the old base-class entrance on `.learn-lecture` is gone, so saving no longer replays every card); hover turns the platform mark and the teacher avatar. Import: the rows a paste reads rise one after another (`.pv-in`). The thing just added glows once (`.fresh`, the Fashion keyframes): an Event entry, a Series installment, a Company location or product (`freshEvent`), a question or theory (`freshQ`), a lecture (`freshLecture`). Counts count up once a session per case: Series installments, Company locations / products, Family members (`counted`). Tested on four test cases, a test teacher and a test person (since removed): arrival animations on all nine pages, the fresh glow on Event, Series, Company, Questions and Learn with no replay on the other rows, the star pop, Board strings (dashed stays dashed), counts landing on the true number; 375px no sideways scroll on seven pages, no console errors, 48/48 tests. NOT seen: the motion itself in a visible window (the hidden pane holds animations at their first frame; the checks read the animation names). Test-harness note: setting `c7-current-case` in localStorage does NOT switch the open case (only `ctx.setCaseId` does), so every case page drew the Event test case; the code paths were the same.

**2026-10-25 — backups keep real history (v223, pushed).** Found by a folder-audit session (B33 C4 LCM), checked on disk: `data/backups` held 30 backups from 22:48 to 23:14, 29 byte-identical and one 0 bytes. Cause, db.js `persist()`: every save (the minute sync marks the db dirty even when nothing changed) copied the on-disk file to a new backup, so the 30 kept spanned about 30 minutes of the same bytes and older history was pruned; a save cut off between `getFileHandle({create:true})` and the write left an empty file that counted as the newest backup. Now: a save hashes the new bytes (`sha256`) and, when they equal what is stored, writes nothing and backs up nothing; a backup is made only when the stored bytes differ from the newest backup (`lastBackupHash`, read once from the backups by `newestBackupInfo`) and the last one is at least 10 minutes old (`BACKUP_GAP_MS`, `wantBackup`, `noteBackup`); a backup write that fails removes its own empty file; `pruneBackups()` clears 0-byte `c7-*.db` files (they hold nothing) and does not count them. Same rules in browser storage (idb). Backups already on disk are left as they are. Tested in browser storage: a save with no change made no backup, the first real change made one, two more changes within 10 minutes made none; 48/48 tests. NOT tested: folder mode (the test pane cannot be granted the folder without her tap), so the 0-byte clean-up has only been read, not run.

**2026-10-25 — Inspo made lively (v222, pushed).** Her ask: "make the inspo page more lively with animations". inspo.js: once a session a shine crosses the header and its count counts up (`inspoSeen`, `.shelf-shine`, `countUp`). A brass-edged marker sits behind the open theme tab and glides to the next one when she switches (`.inspo-ink`, `moveInk`, `lastInk`). Cards rise in turn, their avatars pop, the first quote slides in and the accomplishments tick in one by one, but ONLY when the theme or the Cards / Quotes view changed (`lastShown` -> `.inspo-enter`); the old base-class entrance on `.inspo-card` / `.inspo-feed-item` is gone, so saving a person no longer replays every card. A photo develops over the initial (`.inspo-photo.in`, `pp-develop`). The person just added or saved pops with a gold glow and a ✦ (`freshId`, `.fresh`, `.fs-new`, the Fashion page's own keyframes). In the Quotes feed each quote rises as it scrolls into view (IntersectionObserver, `.wait` / `.seen`, a 6 s fallback shows them in a hidden tab). "n more quotes" opens with its quotes sliding in (`.opening`). Hover: the avatar tilts with a brass ring, the quote line thickens. Reduced motion turns it all off. Tested with two test themes and three test people (since removed): marker moved to the second tab, entrance on a theme switch, none on a save, the saved card fresh with its ✦, the feed quotes all shown; 375px no sideways scroll, no console errors; 48/48 tests. NOT seen: the marker glide and the scroll-in in a visible window (the hidden pane holds transitions).

**2026-10-25 — type a date or pick it (v221, pushed).** Her ask, with a screenshot of the Fashion "Date (optional)" box: "let me type in the date and pick date". Every `<input type="date">` in the app (Fashion, Fun & Zodiac birth date, Evidence "Content dated", a person's death date, and any added later) becomes one shared field (ui.js `enhanceDateInputs`, run app-wide by `watchDateInputs()` in main.js through one MutationObserver): a text box she types into as dd/mm/yyyy (the slashes come by themselves; 25.10.26, 25102026, 2026-10-25 and 25 Oct 2026 also work, `dtParse`) plus a calendar button that opens the browser's own picker (`showPicker`). The native date input stays in the page, unseen under the button, with its id and ISO value, so no page's code changed and its input/change events still fire (the Fun page's sign appears as the date is typed). A date that is not real (31/02) gets a red outline on leaving the box. Her typing is never rewritten mid-way (`selfPush`). Tested: parsing of 9 forms, typing digit by digit, a calendar pick filling the box, a bad date, the Fun sign preview; 48/48 tests. NOT seen: the picker opening in a visible window.

**2026-10-25 — Fashion made lively (v220, pushed).** Her ask: "make the fashion page more lively with animations", then "push". Both the shared gallery and a person's own Fashion tab (fashion.js `liven()`): each picture rises in turn and, once loaded, develops from soft to sharp (`.fs-live`, `img.in`, the People page's `pp-develop`; a 4 s fallback shows it anyway); a picture added in the last 10 s (`created_at`) pops in with a gold glow and a twinkling ✦ (`.fresh`, `.fs-new`); a pointed-at picture lifts, its photo zooms and its tag slides up. The shared gallery's chips pop in and its count counts up once a session (`gallerySeen`); a person's count counts up once a session per person (`personSeen`); each year band's line draws across (`.fs-year`). The hide-until-loaded rule is scoped to `.fs-live`, so Their Story's "Pictures together" (which reuses `.fashion-card`) is untouched. Reduced motion turns it off. Tested with a test person and two test pictures (since removed): both pages, fresh glow on new pictures, year bands; 48/48 tests. NOT seen: the develop in a visible window (the hidden pane holds lazy images and animations at their first frame).

**2026-10-25 — each person gets their own Fashion page (v219, pushed).** Her ask, on Ivanka Trump's file: "when i click fashion on ivanka trump, takes me to fashion page. i want a specific fashion page for each person". Fashion is now a real tab inside the person's file (`TAB_MODULES.fashion`, `#/subject/<id>/fashion`, with a count of their pictures on the tab), drawn by `fashion.js`'s new `renderPerson`: only their pictures (`listStyleImagesForPerson`), newest first in year bands (the timeline of their style; "Undated" last), + Add with the form already set to them (the "Who is this?" field hidden, `preset`), a "Pull from Wikimedia" button when they have a Wikidata id (`runAutoPull`), and a paste anywhere on the tab saved to them; the viewer still captions, removes and retags. The Profile's Fashion widget "All →" now opens this tab too. The all-people gallery `#/fashion` (from People's Fashion button) is unchanged. Tested with a test person and two dated test pictures (since removed): the tab opened inside the file, bands 1537 then 1520, + Add pre-set to them; no console errors; 48/48 tests.

**2026-10-25 — My Shelf made lively (v218, pushed).** Her ask: "make the my shelf page more lively with animations" (the page already had a sliding switch and cards rising in). shelf.js: once a session a shine crosses the header and its counts count up (`shelfSeen`, `.shelf-shine`, `countUp`). Each card's swatch is now a small drawing of its category instead of a letter (`SWATCH_ART`: a jar, a lipstick, a perfume bottle, a star, in the category colour) that acts out on hover (the lid lifts, the lipstick winds up, a mist puffs, the star turns) with a sheen over the swatch. By zodiac puts each animal's living face (`zodiacSvg`) on its group, hopping when the group is pointed at; By category's dots pulse. Switching between the two glides every card from its old place to its new one (FLIP in `renderSections(true)`: `.flip`, `.shelf-swap` holds the rise-in off). Reduced motion turns it off. Tested with two test brands and five test products (since removed): 5 drawings, counts 5 and 2, the switch to By zodiac glided all 5 cards and gave Snake and Monkey their faces, everything settled after; 375px no sideways scroll; 48/48 tests. NOT seen: the hover acting-out (a mouse hover cannot be faked in the test pane).

**2026-10-25 — Patterns made lively (v217, pushed).** Her ask: "make the patterns page more lively with animations" (the page is the Traits gallery). patterns.js: the trait chips pop in one after another when the gallery is drawn (`.pt-chips-in`, first paint only) and lift on hover; picking a chip pops it (`.pop`) and swaps the results (`.pt-out` fades the old for 160 ms, then the new groups rise). Each result group (`.pt-group`) rises in turn, a gold 9 spins on beside its title (a disc for Life path 9, a rounded square for Born on the 9th), its count counts up (`countUp`) and its people slide in one after another; "★ both" twinkles and a sheen crosses it. + Tag people fills a bar and ticks each name into the app's live feed (`renderWikiFeed`, "— tagged" or "— added from Wikidata and tagged"), the Done note rising in under it. Reduced motion turns it off. Tested with three test people and two test traits (since removed): both groups with the right people, ★ both on the one who is both, the swap to another trait, a + Tag people run (bar 100%, 2 feed lines, Done note); no console errors; 48/48 tests.

**2026-10-25 — Fun & Zodiac made lively (v216, pushed).** Her ask: "make the fun & zodiac page more lively with animations" (built straight, like v205-v211; the page-wide `.zd-arrive` rise already ran here). The intro ✦ twinkles (`.fz-spark`). Typing a birth date shows that animal's living face and its element beside the field (`showSign` in fun.js, `signFor`; a date by Lunar New Year it can't settle says "sign unsure") and lifts its tile in the twelve (`.pick`). Each sign group carries its living face in the title (`.fz-gface`), which hops when a row in it is pointed at, and a pointed-at row shows a zone-colour edge. After + Add the new person is greeted on that one redraw (`justAdded` → `.fz-hello`): the row slides in with a gold glow and its traits pop one by one, their group's face and their tile in the twelve hop, and the page scrolls to the row. Reduced motion stops all of it. Tested on the sandbox: 1 Jun 1990 = Horse · Metal with the Horse tile lit, 20 Jan 1990 = Snake (before that year's new year), clearing empties it; a test person added greeted correctly (row, Horse group and tile, chips), then removed; 375px no sideways scroll; 48/48 tests.

**2026-10-25 — the twelve cartoon animals on Fun & Zodiac (v215, pushed).** Her ask: "add the 12 cartoon zodiac animals to Fun & Zodiac too". A panel "The twelve animals" above the scene gallery: story-art's own `zodiacSvg` faces (they bob and blink as everywhere else), in zodiac order Rat to Pig, 6 across (4 on a phone). Each tile: the face, its name (`animalLabel`, so "Rabbit (Cat)"), its latest year up to now (a plain calendar-year count off `animalIndex`), and "· N here" when people on this page share it (read from the page's own sign groups, `signFor`). The trine colour runs along the bottom edge (`--zc-*`); this year's animal (Horse, 2026) is ringed. They pop in one after another once a session (`zooSeen`, `.fz-zoo-in`), and a pointed-at face hops (`zm-hop`); reduced motion stops it. Checked: 12 faces with the right years, Horse ringed, 4 columns at 375px with no overflow, no console errors, 48/48 tests.

**2026-10-25 — the scene gallery on Fun & Zodiac (v214, pushed).** Her ask, after the Their Story mock: "add the scene gallery to the Fun & Zodiac page". A last panel, "Every milestone scene", shows all nine Their Story scenes (`SCENE_GALLERY` in fun.js: met, dating, engaged, married, child, separated, death, reunited, other), each the timeline's own `sceneSvg` with a title and one line on what moves (the mock's wording). Each plays once as it scrolls into view (`playOnArrival`, `scenesSeen` kept for the session, so a redraw after adding someone plays nothing) and again while pointed at (mouseenter adds `.st-run`). Grid of 3 (2 on a phone), lifts on hover; reduced motion stops it all. Checked: 9 cards, the Married bells swing on hover, 2 columns at 375px with no sideways scroll, no console errors, 48/48 tests.

**2026-10-25 — People is the primary tab (v213, pushed).** Her ask: "make people the primary tab". People now sits first in the top nav and the phone tab bar (People · Cases · Review · …), and `HOME_ROUTE` in main.js is `people`, so every fallback home (a bad route, a missing case) lands on People. A launch with no hash still reopens where she left off, except when that was the Cases list (`#/cases`), which now opens on People instead. Every "Go to Cases" button on a case page with no case open stays as it is (it really means Cases). Checked: a launch with `c7-last-hash = #/cases` opened on `#/people` with People lit; 48/48 tests.

**2026-10-24 — zodiac map: ✕ off the titles, lines under the faces (v212, pushed).** Her ask after v211: "move the ✕ off the titles and put lines under faces". `drawClashLines` now measures from layout offsets (`boxIn`, offsetLeft/Top up to `.zmap`), not the screen, so a zone still rising in no longer shifts the lines or the ✕. The ✕ walks along its line from the middle (steps of 0.04) to the first spot that covers no zone title, animal row, face or other ✕; if none, a second pass lets it sit beside an animal row. Layers: `.zmap-lines` z-index 1, `.zmap-person` relative z-index 2, `.zmap-clash` z-index 3; the zone arrival is `backwards` (not `both`), so a held transform never lifts a zone's faces under the lines. Tested on the Tudors with test birth dates put in and taken out: both ✕ clear of every title, face and animal; the point at a face centre hits the face, not the line; 48/48 tests. NOT seen in a visible window (the hidden pane never fires the ResizeObserver).

**2026-10-24 — the zodiac map comes alive (v211, pushed).** Her ask: "make the zodiac map page more lively with animations" (built straight, like v207-v210). Each animal head is now the living cartoon face from story-art (`zodiacSvg`, bobs, blinks, ears twitch); an empty animal stays still and greyed. On arrival (`.zd-fresh`) each cartoon hops in after its zone, and the zone counts count up. Pointing at a zone makes its animals hop in turn and its border glow. Pointing at a face (`lightMap` in `renderZodiacMap`): their zone mates (harmony) glow in the zone colour, their clash partners ring red and shake, a red spark runs along each clash line from that face, the ✕ pulses, their own animal hops and everyone else steps back. Clash lines now carry `data-a` / `data-b` / `data-pair` and are also drawn once straight away (not only by the ResizeObserver). Reduced motion turns it off (no spark). Tested on the Tudors with test birth dates put in and taken out again (Henry VIII Pig hovered: 2 clash lines, 2 sparks, Catherine and Elizabeth I ring red; Catherine hovered: Elizabeth I and Anne Boleyn glow as harmony), phone 375px no sideways scroll, 48/48 tests, no console errors. NOT seen: the motion in a real visible window (stills only).

**2026-10-24 — the family tree page made lively (v210, pushed).** Her ask: "make the family tree page more lively with animations" (built straight, like Inbox v207 and People v208). Header counts count up once (`countUp` now lives in js/ui.js; people.js uses it too). Tree, on a NEW tree only (`.tree-animate`): faces pop after their row rises, the focus face sends out two rings, marriage beads and Their Story pills pop onto the rails after the lines draw and a heart floats up from each pill (bead and pill draw inside an inner `<g class="tree-pop">`, because a CSS transform on the outer g would replace its translate). Hover a person: lit lines glow and a soft light runs along them, parents down to children (`light()` copies each hot line into `<g class="tree-flow">`, which sits above the lines and below the beads, pills and labels; skipped under reduced motion); a lit or hovered pill beats. Tap a person: a ring ripples from the face and their family does a small wave, nearest first (`greet()`); the card deals its lines in. View switch: `.zd-fresh` (page new or view changed, removed after 2.6 s) plays the view body fade (it used to replay on every zoom), the picked tab icon pops, Zodiac map zones rise and faces pop, clash lines draw in and their ✕ pulses, Lifeline rows rise in turn. Number panels on page open (`.zd-enter`): the life-path bars grow, the grid arrives; a new grid sort shuffles the rows in (`.lp-swap`). Reduced motion turns all of it off. Tested on the Tudors: lit line + flow, tap ripple + wave, map and lifeline arrivals, zoom plays nothing, phone 375px no sideways scroll, 48/48 tests, no console errors. NOT seen: clash lines and life-path bars (the sandbox Tudors have no full birth dates), the motion in a real visible window.

**2026-10-23 — the relationship timeline moves: scenes per milestone + cartoon zodiac (v209, pushed).** Her ask: "make the relationship timeline animated with animations relevant to timeline e.g. wedding, children, and make animated cartoon chinese zodiac". Mock first (their-story-animated-mock.html, published as an artifact), then her 8 picks: keep the cartoon faces but "improve their quality" (shading gradients, outlines, eye shine, a shadow; sticker on a white disc); a milestone WITH a photo keeps the photo, with a small moving icon in its corner; children come from the tree by themselves (`coupleChildIds` — a child both partners are parents of, "X is born", derived on read, its card opens the child's profile); play once on arrival, again on hover; shown on Their Story, the profile's Their story box, the tree's Lifeline tab and (animal only) the person's own life line; endings are two kinds (an end in the year one of them died = a quiet candle and "Ended by a death" / "until a death" in the header and boxes; otherwise the cracked heart); the line draws in and a small heart travels along it; the animal is a corner badge with its name. The drawings live in ONE module, `js/story-art.js` (`sceneSvg`, `miniSvg`, `zodiacSvg`, `sceneKind`, `playOnArrival`, shared gradients in a hidden `#st-defs` svg); `buildRelationshipLine` takes `children` and `people`. Motion rule: a moving part carries an `a-*` class and only moves under `.st-run` (added once per card per visit) or hover; the animals' `z-*` bob/blink always run; reduced motion stops all. Trap: never put a CSS animation on an SVG element that has its own `transform` attribute (the animation replaces it) — wrap it in a `<g>`. Found and fixed in passing: on every poster (person life line too) the line sat a card-height below the dots on a computer, and on a phone the line ran beside the dots and a left-hand card dropped under its dot (grid placement of the absolutely positioned spine and the dot); the travelling heart is placed from the dot's measured position (`--st-x/--st-y`, `--st-len`). Tested on the Tudor sandbox (Henry & Anne with test milestones, since removed) at desktop and phone; zodiac tilt-free; tests 48/48.

**2026-10-23 — People made lively (v208, pushed).** Her "make the people page more lively with animations". people.js: on arrival (once per visit, `peopleSeen`) the teal edge draws down, a sheen sweeps the header (a background sweep, `pp-sheen`, so the header needs no `overflow:hidden` that would clip the edge), the header numbers count up (`countUp()`, `data-count`, setTimeout fallback), the meta facts pop and the buttons rise. Tiles rise one after another, each photo develops from soft to sharp (`pp-develop`), the teal line under the photo draws across, the zodiac/number tokens pop in; `.zd-tiles-in` comes off once they've landed so hover glides. Switching a filter drops the old tiles away first (`.pp-out`, 170ms), then the new ones rise. On a mouse a tile tilts toward the pointer with a light over the photo (`tiltTiles()`); a press sinks it; the + turns on hover; Find photos' icon nudges; a possible-duplicate flag breathes pink. `.zd-meta span span { display: inline }` keeps a counted number next to its word. Reduced motion: all off.

**2026-10-23 — Inbox made lively (v207, pushed).** Her "make the inbox page more lively with animations" + "and push". evidence.js: a `.zd-inbox` page with the Zanda header card ("N waiting in the inbox" pill, Grid/Inbox tabs in the top row with a pink count badge, ADD IMAGES · ADD EVIDENCE). The drop zone has marching dashes and a bobbing picture icon (`.dz-ic`); dragging an image over it swells it and makes the icon jump. Inbox cards rise in one after another (`--i`), each picture fades and settles in once loaded (`img.in`). A card that has a title and a person gets a green edge with a pop (`.ready`/`.just-ready`), and the Save button gives a little hop while anything is ready. Apply to all ripples across every card (`.flash`). Saving stamps each filed card FILED and sends it up and away one after another (`flyOut(cards,'filed')`, `--k`); Delete shrinks the card away (`'gone'`). Grid cards rise in, lift on hover and zoom the picture. Reduced motion: all off, pictures shown at once.

**2026-10-23 — Review made lively (v206, pushed).** Her "make the review page more lively with animations". review.js: a `.zd-review` page with the Zanda header card (N in the queue · what's drafted · decided this sitting · ACCEPT ALL / REJECT ALL). `leave(card, how)` stamps the card (ACCEPTED green, REJECTED red, QUESTION violet, SKIPPED grey — `.rv-stamp`) and sends it off (accept → right, reject → left, skip → to the back, question → up) before the redraw; the next card comes in from the same side (`arrivedFrom` → `.rv-in-*`), its pieces rising one after another. `card.dataset.busy` makes it one decision per card even on a double-tap. A small deck shows behind the card while more wait (`.rv-deck-1/2`). The bar grows from `lastPct` to the new value with a moving shine. Finishing the queue bursts 18 confetti pieces around the CASE REVIEWED stamp. Reduced motion: instant, no stamps flying.

**2026-10-23 — the dashboard (Cases) made lively (v205, pushed).** Her "make the dashboard more lively with animations". cases.js: a `.zd-dash` page; a new "waiting" pill row in the header (to review · images waiting · open questions, summed across cases — a pill with something in it is "hot", an empty one dimmed); `liveliness()` counts every `[data-count]` number up from 0 on arrival (once per visit, `dashSeen`, reset on leaving; a setTimeout fallback always lands the true number, even if the tab was hidden), adds `.dash-in` for 2.6s (teal edge draws down, a sheen sweeps the card, pills pop, tiles rise one after another), and tilts each tile toward the pointer on a mouse/pen (`--rx`/`--ry`, light glides over the photo via `--mx`). Also: hot pills' icons nudge every few seconds, tile attention chips breathe, the NEW plus turns on hover, a "Last opened" tag slides onto the case she was last in, the ⋯ menu pops. Reduced motion turns all of it off. Tilt not testable in the preview pane (it reports a touch pointer).

**2026-10-23 — EVERY page in the Zanda style (v204, pushed).** Her "do it for all pages all at once and push all at the same time" (push authorised in the ask). Done app-wide rather than page by page: `#page-root` and `#drawer` carry `.zd` (index.html), so every `.btn` on every page and drawer is the squared uppercase Zanda button; the "EVERY page" block at the end of app.css adds titled panels (a `.panel-title`/`.section-label`/`.row.between` first child becomes a title row with a hairline), squared tabs (`.tab-strip`), squared segmented switches (`.seg`, `.view-toggle`, `.tabs`, `.shelf-segctrl` with its sliding thumb), squared inputs with a teal focus ring, the People-style tiles everywhere (Cases), list rows with a teal edge that slides in, pill chips, the empty-state button. Shared headings become header cards by CSS: `.shelf-topbar` (Shelf, Inspo, Learn) and the Event/Series/Company opening panel. Cases got a real header card (cases.js: count pill, kinds meta, NEW + MOVE ALL TO PEOPLE). Animation: main.js adds `.zd-arrive` to the page for 1.4s on each route change, so a page's blocks and tiles rise in as she arrives but never on a redraw after an edit; the drawer's contents slide in. Checked all 18 pages for errors and phone overflow, night theme on Inbox.

**2026-10-23 — People page redesigned the same way (v203, pushed).** Her "redesign the people page the same way". people.js render: `.stack.zd.zd-people` — a header card (teal edge): "N people · every case" pill, "People" title, icon meta (cases · with a photo · not in a case yet), buttons + PERSON (filled) · FIND PHOTOS with a count badge | FASHION. Then a `.zd-card` with filter TABS with count badges (All · Possible duplicates (pink) · No photo · Not in a case — a filter with nobody in it is hidden; her pick remembered in `c7-people-filter`) over the tile grid. Tiles: squared 6px, teal line under the photo, lift + photo zoom on hover, staggered rise-in (`--i`) on arrival and on a filter switch — not on a redraw after an edit (`peopleSeen`, reset on leaving the page). Empty slots hidden so no double gap.

**2026-10-23 — Family tree page redesigned the same way (v202, pushed).** Her "redesign the family tree page the same way". relations.js render: `.stack.zd.zd-treepage` — a `.zd-subbar` with the view switch as one squared uppercase group `.zd-seg` (TREE · ZODIAC MAP · LIFELINE with a pink couples badge · FAMILY TABLE, chosen one filled teal) + buttons FROM WIKIPEDIA (filled) · ADD & LINK · FROM PEOPLE · LINK TWO · QUESTIONS (the three old underlined text links are now buttons), a row of count pills `.zd-stat` (people · relationships · couples · parent–child links, popping in), then every view inside ONE titled panel (`VIEW_TITLE`; Lifeline's own inner panel sits flat) and the two number panels titled the same way. Tree toolbar (`.tree-grp`, `.tree-switch`, `.tree-count`, `.tree-more`) squared + uppercase under `.zd`; the full-screen overlay is `.tree-full.zd` so it matches. Rises in once per case/person (`treePageLast`); the view body fades on each switch. Phone: tighter 30px buttons. `star` icon added to ui.js ZD_ICONS. Tested on the Tudor sandbox (all four views, full screen, phone).

**2026-10-23 — Their Story page redesigned the same way (v201, pushed).** Her "redesign the relationship page the same way". relationship.js render: `.subject-layout.zd.zd-rel` — header card with a PINK left edge: pink "♥ Married 1533 · 3 yrs" pill + TREE button on top, both round faces overlapping (each opens that profile), "A & B" name, icon meta line (married/together year · separated · ages then · milestone count), buttons + MILESTONE (filled) · PASTE MANY | one button per partner, then two boxes: Together (Married · Separated/"Until 1536, a death"/"Now still together" · Years — hidden over 90 · Ages then) and Compatibility (the verdict chips, popping in). Story line and Pictures together are titled panels in the second card. Rises in once per relationship (`relLast`), not when a milestone is added. `zdIcon`/`ZD_ICONS` moved to ui.js (shared by subject.js and relationship.js; added back, user, cal, hourglass).

**2026-10-23 — Profile redesigned in Zanda's style (v200, pushed).** Her ask: "use zanda as inspiration for chip shapes and font and redesign the profile view" + "include animations where relevant to make the app lively". Mock approved with: keep C7 teal, UPPERCASE buttons, Life line KEEPS her photo cards (option A — only font, buttons and panel heads change). App-wide font is now Open Sans (tokens.css --font-body/--font-title; Cute theme keeps its own). subject.js: the left rail is gone — one `.zd-head` card (teal left edge): grey "Died … · aged" / "Age N" pill (hidden over 120 = missing death date), "● Active ▾" status select (writes person.status), round 72px face, name, icon meta line (born · birthplace · nationality·gender · occupation; icons from `zdIcon()`/`ZD_ICONS`), squared outlined uppercase `.zb` buttons (ADD filled, PASTE, EDIT | review, Their story — a ▾ menu when several partners, WIKIDATA when wikidata_id), two boxes Demographics + Numerology & zodiac. Then `.zd-card`: tabs across the top with count badges (Relations = people in case, Evidence = links, Review = pink) and a sliding underline, Arrange moved onto the tab row. Every `.btn` inside `.zd` takes the Zanda shape (so tab pages mounted under the profile match). Panels get a title row with a hairline. Animations: header pieces and panels rise in, face pops, badges pop — ONCE per person (`zdLastPerson` → `.zd-enter`), not on in-place re-renders; status dot pulses; buttons lift; heart beats on hover; reduced-motion turns all off. Tested on the Tudor sandbox at desktop, phone and night.

**2026-10-23 — Their Story easy to see from the profile (v199, pushed).** Her "make it easier to see the relationship timeline" → 3 mocks → she picked all three. A: a pink "♥ Their story" chip (`.story-chip`, `--zc-pink`) under the Marital row and in the header beside + Add, for EVERY spouse/partner of the person (replaces the old case-subject-only `theirRel` button; `couples` in subject.js). B: a new Profile widget `their-story` (profile-widgets.js, default on, hidden when no partner) between Life line and Family — one `.story-row` per partner: both faces, years together (stop at separation or first death; hidden over 90 = missing death date), up to 5 milestones on a mini line, Open →. `loadWidgetPrefs` now slots a new widget in after its WIDGET_DEFS neighbour instead of at the end. C: on a one-marriage rail the "m. year" label / empty dot became a pink pill "♥ 1486" (or "♥ story"); hover shows a tip with the milestones, tap opens Their Story (year now edited from Their Story). Numbered beads unchanged. Tested on the Tudor sandbox only.

**2026-10-22 — Their Story made obvious (v198, pushed).** Her "make it more obvious" after asking how to view relationship timelines: tapping a person on the tree now shows a "Their story" row in the card — one chip per marriage/partnership, each opens `#/relationship/<id>` — and every numbered marriage bead on the rail is itself tappable (cursor + "tap for their story" tooltip). Single-couple lines still use the "m. 2009" year / empty dot (replaced by the pill in v199).

**2026-10-19 — Family tree tidy-up (v197, committed, NOT pushed — awaiting her look).** "improve family tree display to make it more neat and clean, use animations and interactive designs" → mock → her picks: one numbered marriage rail (no nested arcs; beads 1,2,3 in marriage order, a child hangs from its own marriage bead), rounded-elbow connectors, hover lights a family line (ancestors, descendants, spouses, siblings; edges lit only when every id in `e.ids` is in the kin set), tap = small card (Open profile) + glide to centre, double-tap = profile, Ctrl/⌘+scroll zooms, lively entrance (rows rise by generation, solid lines draw in — only for a NEW tree, tracked in `treeSeen`), one tidy toolbar. tree.js layout is unchanged except new edge fields (`ids`, `nth`, `badgeX`, drop `trunkX/trunkY1/busY`); renderTree skips drawing trunk/bus (each drop is one elbow). Compact profile widget keeps one-tap-opens. Not built: generation labels in the margin. 48/48.

**2026-10-15 — Learn page (v196, committed, NOT pushed — she asked to design it well before pushing).** "list people as part of my education journey so i can post links of their video lectures and include timestamps of significant things they say and quotes". Mock then her 8 picks: own "Learn" page (not Inspo); tapping a time plays the video INSIDE C7 and jumps there (YouTube + Vimeo via iframe postMessage seek; other links open in a new tab at that time); moment kinds Quote / Key point / Question / Action to try (ticks done); teachers grouped by subject; lecture Queued/Watching/Watched chip; add one at a time or paste many ("12:30 text", quote marks = Quote); Wikidata photo, upload and optional C7 link as on Inspo. Tables learn_teacher/learn_lecture/learn_moment (db.js MIGRATIONS, schema.sql, sync.js). Pure helpers + tests in js/learn-parse.js (48/48). Redraw rule: the player iframe restarts if moved, so a moment change repaints ONLY that lecture's moment list. Photo/Wikidata/link code is duplicated from inspo.js, not shared — fix both if you change one.

**2026-10-08 — Inspo Board photos / Wikidata / C7 link (v195).** Her "do all" on the three disclosed gaps: `inspo_person` gained photo_path, photo_url, wikidata_id, person_id (ADDED_COLUMNS). Form: "Find on Wikidata" (searchPeople → pick → name + one-line description blank-only + fetchItemPhoto), "Upload photo", optional "Same person in C7?" select (falls back to their photo, adds a "C7 ↗" button). Photo shown over the coloured initial, which stays if none.

**2026-10-08 — Inspo Board (v194).** "an inspo board where i can add
people, with their quotes and accomplishments for different themes e.g.
productivity inspo page". Her picks: inside C7; each theme has its OWN people
(same person under two themes = two rows); Cards / Quotes toggle (reuses My
Shelf's sliding segmented control). New free-standing tables `inspo_theme` +
`inspo_person` (MIGRATIONS in db.js, schema.sql, added to sync.js
SYNC_TABLES); quotes + accomplishments are one-per-line text. Page
`js/pages/inspo.js`, nav link "Inspo". No photo / Wikidata pull yet (coloured
initial instead) — disclosed scope. 44/44 tests.

**2026-10-01 — My Shelf: her beauty inventory, grouped by brand
zodiac (v193).** "i want to add skincare brands and beauty brands so i can
organise my inventory of products so i can group them in
numerology/astrology" + "makeup perfume etc" + "i want it to have
animations" + "insert this into c7" (over a standalone-app option she'd
first been offered). Mocked first as a Design-canvas artifact — her
answers there set the real shape: 12-animal zodiac as the primary grouping
(not the 5-element Wu Xing the mock defaulted to), and Wikidata-first-then-
manual for each brand, same as v192. No new case kind, no parallel data
model: a beauty brand IS a Business/corporation case (company.js, already
built for Songmont/Anytime Fitness), now with a fourth tab, Products —
what she personally owns from that brand (name, category, a note),
case-scoped `event` rows at `kind='shelf_item'`. Named deliberately NOT
`'product'`: the Commercial tab's own BIZ_MILESTONE_KINDS already uses
`'product'` for a brand's "product launch" milestone, a different fact
(the brand shipping something) from this (her owning something) — caught
before it shipped as a collision, not after. `category` reuses `event.place`
rather than a new column (unused by every other kind). My Shelf
(js/pages/shelf.js, new nav item) is the one cross-case view: a
`store.listBeautyProducts()` JOIN pulls every brand's products with their
case's own founding facts attached, a segmented "By category / By zodiac"
toggle (her animations ask — sliding thumb, staggered card entrance,
reduced-motion respected) regroups them live. The zodiac comes from
chinese.js's existing `animalIndex(year)` — a plain calendar-year lookup,
not `signFor()`'s lunar-boundary-exact version built for a person's birth
date — because almost no brand has a known day of founding (Songmont and
Anytime Fitness both only ever gave a year): `signFor()` would refuse
every single brand on the shelf. Disclosed, not silent: a January/early-
February founding could in principle land a calendar year off from the
true lunar sign, same honesty-over-guessing spirit as the rest of the app,
just not worth person-level rigor for a shelf. Colour is `indicators.js`'s
own `animalChipHtml` — the exact trine-coloured pill already used on every
other animal in the app (the life-path grid, the subject header), not a
new palette; category badges reuse the plain `.chip` green/red/violet/teal
variants that already exist. A brand with no founding year yet buckets
into an honest "Zodiac not set yet" group rather than being silently
dropped. Verified live: built two real brands (Songmont, 2013; SK-II,
1980) plus one with no founding date at all, added a product to each,
confirmed My Shelf showed "3 products · 3 brands," the right animal per
year (Snake for 2013, Monkey for 1980 — both checked against the real
60-year cycle before writing any mock data), the undated brand landing in
"Zodiac not set yet," the category/zodiac toggle re-sorting and
re-animating correctly in both light and dark theme, and clicking a card
opening straight into that brand's own case. 44/44 in
`tests/browser-tests.html`. Bump-then-verify, service worker cleared
before the first test.

**2026-09-30, earlier — a plain "look this up here" link for a business
Wikidata barely covers (v192).** She sent a Style Encyclopedia page for
Songmont (a real handbag brand) and, once the founding facts were typed in
by hand — Wikidata has no usable entry for it at all, not even the gap
v191 just covered — asked to "add [the URL] for looking up." Not a
Wikidata problem this time: there was nowhere on a business case to keep
an arbitrary source link at all. Added one: a new `reference_url` column
on `case_file` (schema.sql, db.js), editable from the same founding-
details form as the other business facts, with its own caption ("a page
worth going back to when Wikidata doesn't have enough") so it reads as a
companion to the Wikidata controls, not a replacement for them. Typed
loosely and kept honest, same spirit as the date fields: a bare
`stylencyclopedia.com/brands/songmont/` with no `https://` gets it
prepended before saving, same "forgiving in, exact out" rule v190 applied
to dates. Shown as a plain outbound link, labeled by hostname only
(`↗ stylencyclopedia.com`, via a `hostOf()` matching questions.js's own
link-labeling convention) — never fetched, parsed or treated as a second
Wikidata source; it's a bookmark, not a data pull. Verified live: created
a throwaway Songmont business case, typed 2013/Beijing/China and the bare
domain into the new field, saved, and confirmed the summary read "Founded
2013 · Beijing, China" with "↗ stylencyclopedia.com" appearing underneath,
linking to the exact full URL (scheme correctly prepended) when read back
from the form. 44/44 in `tests/browser-tests.html`.

**2026-09-30, earlier — Wikidata had no founder data at all for a real
business, and the location fact it did have was the wrong one (v191).**
"c7 is not extracting all info from wiki for anytime fitness despite it
showing on website" — no bug in the query logic, a genuine gap in what
Wikidata (the structured database the pull reads) has on file versus what
Wikipedia (the article she was looking at) shows. Checked three things
live against the real item (Q4778364) before touching any code: (1)
Wikidata's founding date (P571 = 2002) is correct and already pulled fine;
(2) Wikidata has zero P112 (founder) claims for this company, even though
Wikipedia's infobox names three (Chuck Runyon, Dave Mortensen, Jeff
Klinger) — and none of the three has their own Wikidata person-item
either, so no query, however written, could retrieve them; (3) Wikidata
has no P740 (location of formation) for this item at all, only P159
(headquarters = "Hastings"), a distinct fact `company-facts.js` never
read — and headquarters is genuinely shakier than founding location here,
since Wikipedia's own infobox disagrees with Wikidata and says "Woodbury,
MN" instead. Two different fixes for two different problems: founders
needed no code change at all — the existing "+ Add founder" button (v188)
is a plain typed-name field, not a Wikidata lookup, so she can just type
the three names in by hand. Location got a real, disclosed feature add,
after asking her: `FACTS_QUERY` now also reads P159 (+ its own P17
country, same pattern as P740), and `applyCompanyFacts` fills new
`headquarters_city`/`headquarters_country` columns — but only as a
labeled fallback. The Overview summary line shows the real founding
location when it has one; only when that's blank does it show
"Headquarters: Hastings, United States" (never silently as if it were the
founding fact), and the same labeling carries into the edit form, with its
own caption explaining when it's shown. Founding location and headquarters
are stored and edited independently — typing one never touches the other.
Verified live end-to-end: created a throwaway Anytime Fitness business
case from the real Wikidata record, confirmed the summary read "Founded
2002 · Headquarters: Hastings, United States" and "No founders yet.";
typed "Chuck Runyon" into "+ Add founder" and confirmed it saved as a real
founder with no Wikidata match needed; typed a founding city ("Woodbury")
and confirmed the summary switched to it and dropped the headquarters
fallback, while the stored headquarters fields survived untouched
underneath on reopening the edit form. 44/44 in `tests/browser-tests.html`.
Bump-then-verify as always — unregistered the SW and cleared caches before
the first test, not after a false failure this time.

**2026-09-30, earlier — a loosely-typed date needed leading zeros it was
never told to expect (v190).** She typed "2002-2-22" into the new business
case's founding-date field and got "Date not recognised" — a real papercut,
not a fluke: `parseDateInput()`'s day-precision regex required exactly two
digits for month and day (`\d{4}-\d{2}-\d{2}$`), silently rejecting a
single-digit month or day even though every placeholder in the app
("1955-04-15, 1955-04 or 1955") implies loose, forgiving typing. Checked
scope before fixing: this exact function is hand-copied, byte-identical,
in three places — `event.js`, `series.js`, and the just-shipped
`company.js` — so fixing only the page she happened to hit would have left
the other two silently broken the same way. Fixed in all three: the day
and month segments now accept 1 or 2 digits (`\d{1,2}`) and are zero-padded
when building the stored ISO string, so "2002-2-22" and "2002-02-22"
produce the identical stored value. Bundled a small, adjacent correctness
fix while touching this code: the original regex only checked digit COUNT,
never the actual value, so "2002-99-99" would have silently been accepted
as a "valid" day-precision date before this — now month (1–12) and day
(1–31) are range-checked and a nonsense value is refused like any other
unrecognised input, same as it always claimed to. Verified live: created a
throwaway business case, typed the exact reported "2002-2-22" — saved as
"Founded 22 Feb 2002"; re-opened the edit form and confirmed it read back
zero-padded ("2002-02-22"); confirmed "2002-13-01" (invalid month) is
still correctly refused without disturbing the already-saved date;
confirmed a non-padded month-only ("1998-6") and a plain year both still
save correctly. Re-verified event.js and series.js load with no console
errors after the same edit (not separately exercised through their own
UI — the change is identical and mechanical across all three). 44/44 in
`tests/browser-tests.html`. Caught the project's own stale-service-worker
trap mid-session (edited the files but hadn't bumped the version yet, so
the first re-test silently re-ran the OLD cached code and still failed) —
bump-then-verify, not verify-then-bump, as always.

**2026-09-30, earlier — every tag/untag push had been failing since sync
shipped; 471 records stuck, fixed (v189).** She sent a screenshot of the
sync drawer, no text: `STATUS problem — see below`, `WAITING TO UPLOAD 471`,
and the actual Postgres error inline — `invalid input syntax for type
uuid: "a21c5333-6e4d-4115-b902-946e2b967255:person:8a72ffb9-55d1-42f8-900c-
22023545e8e9"`. Confirmed with her first that this predated the business-
case-kind push (it did — ruled out as the cause before digging further).
Root cause: `c7_records.id` (the cloud sync table) is a `uuid`-typed
column, but `tagging` is the one entity in `SYNC_TABLES` with no uuid of
its own — its real key is a `tagId:targetType:targetId` triple (person
traits, event outcome tags, Fashion tags — anything using the tag/tagging
tables), and `push()` had always been sending that triple straight into
the uuid column. Postgres rejects it outright, `sb.from('c7_records').
upsert()` throws, and `push()`'s per-100 batching means ONE bad tagging
row in a batch fails the WHOLE batch — which is never cleared from
`c7_outbox` on failure, so every sync cycle re-fetches and re-fails the
identical batch forever, permanently blocking every record queued behind
it too. This is not new — it's been broken since sync shipped
(2026-09-01); her real account had simply never hit a tag/untag before
now (or had, and it's sat silently wedged since). Fix, entirely
client-side since there's no schema-migration path to a hosted Supabase
table from this repo: `taggingCloudId()` (`js/sync.js`) hashes the
composite triple (SHA-256, first 16 bytes, formatted 8-4-4-4-12) into a
valid, deterministic uuid-shaped id — same triple always hashes to the
same id, so repeated tag/untag of the same pair still upserts in place
rather than piling up cloud duplicates. The real triple travels inside
`data` (`tag_id`/`target_type`/`target_id`) on every tagging push, add or
delete alike — needed because a deleted tagging row is hard-deleted
locally (no `deleted_at` column), so by push time there's nothing left to
read the triple back off except the outbox's own `entity_id`, which
`push()` already has in scope. New shared `localEntityId(record)` reads
that same triple back off a PULLED record's `data` (never its now-opaque
`id`) — needed in two more places that had quietly relied on
`record.id` being parseable for tagging and would have been silently
broken the same way once this shipped: `applyRemote`'s own local-row
lookups (both the delete-tombstone path and the general upsert path), and
`pull()`'s `hasPendingLocalChange` guard, which protects a pending local
tag/untag from being clobbered by an incoming pull — a real, narrower
version of the same bug that would have gone unnoticed until it silently
overwrote her own not-yet-pushed change. Verified: `sync.js` loads with no
import/syntax errors; the hash function is deterministic (same input twice
→ identical output), distinct across different composite keys, and always
matches valid UUID textual format. Could not exercise the real push/pull
cycle end to end — that needs her actual Supabase sign-in, which this
session has no access to and shouldn't attempt to obtain — so this is
verified as far as it can be without her live account; the true test is
whether "waiting to upload: 471" drains to 0 once she's on v189. No schema
change, no version bump beyond the usual `js/version.js`/`sw.js` pair.

**2026-09-29, earlier — a fifth case kind, Business / corporation, with its
own founding, founders, locations and commercial story (v188).** Her ask,
straight after the video feature shipped: "add an option for me to add
corporations/businesses including founding date, franchise founding date,
founder, location opening etc." Investigated first (an Explore agent
mapped how a case kind is wired — `dashboard.js`'s `CASE_KINDS`/
`isPersonKind`, `cases.js`'s `KIND_LABEL`/`otherKinds`, `main.js`'s
ROUTES/TITLES/INSIDE_CASE, `sw.js`'s SHELL — a purely JS-level convention,
no database enum) and a live Wikidata probe against McDonald's real item
(Q38076): P571 (inception) and P740 (location of formation, itself
resolving to a country via its own P17) map cleanly to founding date and
founding location; P112 (founder) exists but does NOT separate an original
founder from whoever later took it to franchise — the McDonald brothers
and Ray Kroc sit on the same undifferentiated property — and there is no
Wikidata property at all for "when franchising began" as a distinct fact.
12 questions across 4 rounds (two follow-ups on genuinely ambiguous
answers, not guesses): one case kind whose label covers Business/
Corporation/Company; founding date and franchise-founding date as two
distinct historical facts, not one computed era (departing from series.js's
own installments-derived era, the closest existing template); founders as
a flat person list — same roster mechanism as a series' cast — each
carrying an optional role label ("Founder", "Franchise founder") in the
same `person.role` column a cast member's character name already uses;
"many locations," each with its own structured city+country and its own
opening date, on a dedicated Locations tab (not an Overview-embedded
section like series' installments); Wikidata auto-pull for the fields that
map cleanly (date/location/founder(s), defaulted to role "Founder" —
Wikidata gives no signal to auto-detect "franchise founder"), leaving
franchise-founding-date and every individual location as manual entry,
matching this app's own precedent (2026-09-17, the awards-list call) of
declining to guess at data Wikidata doesn't cleanly separate; and a sixth,
Commercial-style tab alongside Overview/Locations/Evidence/Questions/Board.
Storage: ten new `case_file` columns (`founding_date`/`_precision`/
`_year_min`/`_year_max`, `founding_city`, `founding_country`, and the same
quad for `franchise_date`) rather than a new table, mirroring how
`era_start`/`era_end` already live directly on `case_file` for an event
case; two new `event` columns, `city`/`country`, used only by the
Locations tab's own `kind='location'` rows (case-level, `person_id` null,
the same shape a series' installments already use) — deliberately NOT a
separate table, since every dated list in this app already reuses the one
`event` table (life events, milestones, installments) and a location isn't
different enough to earn its own. New `js/company-facts.js`
(`fetchCompanyFacts`/`applyCompanyFacts`, the P571/P740/P112 SPARQL query
and the "fill blanks, never overwrite her own edits" merge — same
re-run-adds-only-what's-new rule as installments) and `js/pages/
company.js` (its own Overview/Locations/Commercial tab bodies rendered
inline, matching series.js's own pattern; Evidence/Questions/Board
delegated to the shared modules). The Commercial tab is its own small
vocabulary (`revenue`/`product`/`deal`/`award`, plain `event.kind` values,
no schema change) rather than reusing person.js's `MILESTONE_KINDS` —
`isCommercialRelevant()`'s occupation gate and `chart`/`certification` are
both person/musician-specific and don't fit a business case; the shared
`parseMilestoneText()` paste-parser is reused as-is for its date-finding,
with its own kind-guesses remapped to the new vocabulary (she corrects a
wrong guess via the same per-row dropdown the person Commercial tab
already has). Kind-switch ("Make it a business case") added to the
existing menu; a company case drops its would-be placeholder person on
creation and on switch-in, same as an event case. One bug caught and fixed
before shipping: a founder's role editor (Enter to save) re-rendered the
page, which detaches the still-focused input and fires a native `blur` —
wired to the same save handler — a split second later; guarded with a
`saved` flag so Enter's save can't fire twice. Verified live against a
real McDonald's Wikidata pull (correct 15 May 1940 · San Bernardino,
United States founding date and place, Ray Kroc and "Richard and Maurice
McDonald" as founders with real photos), a manually added location with
structured city/country, three commercial milestones pasted and grouped
by kind, the founder-role inline editor (corrected Ray Kroc to "Franchise
founder", confirmed a re-check afterward left it untouched — "Nothing new
from Wikidata"), and the kind-switch menu on an unrelated existing case
(Winston Churchill) showing "Make it a business case" while the new
McDonald's case's own menu correctly excluded it. A stale hardcoded string
("Move all N to People", listing family/event/series as the person-kind
exclusions) caught and fixed to include company while in the area. Test
case deleted after verification; zero console errors throughout.

**2026-09-29, earlier — video joins the life line and relationship milestones,
link-only (v187).** Her ask: "i want to be able to add video to the event in
timeline or relationship." Investigated first: the previous day's ask28
declutter had removed `video.js`, the only page that could actually PLAY a
video evidence item — "video" was left as a bare label with no player
anywhere in the app, and there's no compression or documented size limit
for a non-image file the way there is for a photo (`compressImage` is
canvas-based, image-only). Asked 9 questions across 3 rounds, with an
interactive toggle mockup shown first: she picked link-only (never
downloaded — a genuine first for this app, since Fashion's own "picture's
web address" field DOES fetch-and-restore), a direct-file link only (no
YouTube/Vimeo embed machinery, which the app has never had), decorative
rather than Evidence-linked, one slot on an event / several on a milestone
(matching each surface's existing photo convention), tap-a-poster-to-open
rather than inline playback, and no revival of the just-cut moment-marking
feature. New `event_video` table (`schema.sql`/`db.js`, added to
`sync.js`'s allow-list — checked against the v166 lesson, a table left off
that list silently fails to sync); `listEventVideos`/`addEventVideo`/
`deleteEventVideo` in `store.js` mirror `event_photo`'s shape without its
legacy cover-column split, since video has no old column to preserve. A
shared `videoPosterTile()`/`openVideoViewer()` (`ui.js`) reuse
`openShotViewer`'s `.shot-view` lightbox class for a real `<video
controls>` player. Wired into FOUR places once "tap a poster" (her literal
playback pick) made clear a field on the edit form alone wasn't enough — a
photo doesn't show on the why-card either, but a photo's absence there was
never the ask, and a video's was: both edit forms (`subject.js`,
`relationship.js`), the shared why-card (`lifemap.js`'s `renderWhyCard`,
gated to a plain event the same way Edit/Delete already are — a milestone
mark's own `resolveMarkPicture` deliberately shows the spouse's photo
instead, untouched), and `relationship.js`'s own `renderMilestoneDetail`.
Verified live against her real Winston Churchill case and a real
Winston-and-Clementine milestone: a real public direct-video-file link
genuinely streamed and played (native controls, real frames advancing) in
both the Edit form and the why-card/detail card, add/remove/cascade-delete
all confirmed via direct store queries, not just visual reads. Hit the
project's own documented stuck-tab false alarm mid-session (a long-lived
test tab showed an empty page with zero console error); a fresh tab
resolved it immediately.

**2026-09-28, earlier — ask28: nine unused features hidden, three kept
after a verification pass caught what wasn't actually unused (v186).**
Her request: "theres too much of the app i dont need or use ask28." The
6-cluster, ~90-feature inventory already compiled earlier this session
wasn't turned straight into questions — a verification Workflow (17
parallel agents, one per borderline candidate) cross-checked each "looks
unused" claim against the real code's reachability AND against CLAUDE.md/
SPEC.md's own history for a protective quote first, since "no usage-signal
note in the inventory" isn't the same claim as "she's never used this."
That pass pulled Board, Commercial, Questions & Theories, the Series case
kind and the Zodiac map view off the list before she ever saw them — each
already has an explicit dated decision or a clear, recent reuse signal on
record. The remaining 12 went to her as genuine yes/no questions, batched,
with a visual guide shown first. She kept 3 and hid 9.

"Hide" meant a full removal, not a CSS toggle: the button/tab/route itself
gone, plus any function, import or store accessor it orphaned with zero
remaining callers, checked by `Grep` before each deletion. Removed: the
profile's "Compare with…" tool (button, slot, `lifemap.js`'s
`renderCompare`, `people.js`'s and `commercial.js`'s own "Compare artists
→" links, the `#/compare` route); Contradictions, which turned out to
exist at three independent layers all pointing at the same
`js/pages/contradictions.js` — a standalone route, a Profile "⋯" tab, and
a Profile widget — removed as one coherent pass, along with
`store.listContradictionsForPerson`/`listFindings`/`createFinding`/
`keepFinding`; the Video page (`js/pages/video.js`), a video evidence item
now behaves like any other evidence item with no special player, its
underlying `video_moment` data and the "Contradicts…" picker that can
still read it left untouched; Relations' Generation-filter, Family-line-
filter and "Other connections" panel (`relations.js`), simplified down to
a plain people/relationships list, taking `tree.js`'s now-unused
`FAMILY_KINDS` with it; Evidence's Board and Table views (kept Grid +
Inbox) and its per-item video-moments panel; Import's "Describe a topic"
claim form (`renderClaimForm`, `CLAIM_TYPES`), removed completely rather
than demoted, since it already had a "demoted but kept" precedent and she
chose full removal this time; Patterns' pair matrix, case-wide relation
counts, children-vs-parents panel, event-date numbers and Findings (the
Traits gallery above them is unrelated — cross-case, her own ask, still
in active use — and now IS the whole page); and dashboard.js's old
Dashboard `render()`, confirmed already dead code from her 2026-09-07 "cut
the old Dashboard route" decision, never reachable since.

A follow-up `[Cc]ontradictions` grep sweep across all of `js/`, run after
the "complete" removal, caught two reachability paths the plan hadn't
named: `event.js` and `series.js` each keep their OWN independent
`TABS`/`TAB_MODULES` array for Event-kind and Series-kind case
workspaces, and both still imported the just-deleted
`js/pages/contradictions.js` — a broken-import crash waiting for the
first tap of that tab on either case kind. Fixed both. Verified live, not
just by reading the fix: created a throwaway Event case and a throwaway
Series case specifically to exercise this path, clicked through every tab
on each (Overview/Evidence/Questions/Board for Event, Overview/Evidence/
Questions/Board/Cast for Series) with a clean console throughout, then
deleted both test cases. Also walked every other affected surface on her
real Winston Churchill case — Relations' Tree/Zodiac map/Family table,
an Evidence item's detail drawer, Patterns, Import's two remaining tabs —
each rendering clean with no console errors.

**2026-09-28, earlier — filmography joins works, alongside music/albums
(v185).** Her ask, from Lily-Rose Depp's own profile: "include wikipedia
music/albums in lifes works, filmography etc." `fetchWorks` (`works.js`)
only ever covered a musician's catalogue (P175 performer) plus a narrow
set of creator-type properties (notable work/creator/author/architect/
inventor) — none of which ever fire for an actor, since a film credit
lives the OTHER way round, on the film's own item pointing back at her
(P161 cast member, reverse). That's why her "Use this ▸" pull had shown
no Works line at all for an actor. Added `fetchFilmography` as a third
source merged into the same `fetchWorks` list: P161 (cast, with the P453
character-name qualifier where Wikidata has it, e.g. "The King (as
Catherine of Valois)") plus P57 (director, reverse), landing as a new
"Film & TV" family alongside Albums/EPs/Singles/Songs/Other works in the
same picker — same checkboxes, same "Add N works" button, same `release`
event kind on the timeline. Verified live against her real Lily-Rose
Depp record: the picker showed "Songs · 1" and "Film & TV · 14" together
(Tusk, Planetarium, Yoga Hosers, The Dancer as Isadora Duncan, The King
as Catherine of Valois, and more), each correctly dated.

**2026-09-28, earlier — the rhythm strip's tones stop reading as pastel
(v184).** On a real Manuel screenshot: "the pastel makes it hard to
read." The rhythm strip's ticks (`renderLifeLine`, `lifemap.js`) render
at `opacity: .55` by design (a quiet glance-strip, not meant to compete
with the cards below) — but at that opacity, over the dark ground, gold/
teal/red/violet all wash toward the same muddy grey instead of staying
readable apart, which is the strip's whole job (a glance at the shape of
a life before scrolling into any one mark). Raised the default to `.92`
(near-full — the five tones actually separate now) and kept `.lm-t-none`
(no personal-year data for that year) deliberately the one fainter tick,
at `.5` instead of `.35`, rather than letting it vanish entirely once the
others got brighter. One CSS rule, no visual redesign — same five tones,
same layout, same hover lift.

**2026-09-28, earlier — a parent/sibling no longer gets a "Met" milestone
(v183).** Her real Manuel case, from a why-card screenshot: "his brother
was born in 2005, they didnt 'meet'." Both `renderAddFamilyMember`'s
"When" step and `renderQuickRelationship`'s "When they met" field (the
latter still reachable through `new-person-flow.js`'s own cold-start
family step) unconditionally created a `title:'Met', kind:'met'`
relationship milestone from whatever date she typed, for EVERY
relationship kind — spouse and partner genuinely have a "met" moment;
parent and sibling don't, you're born into those. `BIRTH_DATE_KINDS = new
Set(['parent','sibling'])` now branches the save: for those two kinds the
typed date writes to the NEW person's own `birth_date`/`birth_year_min`/
`birth_year_max` (via the same `day`/`month`→`birth_date`,
`year`→`birth_year_min`+`max` split the Review claim-acceptance path
already uses), and only if they don't already have one — a birth date
`fillFromWikidata` just set from a real pick must never be clobbered by a
guess, so the check re-reads the person fresh rather than trusting the
pre-fetch local variable. `renderAddFamilyMember`'s own "When did this
happen?" prompt now reads "When was ‹name› born?" for these two kinds, so
the question asked matches what it actually records; `renderQuickRelationship`'s
single static field wasn't worth a live per-kind relabel for a path
this rarely reached, so only its save logic changed, silently doing the
right thing either way. Verified live, scripting the real drawer:
sibling and parent-word (value `parent`, same as a typed child) both
wrote a birth year and created zero events; partner still created its
"Met" milestone exactly as before — a real regression check, not just
the new path. Her existing "Met · 2005" on Manuel's brother is untouched
by this fix (it only changes what NEW saves do) — self-service removal
is "Their story →" on that why-card, then Delete on the milestone there.

**2026-09-28, earlier — "Their Story" gets a "Pictures together, in order"
gallery (v182).** Asked right from that page: "how to add chronological
order of their fashion/pictures together." No such view existed: the
Fashion gallery filters to ONE person at a time and sorts newest-first,
and a milestone's own photo only ever lived on that one milestone's own
card — no way to see both partners' pictures as a single timeline.
`renderCoupleGallery` (`relationship.js`, new panel below the milestone
ribbon) merges three sources into one oldest-to-newest wall, reusing the
Fashion gallery's own `.fashion-wall`/`.fashion-card` look for visual
consistency: every milestone's cover photo plus any extra photos on it
(`listEventPhotos`), dated to that milestone, and both partners' own
Fashion pictures that carry a real date (`listStyleImagesForPerson`,
filtered to `dated` — an undated style photo has no place on a timeline,
so it stays Fashion-only). Deliberately read-only: tapping a picture
opens the same `openShotViewer` everything else uses, but without
`onCaption`/`onRemove`/`onReassignPerson` — each photo still edits from
its real home (the milestone's own form, or Fashion), so this view never
has to reconcile two different edit paths into one. **Found and fixed
while verifying:** `openShotViewer`'s "Tag a person" bar is only meant to
show when `onReassignPerson` is passed, but `.shot-view .bar { display:
flex }` (two classes) already outranked the browser's own `[hidden] {
display: none }` (one attribute) on specificity alone — the bar showed
and looked live with no wiring behind it. This was already true for
evidence.js's own viewer, which also skips `onReassignPerson`; nobody had
opened one gallery without it next to a freshly-focused eye before.
Fixed with one specific rule, `.shot-view .bar[hidden] { display: none;
}`. Verified live: merged milestone-photo and Fashion-photo test data
sorted correctly (1915 → 1920 → 1930) across both sources, and the shot
viewer opened clean — Close, arrows, a read-only caption, no dead "Tag a
person" input. Also hit, retesting, the router's own pre-existing
race — firing two hash-navigations back to back before the first
finished threw `null.appendChild` inside this new function AND inside
unrelated, untouched code (`subject.js`'s own render, same error shape)
— confirming it's a latent `main.js` routing race, not specific to this
change, and not reachable by a real click-through since a person can't
navigate faster than one async render. Test data removed after.

**2026-09-28, earlier — the life line stops merging two events into one
card, and any event can finally carry its own picture (v181).** Two small
asks in a row, from a screenshot of her own "Crashed Tesla" and "code13
launch," both 2026, flattened into a single "2 events ×2" card that hid
both titles behind a tap: "show both events separately instead of 2
event view," then "how do i add images to the events." **(1)** The life
line's own grouping (`renderLifeLine`, `lifemap.js`) folded same-year-
same-kind events into one `clusterMark` starting at exactly TWO — a rule
written for "nine Grammys in 1984 shouldn't be nine cards" (v1, the first
Wikidata pull), never revisited for the much more common case of a person
logging two unrelated things themselves in the same year. Raised the
threshold to three, matching `markTier`'s own already-existing "big
cluster" bonus (`m.cluster.length >= 3`) instead of inventing a second
number for the same idea — two events now get two full cards, each with
its own Edit/Delete and outcome-judging controls the old combined card
never exposed either. **(2)** `resolveMarkPicture` had a second,
unrelated restriction: a picture could only ever reach an award/move/
other-kind event, and only by an automatic Wikidata search — a hand-
typed "Crashed Tesla" (kind `crisis`) had no path to a picture at all.
The event edit form (`renderEventEditForm`, `subject.js`) gets a Picture
field — the same click-a-box-pick-a-file pattern the profile's own photo
already uses (`compressImage` → `storeEvidenceFile` → `updateEvent`) —
and `resolveMarkPicture`'s kind check now only gates the Wikidata SEARCH
fallback; a picture already on the row shows regardless of kind. Verified
live: two same-year `crisis` test events rendered as two separate cards
(not one), confirmed the stale-service-worker trap fired again exactly as
documented below (v96) — the fix was invisible until the version bump,
unregister, and hard reload ran, in that order — then, once genuinely
live, opened the edit form and saw the new Picture field, set a test
picture directly on the row and confirmed both the ribbon card and the
edit form's own thumbnail picked it up, and confirmed Remove clears both
`photo_path` and `photo_url` cleanly. Test events deleted after.

**2026-09-28, earlier — a "Family table" view: fix a backwards link in
place, no wizard needed (v180).** Follow-up to v179, from a screenshot of
Manuel's own tree still showing "Manuel Dad" under him: "allow me to edit
Manuel's family tree through a family table." New view in the Relations
tab's own segmented control (Tree / Zodiac map / Lifeline / **Family
table**) — only shown once a person is focused, since it's anchored on
one person the way the case-wide tree isn't. One row per direct family
relationship (parent/sibling/spouse/partner/godparent), Person | a
Relationship `<select>` using the exact same real-word options v179's
wizard introduced (Parent/Child/Sibling/Spouse/Partner/Godparent/
Godchild) | a Confirmed checkbox | Remove (`twoTapConfirm`). Changing the
Relationship select is the actual fix: it recomputes `a_id`/`b_id` and
writes straight through `upsertRelationship` — a backwards "child" link
becomes a correct "parent" one in one click, in place, no remove-and-
readd through the wizard v179 had to add as a workaround. A "link an
existing person" row at the bottom covers connecting two people already
in the case (with the same `relationshipExists` dedupe guard `renderAddRel`
uses); adding someone brand-new to the case stays on "+ add & link" above
it, since that flow can look them up on Wikidata and this table's job is
fast editing of what's already there, not person creation. Verified live
against Winston Churchill's real 11-relationship family: every row's
direction word checked correct against known-good data, a real kind
change (Diana: Child → Sibling → Child) round-tripped correctly, the
dedupe guard refused a duplicate Spouse add with an inline note, and a
full add-then-two-tap-remove cycle left the table clean — all on a fresh
tab, after the long-lived one threw stray `SyntaxError`s from itself
being mid-way through the same stuck-tab pattern noted below (module
fetches piling up on a tab reused across many test sessions); a brand-new
tab showed zero errors, first try. The separate "when I add someone it
keeps changing Manuel's name" report from earlier the same day is still
open — paused mid-investigation at her own "wait for next instruction,"
not resolved by this change.

**2026-09-28, earlier — "+ add & link" becomes a progressive, animated
3-step flow with a real-sentence relationship picker (v179).** Straight
follow-up to v178, from a screenshot: "Manuel Dad" had landed UNDER
Manuel on the tree (his child) instead of above (his parent) — proof the
v178 form's "Their parent"/"Their child" dropdown pair was itself easy to
pick backwards, same root cause new-person-flow.js's own family step
already carries. Her words: "the process is confusing... use a
progressive animated process." New `renderAddFamilyMember` (relations.js)
replaces the flat form everywhere it was used for family: three short
screens (who → how they connect → when), `.npf-panel` fade transitions
and a dot tracker reused verbatim from new-person-flow.js's own approved
pattern, and — the actual fix — step 2 is never an abstract "parent"/
"child" pair again: it's five full-sentence buttons built from the two
REAL names just typed ("Zzz Test Grandparent is Winston Churchill's
**parent**"), which cannot be misread the way "Their parent" can. Wired
into both places this mistake could actually happen: Profile's own
"+ add & link" (locked to the profile) and the Relations tab's OWN
"+ add & link" (the more likely real source — `defaultWithId: focus` now
starts "With" on whoever's tree she's looking at, instead of an arbitrary
case-name anchor she might not have noticed needed changing). Also fixed
the one gap that would have left her stuck either way: a backwards link
had no self-service repair (re-adding it right only dedupes against the
wrong one, it doesn't fix it) — step 1 now lists everyone already
connected, each with a two-tap Remove, right where she'd next go looking.
Gave "link two people" (`renderAddRel`) the same real-names treatment too,
as a live hint line under its plain dropdowns, without a full rebuild —
lower ambiguity risk there already, so proportionate effort. Verified
live end to end, reading the actual saved row, not just the tree's
redraw: created "Zzz Test Grandparent," picked the "parent" sentence,
saved, and confirmed directly against the relationship table that
`a_id` was the new person and `b_id` was Winston with `kind:'parent'` —
Wikidata's own real family (11 correctly-labeled existing relationships,
Winston's actual parents/children/spouse/siblings) also displayed
correctly in the new "already connected" list, cross-checking the
direction logic against known-good data before trusting it on new data.
Test person and relationship removed after.

**2026-09-28, earlier — a Profile-tab "+ add & link" gets a private family
member onto the tree without leaving Profile (v178).** Said right after
adding "Manuel Dad" by hand: "make it easier to add family." The Family
widget's existing "+ Add family" button only ever ran a Wikipedia lookup
of the PERSON BEING VIEWED — no help at all for a private relative, who's
never going to be on Wikipedia; the actual manual path (type a name, skip
the lookup, pick how they connect) already existed, verbatim, just one
tab away on Relations (`renderQuickRelationship`), with no link over to
it from here. Renamed the old button "+ From Wikipedia" (matching its
real behaviour and the Relations tab's own name for it) and added a new
"+ add & link" beside it, reusing `renderQuickRelationship` straight from
`relations.js`, `lockedPersonId` set so there's no "With" picker to fill
in, `kinds` scoped to what the Family tree widget actually draws (parent/
child/sibling/spouse/partner — not business/associate/household, which
stay Relations-tab-only). Hit and fixed a real bug while verifying: an
extra closing paren from a debug edit broke `subject.js`'s parse
entirely, and a long-lived heavily-reused test tab gave a false "still
broken" reading afterward even once the syntax was fixed (the same
stuck-tab class of false alarm from the v175 cleanup, this time on the
JS module/console layer rather than data) — resolved by testing in a
genuinely fresh tab, which worked first try. Verified end to end: added
"Zzz Test Sibling" to Winston Churchill from Profile alone, confirmed it
landed on the family tree and the relationship saved correctly, cleaned
up after.

**2026-09-28, earlier — the "cute" theme's accent is sky blue, not pink
(v177).** Her ask, from a screenshot of it in use: "make a theme that
doesnt use pink." That theme's own design rule (SPEC, 2026-09-21) is
accent colours come from the app's real zc-/ws- zodiac palette, never an
invented hue — so rather than pick a replacement blind, mocked 3 real
candidates from that same palette live in the browser (sky blue/ws-air,
violet, mint green/zc-green), screenshotted each, asked which. She picked
sky blue. `--brass`/`--on-brass` swapped in `tokens.css`'s
`[data-theme="cute"]` block, plus every shadow that glowed pink to match
the old accent (`--rail-edge`, `--lift-2`, `--lift-2-hover`, `--lift-btn`,
`--lift-face` — all had the old accent's rgb baked in) recoloured to
match, same as the other two grounds always keep their glow matching
--brass. `--zc-pink` itself untouched — that's the real Pig/Goat/Rabbit
trine colour, unrelated to which hue the UI's own accent happens to be.
Verified live: reloaded fresh, confirmed no pink anywhere across Cases and
a subject page (buttons, tags, nav highlight, avatar rings all sky blue).

**2026-09-28, earlier — a life-line mark of her own can now be edited and
deleted in place (v176).** Her ask, from a screenshot of a "Moved to USA"
mark: "how to edit". Found there was genuinely no way, anywhere on the
page: the why-card only ever offered Judge (worked/failed); the one
"Remove" affordance that exists is scoped to the picker shown right after
a Wikidata life-events batch-add, gone the moment she taps Done. Added
Edit/Delete buttons to `renderWhyCard` (`lifemap.js`), gated to
`m.event && !m.rel && !m.cluster` — a standalone event of her own, never a
relationship milestone (those already edit from "Their story →" on
Their Story) and never a cluster header (stands for several at once,
nothing single to edit). Edit opens a small drawer (`renderEventEditForm`,
`subject.js`) with the same title/kind/date fields as "+ Add event",
prefilled; Delete is two-tap (`twoTapConfirm`), matching the app's other
destructive actions rather than the single-click precedent on Their
Story's own milestone delete. Both refresh the ribbon in place — no top
`render()` — reusing the exact refetch-then-`buildLifeLine` shape
`onOutcome` and "+ Collect pictures" already used (a mutation lands on the
DB row, not this render's own `events` closure array, so it must be
re-read from the store before rebuilding). Verified live on a throwaway
test event on Winston Churchill: edited its title and date (year changed
2014→2015), watched the mark move to its new position on the ribbon with
the correct zodiac animal, then two-tap deleted it and confirmed the
event was gone from the store, not just the card. Test event removed
after.

**2026-09-28, earlier — a Wikidata lookup now pulls the maximum it honestly
can: 4 new fields, and Works + Life events land automatically instead of
needing a separate click each (v175, SPEC §93).** Her synth22, item 1:
"i want the maximum amount of info extracted from wiki for all people and
family and cases to include date times events for all categories of life
and work." Ran two research agents in parallel first (this and the v174
legacy-kind fix were the same synth22 batch) to map exactly what's
captured today before touching anything. One hard limit disclosed to her
up front, not silently worked around: Wikidata's own time datatype has no
clock-time field at all — "times" specifically can never come from a
lookup, only from the existing hand-typed `birth_time` column. She then
picked, from 3 real trade-offs: (1) fold Works/Life events into the main
"Use this ▸" pull rather than keep them behind their own separate
"more ▾" toggle and click, (2) add new fields Wikidata offers but the app
didn't capture (birth name, noble/royal title, manner & place of death),
(3) keep the existing accuracy guardrails (occupation capped at top 4,
an awards-list article still never auto-parsed, only the earliest
marriage date per spouse kept) rather than relax them for "maximum."
**Two of the four "new" fields already had a home before this, found by
reading the schema rather than assuming**: `person.name_at_birth` already
existed (drives numerology) and was already fully wired to the edit form,
just never filled from Wikidata; `person_alias`'s `kind:'title'` already
existed and already renders as a chip under the name — a noble/royal
title is a name variant, not a single-value fact, so it's written there
directly (deduped against existing aliases), never through Review, same
"identity, not a fact" treatment the photo and the Wikidata id already
get in this exact function. Only place of death and manner of death
needed real new schema (`db.js` migration + `PERSON_FIELDS` allowlist,
since a drafted claim silently no-ops on accept if its field isn't in
that Set — easy to miss, checked it deliberately). Wired into BOTH of
lookup.js's write paths so every entry point benefits: `fillFromWikidata`
(direct-write, blanks-only — used by Insert Family and by Cases'/People's
own "Create from Wikidata"), and `draftFromLookup` (drafts to Review —
`subject.js`'s own "Use this ▸", the exact flow her screenshot came
from). Works/Life-events auto-pull landed only in the "Use this ▸" flow
specifically (extending the v173 live feed with two more phases) — left
Cases' own creation-time "+ works" checkbox exactly as it was, since it
already has its own deliberate design (excludes shared/suspect/
compilation works, deferred to the profile's own picker) that predates
this ask and wasn't part of what she asked to change. Applied that SAME
exclusion to the new auto-pull too, since it's an accuracy guardrail
(her item 3), not a curation-convenience gate. Verified live and
thoroughly: pulled the real Winston Churchill record onto a throwaway
test person — watched the feed stream through facts, family, then 227+
works (his own paintings, books, articles — he was a genuinely prolific
painter, which is exactly why "up to a minute for a long catalogue" was
already in the code) and life events (medals, Cabinet positions, his
marriage), landed 20 drafted claims including the 3 new fields (`name_at
_birth: "Winston Leonard Spencer Churchill"`, `death_place: "Hyde Park
Gate"`, `death_manner: "natural causes"` — all correct, and correctly
absent a noble-title alias, since "Sir" is an honorific award, not
Wikidata's P97). Separately confirmed the noble-title path itself
against Elizabeth II (`nobleTitle: "British princess"`, alias created,
shown as a chip) since Churchill has none to test with. Confirmed the
new "Died in"/"Cause of death" profile-grid rows and edit-form inputs
render and save correctly. Hit one red herring during cleanup: the
Cases page rendered its header but an empty tile list, with zero console
error — spent time suspecting a real regression in the very isPersonKind
code the v174 fix above had just touched, before proving it was a stuck
resource specific to that one long-lived test tab (a brand-new tab
loaded the same data instantly and correctly) — a plain data check
(`store.caseSummary`, `subjectOf`, `tokensHtml`, all called directly in
console) is a faster way to tell "real regression" from "stuck tab" than
re-reading code that already tested clean. Test case and everything it
pulled removed after.

**2026-09-28, earlier — old, single-person cases (a legacy `kind` value
predating the person/family/event/series system) can now use "Move to
People" (v174, SPEC §92).** Her synth22, item 2: "why cant dolly james
sexton garry grinberg etc be considered as people and moved to people
category" — with a screenshot of Dolly Parton's real ⋯ menu proving it:
all three "Make it a family/event/series case" options, but no "Move to
People." Root cause, found in the actual schema, not guessed: `case_file
.kind` still `DEFAULT 'research'` (schema.sql, `store.js`'s `createCase`
falls back to it too) — the ORIGINAL kind vocabulary from before the
person/family/event/series system existed (2026-09-13); nothing ever
migrated old rows. `otherKinds()` (cases.js) already had a fallback
treating any unrecognized kind AS IF it were 'person' for deciding which
"Make it a ___" buttons to show — which is exactly why Dolly Parton's menu
looked person-shaped everywhere except the one strict `kind === 'person'`
check gating "Move to People" itself. Ran two research agents in
parallel (synth22 protocol: collect, then synthesize one plan) — one
mapped all 9 places in the codebase doing that strict check, one mapped
the separate "maximum Wikidata extraction" ask (item 1, still being
scoped with her, not yet built). Added `isPersonKind(kind)` (dashboard.js)
— true for anything that isn't literally `family`/`event`/`series` — and
widened 5 of the 9 checks: the "Move to People" button and its title-page
reversal link ("Move back to Cases," subject.js — **had to move together,
or a legacy case moved to People has no way back**), the review-chip
routing, and the search-dedup. Left 2 checks untouched (they read the
NEW-case-creation dropdown, not an existing case's kind — irrelevant to
old data). The remaining 2 (the card's zodiac/life-path tokens, and the
bulk "Move all N to People" button) needed an extra person-count guard,
NOT just the kind check, since a real multi-person family case sitting
under the same stale `'research'` kind should not suddenly render one
person's tokens or get silently swept into a bulk move with zero
per-case review — **caught a real regression here during testing**: an
early version of the guard (`sum.people.length <= 1`) applied to EVERY
person-shaped case, including genuine `kind:'person'` ones, and started
hiding tokens / shrinking the bulk count for her actual Winston
Churchill and Amber Heard cases (both hold more than one person). Fixed
by keeping literal `kind === 'person'` unconditional (original behaviour,
untouched) and only applying the count guard to the legacy/unrecognized
kinds. Also hit, again, the SPA hash-navigation trap: `navigate()` to a
different `#/route` on the same origin doesn't re-fetch or re-execute any
JS — only a real full-document reload does, force or not — so the first
round of "verification" was actually testing yesterday's code the whole
time; had to reload the bare origin (`?fresh=…` to bust any cache) to
actually pick up the fix. Verified by simulating a legacy case directly
(`store.updateCase(id, {kind:'research'})` — this app has no way to
create one honestly, since every current creation path sets an explicit
kind): confirmed "Move to People" appeared, clicked it, confirmed the
case left the Cases grid while the person still showed under People
(global search), confirmed "Move back to Cases" appeared on their
profile and actually restored the case tile on click. Test case removed
after.

**2026-09-28, earlier — a Wikidata pull now streams as an animated live
feed (one checked-off line per relative, ending in a green summary) instead
of swapping a single line of status text (v173, SPEC §91).** Her ask,
after seeing her own real Barack Obama profile mid-pull: "reminder to
download info from wiki - make an animated workflow for it" — `insertFamily`'s
onProgress callback (lookup.js) was already firing once per relative
("3 of 11 — Michelle Obama"); every call site just threw that string at a
single `<div>`/button's textContent, so it read as a flickering counter,
not a build log. Mocked three concepts (live feed, import tray, family
constellation — all three genuinely animated and interactive, not stills)
and asked her to pick; she chose "A — Live feed." **Caught before showing
her: both mock files had a JS syntax error** — `\\'` (backslash-escaped
apostrophe) inside a single-quoted string is invalid; `\\` is a literal
backslash, so the following bare `'` closes the string early and corrupts
the rest of the `<script>` block, silently killing ALL its JS with zero
visible symptom beyond a console SyntaxError. Found via `grep` for the
pattern, fixed by switching the three affected strings to double quotes.
Verified the fix by serving the corrected mock from the C7 dev server
itself (no local Node/Python in this environment for a plain syntax
check) and clicking through all three concepts before republishing the
artifact — this bug likely also broke the FIRST mock she picked from for
v171 (same pattern, same author, never independently caught), though the
shipped v171/v172 features were separately verified working live and are
unaffected. Built as one small reusable piece — `renderWikiFeed(container)`
(ui.js) — wired into the two places the pull already had room for a real
panel: the profile's own "Use this ▸" Wikidata match flow (subject.js,
the exact flow her screenshot came from) and the new-person stepper's
mass-add (new-person-flow.js, v172). Left the two tiny "+ family" pill
buttons (family.js's face-card, relations.js's chip row) as plain text —
no room for a feed panel in a 10px pill without it looking broken.
Verified live pulling the real Marie Curie record onto a throwaway test
person: watched "Linked to Marie Curie on Wikidata" → "Reading the
family…" → all 8 relatives (Skłodowski parents, Bronia Dłuska, Irène
Joliot-Curie, Ève Curie, Pierre Curie…) stream in one by one with their
own checkmark animation, ending in "8 pulled, 8 links drawn." No console
errors through the whole flow. Test case and all 9 pulled people removed
after.

**2026-09-28, earlier — the stepper's Relationships/Family steps lead with
a Wikidata mass-pull; manual one-by-one add moved behind a collapsed
disclosure (v172, SPEC §90).** Her synth22 batch, two requests taken
together: "give option to search wiki mass add instead of manually
adding one by one" and "make the app prioritise mass adding and hide
manual adds — that is expandable." Both land on the same surface (the
v171 stepper's steps 1/2), so one build covers both rather than two
separate edits. Didn't invent new backend logic — `insertFamily`
(lookup.js) already pulls a Wikidata person's whole family (spouse,
parents, siblings, children) in one call and already had a UI precedent
(`renderExistingFamilyPicks`'s per-person "+ family" chip, relations.js,
2026-09-27); the stepper now surfaces that same call as its lead action.
When the person already carries a `wikidata_id` (true for anyone created
through a Wikipedia-lookup path), it's a single "🔗 Pull everyone
Wikidata knows" button; when they don't, a small search-and-pick step
finds the record, links it, and the pull runs immediately after — same
match-list pattern (`title`/`description`/`qid`, "use this ▸") every
other lookup in the app already uses. One pull covers both step 1 and
step 2 at once (family and relationships aren't separable calls), so a
shared `massState.pulled` flag means whichever step she reaches first
shows the button and the other just shows "✓ Already pulled." The
original one-at-a-time form (`renderQuickRelationship`, unchanged) now
sits inside a collapsed `<details>▸ Add one at a time, by hand` under the
mass-add block, for anyone Wikidata doesn't have.

Verified live against a real Wikidata record (Winston Churchill, chosen
so the pull would return real, sizeable family data, not a throwaway
test name with nothing to pull): searched, picked the correct match,
watched the progress line count through "11 of 11," got "✓ 11 pulled, 11
links drawn," advanced to the family step and confirmed it read
"Already pulled" instead of repeating the button, expanded the manual
disclosure to confirm it still renders and works, then finished the flow
and confirmed the profile behind the drawer showed the real family tree
(parents, spouse, 5 siblings) and life-line marks with no manual
reload. Test case and all 12 pulled people removed after.

**2026-09-28, earlier — a guided, animated 3-step drawer opens right after
a brand-new person is created from a cold start (v171, SPEC §89).** Her
ask: "when i add a person, make an animated workflow - i usually add
their relationships, family tree and life events." Rather than build
blind, mocked three real animated concepts first (a guided stepper, an
inline checklist, corner nudge toasts — each with working transitions,
not stills) and asked her to pick; she chose "A — Guided stepper." Fires
once, only from the two true cold-start creation points — People's "+
Person" and Cases' "+ New" (both funnel through `createCaseOfKind` in
dashboard.js) and either page's own Wikipedia-match create — armed via a
sessionStorage flag (`c7-new-person-flow`, `js/new-person-flow.js`) read
once and cleared by `subject.js`'s own render(), same spot as its
existing `c7-open-add` flag. Deliberately does NOT fire from Relations'
own quick-add or a case's "+ New" family-kind path — she's already
mid-relationship-building there, so a wizard for it would be backwards.

Step 1 (Relationships) and step 2 (Family tree) both embed
`renderQuickRelationship` — the real, current, fast "Add & link, in one
step" form from `relations.js` (her 2026-09-26 speed-up: type a name,
optional Wikidata match, kind, when-met, one save) — not a separate
invented form, so there's exactly one save path to ever maintain.
Extended that function with an opts object (`lockedPersonId`, `kinds`,
`heading`, `subheading`, `onSaved`) so a caller can lock "With" to a
known person and hide that field entirely — fully backward compatible,
Relations' own call site passes no opts and behaves exactly as before.
Family's two directions ("Their parent" vs "Their child") needed a real
fix, not just a label: the schema only ever reads "A is the parent of
B," so `<option>`s can now carry a `data-locked-is-b` flag read at save
time, swapping which side the locked person lands on — "Their parent"
puts the typed name on A, "Their child" leaves the new person on A. Step
3 (Life events) is a small local copy of subject.js's own by-hand event
fields (not exported, to avoid a subject.js ↔ new-person-flow.js import
cycle for one array).

Each step's Skip/Back/Next lives in one shared footer with a single
`.btn-primary` at a time — steps 1/2 hide it entirely rather than merely
visually, since main.js's drawer-wide "Enter fires .btn-primary"
convention finds by query, not by visibility, and two primaries would
race. New CSS (`.npf-*`, app.css) gives each step a fade+slide panel
transition and the done screen a spring-pop checkmark, guarded by
`prefers-reduced-motion` like every other animated component here.

Verified live end to end: created a throwaway test person, watched the
drawer auto-open, added a spouse (step 1), a parent via "Their parent"
(step 2 — confirmed by direct store read that the typed name landed as
`a_id`, the new person as `b_id`), a dated life event (step 3), hit
Finish, watched the done screen's checkmark pop, and confirmed the
profile behind the drawer redrew with the marital status, the life-line
mark and the family tree all showing without a manual reload. Confirmed
the flow stays silent on an ordinary visit to an existing person (Johnny
Depp) — it only ever wakes up for the person the flag names. Test case
removed after.

**2026-09-28, earlier — Fashion joins the profile's "⋯" tab menu (v170,
SPEC §88).** She pointed at the same "⋯" more-tabs panel this session
already touched (Profile · Relations · Evidence · Board · Commercial ·
Review · Contradictions · Questions · Import) and said "show fashion
here." Fashion isn't a case-level page mounted the way the others are
(`TAB_MODULES`, rendered inline under the person's header) — it's the
same global gallery page the Profile widget's own "All →" link already
opens (v166), filtered to one person via `localStorage['c7-fashion-
filter']`. Rather than fork a person-scoped Fashion render just to fit
the tab-body pattern, added `['fashion', 'Fashion']` to `TABS_MORE` and
special-cased its link to `#/fashion` instead of `#/subject/:id/fashion`
— clicking it sets the same filter key the widget's link already sets,
then navigates, one line, identical to that existing wiring. `tab` in
this page's own router never equals `'fashion'` (it isn't a key in
`TAB_MODULES`), so nothing about the existing tab-active/tab-body logic
needed touching. Verified live at mobile width: opened the ⋯ panel on
Johnny Depp and on Amber Heard, confirmed the Fashion link renders
alongside the others, clicked it both times, and confirmed via
`localStorage.getItem('c7-fashion-filter')` it held the correct
person's id each time after navigating to `#/fashion`.

**2026-09-28, earlier — an "Approx." precision option next to Time of
birth (v169, SPEC §87).** She pasted sourced birth details for two real
people — Justin Bieber's time carries a Rodden Rating B (fairly solid),
Selena Gomez's is explicitly "Unconfirmed / Speculative." I can't write
either directly into her live data (code-only, established boundary) —
but investigating surfaced a real gap: `person.birth_time_precision` has
always been documented in `schema.sql` as a three-way `exact | approx |
unknown`, yet the Edit form's save handler (`js/pages/subject.js`) could
only ever produce `'exact'` (time typed) or `'unknown'` (blank) — there
was no way to mark a time as merely approximate, even though the column
existed to hold exactly that. Added a small select next to the time
input, defaulting to Exact, so a speculative time can be flagged as
Approx. instead of silently claiming false certainty. The profile
header now shows a `~` in front of an approx time (`~7:19 AM` style) —
same "flag uncertainty inline" convention the birth-date precision
already uses elsewhere on this page. Built as a straight gap-fill, not a
taste call — the data model already anticipated this, the UI just never
exposed it. Verified the control renders and defaults correctly against
a real person's Edit form in the sandbox; stopped short of typing a
value into that record and saving, since it's live-synced data and not
mine to edit — left that for her. Still true after this: the free-text
paste-facts parser (`profile-parse.js`) has no birth-time recognition at
all, so pasting a block like hers wouldn't auto-fill the time field
either way — flagged to her, not built, since it's a separate ask.

**2026-09-28, earlier — retag an existing Fashion photo, from the picture
viewer itself (v168, SPEC §86).** Her direct follow-up to v167: "add a
way to retag an existing photo." `openShotViewer` (`js/ui.js`, shared by
Fashion and Evidence) gained an optional second bar — a text field with
a datalist of every person in the app, shown only when a new
`onReassignPerson` callback is passed in (Evidence's own call site
doesn't pass one, so nothing changes there). Typing a name already in
the app retags this one picture; clearing the field untags it back to
Inspiration; an unmatched name falls through to untagged too, the same
"don't create a new person from a typo" rule Fashion's own "+ Add" form
already lives by. Wired at both places a Fashion picture opens this
viewer — the main Fashion page and the new Profile-page widget (v166) —
each passing `store.listAllPeople()` for the datalist and an
`onReassignPerson` that's a one-line `updateStyleImage(id, {person_id})`.
Verified live: seeded an untagged test photo, opened it, typed "Amber
Heard," confirmed `person_id` updated in the store and the field showed
her name on reopen. Test data removed after.

**2026-09-28, earlier — a bare Fashion paste tags whichever person's chip
is active (v167, SPEC §85).** Her question on her own live gallery: "if i
added a photo to a person fashion gallery, why does it not auto tag
their name?" — she'd filtered to Amber Heard's own chip and a plain
Ctrl+V still landed the picture in blank Inspiration. The bare-paste
handler (`js/pages/fashion.js`) always hardcoded `personId: null`, a
deliberate 2026-09-08 rule ("nothing open → the default place," naming
someone was what "+ Add" was for) — but a real person CHIP being active
is exactly as much "naming someone" as the add form is, and reads as a
bug once a per-person view exists to filter into. Now a bare paste tags
to the filter's own person id when one is active; "All" and
"Inspiration" still land untagged, since neither names anybody. Does
not retouch a photo already sitting in Inspiration from before this fix
— there's no "reassign this one" control yet, only delete-and-re-add;
flagged to her, not built, since it's a real but separate ask.

**2026-09-27, earlier — multiple photos per milestone, paste-only; a Fashion
widget on the Profile page (v166, SPEC §84).** Three of her asks landed
together: "let multiple photos per milestone," "make it paste only, and
include paste option for photo" (pointed at the milestone form's old
click-to-browse photo field), and "include the fashion directly inside
the people profile." New `event_photo` table (mirrors `evidence_shot`
exactly — `event.photo_path` stays the cover every card/why-card already
reads, everything after the first photo is a row here); added to
`sync.js`'s `SYNC_TABLES` too (missed once already learned the hard way
with `evidence_shot`, caught this time before shipping). The milestone
form's old file-input "Add/Change photo" button is gone — Ctrl+V while
the drawer is open is now the only way in, matching evidence.js's own
shot-paste convention. Editing an existing milestone writes each paste
straight to the store as it lands (so it survives closing without
Save) and now also live-redraws the underlying timeline card, not just
the open form — found live testing: without this a pasted cover only
appeared after Save, even though it was already persisted. A brand-new
milestone holds pasted files in memory until "Add" creates the event.
Their Story's own detail panel (tap a mark) shows the cover plus every
extra photo now, not just the cover. Separately, a new "Fashion" widget
(off by default, via ⚙ Arrange) shows a person's own style images
inline on their Profile — same paste-only convention, "All →" jumps to
the full gallery pre-filtered to them (`saveStyleFiles` exported from
`fashion.js` for reuse, a new `listStyleImagesForPerson` in store.js).
Verified live end to end: two pasted test photos on a real milestone
(cover + extra), removing the extra, the live redraw, and the Fashion
widget round-tripping through a paste and the "All →" filter — sandbox
data restored after.

**2026-09-27, earlier — "Their Story →" shortcut on a related person's own
profile (v165, SPEC §83).** She asked while looking at Johnny Depp's own
page inside Amber Heard's case: "add a shortcut button to Their Story
from here" — until now the only routes were tapping a life-line card,
the tree's marriage marker, or the "Their stories" list on the Relations
page. A person's own `case_id` IS the case they're filed under, so the
couple to link is this person + `subjectOf(kase, casePeople)` (the same
helper the Cases grid uses to find who a case is "about") — never shown
on the subject's own page, since there's nothing to jump to from
themselves, and only for a spouse/partner relationship (the two kinds
Their Story is written for) — a parent or sibling has no "met, engaged,
married" story to tell. Sits in the header action row next to "+ Add" /
"Edit", every tab, not just Profile. Verified live: shows and correctly
links to `#/relationship/…` on Johnny Depp's page, absent on Amber
Heard's own (she's the case subject).

**2026-09-27, earlier — "Paste many" updates a matching milestone instead
of duplicating it (v164, SPEC §82).** Found live: running "Paste many"
twice on two versions of the same timeline created near-duplicate Their
Story cards — same real event, different wording and date precision each
time. Her instruction: "when i paste info that is duplicate, update the
missing info. dont add it as new." At Parse time each row is now checked
against the relationship's existing milestones: met/dating/engaged/married
match on kind alone (a couple has exactly one of each in the ordinary
case, so a second paste describing one is a correction, not a second
occurrence); separated/reunited/other — which CAN legitimately repeat —
only match a specific year. A matched row shows "Same as '<existing
title>', already on the timeline — update it instead of adding new" with
a checkbox, checked by default, that she can uncheck to force "add as
new" instead. The merge itself only ever fills a gap or upgrades a vague
date to a precise one — a title she's already written herself is never
overwritten, a date that's already exact is never downgraded. One
exception, found on her own real data: when the existing title is STILL
the bare, never-edited kind label ("Met", "Married"…), its year is just
as much a placeholder as its title, so a same-precision year is allowed
to replace it there — this is what turns her real "Met, 2011" (a rough
app-generated guess) plus a pasted "They meet on the set of…, 2009" (the
real date) into one correct "They meet on the set of…, 2009" record
instead of two. Verified live against her actual Amber Heard/Johnny Depp
data: re-pasting her timeline updated 3 existing milestones (filling
richer titles and, on the placeholder pair, the correct year) and added
only the one genuinely new line, with "Add 1, update 3" on the button
before she confirms anything.

**2026-09-27, earlier — "Paste many" survives a meshed-together paste too
(v163, SPEC §81).** Found live minutes after v162 shipped: she pasted a
more detailed 7-line timeline and every bullet ran together into one
block, no line breaks at all, even though her source plainly had one per
line. Cause: copying a rendered bulleted list (a chat bubble, a doc)
doesn't always carry a newline between items in its plain-text clipboard
form, even when it looks like separate lines wherever she copied from —
the textarea was fine, the pasted text genuinely had no `\n` between
entries. `splitLines()` now splits on real newlines first, then further
splits any surviving chunk that still has more than one `*`/`•` marker in
it — a clean paste and a meshed one now produce the same rows either way.
Reproduced her exact failure (all 7 lines as one newline-free block) and
confirmed the fix recovers all 7 correctly, including her new precise
dates ("23 May 2016," "13 January 2017") and "Early 2012" correctly
falling through to the unparsed-date warning rather than being guessed.

**2026-09-27, earlier — "Paste many": a whole relationship timeline at
once on Their Story (v162, SPEC §80).** She pasted a real 7-line dated
timeline (Amber Heard & Johnny Depp — met/dating/engaged/married/divorce
filed/divorce finalised/trial) and asked how to add it; one milestone at
a time was a full drawer round trip per line. Added a second entry point
next to "+ Milestone" — paste any number of `"2009: they meet on set"` /
`"* 2015: they marry"` lines, get one editable row per line back (title,
a Kind dropdown pre-guessed by keyword, a date parsed by the same
`parseDate()` used everywhere else), nothing saves until "Add N
milestones" — the identical parse-then-review shape as the Wikipedia
lookup batch, because a keyword guess at "kind" is exactly the kind of
guess this app never commits silently. The guess order (reunited →
married → engaged → dating → separated → met → other) was tuned against
her real text: "dating" checks before "separated" specifically because
her own second line — "the couple begins dating after Depp separates
from Vanessa Paradis" — mentions someone else's breakup; checking
"separat" first would have mislabelled the relationship's OWN start as
its ending. Verified live against her exact 7 lines: all four early
milestones guessed correctly (including that separates trap resolving to
"dating," not "separated"), both divorce lines guessed "Separated," the
2022 trial correctly fell through to "Other" (no keyword matches, by
design) — "Add 7 milestones" created all seven in one save.

**2026-09-27, earlier — birth date takes a partial date: month, year, or a
contested range (v161, SPEC §79).** Her literal ask: "allow the app to
add birthdays missing month or day or year." The data model already fully
supported it (`birth_precision` day/month/year/range/unknown) — only the
Edit form's UI didn't: a native `<input type="date">` (physically cannot
hold anything but a complete day) plus a "Birth precision" dropdown she
had to remember to flip herself, plus two fields labelled "(if range)"
that were actually required for plain year-only too despite the label.
Replaced all four with one free-text field parsed by the exact same
`parseDate()` the paste box and "when they met" already use elsewhere in
this app — "Sept 2024" → month, "2024" → year — plus a small new range
pattern in `js/pages/subject.js` (`parseBirthField`) for "1965-1966" /
"1965 or 1966" → a contested range. Pre-fills from the existing
`bornText()` display helper so it round-trips regardless of current
precision; an unparseable non-empty string blocks the save with an inline
note naming the accepted formats rather than guessing or discarding it
silently. Verified live: month, year, and range all saved and re-opened
correctly; an invalid string was correctly rejected with the drawer
staying open; a real day ("22 Apr 1986") still saves as `precision:'day'`
exactly as before.

**2026-09-27, earlier — a one-tap "+ family" for anyone already in the
tree, right in the Wikipedia drawer (v160, SPEC §78).** Her question on a
screenshot: "how do i add more people from wiki to the tree? make it
easier." The capability already existed two ways — retype an existing
tree member's name back into the search box and tick "+ family", or (only
on the separate case-level Family page, and only while that person still
had zero relationships) a one-tap per-face button — neither where she was
looking, and the one-tap version specifically vanishes the moment someone
gets a first relationship, backwards for a feature about pulling parents
of someone already married in. Didn't touch the Tree's own nodes for this
— they're absolutely positioned by `layoutTree`'s sizing math, and a
button on every face risks colliding with neighbours in a bigger tree.
Instead added a section to the top of the existing "+ From Wikipedia"
drawer (`renderExistingFamilyPicks`, `js/pages/relations.js`): everyone
already in the case with a `wikidata_id` gets a chip with a "+ family"
button, calling the same `insertFamily()` the rest of the app already
uses — no new mechanism, no relationship-count gate. Mocked before
building since it's a new drawer section, not a bug fix; she confirmed
as-is. Verified live: Johnny Depp's chip pulled 7 new people (both
parents, an ex-wife, a sister, both kids) with 6 relationships drawn,
correctly laid out across 3 generations — "2 people · 1 relationships"
became "8 people · 7 relationships." Hit the project's own file-lag trap
mid-build: a dev-server process kept serving the pre-edit file byte-for-
byte (confirmed via a `cache: 'no-store'` fetch of its own served bytes)
well past the few seconds it usually takes to catch up; fixed by starting
a fresh server process rather than waiting longer.

**2026-09-27, earlier — the nav rail merged into a top bar; two wrong
guesses at "merge this together" before the right one (v159, SPEC §77).**
She screenshotted her own live app and said "merge this together. show
mocks" — twice. First guess (the crowded action-button row on the subject
page) was wrong: "Something else." Second guess (v157's own rail folded
back into the subject page's one column) was also wrong: "no i made a
mistake." Third screenshot pinned it: `#nav-rail` (Cases/People/Review/
Inbox/Patterns/Fun & Zodiac) sitting as a permanent 200px column beside
`#main-col` on every page — not a subject-page thing at all. Lesson: two
wrong mocks in a row means stop guessing variations of the SAME referent
and ask what's actually being pointed at (SPEC §75 already knew this for
mock directions; this extends it to the referent itself). Mocked two ways
to fold a permanent sidebar into one column — a horizontal top bar, and a
hamburger drawer — and deliberately did not mock icon-only nav, a standing
dislike of hers elsewhere ("I don't always remember the page names, I hate
the icon" — Book33, 2026-08-30). She picked the top bar. `#nav-rail` is
gone; its links and brand now live in `#top-nav`, a horizontal row across
the top of `#app-shell` (now `flex-direction: column`, not a row);
`#global-search` moved into the same row (`margin-left: auto`, flexing
down before wrapping to its own line). Labels never shrink to icons — a
narrow window wraps the row to two lines instead, and the old
icon-only-at-1199px media block is deleted, not just dead. Phone is
untouched: below 640px `#top-nav`'s brand/links hide but the container
itself stays (it still holds the search box), which goes back to
full-width above `#page-root`; `#tab-bar` still owns mobile nav exactly as
before. Two theme shadows pointed the wrong way once the rail turned
sideways — `inset -1px 0 0` (right-edge, for a vertical rail) became
`inset 0 -1px 0` (bottom edge) on both night and day, and day's
`--rail-shadow` flipped from a rightward `2px 0 8px` to a downward
`0 2px 8px`, matching `--topbar-shadow`. Verified live in Cute at 1400/980
(one row), 660 (wraps, labels intact), and 390 (phone unchanged), plus the
search dropdown's position and the Cases page's active-route highlight.

**2026-09-27, earlier — "started dating" milestones, and a feature she
never knew existed surfaced as a side effect (v158, SPEC §76).** Third
item from the same synth22 batch as v157: more relationship-timeline
detail, met/started dating. Told to ask28 it before building. Investigated
first rather than guessing: "Their Story" (a full milestone page per
couple — met/engaged/married/separated/reunited, title/date/place/notes/
photo) already existed, built 2026-09-15, and "Met" could already be
auto-created via "+ add & link." Built a real "Met · 2011" card live in
the sandbox and screenshotted THAT as the ask28 visual guide, rather than
mocking a feature that already existed. Her answers: never knew Their
Story existed; met and started dating are genuinely separate moments, not
the same thing said twice; relationship milestones should also show on
each person's own Life Line — reversing a 2026-09-15 decision that
deliberately kept them off it, now that v157 put the Life Line front-and-
center; quick-add should keep always creating "Met" regardless of kind
picked, for simplicity. Added `dating` to `REL_KINDS` (♡, between Met and
Engaged) — `REL_KIND_SET`/`REL_GLYPH` picked it up automatically, no
second list to maintain. `markKind()` now reads Their Story's own
vocabulary before falling through to its existing fuzzy title regexes
(married/separated deliberately fold into the pre-existing marriage/
divorce kinds, inheriting widowed/failed inference and tier-scoring for
free instead of duplicating it). The real find: a marriage/divorce mark
can now come from three independent sources (a Wikidata pull, a Their
Story milestone, the relationship's own bare start/end date) — added a
same-kind-same-year dedup in the main event loop, and renamed the
existing bare-date fallback's `'together'` kind to `'dating'` specifically
so it dedupes against a real "Started dating" milestone rather than
silently doubling it. Solved the discoverability problem she'd just
revealed as a side effect rather than a separate feature: any Life-Line
mark that carries a relationship now shows a "Their story →" link in its
why-card, so tapping the timeline she already lives on is how she finds
the page she never knew was there — not a second, redundant entry point
built on top. One disclosed, unasked judgment call: 'engaged' scored as
relationship-defining (same tier weight as marriage/divorce/death), 'met'/
'dating'/'reunited' left at baseline as lead-up context. Verified with
three real writes in the sandbox (Met 2011 → Started dating 2012 →
Married 2015): each appeared correctly on both Their Story and her own
Life Line with its own glyph, and the married mark confirmed to appear
exactly once, not twice.

**2026-09-27, earlier — the profile header and tabs became a standing left
rail (v157, SPEC §75); two mocked directions rejected first, both real
findings.** synth22 batch of three requests, synthesized together: design
the page to her workflow, reach Life Line/Family without scrolling or
searching, record more relationship-timeline detail (met/started dating —
not yet built, no confirmed mock for it this round). ask28 on a screenshot
(4 questions) established she jumps straight to the Life Line and had
never found ⚙ Arrange, which already does most of what she wanted, because
it isn't discoverable. First mock — compact header, demographics/numerology
behind a "Details" toggle — was rejected as wrong in structure AND
character: those panels aren't overhead, they're what makes this a
numerology-driven research tool rather than a generic profile. Second
mock — reorder only, full header moved below Life Line — was rejected
outright ("looks horrible"); her follow-up ruled out losing page-identity
as the cause and named the real fix herself: "put the profile on the left
side with the tabs." Built as `.subject-layout`/`.subject-rail`/
`.subject-main`, desktop-only (≥900px) — phone verified byte-for-byte
unchanged. Two real CSS bugs surfaced only once a real profile actually
rendered in the new 300px column, neither obvious from reading the source:
the existing Demographics grid's fixed `110px 1fr` columns collapsed the
value column to 0 width next to the existing 140px avatar; separately,
flipping the header to `flex-direction: column` correctly stacked photo
above content but left `.sh-content`'s width unconstrained (its `flex: 1 1
auto` governs the column's main axis, which is now height, not width),
collapsing the whole subtree into single-word line wraps until given an
explicit `width: 100%`. Also re-hit this project's dev-server staleness
trap in a new shape: `fetch(url, {cache:'no-store'})` against the live
server still returned pre-edit CSS a couple of seconds after saving — not
the browser HTTP cache this time, the file's own on-disk write lagging
behind (OneDrive-synced folder); a short wait and re-fetch confirmed the
fix had in fact landed. Lesson worth keeping: two wrong mocks in a row is
a signal to stop mocking variations and ask what specifically is wrong
before trying a third — the discovery questions after each rejection (not
another blind mock) are what actually found "a separate place to view
them," which she then made concrete herself.

**2026-09-27, earlier — a profile's tab row trimmed 9 tabs to 3, plus a
straight-to-paste button (v156, SPEC §74).** She sent a screenshot of a
real profile in the Cute theme with "too many options... too hard to
navigate it right now." Two fixes from one complaint: the always-visible
tab strip (Profile, Relations, Commercial, Board, with five more one tap
behind "⋯") shrank to just Profile · Relations · Evidence — Evidence was
one of her most-used tabs and had been sitting behind "⋯" the whole time;
Board, Commercial, Review, Contradictions, Questions and Import moved
there in its place, reusing the existing collapse mechanism (`moreOpen`,
session-remembered, already showed every hidden tab when she landed on
one directly) rather than building a new one. Separately, a "Paste"
button now sits next to "+ Add" and "Edit" — same sheet, same
`parseProfileText`-backed save handler as "+ Add"'s existing paste box,
just opened with Look-up and the by-hand event/birthday forms hidden and
the paste textarea pre-expanded and focused, for when all she has is
facts to drop in and nothing else to route past. Verified live: "Paste"
shows only the textarea (confirmed both containers `hidden` in the DOM,
not just visually), a real save landed an alias and closed the drawer;
"+ Add" still opens all four original tools unchanged; "⋯" still expands
the same six tabs, remembered for the session.

**2026-09-27, earlier — a family member's own photo could silently be the
more famous relative's face instead (v155, SPEC §73).** She sent a Fandom
wiki page for Andrea Swift (Taylor Swift's mother) and asked to have her
added; rather than guess at instructions, actually ran the real "Insert
family" pull live in the sandbox first. It surfaced a genuine, previously
invisible bug: Andrea Finlay, Scott Swift AND Taylor Swift's own anchor
record all came back with the identical photo — Taylor's own MTV VMAs
picture. Traced to source rather than patched around: Andrea Finlay's
Wikidata item sitelinks to "Andrea Swift" on English Wikipedia, which is
a plain redirect to "Taylor Swift" (ordinary and common for a "notable
relative" who never got their own standalone article) — and
`fetchProfile()`'s Wikipedia-summary call silently followed that redirect,
returning the DESTINATION page's own photo and description with nothing
checking whether the landing page was actually about the person asked
for. Fixed with the REST summary API's own `wikibase_item` field (the QID
of wherever the redirect actually lands): a mismatch against the
requested qid means the landing page is about someone else, so its photo
and summary are dropped, while the citation link falls back to the
originally-requested title (which still correctly redirects there,
so it still reads as a genuine, if thin, citation). One fix in the single
shared `fetchProfile()` — corrects `fillFromWikidata`, `insertFamily`,
the family batch-add, and "+ Tag people"/"+ Person"'s lookup all at once,
since none of them are Taylor-Swift-specific call sites and neither is
this bug: any minor family member whose Wikipedia coverage is folded into
a more famous relative's article was silently getting misattributed.
Verified in three separate steps rather than trusting the first result —
confirmed the redirect and the QID mismatch directly against Wikipedia's
own API before writing a line of code; confirmed the isolated fix returns
a null photo for the two wrongly-photographed relatives while leaving
Taylor's own correct photo alone; then re-ran the real `insertFamily()`
end to end on a fresh pull and confirmed the same result held, with
Travis Kelce (a real, standalone article) still correctly keeping his own
photo throughout. A first attempt at re-verifying through the actual UI
click path looked like the fix hadn't taken — turned out to be this
project's own well-documented stale-cache trap, this time a THIRD layer
of it beyond the already-known service-worker-cache and ES-module-instance
layers: the plain browser HTTP cache for the unversioned dev-server URL,
which neither unregistering the service worker nor clearing its Cache
Storage touches. A cache-busted `?bust=` import (already this session's
established workaround) proved the fix was correct all along.

**2026-09-27, earlier — Fashion gallery gets a "paste a picture's web
address" field (v154, SPEC §72).** Same day she sent a Fandom wiki page
for Taylor Swift's mother, she followed with "use this for taylor swift
style fashion" and a link to a real, well-organised fashion blog
(taylorswiftstyle.com — dated posts, one outfit per post, direct
Squarespace-hosted photo per post). The Fashion gallery's "+ Add" (v152,
SPEC §70) could only take an already-saved file or a clipboard paste — a
photo spotted on a website still meant save-then-upload. Added one field,
"Picture's web address": paste a direct image URL and it fetches,
compresses and stores through the exact same asset pipeline as everything
else in the app. Deliberately kept general rather than building a scraper
specific to this one fashion blog — a single-site importer would need
rebuilding for the next site she finds, and the existing Wikidata/Commons
auto-pull already covers "get everything automatically" for well-
documented people. Verified live against a REAL photo from the actual
site she linked (not a synthetic test) — a Squarespace CDN image, genuinely
cross-origin from the dev server — confirmed it fetches, compresses down
from a large PNG, stores and renders correctly with its date and caption
before calling this a safe general capability rather than one only proven
against Wikimedia's own permissive servers.

**2026-09-26, earlier — "add & link, in one step" (v153, SPEC §71).** After
walking her through adding Princess Anne's own relationships by hand
(Andrew Parker Bowles, Richard Meade — search-and-add, then a separate
"link two people" drawer, then Their Story, then "+Milestone" — four
screens for one fact), her feedback: **"that takes too long make it
faster."** New "+ add & link" text link on Relations
(`renderQuickRelationship` in `js/pages/relations.js`), placed as small
text beside the existing "or pick from People" / "link two people" links
— Wikipedia batch-add stays the one prominent button (§16's hierarchy
unchanged). One drawer does all three jobs in a single save: names the
person (an optional, non-blocking Wikidata lookup — real case that
prompted this, Andrew Parker Bowles and Richard Meade, are on neither),
picks the relationship kind (`partner` first — the common "someone new,
not family yet" case) and who they connect to (defaulting to the case's
own subject, same name-match `dropCaseNamePlaceholder` already uses), and
optionally logs the date they met as Their Story's first milestone via
the same `parseDate` that page's own milestone form uses. A date that
doesn't parse still saves the person and the link — the drawer stays
open with an inline note (never `alert()`, per this codebase's own
`ui.js` rule) rather than losing the rest of the entry. Not yet verified
live (same missing node/python runtime disclosed throughout this week);
reviewed carefully against the existing `renderAddRel`/`addPeopleFromWikidata`/
Their Story milestone patterns it reuses.

**2026-09-26, earlier — the Fashion gallery, built and verified live end to
end (v152, SPEC §70).** Her ask: "collect images of people's fashion for
personal inspo and also have a timeline of their style, without having to
copy paste images manually." Four scoping questions first (where it lives,
how pictures get in, whether to auto-pull, whether inspiration and named
people share one gallery) — she picked the recommended option on three and
"both" on collection method — then two layout mocks with real inline
previews before building (masonry wall with filter chips; entry via a
button on People, not a new tab-bar slot — both her picks). New
`style_image` table, `#/fashion` page, three ways in (pick/paste by hand;
a bare paste anywhere on the page defaults to untagged inspiration; "Try
auto-pull from Wikidata" for anyone with a `wikidata_id`, crawling their
Commons category one level deep, capped at 40).

**This is the first feature this session that could actually be verified
live, not just reviewed by reading code** — a parent-level `.claude/
launch.json` already had a working `c7-serve.ps1` PowerShell static-server
entry from an earlier sitting (no node/python in this environment, same as
every prior entry this week disclosed) — and it earned its keep
immediately: a real Commons-category crawl against Elizabeth II's own
Wikidata item (Q9682) came back with ZERO photos on the first live run,
despite the exact same category genuinely holding a dozen usable ones,
confirmed by fetching Commons' raw API response directly and comparing it
against what the function returned rather than assuming the code read was
right. Cause: Commons' own `imageinfo.url` carries a tracking query string
appended after the real filename (`Apr21_Woman_of_the_Day.png?utm_source=
commons.wikimedia.org&…`), and the file-type filter regex was anchored to
end-of-string (`\.(jpe?g|png|webp)$`) — which a plain code review would
very plausibly have missed, since the regex looks correct in isolation and
the bug only shows up against Commons' actual response shape. Fixed to
allow an optional `?` after the extension, then re-verified the ENTIRE
pipeline live a second time, not just the regex in isolation: typed
"Elizabeth II" into "+ Add," tapped the pull button, watched it progress
"1 of 40…" through "40 of 40," hit an unrelated but well-documented trap
along the way (the service worker had already cached the pre-fix lookup.js
under `c7-v152` from the first page load, so the fix was invisible until
the SW was unregistered and its cache cleared — `reference_stale_
service_worker_sandbox`, hit again, same fix as every prior time), and
confirmed all 40 real dated photos rendered correctly in the masonry wall
with working filter chips and a working lightbox. Also disclosed to her
plainly, from what the live pull actually surfaced: Commons files a
person's category under everything associated with them, not just fashion
— the real pull included a memorial flower arrangement and souvenir
magazine covers alongside genuine photos, so an auto-pulled batch needs
her own eye to thin out, which the already-built one-tap Remove handles.

**2026-09-26, earlier — a relationship that was never a marriage gets its
own timeline, and "Find photos" backfills the whole People grid in one
pass (v150–v151, SPEC §68–69).** Two separate asks landed back to back.
(1) Her own quote of Princess Anne's Wikipedia paragraph — Andrew Parker
Bowles and Richard Meade, neither a husband, alongside her actual
marriage to Mark Phillips — asking for "who she met, who she dated, when
it ended" to work the way Their Story already does for a marriage. Reused
`kind: 'partner'` rather than inventing a new value — Questions/Theories
(2026-09-04) already uses it for a theory-derived romantic link, so it
was already this app's own word for "romantic, not married." Added it to
the relationship-kind picker; `buildRelationshipLine()`/`buildLifeLine()`
(Their Story's poster, and every person's own life line) read `partner`
alongside `spouse`, but the synthesized marks now say "With X"/☆ rather
than "Married X"/♥ for anything that isn't a real marriage. Deliberately
NOT added to `FAMILY_KINDS` — a partner relationship gets no tree
placement and no "m. 2005" marker, so a brief fling doesn't restructure
the family tree the way an actual marriage does; the Lifeline tab (§66)
is its only browsable door, widened to list both kinds. (2) A screenshot
of her real People page, ~304 people, many still bare initials: "find
photos immediately." A new "Find photos (N)" button (shown only when at
least one person is missing a photo) walks every one of them — a
`wikidata_id` already on file gets re-fetched by that exact id (most of
them; Wikidata itself just had no usable image the first time), anyone
without one gets matched by name the same way "+ Tag people" already
trusts a top search hit, and keeps that match afterward so a second run
never re-searches them. A summary at the end names who still came up
empty — a fictional character, or someone Wikipedia genuinely has no
picture of, stays a bare initial. **Neither of these two could be
verified live this pass** — no node/npm/python runtime was reachable in
this environment via Bash or PowerShell (tried a manual PowerShell
`HttpListener` static server too; it didn't survive across separate tool
calls) — so both shipped on careful code-level review against already-
proven patterns (the theory-relationship `kind: 'partner'` convention;
the existing "+ Tag people" name-search-and-fill flow) rather than a
click-tested confirmation, and this was disclosed to her plainly rather
than reported as tested.

**2026-09-26, earlier — "No case yet" retired: every person gets a real
case (v149, SPEC §67).** She hit this one herself: sent to People's bare
"+ Person" to add a subject with no Wikipedia page, she then couldn't open
what she'd created — a case-less person's tile only opens a rename/remove
editor, never a profile. Her words: "every person should get the full
treatment from now on... a case is when i want to study a family, group
etc." Three paths used to leave `case_id: null` — People's "+ Person" →
"No case yet," that same page's Wikipedia lookup with that choice, and
"+ Tag people"'s batch add — all three now always spin up a real
person-kind case first, the same shape Cases' "+ New" makes by hand; the
"No case yet" option is gone, one door not two. Existing case-less people
get swept up automatically: `store.assignCasesToPlacelessPeople()`, same
"once per database, guarded by a meta-table flag" idiom as the existing
quiet name tidy, wired at the same two call sites (`sync.js` after a pull,
`main.js`'s no-sync fallback) so it can't race a pending pull. Couldn't
verify live this pass — no dev-server runtime available in this
environment (node/python both missing) — so this shipped on a careful
code-level review, mirroring the exact create-case-then-create-person
shape already proven working in cases.js/dashboard.js/people.js's other
branch, rather than a fresh pattern.

**2026-09-24, earlier — Lifeline, marriage dates from Wikidata, age at
marriage, and a collapsed "+ Add" paste box (v145–v148, SPEC §63–66).**
Four asks in one sitting, mostly triggered by real screenshots. (1) The
"+ Add" drawer's paste textarea wrapped in a closed-by-default `<details>`
— same idiom as the numerology panel's own "show working ▸" — so "By hand"
isn't pushed below the fold (v145). (2) The tree's "m. 2009" marker gets a
second small line, "30 & 25" (age at marriage), skipped when there's also
a divorce year — tried it inline first, measured live, found it ran under
both avatar circles at ~102px against a ~74px gap, moved it to its own
line instead (v146). (3) The real find: "Insert family" had NEVER read a
marriage's start/end date from Wikidata — P580/P582 live as QUALIFIERS on
the P26 spouse claim, invisible to the existing `values()` reader, which
only ever looked at a claim's own mainsnak. Added `spouseDatesFromClaims()`
+ `wdTimeToISO()`; verified live on Andy Roddick (Q54584) — Wikidata's own
day-precision marriage date landed on the tree exactly as if she'd typed
it (v147). (4) "Lifeline" as a third Relations-tab view alongside Tree/
Zodiac map: every spouse relationship listed with its own story preview
(☆ met → ♥ married → ✕ separated), one case-wide events fetch instead of
one query per couple, tapping through to the existing (previously two-taps-
deep, undiscoverable) Their Story page unchanged (v148).

**2026-09-24, earlier — the family tree now shows day born, not just life
path (v144, SPEC §62).** Her ask on a real Royal Family tree screenshot,
"Numbers on": "show life path and day born." Added a `dayBornOf(p)`
helper and a small "day N" line under the tree's existing numbers row —
bare number, matching the profile chart panel's own "day born" bubble.
Deliberately kept OUT of the shared `numberIcons()` component itself,
since that also draws the profile's own chart row (which already shows
day born separately on the same page — stacking it in there too would
double it) and the compact family widget, neither asked for this. Both
tree densities (full `.tree-node` cards, sibling `.mini` marks) got it,
gated the same way life path already is, by "Numbers on." Verified live:
a parent/child test pair sharing a birthday showed "day 22" under both.

**2026-09-24, earlier — the rail's case-switcher dropdown, removed (v143,
SPEC §61).** Her report: a screenshot of it open, "i dont use this, it is
not useful for me." Asked which part before touching anything — not the
list itself, the control: she always switches cases via Cases/People/
search, never this. Removed the whole thing (`.case-rail` in index.html,
its `main.js` wiring including the "+ New case…" mini-form it hosted —
real doors for that already exist on Cases and People, nothing lost) and
its CSS. Caught one real dependency before shipping: the topbar's own
case-name chip was hidden above 1200px because the rail dropdown carried
that job there instead — removing the rail without removing THAT media
query would have left wide screens with no case indicator at all. Fixed
alongside. Verified at three widths plus the normal tap-a-tile switching
path, still works exactly as before.

**2026-09-24, earlier — "+ Tag people": a fast, batch door onto the Traits
gallery (v142, SPEC §60).** Right after v141 shipped, she pasted three
real lists (~28 celebrities) and asked for a fast way to mark them all
with "dimples" — one-at-a-time through Edit wasn't it. Added a button
beside the gallery's title: one trait, a textarea of names. Already in
the file (any case) → tagged directly; not found → same Wikidata search-
and-fill "+ Person" has, auto-picking the top match rather than pausing
per name, landing in "No case yet." Deliberately the one network-hitting
add path on this page — the gallery needs a real birth date to place
anyone, so a bare name could never show up in it otherwise. Summary waits
for her own "Done" tap before re-rendering, so it doesn't vanish the
instant it lands. Verified live on real names: Ariana Grande fully
filled; "Kate Middleton" correctly resolved but saved under Wikidata's
own label ("Catherine, Princess of Wales") — same as every other
Wikidata create in this app — and her real birthday, 9 Jan 1982, means
she'll genuinely land in "Born on the 9th." One 429 from Wikidata's rate
limiting during the run, no data lost from it.

**2026-09-24, earlier — Traits gallery: a physical trait crossed with life
path 9 or born on the 9th (v141, SPEC §59).** Her ask: a gallery of people
with dimples who are life path 9 or born on the 9th. Mocked three real
layouts first ("make some mocks for me... for case studying") — face grid,
quiet list, grouped-by-reason — she picked grouped by reason. Two gaps to
close: no real person's profile could be tagged with a trait at all (the
tag system already existed, but only Fun & Zodiac's own isolated sandbox
case could write one) — added "Traits you've noticed" to the Edit sheet,
diffed on save so removing one actually removes the tagging row. And
Patterns (case-scoped for everything else on it) got a new panel above
the rest that ISN'T case-gated, since a trait spans every case: chip per
trait in use, picking one splits holders into "Life path 9" / "Born on the
9th" panels (day-born reads straight off `lifePath()`'s own `parts.day` —
no second calculation), overlap flagged "★ both." Verified live on real
Sofía Vergara (genuinely life path 9) plus a synthetic both-match test
person — exactly the right 2 and 1 showed, non-matching trait-holders
correctly excluded. Test data cleaned from the sandbox after.

**2026-09-22, earlier — "Move all to People" — the bulk door beside the
single-case one (v140, SPEC §58).** Her ask, one day after v136: "make
people in cases just people," with a real screenshot of her 22-case grid —
nine of them a single person's own biography, and her "1↑ update ready"
pill showing she hadn't even installed v136 yet (Dolly Parton's menu was
missing "Move to People" because of that, not because it's missing).
Asked first whether one-at-a-time (now updated) was enough or nine taps
was worth a button — she picked the button. `Move all N to People` sits
beside `+ New`, two-tap confirm, same `hidden: 1` mechanism as the single-
case version, same scope (family/event/series cases never in the list to
begin with). Verified live: 3 person-kind cases → confirm → gone from
Cases, all three intact on People straight after.

**2026-09-22, earlier — Time of birth: a column that existed since day one,
no door to it (v139, SPEC §57).** Her ask: add birth times for seven
royals (George, Charlotte, Louis, William, Harry, Charles, the late
Queen). `person.birth_time`/`birth_time_precision` were real columns in
the base schema, already whitelisted in `store.updatePerson` — nothing had
ever put a field in front of either one; the Edit sheet skipped straight
from birth date to birth precision. Added a "Time of birth" input beside
birth date, precision auto-set to exact/unknown same as the birth-date
pattern already there. **Caught myself mid-build:** first pass only
appended the time inside the Profile-details grid's row code, and testing
live showed the compact DEMOGRAPHICS strip — what she actually sees first
— still blank, because both panels read one shared `born` string computed
upstream, and I'd only patched one of its two consumers. Fixed at the
source so both read it. Can't write into her real data from this sandbox
(separate browser storage, not her synced device) — told her straight:
feature's ready, the seven times still need typing in by hand on her end.

**2026-09-22, earlier — + Person gets its own "Look up on Wikipedia" (v138,
SPEC §56).** Her question: "how to add someone from wikipedia directly to
people." The honest answer was it couldn't — that full record-fill (dates,
picture, Wikipedia evidence) only ever lived on Cases' "+ New," and
People's own "+ Person" was bare-name-only, no door to it. Asked first
whether she wanted it added here too (yes) rather than assuming. Built the
same search + "Create from this ▸" onto + Person, deliberately smaller
than Cases' version — no kind switch, no +family/+works, since those pull
INTO a case and "No case yet" has none to pull into. Both of People's
existing doors now fill from the record: "Start their own case" (full
case, same as Cases' version) and "No case yet" (2026-09-21 door — creates
the placeless person directly, `case_id` stays null through the whole
fill, evidence and accepted-claim writes both already tolerated that
without being asked). Verified live on real Wikidata records both ways —
Emma Stone (own case, full profile) and Timothée Chalamet (no case,
tagged "No case yet" on the grid) — no console errors.

**2026-09-22, earlier — a tile's ⋯ menu, opened and invisible: the hover
lift was trapping it (v137, SPEC §55).** Her report was one line, no
explanation: "when i click 3 dots i dont see the dropdown." Reproduced
live rather than guessing from the screenshot alone — the menu WAS
opening: real content, real position, real size in `getBoundingClientRect()`
— it painted zero pixels. Cause: `.tile:hover { transform: translateY(-2px) }`
(the grid's ordinary hover lift, nothing to do with this feature) creates a
fresh CSS stacking context on the hovered tile as a side effect of using
`transform` — the floating menu's `z-index: 5` inside it can now only win
against that one tile's own content, not the grid's other tiles, so the
next tile down (later in DOM order) paints over whatever part of the menu
overflows past its own tile's bottom edge. The taller the menu, the more of
it disappears — same-day's new "Move to People" row (v136 below) was
apparently enough to push this from mostly-fine to gone, which is likely
why she hit it today and not earlier. Fix: `.tile:has(.menu-slot:not(:empty))
{ z-index: 6; }` — the open tile always outranks its siblings now, hover or
not. Confirmed the failure first, then the fix, both live at phone width.

**2026-09-22, earlier — "move people from cases to people" — a thin
person-kind case stops being its own tile (v136, SPEC §54).** Real
questions first (this reverses a feature explicitly declined one day
earlier, 2026-09-21, §42 — "recent overrides old" applies to her own
past declines too, not just to mine). Landed on: a person whose whole
case is just their own biography (her example: Erika Kirk, same shape as
Sofía Vergara or Dolly Parton) can drop off the Cases grid and be found
from People instead — family/event cases, and anyone nested in one
(a family member, a series cast), untouched. New `case_file.hidden` flag
— NOT `case_id` going to null. Her first answer ("they just land in
People") described the outcome she wanted; her second ("keep it, just
drop the wrapper") is what the mechanism actually had to honor, and the
two are only both true if nothing about the person's own `case_id`
changes — nulling it would have orphaned her real "7 to review" on Erika
Kirk's case, the case-scoped Evidence/Questions/Board that answer
explicitly said must stay reachable. Translated the plain-language want
into the technical shape that delivers it, rather than the literal first
phrasing — flagged to her as a disclosed judgment call. "Move back to
Cases" lives on the person's own profile header, since a hidden case has
no tile left to undo it from.

**2026-09-21, earlier — "i meant visually organise better" — the season
grouping corrected to a quiet flat list, no cards at all (v135, SPEC
§53).** Her very next message after v134 shipped. v134 had read
"organise" as information architecture (collapsible season cards); she
meant the visual treatment. Rather than guess again, 3 real candidates
went up as inline `AskUserQuestion` previews using her real Season 1 data
and her app's actual night-theme hex values (not the generic show_widget
design system, which would've shown the wrong fonts/colours again — see
the v94/v105 lesson). She picked the quiet flat list: season markers are
plain uppercase labels, always showing their episodes (nothing collapses
any more); episodes are bare number/title/date rows with a hairline
divider, no card background, no per-row citation. The episode number
shown is the real Wikidata ordinal (season 2 starts at 13, not
re-numbered to 1) — more honest than a fresh per-season count would have
been. Lesson to carry forward: **a corrected "I meant X" after a shipped
build is itself a case for the code6 mock-first process** (per-taste
calls, ask/show before rebuilding) even when the first build already felt
like a fast, obviously-right competence call — this one didn't get a mock
the first time because "organise and display this better" read as
correctness, and it wasn't.

**2026-09-21, earlier — a series' installments group by season, and stop
repeating their own citation (v134, SPEC §52).** "organise and display
this better," on Suits' 134-episode flat list — every episode and every
season marker got the same full card, each repeating its own full
"Source: Wikidata…" line. Season detected from the title text itself
(Wikidata's own "<series>, season N" convention), so it groups
installments pulled before this shipped, and a franchise with no season
concept just stays the flat list it always was. Seasons collapse by
default; episodes inside are compact rows with no per-row citation (still
reachable via ✎ Edit). **A real bug found along the way:** a Questions
theory-timeline entry (never meant to reach the record) was leaking into
the series' own event list and episode count — `series.js` now filters
out anything with `theory_id` set, at the one place the case's events are
read.

**2026-09-21, earlier — "+ Entry" on a theory timeline is a form now, not
a syntax to learn (v133, SPEC §51).** Her ask right after the live Sofía
Vergara theory walkthrough: "make that process easier to do." The
Question → Theory → Entry structure stayed — each is a real, distinct
idea — but the single text field for "+ Entry" (`2016-06-01 | what
happened | with: Name | ♪ song | "quote" · mm:ss`, the exact syntax just
taught to her by hand) became a plain fields form: date, what happened,
with-whom always visible; song/quote/timestamp behind "+ song, quote or
timestamp" since they're rare. The bulk "Paste a timeline…" mode keeps
the raw syntax on purpose — that one really is transcript-shaped, the one
place typing several structured lines fast is the actual point.

**2026-09-21, earlier — a cast tile shows the character too (v132, SPEC
§50).** "include cast and character names," on the real Suits Cast grid.
`fetchCast` (§47) already read Wikidata's character-role qualifier per
actor, just never used it — now written to a new `person.role` column
and shown under the name on the Cast tile. **A real bug caught only by
testing the button on an already-populated cast, not a fresh one:** the
first cut wrote the role inside the "picks.length" branch, so a re-check
on a cast she'd already fully built (exactly her real Suits case) would
early-return before ever reaching the role-writing code — moved the
backfill outside that gate so it also catches up an existing cast, not
just a brand-new one.

**2026-09-21, earlier — found live: five deploys never actually reached her
installed app (v127, SPEC §45).** She tapped "+ Add person" on the real
Suits case right after v126 shipped and got v124's old dead-end message —
a "synced just now, never update ready" screenshot made it visible.
`git log -- sw.js` showed why: `sw.js`'s own bytes hadn't changed since
v121, even though `js/version.js` had been bumped five times since. The
browser's SW update-check byte-diffs `sw.js` itself ONLY — it never
re-fetches or diffs `js/version.js`, which `sw.js` only reads through
`importScripts()`. A version bump touching nothing else in `sw.js` (no
new file added to `SHELL`) is invisible to the browser: `updatefound`
never fires, "update ready" never shows, the installed app keeps running
whatever last deploy happened to also touch `sw.js`'s own bytes — v121.
v122 through v126 were pushed, version-bumped, documented, verified in
the sandbox — and never once received. Fixed with a `// build: c7-vNNN`
comment inside `sw.js` itself, now part of the deploy law above: bump it
by hand, every push, alongside `js/version.js`, even when nothing else in
`sw.js` changed. This push is the real test — it's the first of the last
six versions whose `sw.js` bytes actually differ, so it's the first one
the normal update mechanism can actually see.

**2026-09-21, earlier — the unplaced-people picker gets a quick "type a new
name" (v126, SPEC §44).** Same day as v124's "pick, don't type" change,
her follow-up on the real Suits case: "add option to add cast easily
without needing to add from people." Picking-only was real friction for
someone who obviously belongs to nothing else. `renderUnplacedPicker`
(the shared Family/Event/Series component) now carries a name+Add field
below the pick-list — typed straight into the current case in one write,
same duplicate guard every "+ Person" door already uses (a placeless
match gets claimed, a cross-case match redirects there). The pick-list
itself didn't change; this just adds the fast path beside it. Verified
live on the Suits case: typed a new cast member in alongside an existing
unplaced pick, both landed correctly.

**2026-09-21, earlier — a series case can link to Wikidata after it already
exists (v125, SPEC §43).** Her question, live, on a real "Suits" case she'd
already made: "how can i search wiki for these details of this tv series."
Turned out to be a real gap, not a "where's the button" miss: `"+ Check
Wikidata for new installments"` only shows once `case_file.wikidata_id` is
set, and the only place that gets written was the "+ New case" form's own
"Find on Wikipedia" step — a series case made the plain way (typed name,
kind picked by hand) had no door back to Wikidata anywhere in the app.
Fixed with a search step in `series.js` itself, in the same header spot:
no wikidata_id → a name input (pre-filled from the case) + "Search
Wikipedia," same `searchPeople()` lookup "+ New case" already uses; a pick
writes `wikidata_id` onto the EXISTING case and runs the same installments
pull immediately, one step, no re-navigating. Verified live: searched
"Suits," picked the right one of six same-named Wikidata candidates, all 9
seasons and 134 episodes landed with real air dates, era updated to
"2011 – 2019," header correctly switched to the ordinary recheck button
afterward.

**2026-09-21, earlier — people stop being typed into a case; they're picked
from People instead (v124, SPEC §42).** Her ask, verbatim: "i want to
remove people from the case files and just use the people in people tab."
A short, solution-shaped line — four rounds of grounded, code-informed
questions (never abstract hypotheticals) narrowed it before anything got
built. What it actually meant: Family's "type a name in," Event's "+ Add
figure" and Series' "+ Add person" all stop creating a brand-new person
directly inside that case — each now **picks** someone instead, from
people who have "nowhere else yet" (`case_id IS NULL`). Declined on the
last round, explicitly: reassigning someone who already has a case, and
letting a person belong to more than one case at once — real features,
neither this one. One person, one home, unchanged; only how that home
gets assigned changed.

**A real bug caught before it could bite: `listAllPeople()`'s INNER
JOIN.** The page meant to show "nowhere else yet" people would have
silently excluded every one of them — an INNER JOIN against `case_file`
drops any row with no match. Fixed to a LEFT JOIN before building
anything that depended on it working. A new `listUnplacedPeople()` answers
the picker's own question directly. **A second, smaller one, found while
building the duplicate-flag path:** `distinct_pair.case_id` is `NOT NULL`
in the schema, so two placeless duplicates flagged "not the same person"
would throw — the fix falls back to whichever side has a case, and drops
that one button (not the merge one, which never needed a case_id) on the
one genuinely unrepresentable pairing, both sides placeless.

One shared component (`renderUnplacedPicker` in `ui.js`) replaced three
separate typed-name-creates-a-person blocks; People tab's own "+ Person"
form gained the other half — a "No case yet" choice beside "Start their
own case," since People had to become the one door a person gets created
through at all. A placeless tile has no case-scoped profile to open, so a
tap opens a small rename/remove editor in place instead of navigating.

Verified live end-to-end, browser-storage mode: created a placeless
person, confirmed her "No case yet" tile and both in-place rename and
remove; picked her into a fresh Event, Family (via the drawer) and Series
in turn, each claim showing up immediately in People as that case's name;
confirmed the picker's empty state once the pool ran dry. Hit the
already-documented stale-service-worker trap again mid-session
(`reference_stale_service_worker_sandbox`) — with a wrinkle worth adding
to it: unregistering the worker and clearing caches from the page wasn't
enough on its own, because a **hash-only `navigate()` never re-fetches an
already-loaded ES module** — the old module instances just keep running
in memory. A genuine `location.reload()` was the thing that actually
picked up the fix.

**2026-09-21, earlier — Cute redesigned same day: dark, and built from the
zodiac code (v123, SPEC §41).** Shown 3 real candidates on her actual
Sandra Bullock profile (a published Artifact — popup previews have failed
to load for her before, per the mock-delivery lesson two entries below;
this stayed working). Her answer named exactly what to keep and what to
change: **"i like b. use that but have a dark background and keep font,
use the numerology astrology colours."** Kept candidate B's shape (the
roundest radius of the three, Baloo 2 + Fredoka); swapped its light
lavender ground for a deep plum-black; and — the real idea worth
remembering — **stopped inventing an accent palette and read one off the
app's own existing zodiac colour code instead.** `tokens.css` already
carries `--zc-*`/`--ws-*` for the Chinese-zodiac trine and Western-sign
pills; the new dark accent (`--brass`) is literally `--zc-pink`, the
life-path gold is `--zc-yellow`, and so on, at their NIGHT values (already
tuned for a dark ground by the existing day/night tinted-vs-solid-pill
convention). A theme built from data the app already has meaning for
reads as more "this app," not less, than a from-scratch invented palette
would have.

**A real, genuinely sneaky bug, found only by comparing parsed rule
counts against the raw file:** the redesign's own explanatory CSS comment
contained the literal text `zc-*/ws-*` — an asterisk immediately followed
by a slash IS a comment-close token, so the comment silently ended three
words early and everything after it, including the entire new theme rule,
parsed as garbage and got silently dropped. `data-theme` still stamped
correctly, so nothing in JS state looked wrong — every token just quietly
fell through to Night's own defaults, and a live screenshot showed gold-
on-charcoal instead of pink-on-plum with zero console error. The tell was
comparing `document.styleSheets`'s actual parsed rule count (2, not the
expected 3) against a fresh `fetch()` of the same file (which was
correct, brace-balanced) — "the file on disk is right" and "the browser
only parsed part of it" are different claims, and only checking the
second one caught this. **Lesson to carry: never let a CSS comment's own
prose contain the literal sequence `*/` — a hyphenated token name like
`zc-*` immediately followed by `/` in running text is exactly the kind of
accidental match that's invisible on a normal read-through.** A second,
smaller trap hit along the way: verifying against a `localhost` port
already used earlier in the same sitting served stale CSS despite a fresh
server process and explicit `Cache-Control: no-store` headers — moving to
an unused port made the problem disappear immediately, confirming it was
browser-side caching, not the file or the server.

Verified live end-to-end after the fix: `--brass` computed to the real
zc-pink hex, `--r-sm` to 20px, both new fonts confirmed loaded via
`document.fonts.check()` at their actual weights (a first check at the
default 400 weight — never actually loaded, since only 500/700 were
requested — gave a false "not loaded" negative). Night re-checked and
confirmed unaffected.

**2026-09-21, earlier — a third ground, 🌸 Cute: an opt-in toggle, not a
redesign (v122, SPEC §40).** "c7 design is too serious. i want it cute and
adorable," then the scope-defining follow-up that turned a potentially huge
ambiguous ask into a small, safe one: "make a version of it that is cute so
i can toggle." A *toggle* — additive, reversible, never touching Day/Night
— not a replacement for the app's existing "quiet editorial" identity
(code6's own design philosophy above). Given that scope, plus her directive
phrasing repeating the same want with more specificity each time, built one
committed direction and showed her the real toggle live in the running app
rather than opening with another taste-comparison question round.

Followed the exact established mechanism from the Day/Night work
(2026-09-07/08) to the letter: **a theme is tokens, never a second rule
set.** A new `:root[data-theme="cute"]` block in `tokens.css` defines every
token the other two grounds already define; `index.html`'s pre-paint
stamping script accepts `'cute'` as a third valid stored pick (but,
deliberately, never auto-picked by `prefers-color-scheme` — opt-in only);
the Appearance switcher in `main.js` needed exactly one new array entry,
since it was already a data-driven `.map()` over `[value, label]` pairs.
Warm cream-peach ground, candy-pink accent, honey gold kept for the life
path number (same convention as the other two grounds), pink-tinted
shadows. The one genuinely new move: `--r-sm`/`--r-lg` (4px/8px elsewhere)
become 14px/24px for this ground — checked first that `app.css` actually
reads both through `var()` almost everywhere (72 of ~100 `border-radius`
declarations do) before relying on it, so the soft blobby "cute" rounding
reaches nearly every card/button/chip/tile with zero component CSS edited,
the same token-only mechanism now proven to carry shape, not just colour.
New display/body faces (Baloo 2, Quicksand) went into the same one Google
Fonts `<link>` the other three faces already share, and — given this
exact class of bug has bitten this project three separate times before,
each one a font named in a token but never actually linked, silently
falling back to a system font — **confirmed both fonts were genuinely
loaded with `document.fonts.check()` before calling it done**, not just
assumed from the CSS looking right. `--font-mono`/`--font-hand` untouched;
numbers don't need to be cute and Caveat already was.

Verified live end-to-end on a real running toggle (not a static mock): all
three Appearance picks checked on the Cases grid, People grid, and a full
person profile; cute applied cleanly with the new fonts/colour/radius
confirmed via computed styles, not just eyeballed; Day and Night re-checked
afterward and confirmed byte-identical to before, so nothing about the
existing two grounds moved. Full palette in STYLE.md, "A third, opt-in
ground: cute."

**2026-09-21, earlier — a fourth case kind, series: cast and dated
installments auto-pulled from Wikidata (v121, SPEC §39).** From a real
Wikipedia record for "A Series of Unfortunate Events": "i need a category
for novel/film series." The case-kind dropdown only ever offered person /
family / event — none of the three fit a franchise. Asked which shape she
wanted; she picked the biggest of three offered options, **"Both, genuinely
new kind: cast AND a timeline of installments together."** A second
question, on build phasing, offered "manual version first, auto-pull
later (recommended)" as the safer default — she overrode it: **"i want
only auto pulling."** Read as: the Wikidata pull IS the build, not a
follow-on phase; there is no manual-only version of this feature. A third
answer, "Save immediately," matched how `addWorks` already writes a
person's own works — no claim/review step for a pulled installment.

Built as a new `js/pages/series.js`, adapted from `event.js` (which faced
the same "not a person" shape first, 2026-09-04) — same case-level
storage (installments are `event` rows, `person_id` null), same reused tab
strip. Two departures from event.js, both disclosed calls rather than
further questions given she'd already signalled "just build it": no manual
era-setter (a series' span is read off its installments' own dates instead
— can't go stale the way a hand-typed range could); "Cast," not "Key
figures," reusing event.js's simpler flat-list add-person rather than
`family.js`'s relationship-graph machinery, since a franchise's cast isn't
a family tree. New Wikidata queries in `works.js`
(`fetchInstallments`/`addInstallments`) follow P527/P179 (the series↔part
relationship, both directions, merged) with reading order from P1545
(series ordinal — a *qualifier*, reached via the `p:`/`ps:`/`pq:` path the
existing music query already uses for a sourced date), built with no
`GROUP BY` alongside the label service so as not to repeat the exact
StackOverflowError shape found live twice already this week (§37, directly
below). A re-run dedupes by `wikidata_id`, same mechanism `addWorks`
already uses, so "Check Wikidata for new installments" only ever adds
what's new.

Verified live against Wikidata's real record for the actual case she was
mid-creating (Q213841) — a disposable in-browser-storage test case, not
her real data folder (see the entry below: that folder connection was
still unresolved in the sandboxed Claude Browser pane at the time). All 15
installments came back correct — 13 numbered main books in the right
order with the right dates, plus two unnumbered companion volumes
correctly placed by date rather than a false ordinal; era read "1999 –
2007," computed off the installments; a second "Check Wikidata" run
correctly reported "Nothing new — 15 already on file"; a cast member
added and opened onto a full profile exactly like an event-case's key
figure would; Evidence/Contradictions/Questions/Board all rendered clean
under the new series header. `tests/browser-tests.html`'s 44 cases don't
exercise any of `cases.js`/`dashboard.js`/`works.js`/`series.js` (no test
file touches case-kind routing or Wikidata-backed modules) — full detail
in SPEC §39.

**2026-09-21, earlier — life events stay in the sheet after adding, and
Review learns to filter by person (v120, SPEC §38).** Her ask: "when i click
add event, then lookup, then life events, add x events then i have to find
info to review - how to make this workflow faster and smoother." Ran a
background investigation over `subject.js`/`life-events.js`/`review.js`/
`store.js` before touching anything, since her phrase didn't quite match the
code. Found: "+ Life events" auto-accepts (`createEvent` + an already-
`'accepted'` `createAcceptedClaim` — never `'drafted'`, by design, since a
Wikidata marriage date isn't a judgment call), so there was structurally
nothing to review — the confirmation was a one-shot `sessionStorage` banner
on a page the drawer-close-and-rerender yanked her back to. Fixed by having
`addLifeEvents()` return what it actually created and showing that list, in
the same sheet, with a one-tap Remove per row — `ctx.rerender()` (which
tears down any open drawer) now only fires from a deliberate "Done" after
she's seen the list, not automatically. Separately: `#/subject/:id/review`
already looked like a per-person filtered route (`personId` was already
passed as `render()`'s third argument) but `review.js` silently dropped it —
the whole case's drafted claims and unconfirmed relationships showed
interleaved in one flat queue. Wired the filter through, with a
`target_id`-isn't-enough wrinkle: a relationship/relative claim is filed
against the case, not a person, so `claimBelongsToPerson()` also checks
`value.a_id`/`b_id`/`of`. Every queue action threads `personId` through so
the filter survives the sitting, and an "N more elsewhere in this case →"
chip appears whenever it's hiding something. Verified live end-to-end: added
and removed real life events on a test profile; a two-person test case
confirmed each person's filtered queue showed only their own items plus
anything naming both, with the correct "elsewhere" count on each side.
44/44 in `tests/browser-tests.html`.

**2026-09-21, earlier — "+ Works" beyond music, and a real bug it surfaced in
the untouched music path (v119, SPEC §37).** Her ask on a screenshot: "for
works, include more than just musical works like albums and awards." Added
P800/P170/P50/P84/P61 (notable work, creator, author, architect, discoverer)
alongside the existing P175 performer path, dated via whichever of
P577/P571/P585 the item actually carries, merged in as a new "Other works"
group. While regression-testing the untouched music query against Lily
Allen (one of the four artists it was tuned against on 2026-09-04), found it
now reliably 500s Wikidata's query service — pairing a `GROUP BY` aggregation
with `SERVICE wikibase:label` triggers a Blazegraph `StackOverflowError` once
there's enough real catalogue to aggregate, the same shape the new general
query hit first and was built to avoid from the start. Not caused by today's
change (the music function is byte-identical, just renamed) but a live,
reproducible defect surfaced by testing fresh — fixed by splitting the label
lookup into its own flat, batched query, same fix as the new code. Also
caught, in code written today: the new `Promise.allSettled` merge silently
dropped an entire failed source rather than erroring — a musician whose
discography 500'd but whose general-works query succeeded would see "Other
works · 1" with zero indication her whole catalogue had failed to load. Now
tagged and surfaced as a visible warning instead. Verified live in the real
UI end-to-end (a disposable test case, not her real data folder): Anne,
Princess Royal's 1740 self-portrait; Shakespeare's 299 plays; Lily Allen's
full discography (Albums·5, EPs·2, Singles·24, Songs·42) plus her 2018
memoir, merged, sorted, and added as 59 correctly-cited release events.
44/44 in `tests/browser-tests.html` (doesn't exercise `works.js` either way).

**2026-09-20, earlier — createPerson silently dropped gender, nationality,
marital status (v118, SPEC §36).** Asked "any backlog?" after the britroyals
pull; turned up an old note from 2026-09-06 flagging `createPerson()`'s
INSERT as missing three of the `person` table's own columns, logged as
"dormant, not an active bug" and never revisited. Checked live before
fixing anything: traced all ~15 call sites that create a person, confirmed
none of them actually try to pass those three fields at creation (they're
always set afterward via `updatePerson`), so nothing was silently breaking
today. Fixed anyway — a function that can't do what its own table promises
is a trap waiting for the next caller. Added the three columns to the
INSERT, verified live that a person created with all three set reads them
back correctly instead of null. 44/44 in `tests/browser-tests.html`.

**2026-09-20, earlier — two more sources when Wikidata has nothing: Wikipedia,
and D-Addicts for fiction (v117, SPEC §35).** "i want multiple sources for
retrieving information, like wikipedia," refined over several messages to
"one search box, source picked automatically" and, once she named
wiki.d-addicts.com by name, "only offer it on cases marked fictional." Built
as a new `js/wiki-lookup.js` module mirroring `lookup.js`'s Wikidata shape —
`searchWiki()`/`fetchWikiArticle()`/`draftFromWikiText()` — reusing the
existing (previously unused outside `cases.js`) `case_file.world` field
rather than inventing a second fictional-flag. The fallback only ever runs
when Wikidata's own search comes back empty, so the common case looks
exactly as it always has; a wiki match drafts birth/death dates only (not
occupation/nationality/etc — tested and dropped after `parseProfileText()`
drafted a nonsense mid-sentence fragment from real Wikipedia prose) and
cites the exact page as evidence, same mechanism as a Wikidata lookup.

An adversarial 2-lens review (correctness, UX) caught a real cross-row race
— two wiki-sourced rows can describe the SAME subject just searched (unlike
two same-named Wikidata candidates, usually different people), so clicking
"Use this" on one while another was still reading could draft a duplicate
date under two citations, since each fetch's dedup check snapshotted
existing claims before either had written anything. Fixed by disabling
every match row's button the instant any one is clicked, not just its own.
Also fixed live before that review even started: `fetchWikiArticle()` was
missing `redirects=1`, so a search hit that's actually a redirect (a
nickname, or a character folded into a "List of…" page) silently came back
with an empty extract — indistinguishable from "no dates here" until
checked against real fetched data. One UX suggestion (surface MediaWiki's
opensearch "description" field to tell same-titled candidates apart) was
checked live against the real API for both wikis, found to always return
empty, and correctly NOT built — no data existed behind it. 44/44 in
`tests/browser-tests.html`, verified live end-to-end through the real UI
(not just direct module calls): the graceful empty state, a successful
Wikipedia-fallback match with the redirect fix, and D-Addicts appearing
only on a fictional-marked case — each on a disposable test case, cleaned
up after.

**2026-09-20, earlier — widowed, from the other spouse's own card too (v116,
SPEC §34).** She caught it herself, live: a screenshot of Prince Philip's
OWN life line showing a red "✕ Ended with Elizabeth II" card sitting right
next to his correct "✝ Died" card — both dated 9 Apr 2021. The v115 fix
below only checked whether the SPOUSE's death year matched an ended-marriage
mark's year (right for Elizabeth's card, since it's Philip's death ending
her marriage); it never checked the PERSON'S OWN death year, so his own
"ended" mark, on his own card, kept its original wrong styling. Fixed by
checking both directions — and when it's the subject's OWN death causing
it, dropping the synthetic "ended" mark outright rather than reclassifying
it to a second "died" card, since their own "Died" mark (built separately)
already says the identical thing on the identical day. The marriage
outcome's `widowed` check widened to match either direction. 44/44 in
`tests/browser-tests.html`, verified live on both Philip's and Elizabeth's
own cards.

**2026-09-20, later — a widowed marriage is not a failed one (v115, SPEC
§33).** On the v114 life-line poster below: "show widowed instead of failed
marriage," with a screenshot of Elizabeth II's 1947 marriage reading `✕
failed` in red because Prince Philip's 2021 death, not a divorce, had dated
its end — `buildLifeLine()` can't tell the two apart from a spousal
relationship's end date alone. A separately-started session was already
mid-fix on the exact root cause (reclassifying an ended-marriage mark from
`kind: 'divorce'` to `kind: 'death'` when the end year matches the spouse's
own recorded death year) when this ask arrived; read its live, uncommitted
diff first, built the `widowed` outcome on top of it rather than duplicating
or clobbering it, and shipped both fixes together. `outcome: 'widowed'` now
infers correctly, renders a neutral gray ✝ badge (not the red of a real
`failed`/`end`), and needs no new button — marriage marks have no `m.event`,
so the "JUDGE" tap-to-overrule row was already inert for them, same as `end`.
44/44 in `tests/browser-tests.html`, verified live against the real Royal
Family case, not a mock.

**2026-09-20, later — the life line rebuilt: rhythm strip, decade eras, size
tiers (v114, SPEC §32).** "improve ui. make 3 widgets" on a screenshot of the
poster — the exact phrase that had already triggered the §27 redesign two
days earlier, which shipped the current screenshot's own design. Recognising
a verbatim-repeated ask as a signal (per the repeat = wrong layer convention)
rather than re-running the mockup process blindly, one clarifying question
surfaced the real complaint: "make it interactive and better, more user
friendly. looks too plain and boring." Three real, fully interactive mockups
went up (Motion & micro-interaction / Rich editorial timeline / Playful &
gamified, against real Queen Elizabeth II data); she picked **B, "Rich
editorial timeline."**

Direction B's own honest trade-off — hand-authored chapter titles, a hand-
curated size hierarchy, hand-written narrative blurbs, all built for one
specific, exhaustively documented person — had no equivalent in this app's
generic data model. Four generalization calls, each disclosed rather than
silently resolved: chapter titles became plain decade dividers (a real
chapter name is a biographical judgment this app has no data to make); card
size is now SCORED by `markTier()` from data every subject already has
(relationship-defining kind, a special personal year, a real photo, a big
cluster — never hand-picked); the rhythm strip (one tick per year, "life at
a glance") uses real `pyTone()` colour, dropping the mockup's invented
5-item narrative legend in favour of nothing rather than fabricating
meaning; and `onPick` still drives the SAME existing "why" verdict panel
elsewhere on the page — no second detail dock was built on top of it. The
v107 "quiet editorial, shadows off" flattening is now graduated by tier
instead of uniformly flat, since a size hierarchy that stayed identically
flat across every tier would have undercut its own point.

An adversarial 2-lens review (correctness, UX/conventions) found 8 real
bugs, all independently verified, all fixed before shipping — the two worth
carrying forward as lessons: (1) a `:first-child`→`:first-of-type` selector
"fix" didn't fix anything, because `:first-of-type` matches by TAG, not
class, and the new sibling (an era divider) was the same tag — the
eventual fix was to stop leaning on sibling position at all and mark the
real first/last row explicitly in JS; (2) a new tier-graduated shadow rule
had the same specificity as the existing `.lm-mark.on` selection ring, and
being declared later in the file silently ate it for the two tiers (large,
hero) that make up most of a poster's emotionally significant marks — a
reminder that a same-specificity addition anywhere in a large stylesheet is
a live collision risk with anything else at that same specificity, not just
with what sits next to it. Full list in SPEC §32.

**2026-09-19, later — the Add sheet reordered, Wikidata first (v113, SPEC
§31).** "improve ui, i want wiki retrieval at the top and manual adding
last. improve user friendly ui" — on the same "+ Add" sheet as v112, one
day later. A literal reorder (competence call, no mocks) plus restrained
polish: Look up → Import → a quiet ".section-label" divider "By hand" →
Add an event → Alternate birthday, most-automatic to most-manual. Every
field kept its id; the reorder itself is presentation-only.

An adversarial 2-lens review (correctness, UX/conventions) caught four
real bugs a purely-cosmetic reorder doesn't obviously suggest it could
cause, all confirmed by independent verification: (1) `main.js`'s
drawer-wide Enter fallback clicks the first `.btn-primary` in DOM order
for any field lacking its own keydown handler — `#ev-kind` had none, so
Enter there used to coincidentally land on `#ev-save` (which happened to
be first) and now silently fired an unrelated Wikidata search instead,
since `#lk-search` is first post-reorder; fixed by giving `#ev-kind` the
same explicit Enter handler as `#ev-title`. (2) an inline note said "the
paste box **above** still works" — true under the old order, backwards
under the new one; fixed to "below." (3) the new Look-up label restated
the adjacent button's text AND its title attribute, a three-way echo,
right at the sheet's new first position — trimmed to describe the input
("the name to search") like every other label in the sheet already does,
instead of the outcome. (4) the new "By hand" divider sat directly above
"Add an event," repeating "Add" twice in a row — dropped the word.
Lesson to carry: a DOM reorder in code with NO other changes can still be
a genuine regression risk wherever something depends on *position*
rather than *id* — a global "Enter clicks the first primary button"
fallback is exactly that kind of hidden coupling, and it only broke
silently because the previous order happened to put the "right" button
first by coincidence, not by design.

**2026-09-18, later — the Add-flow's four buttons become one, plus "more"
(v112, SPEC §30).** "too many buttons to add... make that more seamless,"
on a screenshot of the "+ Add" sheet. Read the code first: "Look up,"
"+ Works," "+ Life events," "Insert family" were four flat buttons that
each independently re-ran the SAME Wikidata search. A genuine taste call
— 3 real click-through mockups (a Workflow, 3 agents each on a distinct
structural direction, each required to disclose its trade-off), sent as
real files plus a visualize compare-card. She picked "one primary action,
the rest behind more": one search, "Use this ▸" (facts + family together)
per match, "+ Works"/"+ Life events" tucked behind a text-labelled
"more ▾" — never an icon-only affordance, per [[feedback_nav_labels_over_icons]].

Two real bugs surfaced by testing, not by reading: (1) grafting an
unrelated celebrity's family onto a blank test profile silently overwrote
that profile's gender/nationality/death-date/photo with the celebrity's
own, because v111's anchor-backfill (§29) had no way to tell "searching
myself" from "searching someone else's family to import" — fixed with a
`looksLikeSelf` name-match guard in `insertFamily()`, gating BOTH the
demographic backfill and (caught only on a second adversarial review
pass) the `wikidata_id` identity link itself, which the first fix had
left unguarded. (2) an adversarial 3-lens review (correctness,
conventions, accessibility) caught a shared-DOM-slot race between "Use
this" and the "more" checklists (tapping one mid-fetch on the other could
silently destroy an un-added tick-list) and a genuine failure message
rendered in the same green "success" border every prior message on that
sessionStorage key had ever used — both fixed. Lesson to carry: when one
fix (v111's backfill) creates a NEW code path, re-test that path's OTHER
use case (grafting someone else's family, not just self-lookup) before
trusting it — and a second adversarial review pass, even after live
testing already found one bug, is worth running before shipping something
this interconnected; it found two more.

**2026-09-18, later — ask28: backfill on Insert family, one true "to
review" count (v111, SPEC §29).** "ask28" on a screenshot of Sofía
Vergara's profile: blank Demographics next to an "11 to review →" pill and
a "Family inserted" banner. Rather than re-running the historical 28
questions, treated "ask28" as an invocation of the same batched-question
mechanism on fresh friction — delegated a grounding investigation first
(4 hypotheses, each required to cite exact file:line in the real code)
and only then asked exactly 4 questions from what it found, matching
[[project_c7_ask28_stage_plan]]'s own convention. Two of the four needed
code (backfill the anchor's own demographics from the same Wikidata item
already supplying the relatives; make the "to review" pill count
unconfirmed relationships the same way Review's real queue does), two
were "confirmed fine as-is" and just needed recording so they don't get
re-litigated. Worth remembering: when a terse process name is invoked
without restating the questions, look up what that name has meant in this
project before, rather than treating it as a request to repeat the
original ritual verbatim — the memory that names the process is also the
one that defines what invoking it again should actually do.

**2026-09-17, later — the nav rail's collapsed state gets its labels back
(v110, SPEC §28).** A screenshot of the narrow (641-1199px) `#nav-rail` plus
one word: "improve." No stated complaint — the screenshot WAS the
complaint. Recognised it from a cross-project memory, not from anything
said in this conversation: she's flagged icon-only nav before, more than
once, in OTHER apps ([[feedback_nav_labels_over_icons]] — Book33's own rail,
2026-08-30, and LCM's header actions, 2026-09-07, both resolved the same
way, visible labels over icon+tooltip). Treated as a competence call
because of that — an already-validated standing preference, not a fresh
question — and built directly, no 3-mock cycle. The fix itself borrowed a
pattern already live in the SAME app: the phone `#tab-bar` already solves
"identifiable in a narrow column" with icon-over-label; applied that same
shape to the desktop rail's collapsed band instead of inventing a new
solution. Worth remembering generally: a one-word "improve" plus a
screenshot isn't automatically an open design question — check memory for
whether she's already answered this exact class of complaint elsewhere
first, and if a directly-reusable pattern already exists in the same
codebase, that's a strong signal it's a competence call, not a taste one.

**2026-09-17, still later — the life-line mark reorganised into 3 widgets (v109,
SPEC §27).** "i like the details but reorganise it, give me 3 widgets," on a
screenshot of the v108 badge. Same "3 widgets" phrase she used for the
subject header (SPEC §23) — but this time the 3 candidates deliberately
each answered it differently (a Workflow brief with 3 distinct directions,
not 3 agents free to converge on the same idea): one candidate fused
everything into a single 3-zone card, one kept 3 separate pieces stitched
together, one left the event card alone and only reorganised the small
badge. Her pick — fuse everything into one card — was the BIGGEST structural
change of the three, moving the personal-year ring clean off the spine
(where it deliberately lived since v92, "the ring on the spine carries the
number") and into the card itself. Worth remembering: when a redesign risks
touching an EARLIER deliberate decision, brief the design agents to name the
trade-off explicitly in their own rationale rather than silently overriding
or silently preserving it — every one of the 3 mocks disclosed exactly what
it would cost the spine architecture, which is what made picking among them
an informed choice instead of a guess.

Ran a code-review agent before shipping (the change touched two render
functions and a full CSS section, more moving parts than the two simple
CSS-only restyles right before it) and it earned its cost: caught that the
zodiac emoji had gone from plain visible text to unconditionally
`aria-hidden="true"`, which for the relationship-line's own marks (no
personal year, no outcome — the zodiac is the ONLY fact in that zone) meant
a screen-reader user got literally nothing there besides an unreliable
`title` tooltip. Fixed with `aria-label` before shipping. Reviewer also
confirmed, by tracing the actual padding numbers rather than assuming: the
new card's `overflow:hidden` (needed for the zone corners to round cleanly)
does NOT clip the outcome badge or master-year star, because both negative-
offset badges land inside their own zone's padding cushion, nowhere near the
card's outer edge — the exact same reasoning, re-applied, that fixed the
v106 clipping bug two entries below.

**2026-09-17, even later — the life-line badge grows a year zodiac (v108, SPEC
§26).** "it needs year zodiac," on a screenshot of the just-shipped v107
badge. The fact already existed in the codebase — `renderWhyCard()`'s
tap-to-open panel has shown the year's Chinese zodiac since an earlier same-
day ask — just not on the poster badge itself, where she'd see it without
tapping. A concrete, unambiguous ask about existing information, not a style
question — built directly, no mock. Two things worth remembering: (1) the
year's animal comes from the calendar year alone (`animalIndex(year)`), not
the person's birth date, so it can show even when there's no personal year
at all — extended it to the `.dot` fallback badge too (used by a mark with
no birth date, and by the relationship-line spine, which reuses the same
badge shape) rather than leaving an inconsistency where one spine shows it
and the sibling one doesn't; (2) the desktop badge row was a *fixed* `44px`
grid track — a third text row would have overflowed the `.special` (master/
submaster) badge variant past it, since a fixed track doesn't grow for
content the way `minmax(44px, auto)` does. Caught by measuring
`getBoundingClientRect()` across a synthetic 6-mark render including a
forced `.special` badge, not by eyeballing a screenshot — same
verify-the-measurement habit as the v106 clipping fix two entries below.

**2026-09-17, earlier still — the life line restyled "quiet editorial" (v107, SPEC
§25).** Second half of the same message as the v106 entry below: "mock 3
better styles for the page" — a taste call this time, not a competence one,
so it got the mock-first protocol instead of a direct fix. Read the
original poster's own deliberate constraints back from SPEC §13w before
designing anything (orientation flip, index-parity alternation not category
lanes, per-mark `pyTone()`, both raw+reduced numbers always shown, corner-
anchored outcome badge) and gave them to a Workflow as hard constraints, not
suggestions — "style refinement, not structural redesign." 3 real candidates
came back, each rendered with the exact real 4-event dataset at both
breakpoints, shown as compact CSS swatches in an inline `visualize` widget
per the mock-delivery-fallback lesson two entries below. Her pick: B, "quiet
editorial" — shadows off, spine to a hairline, the personal-year ring
becomes a bordered tick chip. Turned out to be a pure `css/app.css` restyle;
`js/lifemap.js`'s markup already had the right shape, no DOM change needed.
One trap avoided: `.lm-mark`/`.lm-poster-pic`/`.lm-spine-seg` are also
styled by shared page-wide shadow rules declared later in the file
(`.card, .lm-card, .lm-mark { box-shadow: var(--lift-2) }`) — overriding
`.lm-mark` directly would've lost to source order at equal specificity, so
the override went in scoped as `.lm-poster .lm-mark` (two classes beats one,
wins regardless of where it sits in the file) rather than touching the
shared rule and dimming every other card's shadow in the app. Verified live
with the real `renderLifeLine()` fed the real dataset directly (the sandbox
itself only has one thin synth subject) to check alternation and per-mark
tone actually work, not just look right in the mock.

**2026-09-17, earliest — the life-line outcome badge, un-clipped (v106, SPEC
§24).** "ui audit, code7 see how ticks are cut off?" on a live screenshot.
`code7` doesn't exist for this project (2026-09-13 entry below); read as
code6 + code3, same as every other prior "code7" invocation here. A pure
correctness bug — the ✓/✕ outcome badge on each life-line poster card pokes
`top:-6px;right:-6px` past its own card on purpose, and the desktop
horizontal-scroll rule (`.lm-poster { overflow-x: auto }`) had zero top
padding; per the CSS spec, `overflow-x` set to anything but `visible` while
`overflow-y` is unset forces `overflow-y` to `auto` too — so the badge's own
top ~8px sat outside that now-scrollable box and got clipped outright.
Confirmed with `getBoundingClientRect()` (badge top vs. container top)
before touching anything, not by eyeballing a screenshot — turned an
8px overlap into 2px of clean headroom by adding `padding-top` alongside
the existing `padding-bottom`. Fixed directly, no mock or ask — an invisible
layout bug is a competence call, not a taste one.

**2026-09-17, latest — the subject header split into 3 widgets, and the
mock-delivery path itself had to change mid-task (v105, SPEC §23).** "improve
this ui, make 3 widgets" + "make it visually scannable," on a screenshot of
the Profile identity card. Grounded the redesign properly first: read the
real `subject.js`/`app.css` source rather than guessing at the markup,
found the app already has an established "widget" visual language
(`profile-widgets.js`, v100) and an existing `.profile-grid` k/v component
(the "Profile details" panel) showing the SAME demographic facts at a
fuller density — reused that component rather than inventing a second grid
style, per code6's "reuse existing components" rule. Three real candidates
(grounded in real Sandra Bullock data + real tokens, one Workflow, 3
parallel design agents) went up as an AskUserQuestion popup with inline
previews — same convention as every prior taste call this session. **She
dismissed it and said "you keep asking me but i cant open the mocks."**
This is a real, repeating failure mode (the same complaint surfaced earlier
in the v103/v104 empty-state round too, worked around that time by
restarting a stopped preview server) — but restarting the server was not
the fix this time; whatever is blocking her either isn't the server or
isn't only the server. **The actual fix: stopped relying on any
localhost-link or popup-preview delivery path entirely and used the
`visualize` (`show_widget`) tool instead** — a widget rendered directly
inline in the conversation itself, no separate window, no link to click,
no dev server in the loop. She replied "i like b" within the same turn.
**The lesson to keep:** when a mock-delivery mechanism fails a SECOND time
after already being "fixed" once, the fix was probably aimed at the wrong
layer (the specific server-down incident) rather than the real one (this
category of delivery path doesn't reliably reach her); look for a
structurally different channel rather than repeating the same repair.

One more implementation-time catch: all 3 candidate mockups (independently
built by parallel agents) added "Sandra Bullock" as a name inside the
card — copying that literally would have broken this project's own
2026-09-02 "a name is said once per screen" rule the moment it shipped,
since the page's own top-bar title already names her once. Approved a
candidate's STRUCTURE, not its every literal pixel — reconciling a mock
against the app's own standing rules is still Claude's job during
implementation, not something a mock's approval waives.

**2026-09-17, still later — the same empty state, redesigned again (v104,
SPEC §22).** "Editorial calm" (v103, directly below) lasted one round. Her
next screenshot of the same Review card: "give me 3 redesigns of this
including icons, font etc." — three more static candidates went up as an
AskUserQuestion popup; she dismissed it without picking. Per the tool's own
explicit semantics, a dismissal means "do not proceed, wait for the next
instruction" — NOT "build the recommended option anyway," which is the
opposite read from a genuine "show me" (2026-09-07 convention, reused just
above for v103). Waited. Her next words: "i want modern, interactive
designs. this will also be for the entire app" — redirecting from static
layout comparison toward real motion, and volunteering the app-wide scope
confirmation unprompted (matching what v103's own entry had already
reasoned out about this component's blast radius). **The lesson to keep:**
when a taste-call popup gets dismissed rather than answered, that is
itself information — she wanted to interact with the thing, not read a
description of it, which is exactly what the next round built (working CSS
entrance animation + a "↻ replay" button per candidate, not more static
screenshots). A dismissal followed by a sharper, more specific ask is the
signal that the FORMAT of the choice was wrong, not just that the options
were.

Two build-time findings worth keeping: (1) this app already has its own
established reduced-motion convention — run every animation unconditionally
and strip it with `@media (prefers-reduced-motion: reduce) { animation:
none; }` (`.review-card`, `.stamp-moment`, `.answer-flash`) — the opposite
direction from the round-3 scratchpad mock's `@media (prefers-reduced-
motion: no-preference)` gate-in. Matched the app's own convention rather
than the mock's, which meant every animated CSS property (SVG dash-offset,
opacity, transform) had to live ONLY inside the animation's own fill-mode
(`both`), never as a separate static rule, so stripping `animation` cleanly
falls back to a correct settled state with no extra code — confirmed live
by forcing `animation: none` and reading computed styles back, not just by
eyeballing it. (2) rewriting `emptyState()`'s exact template-literal lines
surfaced a real latent bug unrelated to the redesign: `missing`/`why` were
interpolated into `innerHTML` unescaped, and one call site
(`dashboard.js`'s search-empty state) builds its string from the user's own
search box text — harmless everywhere else, a real injection point there.
Fixed with the same small `esc()` pattern already duplicated in a dozen
other page modules, in the same edit, since it was two lines inside code
already being rewritten — not a separate initiative.

**2026-09-17, later — the shared empty state, redesigned (v103, SPEC
§21).** "improve ui. give me several options," looking at Review's own
empty queue card. This is a TASTE call, not a competence call (per the
2026-09-16 standing rule below it) — three real candidates went up as
AskUserQuestion inline previews before anything was built, same as every
other visible-UI change on this project. Worth naming explicitly: **a
component reused across nearly every page in the app (`emptyState()`, used
on Cases/People/Review/Board/Evidence/the life line and more) is a bigger
blast radius than the one screen she happened to be looking at when she
asked** — the screenshot she sent was Review's, but the actual change
touches every "nothing here yet" moment in the app at once. Recognising
that scope early (rather than assuming "just fix this screen") is what
made this the right thing to build ONE shared redesign for, not a
Review-specific tweak. Her "show me" answer was read the same way the
2026-09-07 night entry below already documents — stop asking, build the
recommended option — without needing to ask her to repeat that instruction
a second time in this same session's newer context.

**2026-09-17 — four unrelated small requests, one Workflow, zero questions
asked (v102, SPEC §20).** A synth22 batch: zodiac on the life-line why-card,
People-tab "+ Person," two overflow bugs, and a Wikidata "list of awards"
page gap — collected across several short messages, built once she said
"work on all of the above." Ultracode was on for this session, so instead
of reading each item's code myself serially, a single background Workflow
ran 4 parallel read-only research agents (one per item) before any file was
touched — each came back with exact file/function names, line numbers, and
a concrete recommendation, so every design question this batch could have
raised was already answered by the time implementation started. Combined
with the 2026-09-16 standing rule ("build competence calls, ask only taste
calls"), this meant zero AskUserQuestion popups for a 4-feature batch —
worth naming as the pattern to reach for again: **parallel research
BEFORE implementation turns a batch of "which approach" judgment calls
into a batch of "here's the one correct way" competence calls**, as long as
the research agents are told to read the actual code in full and give a
specific recommendation, not just describe options.

**A generic-sounding fix a task names as "the working example" is worth
re-verifying, not copying blind.** The Import-screen overflow research was
asked to find a non-overflowing button row elsewhere in the app "to copy
the pattern from," and named the Commercial tab's own row as that
example — it wasn't: it has the identical missing `.row.wrap` bug, just not
yet visibly triggered because that panel is wider than the 420px drawer the
actual bug lived in. The two real, working siblings were the OTHER two rows
in the very same sheet the bug was in. Fixed both while there, since it's
the same one-line cause found in the same pass — but the lesson is to check
a cited "already correct" example against its own source before trusting it
as the pattern to copy, rather than assuming a comparison a task supplies is
already validated.

**Detecting a gap is not the same job as safely filling it — say so
plainly when it isn't.** Her ask read as "the app misses a whole category
of awards"; live-fetching the actual Wikipedia list article confirmed the
data gap was real (8 Wikidata statements vs. dozens in the article) but
also surfaced that the article's own wikitext uses nested, independently-
scoped rowspans (ceremony and category each span a different, uneven run
of rows) that a first-version parser could easily misattribute — silently
saving a wrong year or category under this app's own "sourced" citation
shape. Given the standing "sourcing stays real, never guessed" rule, the
honest v1 is detect-and-link (surface the article, let her paste specific
rows through the existing manual flow), not an automatic parse dressed up
as equally reliable. When a fuller technical fix is genuinely riskier than
it looks from the outside, ship the safe version and say plainly why the
fuller one isn't ready, rather than quietly shipping a fragile parser
because the ask implied "make it automatic."

**2026-09-15 — the spine badge, redesigned (v101, SPEC §19).** §18 shipped
with one flagged, unconfirmed judgment call named in its own summary to
her; her reply was that exact paragraph quoted back with "- improve the
ui" appended. Checked `feedback_improve_ui_means_quiet_sheet.md` before
assuming it applied — it's an LCM/pharmacy-specific convention about a
desktop table density treatment, a different app and a different meaning
for the same three words — then read the instruction plainly in its own
context instead. A 3-agent parallel Workflow produced three real,
grounded badge-design candidates; a real mock (her own token colours,
built as a published Artifact since the popup preview can't load the
app's stylesheet) went up before asking. She picked "Stacked fraction"
from four options. Mid-build, same sitting, a second message arrived
while I was reading the CSS to plan the implementation: "make the
submaster larger" — applied as asked, then extended, disclosed but
unconfirmed, to master years too (11/22/33 alongside the submaster
13/28/31), reasoning that a small master badge beside a now-larger
submaster one would read as a bug rather than a deliberate choice, since
both are already told apart by content (repeated number + star vs. a
genuinely different raw/reduced pair) and didn't need size doing the same
job twice.

**A disclosed judgment call is a to-do, not a closed question, until she
actually answers it.** §18 named the 24px-badge limitation explicitly
in the summary sent to her rather than silently picking a side — she
answered it in her very next message, by quoting the flagged paragraph
straight back. Naming a trade-off doesn't settle it; it just tells her
where to aim the next reply, and the next reply after a flagged call
should be read as answering it even when she doesn't say so explicitly
(here: my own words, plus three words appended).

**2026-09-15 — the Profile page becomes widgets (v100, SPEC §18), a
synth22 batch.** Four requests batched under her own protocol: a redesign
of the Profile tab's family/tree area ("code3 code7" — checked this
file first, per the 2026-09-13 entry below, and confirmed code7 still
doesn't exist for this project; applied code3 + code6), gating the
Commercial tab to people with a real commercial footprint, numerology
submasters (13/31/28) shown raw-and-reduced, and a divorce-year marker on
the tree. She rejected my first proposal outright — three concrete
tree-layout mocks (A/B/C) — and answered "make me widgets" instead: a
genuinely bigger ask than what was offered, matching Book33's Day-page
tile organiser (one ⚙ Arrange panel, not per-tile controls — her
"clunky and high effort" verdict on that shape, carried over from the
other project). Two lessons worth keeping:

- **When she answers a totally different, bigger idea than any option
  offered, that's not a rejection to push past — it's the real
  requirement surfacing late.** Don't implement any of the original
  options; find the closest existing precedent (checked memory rather
  than guessing) and ask a proper follow-up before building.
- **A rerender closure that reuses data fetched once at page-load, for a
  panel that can itself cause a save (a confirm-link tap, an inline
  edit), will silently show stale content after that save.** The new
  compact Family-tree widget's own `rerender` callback re-ran `renderTree`
  with the SAME relationships array captured when the page first opened,
  so editing a divorce year through the widget saved correctly but the
  tree kept showing the old state until a full page reload. The real
  Relations tab never had this bug because its `rerender` is the whole
  page's own `render()`, which always re-fetches. A widget that reuses
  a bigger page's rendering function for a smaller surface needs to
  either share that same full-page rerender or re-fetch its own slice of
  data on every one of ITS rerenders — never close over a one-time
  snapshot from the page that hosts it.

**2026-09-15 — Their Story, a relationship's own timeline (v99, SPEC
§17).** The bigger, fuzzier ask flagged in the v98 entry below (a
relationship-timeline feature, raised in the same quick-succession burst
of messages) got its own proper design pass rather than a guess: a
3-agent parallel Workflow produced three independently-grounded
proposals (each required to read `schema.sql`, `lifemap.js`, `relations.js`
and `subject.js` first, not assume), then a real two-option visual mock
built with her own Camilla/Charles data and real Wikipedia photos — not
a described choice, an actual rendered comparison — before asking which
one via popup. She picked "a page just for them" and "build the real
thing," both explicitly, so no further scoping questions were asked once
those two were answered; only implementation details (which of three
data-model shapes, exactly where the entry points sit) stayed mine to
decide, per this project's established convention of not re-asking what's
already settled. The three proposals disagreed on the data model, and
the one this session picked (a nullable `event.relationship_id`, reusing
the poster's own `event` row shape instead of a new table) was chosen
specifically because Camilla's own case has a prior marriage on file
(Andrew Parker Bowles before Charles) — a `person_id`-only design
couldn't say which marriage a milestone belonged to, and a proposal that
didn't test against her actual data wouldn't have caught that. Verified
live against that same real multi-marriage case (not a clean mock) before
calling it done — real messy data is the actual stress test, a tidy
invented example would have passed either design.

**2026-09-14 — Wikipedia-first data entry, two pages at once (v98, SPEC
§16).** She named the same complaint from two different screens within a
few messages of each other — the Relations toolbar's `+ Person / +
From Wikipedia / + Relationship`, then Import's "Describe a topic" tab —
both times: "I don't use this, I only add from wiki." Two screenshots,
same underlying problem, so it got one fix across both pages rather than
treating them as separate requests. **Demoted, not deleted:** manual
entry (typing a name, hand-linking two people, Import's dropdown claim
form) still works everywhere it did before — just as small text after
the one primary button, or a tab that's no longer first — because this
app also serves fictional/private cases Wikidata has never heard of, and
her "I only add from wiki" was a statement about HER current workflow on
a real, sourced case, not a request to remove a capability the app
needs elsewhere. When a request would delete something with a real,
different use case elsewhere in the app, demote first; only actually
remove if she says so after seeing the demoted version and still not
missing it. Also: this session's mid-turn messages arrived faster than
usual (three requests in quick succession, one of them — a relationship-
timeline feature — a genuinely new, bigger idea) without her invoking
"synth22" by name; treated it in that spirit anyway — finished the
clear, low-risk part immediately rather than making her wait on it while
the bigger, fuzzier ask got scoped separately.

**2026-09-13 — the case stamp, reused three places (v97, SPEC §15).**
"i like the case stamp. i want more of that in the app" — a durable like
about Review's "CASE REVIEWED" moment, not a bug or a complaint. Asked
where with a popup (3 candidates); she picked all three. Pulled the look
out of `.review-finish` into a shared `stampMoment()` in `ui.js` before
reusing it, rather than copy-pasting the markup a third time. **The
frequency of each moment decided its treatment, not just its trigger:**
"every question answered" and "family import finishes" are rare, real
finishes — full `stampMoment` reuse is right there. "One question
answered" fires constantly (every theory pick) — reusing the SAME full
centered takeover for that would have turned a payoff into an
interruption, so it got its own much smaller, self-fading `.answer-
flash` instead: one keyframe, no JS timer, `prefers-reduced-motion`
hides it rather than freezing it visible (its resting state is supposed
to be gone). Also caught, while naming the case-closed stamp: "Case
Closed" would have read as a rewording of Review's own "Case Reviewed"
— two genuinely different milestones (drafted claims accepted vs.
questions settled) — so it says "All Answered" instead. Worth asking,
whenever reusing a component for a NEW milestone: does its wording
collide with an EXISTING one already live elsewhere in the app. Verified
live end-to-end, including two real Wikidata family pulls (Zuckerberg,
then Obama) specifically to confirm the family stamp's `r.families`
gate doesn't fire for an ordinary add — not just that the CSS renders.

**2026-09-13 — the tile band becomes a 3:4 portrait (v95, SPEC §13z).**
Her very next message, a screenshot of 17 of her own real cases live on
v94: "make tiles more vertical for photo to look good." The full-bleed
photo (v94) was the right call, but the band it filled was still the
project's original 96px — short and wide, exactly wrong for a portrait
photo regardless of how well it's cropped. `height: 96px` → `aspect-ratio:
3 / 4` on `.tile .pic`, initials sized up to match. **Seeing a fix live
against her REAL, varied data (17 different people, not five QA
fixtures) surfaced a real follow-on problem the sandbox's thin fixture
never could have shown** — a lesson worth repeating from Stage 3's poster
work: test data drawn from an actual event-rich pull, or here, actually
look at what she's looking at, not just what the fixture renders.
Verified the fix by measuring the rendered `.pic` rect directly (DOM,
not a screenshot) at two different column counts, since the Browser
pane's screenshot tool was cropping wide grids mid-check that same
session — confirmed correct, not just plausible-looking.

**2026-09-13 — tile picture and font, right after the synth22 batch shipped
(v94, SPEC §13y).** Her feedback the moment all four stages landed: "not
happy with the UI design in terms of the font and the display of the
image of the tiles in the cases view. The image is too small. The tiles
are okay." "Use code3 and code7 and code33" — checked memory before
applying any of them rather than pattern-matching from the label alone
(exactly the failure this project has hit before, see
`reference_project_design_personas`): code7 turned out to be Book33/LCM's
inference-calibration ruleset, not a visual one, and code33 is
explicitly-not-for-routine-UI-work by her own 2026-08-31 answer — neither
actually fit "fix a tile's font and image size." Applied code3 (this
project's own efficiency lens) and, by fit rather than by the literal
label, code6 — the actual "senior product designer" ruleset this project
already has for exactly this kind of request.

**A years-old font bug hiding behind a taste complaint.** Before touching
any CSS, measured what was actually rendering: a canvas glyph-width test
showed the full `--font-title` stack (`Newsreader, Georgia, "Times New
Roman", serif`) producing the IDENTICAL width to `Georgia` alone — proof
Newsreader had never once loaded. `tokens.css` declared it from the first
version of this design system; no Google Fonts `<link>` ever fetched it.
Every title, tile name and heading in the entire app had been silently
rendering in the Georgia fallback the whole project. Not a redesign
decision — a one-line fix (add Newsreader to the same font `<link>` the
corkboard's Caveat already uses) that changed how the ENTIRE app's
typography actually looks, discovered only because a specific complaint
("the font") was investigated rather than guessed at.

**Built and screenshotted real candidates in the sandbox before asking,
rather than describing options in words.** Pulled a real photo (Barack
Obama's own Wikipedia portrait, via the app's existing `fetchProfile`) onto
a test person specifically so the "image too small" complaint could be
judged against real content, not a thin initials-only fixture — the same
lesson as Stage 3's poster work, applied a second time without having to
be told twice. Two real, working versions (bigger round face vs. full-
bleed photo) were built directly in `cases.js`/`app.css`, screenshotted
live, then packaged into a published Artifact using the app's own real
tokens and fonts (not the generic show_widget design system, which would
have shown her the wrong fonts and colours) so she could compare them
outside the sandbox.

**A mid-build correction, applied within the minute.** The instant she
saw the full-bleed option live, her reply was "full bleed cuts off the
head. can you fix that? move photo to top" — `object-fit: cover`'s
default centre-crop had taken the top of a portrait photo off. Fixed with
`object-position: top` in both the live preview artifact and the real
app code, republished the SAME artifact URL (not a new one), confirmed
the fix, then kept building. **When she reacts to something already on
screen, fix that exact thing immediately, in whatever she's currently
looking at, before continuing the rest of the work** — a fix that lands
only in the next round trip reads as not having listened.

**Choosing the bolder option surfaced a real design gap she hadn't been
asked about, and it got solved rather than re-asked.** A full-bleed photo
has no equivalent for the OLD three-overlapping-circles family tile — a
photo can't overlap another photo and still read as three separate
people. Flagged as a trade-off in the options she was shown, then solved
directly once she picked full-bleed: a family tile becomes a strip, one
segment per person. A second, smaller consistency call (also unasked):
the event-kind violet mark got the same full-bleed treatment, since
leaving it as a circle-in-a-band once every other case now filled the
whole band would have been the one visual outlier.

**2026-09-13 — synth22 batch, stage 1: names + tiles (v90, SPEC §13u).**
Her "synth22" trigger: eight requests collected across one sitting, no
building until she said "im finished," then one cohesive plan (not a
per-request list) proposed and sixteen questions answered — via
`show_widget` mocks FIRST (she answered "make widgets" to a tile
question that already had inline popup previews — recent overrides old:
widget-first is now the standing recipe, see
`feedback_popup_previews_inline`), then the popup with matching options.
Approved order: names → tiles → the two Wikipedia doors → the poster
life line → the corkboard Board. This is stage 1.

**A capitaliser that runs before a Wikidata check breaks that check
silently, unless the check is taught what the capitaliser did.** The
existing Wikidata-relabel guard (`looksUnformatted`, v61/v73) only fires
on a name with NO real capitalisation — exactly the shape a hurried typed
name has BEFORE this feature, and exactly the shape it no longer has
AFTER: title-casing "jk rowling" to "Jk Rowling" makes it look properly
capitalised, and the guard would never fire again to correct it to
"J. K. Rowling" as she explicitly asked for in the approved mock. Fixed
with a persistent `person.name_needs_formatting` flag, set when the
chokepoint cases a hurried name and cleared the moment Wikidata's own
label lands — the guard checks the flag OR the structural test, so a
name the app cased itself stays correctable exactly as long as a human
hasn't since confirmed it by hand. Two rules that each protect a
different name can't be tested with one bit of state alone; when a new
mechanism changes what an old signal used to mean, the old signal has to
be updated too, not just left running against stale assumptions.

**The one thing this rule must never touch: a source's own spelling.**
"Wikipedia's own labels are never changed (bell hooks)" was one of her
sixteen answers. `bell hooks` typed by a human is indistinguishable, by
letters alone, from `bell hooks` as Wikidata's canonical label — the only
way to keep the rule from corrupting a value it must never touch was to
put the chokepoint at the ~10 TYPED-input call sites individually
(Relations' "+ Person", event key figures, paste-import, a transcript's
named partners, Fun & Zodiac, the profile Edit form, case creation, case
Rename) rather than inside `store.createPerson`/`updatePerson`
themselves — those two are the shared primitive for Wikidata-sourced
writes too, and normalising inside them (the shape a first read of the
problem suggests) would have silently title-cased every deliberately
lower-case Wikidata label the app has ever imported. When two different
provenances flow through the same low-level function and only one of
them should be transformed, the transform belongs at the point where
provenance is still known, not inside the shared function where it
no longer is.

**A "run once, quietly" migration has to know what it's racing.** Her
approved answer promised the one-time tidy of existing lower-case names
"runs after the first pull so it can never overwrite an edit from your
other device" — literally true only if it actually waits. `sync.js`'s
`syncNow()` already pulls before it pushes; the tidy is called between
those two, so a signed-in device's local capitalisation fix can never
out-race a remote edit still in flight. A device that never signs in
has no pull to wait for, so it runs as soon as `sync.subscribe` reports
`status: 'off'` instead. Two different trigger paths, one idempotent
function (guarded by a flag in the `meta` table, which is the database
file itself) — cheaper and safer than trying to detect "will this device
ever sync" from a single call site.

**A CSS grid's default `align-items: stretch` turns a "flag" case's
inline dropdown into a bug.** The Cases ⋯ menu has expanded inline into a
`.menu-slot` since 2026-09-02; that was harmless in a single-column list
but would have stretched every OTHER tile in the same grid row once the
list became a `.tile-grid`. Caught during the mock, not after shipping,
because the tile mock's own "gaps" list (from the read-only investigation
workflow) named it explicitly — fixed by making a non-empty `.menu-slot`
`position: absolute` (floats below its own tile, out of grid flow)
rather than rewriting `wireCaseMenu` itself. **When reusing an existing
interaction inside a new layout container, check what that container's
own default behaviour (stretch, flow, overflow) does to the reused
element — the element didn't change, its context did.**

**2026-09-13 — synth22 batch, stage 4: the corkboard (v93, SPEC §13x) —
the last stage.** Her approved order complete: names → tiles → the two
Wikipedia doors → the poster life line → the corkboard Board (this
stage). The Board stopped being a year axis of dated events (those moved
to the poster in stage 3) and became a read-only rendering of theories
(question rows with `parent_id`), their evidence pinned beneath, and a
red thread wherever the case's own contradictions cross two pinned
pieces of evidence — every edit still happens on Questions/Evidence, the
Board only ever reads.

**Reused an existing app-wide law instead of inventing a new one for the
string colour.** Her "three string meanings" answer (brass/dashed/red)
mapped exactly onto `indicators.js`'s existing sourced/drafted/
contradicted vocabulary — `verificationConfidence(v) >= 40` was already
the app's one true "is this sourced" test, used on every evidence chip
elsewhere. Computing a NEW threshold for this one feature would have
created a second, silently-different definition of "sourced" for her to
eventually notice disagreed with the first.

**Confirmed the Tree's pan/zoom is genuinely not reusable, and chose to
duplicate rather than refactor a working feature.** All of it lives
inline in `relations.js`, closed over Tree-specific locals including a
module-level singleton — pulling it into a shared module would have
meant rewriting a tested, shipped interaction to make a new one possible.
Wrote a small board-local `attachPanZoom()` with the identical constants
and pattern instead (SPEC §13x, STYLE "Corkboard viewing").

**A CSS comment silently ate an entire rule, and it was invisible until
dark theme was checked with computed styles, not eyes.** The comment
introducing `.board-wrap` contained `--cork-*/--paper-*` as a token
cross-reference — and `-*/` is a literal comment-close sequence, so the
browser ended the comment there and the rest of the sentence became
invalid CSS, taking the whole `.board-wrap` rule down with it (cork
gradient, inset edge ring both gone) while every sibling `.cork-*` rule
in the same file parsed fine. An early light-theme screenshot looked
plausible anyway — an empty ground still reads as a neutral background
at a glance — and it was only caught by reading
`getComputedStyle(el).backgroundImage` directly while verifying dark
mode. **A CSS comment is not a safe place for a path-like token
reference; check computed styles when a background "looks fine but
plain," don't trust the screenshot alone.**

**A second, older, unrelated gap surfaced and got fixed in-scope:** no
Google Font `<link>` had ever loaded Caveat, despite `--font-hand`
already being declared and already referenced by the old board CSS —
invisible until a real handwritten label actually needed to render.
Fixed by adding the Google Fonts link to `index.html`, since this
stage's "handwritten-feel labels" pick made it load-bearing for the
first time.

**2026-09-13 — synth22 batch, stage 3: the life line becomes a poster
(v92, SPEC §13w).** Her approved order continued: names → tiles → the
two Wikipedia doors → the poster life line (this stage) → the corkboard
Board, the last stage still to come.

**Reusing an existing helper's parameters without re-deriving them for
the new context caused a real, user-visible bug.** `fetchItemPhoto`
(the poster's "picture of the thing") copied `fetchProfile`'s
`.replace(/\/(\d+)px-/, '/640px-')` verbatim — sensible for a profile
header photo, which needs real resolution, but a poster picture only
ever shows at 44px. Forcing Wikimedia's thumbnail scaler to render a
brand-new 640px variant on demand turned out to be unreliable on its
own terms (the identical file 404s at some on-demand widths and not
others, confirmed by testing a range of widths directly against
Commons), and firing many of these concurrently — one real person's
life easily has 30+ dated events — made a rare flake into a visibly
broken picture on several cards, caught only by testing against a real,
event-rich Wikidata pull (Barack Obama, 37 life events) rather than a
thin fixture. Fixed by keeping the size the API already handed back —
plenty for 44px, and never a size Commons has to freshly generate.
**Copying a working pattern is only safe once its assumptions are
re-checked against the new call site — "why does the original do this"
is worth asking even when the code being reused already works
elsewhere.**

**A stale service worker re-caught its own trap mid-session.** Already
documented (`reference_stale_service_worker_sandbox.md`) but worth a
fresh note: clearing the SW/caches, THEN making a further code edit,
THEN reloading without clearing again serves the pre-edit file straight
back — the SW re-registers and snapshots whatever was on disk at reload
time, not at edit time. Confirmed by fetching the served file's own
source text mid-session and finding the old code still shipping after
the fix had already landed on disk. Clear SW + caches after every edit
meant to be tested, not just once at the start of a testing session.
**2026-09-21 addendum:** clearing the SW/caches is not enough BY ITSELF
either — a hash-only `navigate()` (e.g. `#/cases` → `#/people`) is a
same-document navigation and never re-fetches an already-loaded ES
module, so the OLD module instances just keep running in memory no
matter what got cleared. A genuine `location.reload()` is the step that
actually forces a fresh fetch.

**A literal instruction ("each stretch of spine takes the year's tone")
described a per-calendar-year ribbon; the poster reinterprets it as
per-shown-mark instead** — a real event timeline clusters unevenly (many
awards one year, decades of nothing between school and marriage), and a
strictly time-proportional spine either crushes the sparse stretches or
blows out the crowded ones. Flagged to her in SPEC §13w as a judgment
call, not one of her sixteen literal answers, so it can be corrected on
sight rather than assumed settled.

**2026-09-13 — synth22 batch, stage 2: the family + Commercial "+ From
Wikipedia" doors (v91, SPEC §13v).** Her approved order continued: names
→ tiles → the two Wikipedia doors (this stage) → the poster life line →
the corkboard Board.

**"Make it easier" can mean the machinery already exists — go find it
before building anything.** A read-only sweep of `lookup.js`,
`relations.js`, `works.js`, `life-events.js` and `subject.js` before
writing any code turned up that the ENTIRE family batch-add flow
(`addPeopleFromWikidata`, its `family` per-pick option, the
search/pick/tick UI) was already shipped — it just lived inside the
Relations map, below the fold, reachable only after scrolling past the
Members faces. Likewise, `subject.js`'s "+ Works" / "+ Life events"
tools already had the exact fetch/tick/save machinery the Commercial
tab's ask needed. Stage 2 turned out to be almost entirely about
*placement* — a button in the Members header, a button beside "+ Add
milestones" — reusing the existing functions verbatim rather than
re-implementing anything. Building the popular/obvious version first
(a new search UI from scratch) would have duplicated code that already
worked and risked a second, slightly-different set of edge cases to
maintain.

**A generic search box will surface a generic entity when the query is
generic.** Searching a bare surname ("Kardashian", from her own original
example) returns the Wikidata surname/family-name item as the top pick,
not a specific person — `searchPeople` has no "must be human" filter,
by design, since it's shared by every lookup in the app including ones
that DO want non-person items. Left as-is: the existing "change"
candidate-swap (already shipping since the very first version of this
picker) is the correction path, and typing full names remains available
in the same box. Not fixed, because fixing it would mean adding a type
filter to a function four other call sites already depend on for their
own reasons — a narrow, page-specific problem doesn't justify a change
to a shared primitive.

**The "drop the blank placeholder" ask only makes sense as a
by-product check, not a targeted deletion.** Her original phrasing named
a specific scenario (a case named "Kardashian" with one placeholder
person of the same name) but the code has no concept of "placeholder" —
any person can coincidentally share their case's name. Rather than
tracking provenance (a new flag meaning "this one's a stand-in"), the
cleanup runs opportunistically after every successful batch-add: find a
person named exactly like the case with literally nothing else on them
(no `wikidata_id`, no dates, no photo, no notes), and drop it. A person
who WAS the batch's own match no longer qualifies — filling a profile
sets `wikidata_id` — so the check can run unconditionally after every
add, everywhere this drawer is used, without a special "is this the
family page" branch and without a real, filled-in namesake ever being at
risk.

**2026-09-12 — a case merge could leave duplicate relationships behind
(v89, SPEC §13t).** Her screenshot: the real Michael Jackson case's
Relations Tree, every spouse and child drawn twice, "still seeing
duplicates." Not the same bug as v87/v88 — this was in `mergeCase`, the
case-level merge tool behind the Cases page's "Possible duplicate of …"
chip, and had been there since it shipped 2026-09-06, well before this
week's work. It only ever merged the ONE named subject pair; anyone else
existing in both cases (a spouse or child entered once per case, from an
independent "Insert family" run on each) just got `case_id`-reassigned
in place, keeping its own redundant relationship row. Fixed with a
post-merge sweep, reusing the People page's own grouping and namesake
guard, so `mergeCase` now catches every duplicate it created, not just
the one it was told about.

**Investigated properly before touching any code — a background workflow
with three independent read-only agents, each assigned a distinct
hypothesis (merge-time relationship duplication, unguarded
relationship-creation call sites, a tree-rendering dedup bug) — because
the numbers in her screenshot (11 people, 10 relationships, for what
should be 6 people and 5 relationships) were exact enough to actually
distinguish between competing explanations, and guessing wrong would
mean editing the wrong file. Two of three came back independently
confirmed with real, cited code; the third agent malfunctioned (returned
a placeholder "test call" instead of real findings) and was not trusted
— re-verified that hypothesis myself by hand-tracing `layoutTree()`
rather than accepting a broken result as "hypothesis refuted." **A
workflow agent's `hypothesisConfirmed: false` is not evidence of absence
if its own summary reads like a failure, not a finding — check before
treating silence as an answer.**

While tracing every relationship-creation call site for the second
hypothesis, found two more, unrelated to the merge bug: `applyClaim`'s
`'relationship'` branch had no `relationshipExists()` guard at all, unlike
its `'person'` and `'relative'` siblings in the very same function: doing
the same class of check consistently within one function is worth
auditing for, not just the one branch a bug report points at. The
Relations tab's manual "+ Relationship" form had the same gap. Both
fixed. **Her existing data isn't retroactively fixed by a code change —
told her plainly that the People page's own merge chips (already
correctly detecting these, unblocked by the namesake guard) are how she
cleans up what's already there; the code fix only stops a future case
merge from making more.**

**2026-09-11 — do not allow duplicates, across cases too (v88, SPEC
§13s).** Her follow-up to v87, verbatim: "the app should not allow any
duplicates" — closing the exact gap v87's own text had deferred as "a
bigger design call": the same real person existing twice split across two
*different* cases, never linked. Every duplicate check (the three
hard-block sites, the rename guard, the People page's passive detector)
now searches every case, not just the current one, and names the case a
match actually lives in.

**Live-testing before shipping caught a real design gap v87 didn't
anticipate, and it was worth the extra round of testing to find.** A
matched person from a *different* case can't be wired into the case being
worked in — `person.case_id` is a single home, and the Relations tree /
an event's key-figure list are both built from `listPeople(thisCase)`.
"Use" doing exactly what it did for a same-case match (close the form,
assume they're now present) was a silent no-op for a cross-case one — she
would've typed a name, tapped "Use," and watched nothing happen, with no
explanation. Caught only because I actually clicked through the flow
instead of trusting the code read. Fixed by redirecting "Use" straight to
the existing person for a cross-case match, at every site that offers it;
the paste-import flow needed a different fix (bypass its in-case "existing
person" dropdown entirely and track the picked person directly) because it
had a whole drafted timeline to lose, not just an empty form. **A UI
control that means one thing in the common case can mean something
different, or nothing at all, once its inputs widen — re-walk every call
site's actual consequence, not just whether the check that guards it now
fires correctly.**

**A second gap, found the same way: case CREATION was never a checked
site at all.** A person-kind case auto-creates its own subject person the
instant it's made — typing a name into "+ New case" (Cases page and the
nav rail both), and picking a Wikidata search result inside that same
form, all did this with zero duplicate check, cross-case or even
same-case. This is the literal scenario from her own example (a dedicated
case for someone who already has one elsewhere) and would have silently
reopened the exact hole this feature exists to close. A quieter sibling
gap: opening a case that currently has no person of its own (its only
person merged away, say) silently invented a fresh placeholder with no
check either. Both now check first and take her to the real person
instead. **When a feature's stated scope is "everywhere a person can be
created," case creation counts — a case's auto-created subject is a
person being created, even though nothing on screen looks like an "add
person" form.**

**2026-09-11 — do not allow duplicates (v87, SPEC §13r).** The other half
of §13q: instead of resolving a duplicate after it exists, stop one being
created. `store.findPeopleByName()` (Unicode-aware case-fold, done in JS —
SQLite's own `lower()` is ASCII-only and would have missed "JOSÉ" vs
"José") backs a hard block, no escape hatch, at the three places a name
actually gets typed by hand (Relations' "+Person" drawer, an event's
"+ Add key figure," paste-import's "+ New person") and a rename-collision
guard on the person Edit form. Everywhere else that creates a person
either can't collide (a brand-new/empty case) or already silently
reused-by-name before this existed (Wikidata import, Questions'
transcript extraction, the paste-import claim-acceptance path) — audited
by re-grepping `createPerson(` across the WHOLE codebase, including inside
store.js itself, which I'd skipped the first pass through and is exactly
where the claim-acceptance gap turned up. **Cross-checking your own
"here's what I covered" claim by re-running the search you scoped
narrowly the first time is worth doing — the miss was in the boundary of
the search, not the logic.**

Also added: a "Not the same person" dismissal beside §13q's merge chip,
persisted in a new `distinct_pair` table, two-tap (not one) since it can
never be undone in the UI, visually set off from the merge chip so the two
opposite verdicts don't invite a mistap.

Shipped only after a background adversarial review (3 lenses, every
finding independently re-verified against the live source) turned up 13
real, non-blocker bugs across both this and the follow-up cross-check
work — all fixed before push: a new synced table missing from sync.js's
allow-list (would have silently failed to reach other devices), a
user-picked relationship silently dropped when the paste-import block
redirected to an existing person, a stale confirm-button label after that
redirect (caught independently by all three lenses), the claim-acceptance
reuse path dropping a drafted birth date instead of backfilling it, the
Edit-form's name-collision block discarding every OTHER edited field in
the same save (not just the name), a `distinct_pair` decision going stale
across `mergePerson`/`mergeCase` instead of following the merged identity,
and the accented-letter case-fold gap above. **A same underlying bug
surfacing independently across all three review lenses is a strong
signal it's real, not a false positive worth arguing with — fix it, don't
re-litigate it.**

**2026-09-11 — duplicate people, resolved from the People page (v86, SPEC
§13q).** "lisa is duplicated but i dont know how to resolve it. make the
process easier." `store.mergePerson()` already did the real work (built for
the Cases page's cross-case merge, 2026-09-06) — it just had no door on the
People page. Copied the Cases page's "Possible duplicate" chip pattern
exactly, one level down: people with the same trimmed, lower-cased name and
the same `kind` in the *same case* get the chip on the newer entry, oldest
is the keeper, two-tap confirm merges. A group of three or more
self-corrects on its own — merging one re-renders the page and recomputes
the group, no special handling needed. Deliberately does not touch the same
name across *different* cases — that is a design call about whether a
person can live in more than one case, raised to her separately rather than
folded in here.

**When one thing is missing everywhere it's used, build it once at the
primitive layer, then it's a chip's worth of work at every door it needs.**
`mergePerson` didn't need a single line changed — only a way to reach it
from a second screen.

**Ran an adversarial review before shipping this one — it caught a real
blocker.** This is a data-merge feature, and the first one to route
"same case, same name" into `mergePerson` as an *expected, common* case
(namesakes) rather than a rare coincidence. A 3-lens review (correctness,
data-safety, UI-consistency) plus an independent verify pass on every
finding found: merging two people who already have a relationship between
them silently deletes that relationship — `mergePerson` remaps both ends
of the row to the same kept id, sees a self-link, and drops it — while the
confirm text claims relations "move over." Fixed by never offering the
chip for a pair that's already directly related (checked via
`listRelationshipsForPerson` in `js/pages/people.js`, not in the shared
primitive — the fix stays scoped to this one door). Also added: birth
years on the confirm step itself when known (visible on tap, not a
hover-only title — a second, cheaper finding), the same-`kind` filter
above, a stale "— not removed" line in the Cases page's own ⋯ menu that
this feature made misleading (now "— resolve them from People"), and a
missing hover/lift treatment on the chip that the Cases page's own
duplicate chip already had. **Lesson for next time a feature reuses an
existing merge primitive for a new common case: ask what happens when the
two things being merged already reference each other** — that's the shape
this blocker took, and it won't be the last data-merge feature to need the
question asked.


## v238 (2026-12-31): Sheet gets the screen, unused pages hidden
Her words: "maximise excel sheet space and remove excess of features". Built from her 12/30 ticks (uses People, Cases,
Patterns, Find photos, Fashion). Top bar: Review, Inbox, My Shelf, Inspo, Learn, Fun & Zodiac hidden behind a "More ▾"
link (`.nav-extra`, `localStorage c7-nav-all`; opening one by link shows them); nothing deleted, routes and code stay.
People: the Animals tab is hidden (`SHOW_ANIMALS_TAB = false` in people.js brings it back); on the Sheet tab the header
card shrinks to one slim row of buttons and the page title bar is hidden (desktop), so the table starts at 214px and
36 rows fit with no page scroll at 1220x900. Phone: only the header shrinks (table starts 458px down), no sideways
overflow. Phone bottom tab bar untouched. Tests 67/67.

## v239 (2026-12-31): phone bar trimmed, phone Sheet header smaller
Her "yes" to both questions after v238. Phone bottom bar: People, Cases, Patterns, More (Review, Inbox, Fun show after
More, same `c7-nav-all` switch as the top bar). Phone Sheet tab: title bar and card hidden, smaller buttons; table starts
368px down (was 458). "More ▾" confirmed as the way back. Tests 67/67; 360 wide, no sideways overflow.

## v240 (2026-12-31): Sheet filter by occupation
Her words: "make it more comprehensive that i can filter by occupation". An "Occupation ▾" button beside the find box
lists every single job on the open shelf (the cell is split on commas), most people first, with counts and its own
find box; pick one or several (a person with any picked job stays); picks show as chips with ×, plus Clear.
`occupationKeys`, `occupationList`, `filterSheet({ occs })` in sheet-rows.js. Tests 68/68; clicked through at 1220 on a
copy (240 jobs). Phone width not looked at for this menu.

## v241 (2026-12-31): famous people by occupation (pack) and numbers by occupation
Her words: "add people from wikipedias database specifically of these occupations, actors, scientists, inventors etc"
and "i also want statistical analysis of trends of people with numerology and astrology". Her picks (popup): Actors,
Scientists, Inventors, Founders and billionaires; 500 each; most famous, any era; statistics: life path, Chinese animal
and energy by occupation.
- Pack: `packs/wiki-people.json` (1,942 public figures: Wikidata id, name, full birth date, up to 4 occupations), pulled
  once from Wikidata, ranked by number of language Wikipedias. Left out: born before 1583 (old calendar), two birth
  dates on Wikidata. Inventors 491 and founders 451 (not enough famous enough people with a clean date). Actors were
  found by Wikidata search (most linked) then ranked, because the full ranking query times out on their server.
  Wikidata's own "actor" label includes people known for other things.
- People › "From Wikipedia" button (Celebrities shelf): counts per group, skips anyone already here (same Wikidata id or
  same name), she taps Add. Each person gets a hidden Celebrity person case. No pictures, no online fetch. `js/wiki-pack.js`.
- Patterns › "Numbers by occupation": job picker (20+ people with a full date), life path / Chinese animal / energy,
  share in the job against everyone on the open shelf, expected count, a mark only at 2 standard steps and 5+ expected,
  and the biggest gaps across jobs with 30+. `js/occ-stats.js`.
- Tests 70/70. On a copy of her data: 1,892 added in 4 s, 50 skipped, 0 double names, a second run offers 0.
  Not seen: her real data (she taps Add herself), sync of the new people, phone width.

## v242 (2026-12-31): numbers by occupation as charts
Her words: "improve the graph views" and "use mostly visuals to communicate data". The table and the measure switch are
gone: for the picked job, three column charts at once (life path magenta, Chinese animal in her four fills, energy
blue; grey = everyone), the gap in points over each pair, people count under each column, ▲ ▼ on gaps unlikely to be
chance (meaning in the hover text). Biggest gaps are bars left (fewer, red) and right (more, green) of a centre line;
a tap picks that job. Rule for this page: visuals first, few words. Tests 70/70; seen at 1220 on a copy. The page takes
several seconds to open with 2,500 people (not timed, not fixed). Phone width not looked at.

## v243 (2026-12-31): Cases in bands, no single people; Sheet draws as you scroll
Her words, in order: "change this to family cases", "no singles just families", then "actually i want to keep the cases
page but i want to improve the display of cases companies etc" and "no single people in cases". Built the last two (the
first two were undone before any deploy). Cases lists no person-kind case (nothing changed on them: the person is on
People), so the "Move all to People" button and the "about one person" count no longer appear. Tiles sit in titled
bands: Families, Companies, Series, Events, Other; newest opened first inside each. Sheet: rows are drawn 300 at a time
as she scrolls (ready for thousands of people); job lookups are remembered. Tests 70/70; seen at 1220 on a copy.
Not looked at: phone width; a person-kind case can now only be reached from People.

## v244 (2026-12-31): 5,000 more famous people in the Wikipedia pack
Her words: "add 1000 profiles of people for statistical analysis", "from wiki", "include athletes", "in fact make that
5000". The pack now has 6,942 people: the first four groups plus Politicians and leaders 951, Singers and musicians
1,250, Athletes 1,399 (football, basketball, tennis, boxing, track), Writers 1,400. Same rules as v241 (full birth date,
born 1583 or later, one birth date on Wikidata), plus at least 20 language Wikipedias. Politicians were pulled by
country (30 countries, most famous first) because the first list was full of obscure names; they stop at 951. A person
sits in one group only (politicians are sorted first, so a leader who also wrote is a politician). She taps People ›
From Wikipedia › Add. On a copy: 4,969 added in 19 s, 31 skipped as already there; Sheet opens in 0.8 s and Patterns in
2.5 s with 7,475 people. Not seen: her real data, sync of the new people, phone width. Tests not re-run for this data-only
change (70/70 at v243).

## v245 (2026-12-31): update chip visible on the Sheet
Found from her screenshot: the Sheet hides the title bar (v238), and that bar holds the "update ready" chip, so on People
she could not see that a new version was waiting. Now the bar comes back while an update waits (`body.update-waiting`).
Not run in a test window (a waiting update cannot be staged there); CSS and one line of JS.

## v246 (2026-12-31): 1,000 companies with founding dates; first consistency fixes
Her words: "add 1000 birthdays/founding dates for companies cryptos businesses etc" and "audit the whole app so each
page is consistent".
- `packs/wiki-companies.json`: 1,000 companies, brands, football clubs, TV channels, stock exchanges and all 36
  cryptocurrencies Wikidata has with a full founding date (most famous first, one founding date only, 1583 or later).
  People › From Wikipedia has a "Companies, brands and cryptos" tick; each becomes a company case (Celebrity shelf,
  founding date filled, its kind in the description). `loadCompanies`, `planCompanies`, `addCompanies` in wiki-pack.js.
- People gets a "Companies" tab: the Sheet, with founding date digits, life path, animal and sign; the Occupation
  column reads "Kind". A row opens the company case.
- Cases: the Companies band shows the 24 opened last and links to that tab (a thousand tiles would swamp the page).
- Audit (one read-only pass over every page, 20 ranked differences). Fixed now, the safe ones: unstyled text boxes on
  Inspo, Learn and My Shelf (`type="text"`); find boxes and dropdowns line up (min-height); "e.g." removed from five
  placeholders; segmented switches one height; header titles one size; picked filter chips one colour; My Shelf, Inspo
  and Learn header loses its left edge to match the others. Waiting for her pick (they change layout): header cards
  for Patterns, Fashion, Fun, Import, Questions, Family; Event / Series / Business headers; page name said twice;
  browser popups on Inspo and Learn; add-button wording; counts as badges; Fashion has no way back; internal codes on
  Review / Evidence / Import.
- Tests 71/71. On a copy: 997 companies added, Companies tab 1,001 rows, Cases opens in 0.7 s. The audit fixes were not
  looked at page by page in the test window (CSS and attribute changes only). Phone width not looked at.

## v247 (2026-12-31): the Wikipedia list reaches 20,000 people; pages made ready for that size
Her words: "make the database 20,000 people". `packs/wiki-people.json` now holds exactly 20,000 (2.3 MB): 13,058 new in
eight groups: directors and producers 1,468; artists, architects, designers 2,423; composers and rappers 1,434;
philosophers, historians, economists 833; journalists, presenters, comedians, models 1,179; doctors and lawyers 1,150;
military and astronauts 1,527; more sports 3,044. Same date rules; the least famous of the new ones has 5 language
Wikipedias (the first 6,942 had 20 or more), because that is what 20,000 takes. A person is in one group only.
Ready for the size: `occ-stats.js` counts once in one pass (Patterns 9.0 s to 2.1 s at 20,466 people);
`store.listTagsByPerson()` replaces one query per person on Patterns; Faces and No photo draw 120 tiles at a time with
"Show 120 more". On a copy: 17,960 people and 997 companies added in 67 s; Sheet opens in 2.2 s; find 74 ms; 1,447 jobs
in the occupation list. Tests 71/71. Not seen: her real data, sync of ~19,000 new rows (never tested at this size),
the saved file size after the add, phone width, the other pages (Cases search, global search) at 20,000 people.

## v248 (2026-12-31): Patterns charts ranked, lead and least marked
Her words (through 33): "its not easy to see who is in the leada nd who is the least. improve view". Asked with three
pictures in a popup; her pick: A, "Most common first". Each of the three charts is now rows sorted from the most common
value in the picked job to the least common; the top row carries LEAD (green), the bottom LEAST (red); the bar keeps its
colour (life path magenta, her four animal fills, energy blue), the thin dark line on each row is everyone's share, ▲ ▼
still mark gaps unlikely to be chance. Three charts side by side from 1100px, stacked below. The column charts of v242
are replaced. Tests 71/71; seen at 1220 and 360 on a copy (no sideways overflow at 360).

## v249 (2026-12-31): the five audit layout fixes; Biggest gaps as two ranked boards
Her words: "fix all five and start the relatives and family cases" and "biggest gaps section, improve the display".
1. Header card (`.zd-head`) on Patterns, Fashion, Fun & Zodiac, Import, Questions (own page only; slim row when it is
   a tab) and Family. 2. Event, Series and Business use the same card (kind in the pill; the coloured left edge is
   gone). 3. The page name is said once: `#page-title` is hidden (keeps its box) when the page has a card name.
   4. Inspo and Learn: no browser popups; deletes are two-tap, renames an inline box. 5. Main add buttons are the plus
   icon and a noun (Picture, Person, Question, Figure, Installment, Evidence, Founder, Product, Location, Milestones),
   one filled per page or tab. Kept as is: Import's "New person" (it is a two-way switch), empty-state labels with a
   typed "+", "+ Tag people".
Biggest gaps: two boards, More than expected (green) and Fewer than expected (red), top 8 each by gap in points, with
rank, job, the value as a coloured chip (LP magenta, E blue, animal fills), the gap as the bar. A tap picks that job.
Two helpers made the edits; checked by me in one test window on a copy: tests 71/71, sixteen pages and every case tab
opened with no errors at 1220. Not seen: phone width for these pages, the new two-tap deletes and rename boxes
clicked through, Their Story (its title bar text is now hidden too), motion.

## v250 (2026-12-31): relatives and family cases from Wikipedia; people added twice

Her asks: "include their family members to generate family cases", scope "Everything Wikipedia lists".
- `packs/wiki-families.json`: 34,775 relatives and 38,846 links (parent, spouse, sibling) pulled once from Wikidata
  for the 20,000 people in the list. `js/wiki-families.js` plans and builds; the second panel under People ›
  From Wikipedia shows the counts and one button. Rules in SPEC §122.
- Found on a copy of her data: 2,209 people were in twice. Tapping From Wikipedia again while an add was still
  running closed the panel, and the next tap opened a fresh one that started a second add. Now one run at a time
  (`wikiJob.running`), and the panel offers "Remove N empty copies" (`store.removePackDoubles`) before families.
- The add never saw people in the Fun & Zodiac case (`listAllPeople` leaves them out) and doubled 2 of them. Bulk
  adds now check `store.listPeopleKeys()` (everyone).
- A bulk add no longer writes the device audit line (`setBulkImport`): on the copy 150,000 lines took the saved
  file from 27 MB to 125 MB. With the fix: 74 MB at about 54,600 people. The sync outbox still fills.
- New index `idx_relationship_case`: the build went from 8 minutes to about 2 and a half on the copy.
- Cases: the Families band shows the 24 opened last, like Companies.
- Checked on a copy in one hidden test window: tests 72/72; doubles removed in 6 s; 12,991 people and 997
  companies added in 55 s; families built with no failures. Not checked: sync with this many rows, folder mode
  and the 10 minute backups at this size, phone width for the new panel.

## v251 (2026-12-31): Patterns occupation list A to Z with a search box

Her words: "list of occupation seems randomly organised" (it was most people first, unlabelled). Her picks from
the popup: A to Z, and a search box. The native select became the Sheet's menu (`.sh-occ-menu`): job name and
count on the button, "Find a job" box, list in alphabet order opening at A, Enter picks the first match. The page
still opens on the job with the most people. Checked at 1220 and 360 on a copy: 125 jobs in order, typing "ten"
leaves tennis coach and tennis player, a pick redraws the charts. Tests 72/72.

## v252 (2026-12-31): the Northern lights look, the slim top, calmer colours

Her words: "improve the design on top, it makes the app look plain and boring. i want the app to take on a
mystical learning theme that is space saving and prioritising the data englarge the space"; then "i dont like
pink"; "reduce color variety to maintain design consistency. dont add more without my say so"; "i dont understand
fewer than expected". Her picks from the popups (pictures shown in chat first): look F "Northern lights"; a starry
backdrop; one slim bar and a thin title line; the whole app; data on the dark ground; classic book lettering;
table palette A (one colour, three depths); her four Chinese fills stay; pink only for the Chinese zodiac; life
path bars on Patterns gold; boards as real counts ("has 0, usual 6").
- New theme `aurora` in `css/tokens.css`, the default (`index.html`; a one-time flag `c7-look-v252` clears an older
  pick). Settings drawer: Northern lights, Follow phone (stored as `auto`), Day, Night, Cute. Three colours: mint
  (accent), violet, gold (life path). Spectral for tab names and headings (`--font-nav`, `--font-title`).
- Top: `#top-nav` 39px, `#topbar` 30px (was 52 + 56 + a 130px title card on Patterns). `liftHeader()` in
  `js/main.js` reads a card's count pill into `#page-title[data-count]`, hides the pill and a name that repeats the
  title, and hides a card left empty. Person and Their Story cards are untouched.
- The case name beside the title shows only on pages that use the open case (`USES_CASE`); Patterns left
  `INSIDE_CASE`, so its own tab lights and it has no back arrow.
- People Sheet and Patterns colours go through tokens a look can set: `--sh-lp`, `--sh-ink-num`, `--sh-ink-total`,
  `--sh-ink-lp`, `--sh-ink-e`, `--oc-lp`, `--oc-energy`. Day, Night and Cute keep her Excel colours on the Sheet.
- Patterns boards: "More common than usual" / "Rarer than usual", each row "has N, usual M".
- `.zd-cnt.pink` and the Their Story pill are violet now (no pink outside the zodiac).
- Checked on a copy in one hidden test window at 1900, 1220 and 360: tests 72/72, nine pages opened with no error,
  the look picker round trips. Not seen: her real window, the installed app's first update, motion.

## v253 (2026-12-31): Chinese zodiac groups in the zodiac code colours

Her words: "chinese zodiac colors need to be more distinct" (the three pale Excel fills looked alike on the dark
ground). Her picks: the app's own four zodiac colours, on Patterns and the People Sheet. In `aurora` the
`--sh-cn-*` tokens now read `--zc-*`; day, night and cute keep her Excel fills.

## v254 (2026-12-31): Patterns shows most and least only

Her words: "i dont understand fewer than expected", "rarer than usual doesnt make sense on its own", "i still
dont get it" (three wordings and two explanations did not land), then: "i just want to know the majority and
minority of lifepaths chinese zodiacs etc" and "based on the minority i can see which life path or energy is rare
in the occupation". Built to that: the panel is "Most and least", three ranked charts with MOST on the top row and
LEAST on the bottom, for Everyone (the default, new) or one occupation. Removed: the two boards, the "everyone"
marker line, the more / fewer triangles and the legend. `topTrends` stays in `js/occ-stats.js` (tested, unused).
Checked on a copy at 1220: tests 72/72, Everyone and a job picked, no errors.

## v255 (2026-12-31): Wealth page, study library (medicine)
Her words: "i want to analyse the top 100 people net worth value as of today, and analyse patterns of what they have in common, as well as top 1000 people's net worth. i want a full timeline of when they founded the company that earned them the net worth" and "add 1000 people from medicine". Her picks: Wikidata, each figure with its year; all four comparisons; both inside Patterns and its own page; one line of years with all founders on it.
- New Wealth tab (`js/pages/wealth.js`, `js/wealth.js`, `packs/wiki-wealth.json`): Top 100 | Top 1000 switch; Most and least (life path, Chinese animal, energy, star sign); When they founded (age, personal year, animal of the year, company life path and energy); Timeline, one bar per year, tap a year for its foundings; Where and what (country, industry); The list.
- The pack holds 907 people, everyone on Wikidata with a net worth of 500 million US dollars or more, each figure with its year. 319 have no full birth date, 496 have no founded company on Wikidata. Age at founding is the gap in years.
- Patterns picker gains Top 100 richest, Top 1000 richest and Medicine (all medical jobs).
- Study library (`js/study.js`, `packs/study-people.json`): 1,000 medicine people, name free rows of Wikidata id, birth date and jobs. Read only, never in People, joins Patterns on the Celebrities shelf only, people she already has are not counted twice.
- Tests 74/74. Seen on a copy at 1900, 1220 and 360: Wealth both sizes of list, a year tapped, Patterns picker and "medicine" search. Not seen: her own window, motion.

## v256 (2026-12-31): study library for 100 occupations, 39 more birth dates, simple surface audit
Her words: "add 1000 people from law, another 1000 from economics, another 1000 from each of the 100 most popular occupations" (her pick: a study library, not in People); "add the 319 missing birth dates"; and, through 33, "analyse lcm and c7 designs and audit it to be consistent with the philosophy" (simple outside, the system underneath, consistent).
- Study library is now 59,805 people: the most linked people on Wikidata for each of the 100 most common occupations, up to 1,000 each with a full birth date, plus the medicine 1,000. 37 occupations came in under 1,000 from the first 1,500 candidates (researcher 87, physicist 307, author 357; biologist none, its download failed); a top up is running. Patterns picker gains Law and Economics beside Medicine. Patterns opens in about 2 seconds with the library.
- Wealth: 39 birth dates added (24 read from the English Wikipedia page, 15 found elsewhere and confirmed by a second check against the source). 280 people still have no exact public birth date: most pages say only "born 1970". 16 found dates were refused because the source did not hold up.
- Audit, fixed where a written rule decides: a count said once (no badge on the Sheet and Faces tabs, the Sheet count shows only while a filter narrows it, Everyone has no second count on Patterns, Wealth charts drop a total the panel already says, Cases header no longer repeats the band counts, "every case" off the People line); Cases waiting pills only above zero; no pink outside the Chinese zodiac (review and story buttons, menu hover, tile hover, duplicate glow, Their Story marks: violet); two raw colours on Cases tiles now tokens; dashes out of Patterns, People, the search box and the sync drawer; sync status in plain words; More reads "Less" while open and folds away again after a hidden page; Review and Inbox sit after Wealth in the bar; Ref and status row and the repeated empty word off the person page; Wealth list says Life path and Energy; Fashion says pictures; the Cases empty state no longer names Contradictions.
- Left for her pick: sync and saved words on the title line (her v252 pick) against a dot; one look for the three two way switches; table header lettering; section heading look; the fact line on Faces; the sentences in Cases band titles; views and filters mixed in the People tabs.
- Tests 74/74. Seen on a copy at 1220 and 360: Patterns (Law 3,238, Economics 1,302, Medicine 2,640), Wealth, People Sheet and Faces, Cases, a person page, More. Not seen: her own window, Day, Night and Cute grounds after the colour changes, Their Story page.

## v257 (2026-12-31): special life path totals on Patterns, library topped up
Her words (through 33): "include impure e.g. birthdays on double digit days cna be calculated as 15+4+1+9+9+4 or 1+5+4+1+9+9+4". Her answer to the first picture question: "impure 33 is 33/6, impure 22 is 22/4, 20 is 20/11, 28/1". Her pick on the second: "Usual rows, plus rows for the special ones".
- Patterns life path chart: the usual rows are unchanged; under them, "By the total of every digit", four rows 33/6, 22/4, 20/11, 28/1 count the people whose birth date digits add to 33, 22, 20 or 28 (the Sheet's Total column). Same gold, lighter. No Most or Least tag on them. A person in a special row is still in their usual row.
- Not changed: the life path number itself (day, month and year reduced, then summed), the person page, the Sheet, Wealth.
- Study library topped up to 66,306 people: every one of the 100 occupations now has 1,000 except researcher (304) and academic (978).
- Tests 74/74. Seen on a copy at 1220 and 360: Everyone shows 28/1 7.2%, 33/6 5.3%, 22/4 3.6%, 20/11 2.2%; Patterns opens in under 3 seconds.

## v258 (2026-12-31): Patterns: women and men in each bar, the list behind a bar, nationality
Her words (through 33): "give breakdown between men and women"; her answer to the picture question: "i want to see of the total 6lp, what percentage are women vs men"; "include nationality too"; "if i want to see the actual list e.g. 81 people that are 3lp, i can open the list".
- Each bar on Patterns is split: women solid, men the same colour lighter, with both shares beside it (of the people who have it recorded). No new colour.
- Tap a row (the special total rows too): its people open under the charts, A to Z, 100 at a time, with name, birth date and nationality; the head line gives the count, the women and men shares, and the six most common nationalities. Her own people open their page; library and wealth people open their English Wikipedia page through Wikidata.
- Data, all from Wikidata: sex or gender for 105,576 of 105,709 people (the 133 with another or two values are left out of the split); a name for 104,906; a country of citizenship for 93,202 (491 different ones; the first listed when there are several; old states such as Soviet Union stay as Wikidata has them). Library rows now carry `[id, birth date, jobs, f or m, name, country]` (6.9 MB); the other packs' people are in `packs/wiki-gender.json` and `packs/wiki-nat.json`. What she typed on a person (Gender, Nationality) wins over the packs.
- The library is no longer name free: she asked to open the list. It is still never added to People.
- Tests 75/75. Seen on a copy at 1220 and 360: Everyone, actor, Top 1000 richest (life path 3 opens 81 people), Show more, Close. Not seen: her own window, the other three grounds.

## v259 (2026-12-31): Patterns: a nationality picker, and several jobs at once
Her words: "add a nationality picker beside the job picker" and "allow for multiple job picking".
- A second picker beside the job picker: Every country, or one nationality, A to Z with a search box and counts for the jobs picked. It narrows every chart, the special total rows and the opened list.
- The job picker now ticks: a tap adds or removes a job or group and the menu stays open; Everyone clears the ticks. Several picked = everyone who has any of them, each person once. The button reads "actor + 2 more" with the count.
- Tests 75/75. Seen on a copy at 1220: three picks, a country, a row opened, reset. At 360 the country menu ran off the right edge; fixed in CSS (menus open from the left of the row), that fix not seen again in the window.
- Known: a person who is both in her People and in the wealth pack can count twice when a wealth group is mixed with a job; the country list also shows what she typed herself on her own people (so "American" beside "United States").

## v260 (2026-12-31): her seven look picks from the simple surface audit
She asked "show me the seven look choices" and picked, one picture question each:
1. Sync and save on the title line: one quiet dot (words only for an update, a sync problem or a failed save). The dot still opens the sync drawer.
2. One two way switch: a framed strip, the picked half filled (Celebrities | Known, Top 100 | Top 1000). The tree's Family | Everyone already has this look; it stays 30px high to fit its bar.
3. Table headers: Wealth follows the Sheet (plain bold).
4. Section headings: the Patterns heading everywhere, so Cases bands are sentence case, 15px, thin line.
5. People, Faces: the fact line above the buttons is removed.
6. Cases band words: "Recent first" on Families, "All companies" (link) on Companies.
7. People tabs: Sheet, Faces, Companies; the three filters of the faces are small chips inside Faces (tap again to clear).
- Tests 75/75. Seen on a copy at 1220: People Sheet and Faces with the chips, the dot, the strip, Cases bands. Not seen: phone width for these seven, the band words (her copy has too few families and companies to show them), the other three grounds.
- Found, not fixed here: on a Faces tile the "Possible duplicate" and "Not the same person" buttons are cut off at the left. Flagged as its own job.

## v261 (2027-01-01): duplicate buttons stay inside a Faces tile
Found during the v260 check: on a 150px Faces tile the "Possible duplicate" and "Not the same person" buttons were wider than the tile and, pushed to the right end of their row, ran off its left edge. CSS only: the row starts at the left, the buttons take at most the tile's width and wrap their words. Wording and colours unchanged.
- Tests 75/75. Seen on a copy at 1220 and 360 with the Possible duplicates chip on: 120 tiles, no button outside its tile.

## Western astrology on Patterns (2027-01-02): built behind a switch, NOT live, no version

Her words through 33 and 22: "include western astrology analysis too". Three measures are counted beside the usual
three (`WESTERN` in `js/occ-stats.js`; `sign`, `element`, `modality` on a Sheet row): Western sign, Element, Modality,
with the same rows, split, Most and Least, open list and pickers. Patterns shows them only when `localStorage`
`c7-western` is `sign`, `element` or `all`; without it her page is unchanged. Sign start days are those of
`js/western.js`, as on the Sheet; a start day belongs to the sign it starts; no full birth date, no sign. Bars are
violet, already in the look. Her pick (signs only, with elements, or all three) is asked Wed 6 Jan through 33; the
pictures and the question are in the parent folder, `mocks/c7-western/`. Tests 76 of 76; seen on the study library
alone at 1220 and 360 in a test window. To go live after her pick: make her choice the default, bump the version, push.

## v262 (2027-01-02): picks you can take off, women and men on every statistic, star sign chart

Her words the same day, through 33 and 22: "cant see if i can unselect categories or save filter analysis - make this
easier"; "show male - female ration for all statistics regardless of astrology"; "include western astrology analysis
too"; then "work on it now i want it done now".
- Patterns filters: every picked job, group and the country is a chip with its own x beside the two buttons, and Clear
  takes them all off. Unticking inside the menu and Everyone still work. Saving a filter does not exist: asked of her.
- Women and men: a "Whole group" line under the Patterns filters, the split on every Wealth chart (people and
  foundings, by the founder), on the Wealth title line and beside each Traits gallery count. People with no sex
  recorded are left out of the two shares and counted in words ("14 with no sex recorded"); never guessed.
  `sexBits`, `sexBy`, `sexLine` in `js/study.js`. 157 Wealth people got their recorded sex from Wikidata (3 have none).
- Star sign: a fourth chart on Patterns, the same rows, filters and open list, named as Wealth already names it. It
  takes the next grid place under Life path (four do not fit side by side at 1220). Element and Modality stay behind
  the `c7-western` word (`element`, `all`) until she asks for them.
- Not counted as statistics and left alone: the People, Cases, Review and Inbox list counts.
Tests 77 of 77. Seen on a copy at 1220 and 360: Patterns and Wealth, no page overflow. Not seen: her own window,
the other three grounds, hover.

## v263 (2027-01-02): Patterns charts two by two, tags inside their column

22's check of v262 found: a MOST or LEAST tag touching the next column at 1220 and passing the card edge at 360, and
Star sign alone with empty space beside it. Now the four charts sit two by two from 1101px up (Life path, Chinese
animal; Energy, Star sign), so every row fits its column and no place is left empty; at phone width the tag is smaller
and stays inside the card. The group line says people with no sex recorded are "left out of the shares" (and on hover),
and shows the people count when a filter is on. Measured at 1220, 1440 and 360: no row child past its chart, no tag
past the card, no page overflow. Tests 77 of 77.

## v264 (2027-01-02): several countries and continents on Patterns

Her words through 33 and 22: "allow for patterns of geography groups e.g. asia or continents, multiple country
selection in graph line form -" (her message ended there; the rest was not filled in). The country picker now takes
several ticks like the job picker, and six continents sit at its top (Africa, Asia, Europe, North America, Oceania,
South America) with their counts. Any ticked country or continent counts, each person once; each is a chip with an x,
and Clear takes all off. `js/continents.js` maps 482 country labels (Wikidata's continent for 362, the rest by hand:
historic states to where they lay); two continent countries follow the United Nations list; Central America and the
Caribbean are North America. A typed people word ("American") reads as its country on Patterns, so it no longer sits
beside "United States". Not mapped, in no group: British Empire, Portuguese Empire, British National (Overseas),
English people, British Pakistanis, Russian, Albanaise, Canda, Cerrillo, Apodaca, Alzheimer's disease.
The line graph and regions inside a continent are not built: asked of her. Tests 78 of 78; seen at 1440 and 360.

## v265 (2027-01-02): her four picks on Patterns

Tapped by her in 33's chat against pictured questions, relayed by 22:
- Energy 20: "Own row, named 20/11". Born on the 20th counts as 20/11 on the Patterns and Wealth Energy charts; row 2
  keeps only the 2nd; 11 is unchanged (`valueOf` in `js/occ-stats.js`). The Sheet, the person page and the Wealth list
  still print the reduced day: she was asked about the chart row only.
- Save a filter: "Both". The last jobs and countries come back when Patterns opens; Save names the current picks, and
  saved ones sit at the top of the job menu (tap to bring back; x then "Remove?" to remove). Kept in the browser on
  this device, one set per shelf; not synced.
- Several jobs: "Thin bar per job". With two or more jobs ticked, each row keeps its total and gets a thin line per
  job (share inside that job, count, name), bars lined up with the main bar.
- More visuals: "Grid, darker = more". "Jobs by life path" under the charts when a job is ticked: jobs down with their
  people count, life paths across, each cell the percent, the darkest the highest in the grid. Gold only.
Tests 79 of 79. Measured at 1220, 1440 and 360: nothing past its chart or the card, no page overflow.
Not seen: her own window, the other three grounds, eight jobs at once at 360.

## v266 (2027-01-02): Sources page, and working with no signal

Her words through 33 and 22: "add a source page in c7 to list where the data is retried etc and list all sources";
and her tap "Works with no internet" after "keep everything offline".
- Sources (under More, `#/sources`, `js/pages/sources.js`): one row per source in the Wealth table look: name with
  its link, what it gives, what it is used for, people, last retrieved, licence. Her own entries are two rows counted
  from her data (typed by her; looked up inside C7). The rest is `packs/sources.json`: a new source is one more record
  `{id, name, supplies, used, url, licence, retrieved (YYYY-MM-DD), people, unit?}` and the page fills itself. Counts
  only, no names. A per person source line was not added: it needs a place on the person page, which is her pick.
- No signal, checked by walking every page and comparing what the app asked for with what is kept: all of the app's
  own files and packs were kept already. Not kept: the lettering (two Google Fonts hosts) and the sync library (one
  file from jsDelivr). Both are now kept after the first online load (`c7-outside`, survives new versions).
- Opening with no signal used to leave sync off until the next launch: now it says "offline", keeps every change in
  the outbox, and starts by itself when the signal returns. A sync run with no signal is not tried.
- Still needs the internet, by nature: looking a person up, pictures never opened before, Learn videos, sign in.
Tests 79 of 79. Not seen: a real phone with the network truly off (the test window cannot cut the network).

## v267 (2027-01-02): faults from the independent checks, and Energy 20/11 everywhere

22's checks of v262 to v265 and her new pick.
- Her pick "Show 20/11 everywhere": a person born on the 20th has Energy 20/11 in every view. It is set once, in
  `sheetRow` (`js/sheet-rows.js`), so the Sheet, the Wealth list, and the Patterns and Wealth charts agree; the Sheet
  sorts it as 20. 11 stays 11. Energy is shown only in those four places (searched all of `js/`). The opened list of
  a life path total row now reads "Total of every digit 20/11", so it cannot be taken for Energy 20/11.
- 360: Clear, Save and the name box are 44 high.
- Wealth: the founders line counts founders, not companies (top 100: 67 founders, women 9%). Charts are one column
  under 1200, two from 1200, four only from 2300; labels wrap and are never cut. Measured at 360, 801, 1000, 1220,
  1440 and 1920: no sideways scroll, nothing past its chart, no cut label.
- The split now also sits in: the job and country menus, trait chips, the country shares of an opened list, the
  Animals bands, the zodiac map zones, the grouped table heads in Relations, the Fun and Zodiac group titles.
  Not done, no place for it without a layout pick: the Fun and Zodiac animal tiles ("n here") and the Relations
  life path bars (a shared bar row).
- A saved filter's "Remove?" no longer stays armed after another action.
- The per job lines share one scale with the total bars, so a longer line is never cut at the total's width.
- Nationality words: about 150 people words now read as their country ("Turkish", "Soviet", "South African"), and of
  several ("American, British") the first counts. Denmark added to the table.
- The grid says "stronger gold means more". Job names in the grid and the per job lines wrap, never cut.
- Country labels corrected from 7 C7 Research's file (13 records); British Empire and Portuguese Empire stay in no
  continent.
Tests 79 of 79.

## v268 (2027-01-02): countries as lines

Her pick for the line graph: "One line per country". Under the charts, when a country or continent is ticked:
one line per pick, percent up the side, the values of one measure along the bottom, a switch for Life path, Chinese
animal, Energy or Star sign, and the people count beside each name. Gold, mint and violet, in the order picked.
No regions inside continents (her pick). A fourth tick draws no fourth line: a short note says more colours wait for
her pick (she chose "Add new colours" and sees them first). Tap or hover a point for its count and share.
Tests 79 of 79. Seen on a copy at 1440 and 360: nothing past the card, bottom labels do not overlap (upright at 360).

## v269 (2027-01-02): faults from the independent checks of v266 and v267

Found by 22's checks, fixed here.
- `js/continents.js`: `countryLabel` cut every label at "and" or a comma before looking it up, so "Trinidad and Tobago",
  "Bosnia and Herzegovina" and "United Kingdom of Great Britain and Ireland" (1,408 people) lost their continent. A whole
  label is now looked up first, then its first part up to a comma, semicolon or slash, and only then the part before
  "and". Letter case no longer matters ("South african"), and more typed forms are read (`MORE`: Palestinian, Yemeni and
  others). A form counts only when its country is a label in `TABLE`. On a copy of her data plus the library, 1 label of
  430 is in no group (British Empire, 3 people), as intended.
- `js/main.js`: the Wikidata sex pack is read before the first page is drawn. It was fire and forget, so a first load
  could show shares from typed sex only.
- `js/pages/subject.js`: the Chart panel's lucky number reads 20/11 for the 20th, as everywhere else (her pick, v267).
- `packs/sources.json`: relatives 34,775 people (the 38,846 family links are named in words, not added to the people);
  countries 28,548.
- `js/pages/sources.js`: her own counts use `store.listPeopleKeys()`, so Fun and Zodiac people are counted.
- Sources on the phone: each source is a stacked block (label before each value), no sideways swipe, links 44 high,
  the list scrolls with the page.
- Find photos with no internet says it needs the internet and changes nothing; a drop part way says how many were
  found and that the rest were not checked.
- `sw.js`: `warmFonts()` on activate fetches every alphabet of Open Sans into `c7-outside` once, so a name in another
  script reads the same offline.
Checks: tests 79 of 79; Sources at 360 (no overflow, 12 blocks); a person born on the 20th shows 20/11; continents
counted on a copy. Not seen: Find photos with the network truly off, the first load race itself (fixed by reading the
code), her own window.
Lesson: a splitter for "several values in one field" must try the whole value first. Test with real labels that hold
the separator.
Also in v269, her pick the same evening ("B. Coral, lime, white"): country lines 4, 5 and 6 are coral (the LEAST tag's
own `--red`), lime `--line-lime` and white `--line-white`; six lines at most, a seventh tick shows "Lines show your
first 6 picks." Lime and white are approved for these lines only.
From my own review before the push (two reviewers, each finding checked again): an alias that is also a label
("England", "China") is read as its alias first; `warmFonts()` is not inside `waitUntil`, so switching to a new version
never waits on the network; the sex pack read at start gives up after 1.5 s. A comment at the end of a one line function
once hid its closing bracket: keep such comments on their own line.

## v270 (2027-01-02): study sets kept on this computer (the separate Australia set)

Her pick after the measured question (today 2.0 s to open Patterns; everyone loaded 2.5 s; a separate set 2.0 s):
"Separate Australia set". Her rule for the research data: it stays on the laptop, never in git or the published pack.
Built: a set lives in her data folder, `data/study-sets/` (`index.json` plus one file per set, the library's row
shape). `db.readDataText` reads it through the folder she opened (on the local test server the same path is
fetched); `study.js` `extraSets()` and `loadSetRows()`. On Patterns a set joins the count only while its country or
its continent is ticked: the panel is built again with or without it, and the remembered filter keeps the picks.
Only rows whose recorded country is the set's own are used, never a guess from the place of birth. The country
menu says "+N when ticked" on a set that is waiting; the Sources page lists each local set with its count and date.
A phone has no such folder, so it shows the app's own 66,306.
Measured on a test set of 43,027 Australians: ticking Australia 1.4 s, unticking 0.9 s, opening Patterns unchanged.
Tests 79 of 79. Not seen: the folder read on her own laptop (the test window cannot open a folder).
`.gitignore` now names `data/study-sets/` and `data/study-staging/`.
From my own review of v270 before the push: the picks are handed straight to the rebuilt panel (not through saved
storage, which can be full); a waiting set's country stays a valid pick and stays in the menu for every job; the
country menu comes back open after the rebuild, so several countries can be ticked in a row. Known and left: the
search text in the menu and an open "name this filter" box are lost on the one tick that joins or drops a set.

## v271 (2027-01-02): the import door for her own lists

Her words 2026-12-30: "add data from my excel database"; her answer on 2 Jan to which shelf one sheet belongs:
"Celebrity families". The sheet had only ever been read on a copy for counts: nothing from it was in C7.
Built: `js/my-list.js`. A list is a private file in her data folder (`data/import/`, in `.gitignore`), made on her
laptop from a copy of her sheet; the app only knows how to read one. People (Celebrities shelf) shows a button per
list found. The door shows counts first (to add, new family cases, families already in C7 and joined, single people,
already here, held back with the reason) and one Import button. Her tap first saves a safety copy
(`db.backupNow`, named `before-import-…` so the tidy of old backups never removes it; if it cannot be saved, nothing
is imported), then adds the people on the Celebrities shelf, each group of the sheet as one family case; one person
alone becomes a person, not a family. Her own numbers are kept word for word in the person's notes and are never
replaced. No online lookup. Held back, never guessed apart: a name with a number, a bracket or two people; anyone
who is also on her private sheet.
Seen on a copy of her data: the counts add up to the sheet's rows; the import ran in under two seconds; a second
run adds nobody. Tests 80 of 80 (one new, with made up names). Not seen: the folder read and the safety copy on her
own laptop (the test window cannot open a folder; there the copy went to browser storage).
From my own review of v271 before the push (two reviewers, each finding checked again), all fixed: names are matched
with the app's own fold (`privacy.foldName`: accents and letter forms too), so someone already on the private shelf
can never be added again as a Celebrity; a name held back on one row is held on every row; a year alone is stored the
app's way (a year range, no date); a family already in C7 is joined only when two or more of its people sit in the
same family case (one shared name is not proof); a failed safety copy leaves no empty file. With these the copy of her
data showed: 268 to add, 47 new family cases, 5 joined, 7 single people, 95 already here, 56 held back (55 odd names,
1 private). Lesson: a perl script without `use utf8` writes an accented literal wrongly; write such test text as an
escape.

## v272 (2027-01-02): faults from the independent check of v269

- Line chart: each bottom label is placed at its own dot (`left` in percent, the same sum as the dot), so a long
  label such as Sagittarius no longer sits 40px to the left. Measured 0.0px off at 1440 and 360 for all four measures.
- The "0%" tag covered the right hand line ends: gone. The scale is said once above the plot: "Top line N%, bottom
  line 0%".
- Find photos on Wi-Fi with no internet behind it: a fetch that cannot reach the internet is read as offline too
  (`TypeError`), so it says it needs the internet instead of "No luck for".
- England, Scotland and Wales are counted under United Kingdom in the library, the Wikidata country pack and the
  Wealth groups too (`countryLabel` on every country that is read), not only on what she typed.
- The sex pack: a download that hangs is given 4 s, then the page draws without the shares and the next open tries
  again.
Tests 80 of 80. The import door (`js/my-list.js`) is not touched by this release.

## v273 (2027-01-02): one line bright, the others dim

Six lines bunch on a phone (22's check of v269). Built the idea 22 agreed: tap a country's name in the legend and its
line stays bright while the others dim; tap it again and all come back. Nothing changes until tapped, no new colour.
The pick survives a change of measure. Legend names are buttons, 44 high at phone width. Tests 80 of 80; seen at 360
with six real lines. The import door is not touched.

## v274 (2027-01-02): the import door made safe (22's check of v271 on a copy)

22's check found the door not safe to tap: likely duplicates under another spelling, rows that are not names, a half
done import after an error or a reload, and no record of what was added. Rebuilt around one rule: never guess.
- Same birth date as someone in C7: another spelling, word order or a middle name counts as already here
  (`sameName`); a shared first name or surname alone is held back ("the same person or a twin").
- The same name with a different birth date, in C7 or twice on the list, is held back, not dropped as "already here".
  "Already in C7" and "twice on the list" are counted apart.
- A row with a word such as son, daughter or twins is not a name: held back.
- All or nothing: `db.allOrNothing` holds every save and keeps sync out while the batch runs, and puts the data back
  exactly as it was if anything throws. The plan is made again at the moment of the tap.
- The ids the import adds are kept in `meta` under `import:<list>:<time>` (people and cases), so exactly those can be
  found again.
- A name typed all in small letters gets its capitals (`titleCaseName`); any other name is kept as typed.
- Cancel on the counts screen. When she is signed in, a sync runs before the plan, so what another device added is
  seen first.
Seen on a copy of her data: 219 to add (43 new family cases, 5 joined, 10 single people), 93 already in C7, 8 twice
on the list, 99 held back (55 odd names, 20 same date and part of the name, 12 not names, 11 same name with another
date, 1 private); an injected error at the 120th person left people and cases unchanged; a real run added 219 in
under a second; a second run adds nobody. Tests 80 of 80.

## v275 (2027-01-02): faults from the independent check of v273

- A remembered or saved filter holding "England", "Scotland" or "Wales" (kept before v272) silently showed everyone:
  such a pick is now read as the label in use today, "United Kingdom" (`clean()` maps every country through
  `countryLabel`). England + Japan opens as United Kingdom + Japan.
- "Top line N%, bottom line 0%" is now exact: the plot has no inner margin up and down, so the two borders are the
  two values.
- A legend name keeps the keyboard focus after Enter or Space; Clear forgets the bright line, so picking the same
  country again starts with every line bright.
- The sex pack: one shared wait of 4 s for every page, then a minute without asking again (the download may still
  finish meanwhile). Before, each page waited its own 4 s, up to 11.5 s on Patterns.
Tests 80 of 80. The hung download itself was not reproduced; that part is read from the code. The import door is
not touched. Trap met twice today: a `//` comment added by script at the end of a statement that is not the end of
its line hides the rest of the line. Put such comments on their own line.

## Study sets: Australia installed, United States measured (2027-01-02, no release)

Australia: 41,423 people in `data/study-sets/` on her laptop, from Research's corrected file, first listed citizenship
only (the library's rule). Replaces the 43,027 of the first test file. Ticking it took 1.6 s.
United States, not loaded, no file yet: timed with stand in rows (the Australian rows repeated) kept in the test
browser only, one run each at 1440. Ticking the country: 95,000 rows 8.4 MB 1.6 s; 190,000 rows 16.9 MB 4.5 s;
380,000 rows 33.7 MB 6.7 s and about 540 MB of memory. Opening Patterns with the set unticked was not slowed by its size.

## v276 (2027-01-02): the import door holds events, joins families better and never runs on an unfinished sync

22's recheck of v274: 76 of the 219 rows it would add were events (weddings, deaths, divorces), not people.
- The sheet greys only 41 of its event rows, so its own mark is not enough. All 419 rows were read one by one; 141
  are events and carry `hold: "event"` in the private list file (the 41 grey ones are all among them). The app's own
  word check (`EVENT`) is the second guard. A single letter is not a name either.
- A relative matched by birth date under another spelling now counts toward joining the family case.
- Someone with no full birth date, whose name sits inside the name of someone already here, is held (`undated`).
- Signed in: one whole sync must finish (`sync.syncFully`) before the counts and again at the tap, or nothing is
  imported and the door says so. If the sync changes the counts, the new ones are shown and she taps again. A pull no
  longer redraws the page under an open door. Signed out: the door says it compares with this computer only.
- A new family case gets capitals when its name was typed in small letters.
Seen on a copy: 125 to add (28 new family cases, 5 joined, 14 single people), 92 already here, 3 twice on the list, 199
held back; the add list read row by row, all people. With a stand in cloud: a failing and a hanging sync are
both refused with nothing added; a person arriving in the sync dropped the count from 125 to 124 before the import.
Tests 81 of 81. Real sync and the folder on her laptop not seen. Lesson: counts that add up say nothing about what the
rows are. Read the rows before calling an import ready.

**2027-01-02, v277: ticks on Patterns are kept while a set loads.** From 22's check of the Australia set.
- A saved filter with a job and Australia lost the job after Clear, because the job was judged before the set was in
  the count. Picks are now judged only once the right sets are joined (`waiting`, `settle`).
- Ticks and unticks made while the set was loading were lost. The picks are read again when the new panel is ready and
  it is built once more if they moved (`rebuild`); the chips change at once, and the open menu keeps its search.
- The line measure, the bright line and a half typed filter name are carried over. A picked job stays while anyone here
  has it, even under 20 people; a pick nobody matches is taken off in words: "Taken off, nobody here matches: ...".
- One row of the Australia set was a disappearance, not a person. Removed: 41,422 people. The other names were scanned
  for the same kind of row and none was found.
Seen on a copy with the file slowed by 1.5 and 2.5 seconds, at 1440 and 360. Tests 81 of 81. Her folder not seen.

**2027-01-02, v278: the import door holds seven more rows.** From 22's read of the add list on v276.
- Same name with a title, a middle name or a comma more or less, but another full birth date within 12 years: held
  (`differ`). Further apart is a parent and a child who share names, so both stand.
- No full date on one side and two words in common: held (`undated`), even when neither name sits inside the other.
- Same birth date and the name is the other one's first letters (a stage name): held (`maybe`).
- Two rows need someone who knows them (a married name, a baby's nickname): marked `hold` in the private list file.
Seen on a copy: 118 to add (27 new family cases, 4 joined, 14 single people), 92 already here, 3 twice, 206 held; one
whole import run there. The first version of the date rule also held a child named after a parent: found by comparing
the add list before and after. Tests 82 of 82. Real sync and her folder not seen.

**2027-01-02, v279: leaving Patterns while a set loads keeps the newest ticks.** Found by 22. The panel being built was
thrown away when she left, but it still saved the older picks it was built with. A panel that is not on the page now
saves only if nothing was picked since it started. Seen on a copy with the file slowed by 2 seconds: an untick and an
added country both survive leaving and coming back. Tests 82 of 82. Import door and list file unchanged.
