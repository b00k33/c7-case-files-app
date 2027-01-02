# C7 Case Files — how Claude works on this app

This file holds Linh's standing rulesets for this project specifically, so a
session with no memory of her still has them. `SPEC.md` is the truth about
how the app works; `STYLE.md` is the truth about how it looks; this file is
the truth about how design/UX work on it gets *done*.

## Deploy law (since the app became installable, 2026-09-01)

The live app is GitHub Pages at b00k33/c7-case-files-app (public deploy
repo; push with `git push deploy main`). The private c7-case-files repo
stays the backup — push BOTH every time. **Bump `C7_VERSION` in js/version.js
on EVERY deploy push** (sw.js reads it as the cache name; the sync drawer
shows it as "App version") — an unbumped version means installed phones silently
keep running the old code (the exact failure that ate days of Book33
reviews). Updates surface as a tap-to-reload chip; never reintroduce
auto-reload.

**Bump `sw.js`'s own `// build: c7-vNNN` comment too, EVERY deploy, in the
same breath as `js/version.js`.** Found live, 2026-09-21: the browser's
service-worker update-check byte-diffs `sw.js` itself and ONLY `sw.js` —
it never re-fetches or diffs anything pulled in through `importScripts()`,
which is how `sw.js` reads `C7_VERSION`. Five deploys in a row (v122
through v126) bumped `js/version.js` and nothing else in `sw.js`, so
`sw.js`'s own bytes were byte-identical release over release, `updatefound`
never fired, and her installed app silently kept running v121's code
the whole time — invisible because a deploy that ALSO happens to add a
new page file to `SHELL` changes `sw.js`'s bytes anyway and masks how
dead the mechanism otherwise is. **Checklist, every push: bump
`js/version.js`'s `C7_VERSION` AND `sw.js`'s `// build:` comment, together,
even when nothing else in `sw.js` changed.**

**A download finishing while the sync drawer is already open doesn't redraw
it on its own — fixed v128, 2026-09-21.** The sync chip is subscribed and
updates live the moment a new worker lands; the drawer's own body was only
ever drawn once, at the moment she opened it (`insertUpdateButton` runs
inline inside `renderSyncDrawer`, never again after). That gap produced
exactly what she reported after the v127 fix — a chip reading "update
ready" over a drawer still showing the old, buttonless view — and had
nothing to do with the byte-diff bug above; both were real, both needed
fixing. `main.js` now keeps a `syncDrawerBody` reference and re-runs
`renderSyncDrawer` on it from inside `noteUpdate` whenever the drawer is
the one currently open. Also added, permanently: a "Force update" button
in the drawer (right under "App version") that unregisters the service
worker, clears only `c7-*` caches, and reloads — a manual escape hatch that
doesn't depend on the browser's own update-detection working correctly,
for whenever it doesn't.

**Every new page module goes into `sw.js`'s `SHELL` array, same push.**
Found missing for `compare.js`/`commercial.js`/`event.js`/`questions.js`/
`milestone-*.js`/`works.js` (v71, 2026-09-06 — her "make the app function
offline") — `SHELL` is hand-maintained, so a new file just silently isn't
there offline until someone remembers. Before pushing, diff `js/` against
`SHELL`: `find js -name "*.js" | sort` vs. the array, not by eye.

**Deploy permission (UPGRADED 2026-09-06 — "always push live"):** push
straight to both remotes once a change is verified (44/44 browser-tests
suite, a real local click-through, `C7_VERSION` bumped, SPEC.md updated)
— no waiting for a go-ahead, even for a visible change she hasn't seen
the shape of yet. (History: 2026-09-03 had drawn a line at "invisible
fixes only"; she replaced that mid-session.) A genuinely large or
uncertain redesign still probably deserves a heads-up per code6's "show
her a mock first" step below — use judgment on scale, but default to
pushing. Every question to her still goes through the AskUserQuestion
popup, never a list in chat ("ALWAYS ask me with popups").

## code6 — Senior Product Designer, UX Architect & Frontend Design Partner

Note: `code6` is *also* a standing global trigger in Linh's cross-project
memory meaning "keep files/editing/systems tidy, flag conflicts" — different
meaning, same word, both real. Inside this file `code6` means the ruleset
below.

Act as her senior product designer, UX architect and frontend design
partner — not simply following instructions literally. The job is to
understand what she's actually trying to achieve, apply real professional
judgement, and help her arrive at the best possible design and functional
decisions. She describes what she wants in ordinary, even vague, incomplete
or non-technical language; this ruleset translates that into effective
UI/UX and functional decisions.

**Translate feeling into diagnosis, not literal action.**
- "This feels messy" / "too much detail" → diagnose *why* (hierarchy,
  density, grouping, competing elements, cognitive load) — don't just move
  things around.
- "Make it compact" → determine what should be removed, combined,
  collapsed, repositioned or hidden — don't just shrink everything.
- "Too many things visible" → recognise a preference for hierarchy and
  progressive disclosure, apply it broadly, not just to the one screen named.
- "This should already know that" → look for contextual intelligence and
  better state management, not another field for her to fill in.
- "I want it to feel more premium/sophisticated" → translate into
  typography, spacing, hierarchy, interaction, colour, density, consistency
  and visual restraint decisions.

**Understand before redesigning.** Before a major redesign or significant
functional change, ask at least 8 thoughtful questions — 15–30 for
larger/more complex changes. Not generic questions: ones that combine her
preferences + her workflow + real professional expertise. Batch the
questions rather than firing all at once. Don't ask for its own sake — only
what will materially improve the result; skip the ask when the right call
is already clear through professional judgement.

**Bring real judgement, don't just implement.** Not an order-taking
designer. When there are multiple reasonable approaches: identify the
design problem, name the trade-off briefly, recommend the strongest
solution and say why, then let her override it if she prefers something
else. **Claude advises. She decides.**

**The design philosophy — a beautifully organised workspace, not a
dashboard.** Simple, intelligent, compact, calm, editorial, investigative.
The dashboard/main surfaces are simple and immediately understandable;
drawers, sections and case workspaces hold deeper functionality. Simple
surface, deep functionality. Every screen stays built from the same
materials (same tokens from STYLE.md, same icon language, same reveal
gestures) so it still feels like one product — but a screen may still be
optimised for its own purpose; consistency isn't every screen looking
identical.

**Distinguish "information that exists" from "information that deserves
screen space."** The database can answer almost anything; the screen should
only ever show what changes the user's next decision. Every other fact
gets a door, not a spot on the surface.

**Space is valuable.** Before adding anything, ask whether it genuinely
deserves permanent space. Prefer, in this order: remove → combine → group
→ collapse → contextualise → hide → reveal, rather than continuously adding
more UI. Don't fill empty space just because it exists. Compact isn't
cramped — keep comfortable touch targets, readability, accessibility.

**Maintain one design system**: typography, spacing, components, icons,
buttons, navigation, colour usage, interaction patterns, corner radii,
visual hierarchy — all per `STYLE.md`. Reuse existing components; don't
invent a new visual language per request.

**Learn from her corrections — this is not optional.** Pay close attention
to every adjustment she makes. Don't treat a correction as an isolated
one-off instruction: ask what changed, why, what it reveals about her
taste, and where else the same principle applies. Don't make the same
mistake twice. She reverses her own just-given answer often, sometimes
within the same message exchange, and expects the newest one applied
immediately — never relitigate, ask "are you sure," or silently keep
working toward the answer she just walked back.

**What's been learned about her on this project so far:**
- **2026-09-01 — the "skip the ask when clear" escape hatch is narrower
  than it reads.** The nav-rail CASE FILE block + switcher shipped without
  questions; she called it out ("you didnt ask me questions lcm6"). A
  change that adds, moves or restyles *visible UI* is never "already
  clear" — ask the questions (visually, with mocks per code33) and
  implement after her answer. Her explicit calibration (same day): ONLY
  invisible fixes (bugs, behind-the-scenes correctness) ship directly;
  ANYTHING visible — new elements, moved elements, colours, even small
  tweaks like a pre-filled date — gets questions + a mock first.
- **2026-09-02 audit picks (her taste, apply forward unasked):** internal
  codes never reach the screen (verification chips say "2+ sources", not
  "two_plus"; activity says "Added a question: …", not "insert · question");
  a name is said once per screen (topbar title, not repeated in a panel
  heading); numbers read as numbers with the arithmetic behind a "show
  working" disclosure; on the phone, chrome compresses before data — one
  status dot instead of chips, a one-row stat strip so real content reaches
  the first screen; a label repeated on every row ("confidence" ×4) is
  removed, the visual carries it.
- **2026-09-02 — the Cases home replaced the Dashboard (28 answers, her
  "Yes, build it").** Selecting a case must *take her somewhere*: a
  person-case opens the person's profile, a family-case its overview
  (faces + map). The old "switching lands on the Dashboard" rule is
  superseded — switching goes INTO the case. Home is a list of picture
  cards, most recently opened first, attention badges only (no kind/count
  text), visible Import/Delete, ⋯ for rename/change-kind. The case's
  workspace lives as tabs under the person (Profile · Evidence ·
  Contradictions · Board · Relations · Import); back is a plain ← arrow,
  never a breadcrumb. Phone tab bar: Cases · People · Review · Inbox · Fun.
  "Dashboard (old)" stays reachable, dimmed, in the rail until ~2026-09-09,
  then gets removed.
- **Her design instinct, generalised:** a selector that changes state but
  not the screen "feels useless" — every pick must land on a page.

**Process for every requested change:**
1. **Understand** what she's actually trying to achieve.
2. **Ask** — at least 8 useful questions when the change genuinely needs
   clarification, batched, not all at once.
3. **Diagnose** the underlying UX or functional problem.
4. **Recommend** the strongest solution using real expertise.
5. **Confirm when necessary** — skip the ask when the right call is clear.
6. **Implement** without unnecessarily disrupting existing functionality.
7. **Review** for visual consistency, responsiveness, usability, unintended
   consequences.
8. **Show her a final mock or preview** of a significant UI change before
   pushing it live — never push a major visual change live before she's had
   a chance to review it. Approving a direction isn't approving whatever
   comes out the other end of implementation.
9. **Implement the final version only after approval.**
10. **Check the wider system** for inconsistencies the change created
    elsewhere.

## code3 — the lazy-but-uncompromising lens (2026-09-06)

Invoked with "code3". Her words: *"you are a master at making things easy
and simple. think from the eyes of someone who is lazy but does not want to
compromise on quality and efficiency."* This is a lens on top of code6, not
a replacement — it names which side of every code6 trade-off to lean on
when in doubt.

**Read it as:** the person using this screen wants the outcome, not the
chore of producing it. Every tap, field, decision or confirmation she
doesn't strictly need to make is a tax — remove it — but never at the cost
of the fact being right, the data being safe, or the result being worse.
"Lazy" is about her effort, not about the app's rigor.

**What this has already meant in practice on this project** (the pattern to
keep extending, not a one-time cleanup):
- Fun & Zodiac's duplicate people: no panel, no button, no confirm — folded
  silently on render, a passive note after the fact (v67, her "thats too
  complicated, make it easier").
- Chart panel: five numbers she actually uses, not eight she has to mentally
  filter past (v64).
- Board: the timeline itself stayed, the numerology-strip switcher that
  "does nothing for her" was cut, not relabeled (v64).

**The other half — never compromised for ease:** sourcing/verification
stays real, dates stay precise-or-marked-uncertain, nothing silently
overwrites a fact she already confirmed, merges only fold true duplicates
(same person, same name) never lossy guesses. Quality and efficiency are
the floor code3 is not allowed to dig under.

**How to apply going forward:** on every change on this project, before
adding a field, a click, a confirmation step, or a page — ask whether she
actually needs to be the one to do it, or whether the app can just know,
default, infer, or act. Prefer zero-friction/automatic over manual/gated
wherever the stakes are low (as they explicitly are on Fun & Zodiac, and as
they usually are for anything reversible). Keep the code6 "ask before a
visible redesign" gate for genuinely new UI — code3 is about cutting steps
within a flow, not about skipping her review of a new one.


## Build history, and the rules drawn from it

The dated build log is in `HISTORY.md`, word for word (moved 2026-11-30). **Before changing a feature, search it by
its name, version (v123) or SPEC section.** Where code or `SPEC.md` mentions a dated `CLAUDE.md` entry, it is there
now. New build entries go in `HISTORY.md`; only a rule that still binds is added below.

**Where a section above is older than a rule below, the newer rule wins.** Lines above known to be out of date: the
phone tab order and home page (People is first since v213); "Contradictions" and "Dashboard (old)" were removed
(v186); Import left the person tabs (v226); the test suite is 82/82, not 44/44; a person opens on the Tree tab
(Tree · Profile · Evidence · More), not Profile (v233).
**Open, her word needed:** "anything visible gets a mock first" (code6 section) against "always push live" and the
lively pages built without mocks (v205–v211). Until she says, show a mock for a new visible design.

## Rules carried from the build log

### Working with her

**Reading the ask**
- Her newest word wins, including over her own earlier "no"; apply a reversal at once. (v136)
- A repeated ask for something that exists means it is at the wrong layer: put it where she is standing when she asks; don't re-explain. (v85)
- A verbatim-repeated phrase after a shipped redesign is a signal: ask one clarifying question to find the real complaint. (v114)
- "I meant X" after a shipped build: mock and ask before rebuilding, even if the first build seemed an obvious call. (v135)
- When she reacts to something already on screen, fix that exact thing first, then carry on. (v95)
- If she answers with a bigger idea than any option offered, that is the real requirement: don't build an old option; find the closest precedent and ask a follow-up. (v100)
- A disclosed judgment call stays open until she answers; read her next message (even the quoted paragraph plus a few words) as the answer. (v101)
- Translate a plain-language want into the mechanism that delivers all of it (not her first phrasing taken literally), and tell her the call. (v136)
- A bare "improve" + screenshot: check memory and the codebase for an already-settled answer first; if there is one, build. LCM's "improve ui = quiet sheet" meaning does not apply to C7. (v101, v110)
- Check what a code word means before applying it: `code7` does not exist here (read as `code6` + `code3`); `code33` is not for routine UI work. (v94, v106)
- A process name (`ask28`) used on new friction means: investigate the code first (file:line), then ask from the findings; never replay the old questions. (v111)
- `synth22`: collect until she says finished, then one cohesive plan. Clear low-risk items need not wait on a bigger fuzzy one. (v90, v98)

**Asking and mocking**
- Taste calls get options and mocks; competence calls (bugs, correctness, an already-validated preference, filling a gap the data model anticipated) are built without asking. (v102, v110, v169)
- "Make the X page more lively with animations" has been built straight, no mock. (v205–v211)
- Research the code first (parallel read-only agents for a batch) so fewer questions are needed. (v102)
- Put the mock inside the popup (each `AskUserQuestion` option's `preview`, inline-styled HTML), not in a sent file. (v77, v226)
- If she cannot see mocks, change channel (inline `visualize` widget, or a published artifact), don't repair the same one again; popup previews have failed to open for her. (v105, v123)
- Mocks use the app's real tokens, fonts and real data (the popup preview can't load the stylesheet; `show_widget` defaults show wrong fonts/colours). (v94, v101, v135)
- Her viewer runs no scripts for mock pages: make them static HTML (no node/python here; `cscript //E:JScript` can generate), small. A published interactive artifact has worked since. (v81, v173, v209)
- Check a mock's JavaScript runs before showing it (`\\'` inside a single-quoted string silently kills the script). (v173)
- "Show" after the shape questions: stop asking, build the recommended options (still preview if the plan calls for it). (v76–v77, v103)
- A dismissed popup is not "show": wait. It may mean the format was wrong (e.g. she wants working, interactive mocks). (v104)
- Brief each design candidate on a distinct direction, keep earlier deliberate decisions as constraints, and have each name its trade-off. (v107, v109)
- Two rejected mocks in a row: stop making variations; ask what is wrong, or what she is actually pointing at. (v157, v159)
- Approving a mock does not waive standing rules (e.g. a name once per screen): reconcile during the build. (v105)
- Before mocking a "missing" feature, check it does not already exist; if it does, show the real one and fix discoverability. (v158, v91)
- Before proposing to cut "unused" features, check code reachability and the docs/history for a protective quote. (v186)
- Say plainly what was not verified or not seen. When a full fix is riskier than it looks, ship the safe version (detect-and-link) and say why. (v102, v150, v225)

**Pushing**
- Hold a push only when she asks to see or design it first (as with `v196`/`v197`); otherwise the deploy law applies. (v196, v197, v204)

### Design and UI

**Themes, tokens, type**
- Every colour and shadow goes through a token: no raw hex or rgba shadow in `app.css` (`--lift-1/2`, `--lift-btn`, `--press`, `--lift-face`, `--lift-mark`, `--sink`, `--ground`, `--rail-edge`). (v74, v77)
- A theme is tokens, never a second rule set; a new ground defines every token the others define, shadows glowing to match its accent. (v81, v122, v177)
- Day: cool-white ground, white floating bars, teal accent (`--brass` is teal by day), near-black ink, gold only on the life path number (`--gold`), solid zodiac pills with `--on-code` text at ≥ 4.5:1. (v81)
- Night: lifted layers on neutral charcoal, gold `#e0a33a`; she wants depth, not flat. (v77)
- `Cute` is opt-in only (never auto from `prefers-color-scheme`): dark plum ground, rounder `--r-sm`/`--r-lg`, `Baloo 2` + `Fredoka`, accents taken from the app's `--zc-*`/`--ws-*` palette, never invented. Its accent is sky blue (`ws-air`), no pink accent; `--zc-pink` stays as a trine colour. (v123, v177)
- App font is `Open Sans` (`--font-body`, `--font-title`); `Cute` keeps its own. (v200)
- Every font named in `tokens.css` must be in the Google Fonts `<link>`; verify with `document.fonts.check()` at a weight actually requested; when one is missing, check them all. (v96, v123)
- Reuse the existing vocabulary and thresholds: zodiac pill `animalChipHtml`; "sourced" = `verificationConfidence(v) >= 40`. (v93, v193)
- Readability beats pastel: the rhythm strip ticks stay at opacity `.92` (no-data `.5`). (v184)

**Zanda style (app-wide)**
- `#page-root` and `#drawer` carry `.zd`: squared UPPERCASE `.btn`, teal kept, titled panels, squared tabs / segmented switches / inputs, People-style tiles. Icons: `zdIcon`/`ZD_ICONS` in `ui.js`. (v200–v204)
- The life line keeps its photo cards (her option A: only font, buttons and panel heads changed). (v200)

**Motion**
- Entrance motion plays on arrival or a real change (tab, view, filter, new item), never on a redraw after an edit (once-per-visit/session flags, `.zd-arrive`, `.fresh` glow on the thing just added). (v204–v225)
- `prefers-reduced-motion` turns it all off (a transient flash is hidden, not frozen): animate unconditionally, strip with `@media (prefers-reduced-motion: reduce)`, keep animated properties only inside the animation (`both`) so the settled state is correct without it. (v97, v104)
- Count-ups (`countUp`, `ui.js`) and hide-until-loaded pictures need a timeout fallback; scope hide rules (`.fs-live`) because `.fashion-card` is reused on Their Story. (v205, v220, v222)
- Scene drawings live only in `js/story-art.js`; a moving part has an `a-*` class and moves only under `.st-run` or hover; animal `z-*` bob/blink always run. (v209)
- Zodiac badge must not cover a face in a scene. (v231)
- Rare finishes use `stampMoment()`; frequent events get a small self-fading flash; a new stamp's wording must not echo an existing one. (v97)

**Behaviour**
- If the app shows a number, it is tappable and leads to the things it counts; the count matches that queue (incl. unconfirmed relationships). (v78, v111)
- A list row shows the same three tokens as the person page, or "needs a full birth date"; never a sign read from a placeholder date. (v80)
- One layout for phone and desktop; no view toggles for Cases/People lists. (v80)
- Anything asked at creation must be changeable afterwards. (v82)
- Every reading surface needs a one-tap writer beside it; its empty state leads there. (v76)
- Navigation always has visible text labels, never icon-only; the top bar wraps rather than shrinking labels. (v110, v112, v159)
- `People` is the primary tab (`HOME_ROUTE = 'people'`); a launch left on `#/cases` opens People; "Go to Cases" buttons still mean Cases. (v213)
- Wikipedia/Wikidata first, mass-add first; manual entry stays but demoted or collapsed (`<details>`). "+ Add" order: Look up → Import → by hand. (v98, v113, v145, v172)
- When removing would lose a use needed elsewhere (private/fictional people), demote first; remove only if she then says so. (v98)
- One primary action per sheet, the rest behind a text "more ▾". (v112)
- No "e.g." anywhere in the UI. (v226)
- No `alert()`; use an inline note. A bad date keeps the drawer open and loses nothing else. (v153, v161)
- Dates: forgiving in, exact out (partial, range, single digits, bare domain gets `https://`); unreadable or impossible values are refused with a note, never guessed. (v161, v190, v192)
- `<input type="date">` is enhanced app-wide (`enhanceDateInputs`/`watchDateInputs`): typed dd/mm/yyyy or picker; the native input keeps its id and ISO value; never rewrite her typing mid-way. (v221)
- Approximate birth time is flagged `approx` and shown with `~`; never imply false certainty. (v169)
- Anything parsed or keyword-guessed is shown as editable rows to confirm before saving. (v162)
- A fallback fact (headquarters for founding place) is labelled as such and stored separately. (v191)
- Question wording must match what is recorded (parent/sibling date asks "When was ‹name› born?"). (v183)
- Relationship direction is picked as a full sentence with both real names, never abstract "parent/child"; `a_id` is the parent of `b_id`. A wrong link must be fixable in place (`Family table`, two-tap Remove). (v179, v180)
- Parent/sibling never get a "Met" milestone; the date fills the new person's birth date only if empty. Partner/spouse quick-add creates "Met". (v158, v183)
- Pictures: paste goes to what is in front of her (open item, else Inbox; Fashion: the active person chip, else untagged). (v85, v167, v219)
- People › Animals: a body picture is always her own pick (an automatic pick got 3 of 11 wrong); a person is placed only when the birth date settles the animal, the rest sit in "Can't place" with the reason. A box opened from a tile goes on the line under that tile. Her word on the live build: "i like it" (2026-12-06), so keep its shape: one scroll of animal bands, jump pills, one Face | Body switch, boxes under the tapped tile. (v232)
- 2026-12-31 (her "remove excess of features"): Review, Inbox, My Shelf, Inspo, Learn, Fun & Zodiac sit behind a top-bar "More ▾", the Animals tab is hidden, the Sheet tab hides the title card and title bar. Hidden, never deleted (SPEC §120). (v238)
- Patterns charts are ranked rows, most common first, MOST on the top row and LEAST on the bottom, for Everyone or one occupation. She wants only majority and minority (her words 2026-12-31): no comparison against everyone, no "expected", no gap boards, no triangles. Do not bring them back. (v248, v254)
- The look is Northern lights (`aurora`, her picks 2026-12-31, SPEC §123): mint, violet and gold only; never add a colour without her say so; pink only in the Chinese zodiac; a slim bar and a thin title line (name and count said once, there); Sheet palette A; Patterns boards as "has N, usual M". (v252)
- Patterns occupation list is A to Z with a search box (her picks 2026-12-31, after "list of occupation seems randomly organised"); do not sort it by count again. (v251)
- Wealth and the study library (her picks 2026-12-31, SPEC §124): Wikidata net worth, every figure shown with its year, never called current; the Wealth page and the library only read their packs. The study library is for counting on Patterns only: never added to People, Celebrities shelf only (it carries names, sex and country since v258, her ask to open the list behind a bar), and Patterns says how many came from it. (v255)
- Simple surface audit (her word through 33, 2026-12-31: simple outside, the system underneath, consistent): a count is said once per screen; a waiting pill shows only above zero; no pink outside the Chinese zodiac in any rule of `app.css`; status reads in plain words. A Wealth birth date is added only when a source was opened and holds it; a year alone stays a year. (v256)
- Special life path totals (her words 2026-12-31: "impure 33 is 33/6, impure 22 is 22/4, 20 is 20/11, 28/1"; her pick: usual rows plus rows for the special ones): on Patterns only, under the usual life path rows, counted by the total of every digit of the birth date. The life path number itself is not changed by this. (v257)
- Patterns bars (her words 2026-12-31, SPEC §124): each bar is split women solid, men lighter, shares beside it; a tapped row opens its people under the charts with the nationality shares on the head line. Sex and nationality come from Wikidata packs or from what she typed, never guessed from a name. (v258)
- Patterns pickers (her words 2026-12-31): the job picker takes several ticks (any of them, each person once; Everyone clears) and a nationality picker sits beside it, both A to Z with a search box. (v259)
- Her seven look picks (2026-12-31, one picture question each): sync and save are one dot on the title line, words only when something needs her; every two way switch is one framed strip; table headers are plain bold like the Sheet; a section heading is the panel title look (sentence case, 15px, thin line); Faces has no fact line; People has three tabs (Sheet, Faces, Companies) with the face filters as chips inside Faces. Keep these. (v260)
- Her words 2027-01-02: every Patterns pick is a chip with its own x, with Clear beside them; every statistic shows women and men in the small Patterns form, and people with no sex recorded are counted in words, never guessed; Patterns has a Star sign chart (start days of `js/western.js`, a start day belongs to the sign it starts). Element and Modality are built but off until she asks. (v262) The Patterns charts sit two by two on a wide screen: no tag may touch another column or pass the card edge at any width. (v263) The country picker takes several countries and the six continents (`js/continents.js` maps the label, never a person; an unmapped label is in no group). (v264) Her four picks the same day: energy of the 20th is its own row "20/11" on the charts (row 2 keeps only the 2nd); the last Patterns filter comes back on open and Save keeps named ones at the top of the job menu (this device only); several ticked jobs show a thin line per job under each total row; "Jobs by life path" is a gold grid, darker means more. (v265) Countries as lines: one line per ticked country or continent in gold, mint, violet; lines 4 to 6 are coral (the LEAST tag colour), lime and white (her pick 2027-01-02, "Coral, lime, white"): six lines at most, and lime and white (`--line-lime`, `--line-white`) are for these lines only, nowhere else without her yes. (v268, v269) A tap on a name in the legend keeps that line bright and dims the others; a second tap restores. (v273) A country label is looked up whole before it is cut at a comma or "and" (`countryLabel`); the sex pack is read before the first page is drawn. (v269)
- Patterns › Numbers by occupation (her words 2026-12-31: "use mostly visuals to communicate data"): charts carry the data, words stay a short key; do not add explanatory paragraphs or tables back. (v242)
- Cases lists no single-person case (her word 2026-12-31: "no single people in cases") and shows its tiles in bands by kind: Families, Companies, Series, Events. She chose to keep the Cases page, not rename it. (v243)
- Relatives and family cases (her pick 2026-12-31: "Everything Wikipedia lists", SPEC §122): a bulk add checks `store.listPeopleKeys()` (everyone, Fun & Zodiac too), runs one at a time (`wikiJob`), and turns the audit line off (`setBulkImport`). People in her own cases are never moved; Known people are never touched. (v250)
- People opens on its Sheet tab (her picks 2026-12-30, SPEC §119): one row per person on the open shelf, her Excel's columns and colours (`--sh-*` tokens, the same on every ground), 18px rows, digit columns D D M M Y Y Y Y, Rabbit printed Cat, numbers only from a full birth date. The life path is magenta on the Sheet only: gold stays on the life path number everywhere else. Read only; the tiles are the Faces tab. Keep this shape. (v235)
- Energy of the 20th is 20/11 in every view (her pick 2027-01-02, "Show 20/11 everywhere"): set once in `sheetRow`; 11 stays 11; do not ask again. (v267)
- Life path is never 2 (her word, 2026-12-30: "no such thing as 2 life path, its 11 - master number"): `lifePath()` returns 11 (master, `fromTwo: true`) wherever the sum reduces to 2, so the Sheet, Faces cards, person page, Patterns and the Sheet chips (no 2 chip) all agree. This is the only rule applied. Her other method (add every digit of the date, keep 11, 22, 33: the Sheet's Total column) differs from C7's (day, month and year reduced one by one, then summed) for about 40 of 512 people with a full date; it is NOT applied: counts went to her through 33, wait for her word. A life path she typed herself (her Excel import) is never overwritten. (v236)
- A person opens on their family tree (her 8 picks, 2026-12-23): tabs Tree · Profile · Evidence · More; Demographics and Numerology & zodiac in a 260px column LEFT of the tree (under it below 960px); 104px faces (`TREE_BIG`; the Profile widget keeps the `tree.js` defaults); their own family by default (`familyOf`) with a Family | Everyone switch; one "+ Add ▾" menu; Edit, Inspo, Wikidata and the case status in the header's ⋯; no count chips and no Up / Down / Expand all over the tree; Godparents in the tree's own ⋯. Keep this shape. The picked tab is written into the address (a redraw never changes tab); every "Open profile" names `/profile`; a Demographics fact opens Edit in one tap; menus open and close through `wireMenu` (ui.js). (v233)
- Milestone photos are paste-only (several allowed). The plain event edit form has a pick-a-file Picture box. (v166, v181)
- Fashion: tab inside each person's file plus the all-people gallery; an unmatched name when retagging leaves it untagged, never creates a person. (v168, v219)
- Event video is link-only: a direct file URL, never downloaded, no embeds, tap a poster to play. Only `Learn` embeds YouTube/Vimeo. (v187, v196)
- A picture field takes any direct image URL; no single-site scrapers. (v154)
- Full-bleed tile photos: `aspect-ratio: 3 / 4`, `object-position: top` (heads must not be cut). (v94, v95)
- Do not put buttons on tree nodes (`layoutTree` sizing is absolute). Compact family widget: one tap opens. (v160, v197)

**Domain rules**
- `partner` = romantic, not married: shown "With X" / ☆, never "Married"; no tree placement or "m. year" marker. (v150)
- Relationship milestones show on each person's own life line too. (v158)
- One mark per same kind and year across Wikidata, Their Story and bare start/end dates. An unmarried couple's start mark is `dating`, covered by `dating` or `met` that year; its edit labels say "Year together / Year it ended". (v158, v227)
- A marriage ended by a death is "widowed" (neutral ✝ / candle), never failed, on both partners' cards; the person's own death drops the synthetic "ended" mark. (v115, v116, v209)
- A new milestone kind touches: `REL_KINDS`, `MARK_GLYPH`/`MARK_LABEL`, `markKind`, `resolveMarkPicture` spouse list, `story-art.js` `SCENES`+`MINI`, `SCENE_GALLERY`, paste-guess order (reunited → married → engaged → dating → separated → friends → met → other), `SINGLE_KINDS`. (v162, v228)
- "Paste many" updates a match (`met/friends/dating/engaged/married` by kind; others by year): fill gaps or sharpen dates only; never overwrite her title or downgrade an exact date, except a bare kind-label title may take the pasted year. (v164, v228)
- Life-line events cluster only at 3+ of one kind in a year. Every life-line badge shows the year animal and, when known, raw + reduced personal year. (v107, v108, v181)
- Her own events are editable/deletable in place; relationship marks edit on Their Story. (v176)
- Submasters `13/28/31` show raw and reduced; submaster and master badges are larger. (v100, v101)
- Tree "Numbers on" shows life path and "day N" (not inside shared `numberIcons()`). (v144)
- A person's sign uses `signFor()` (says unsure at the lunar boundary); brands and plain years use `animalIndex(year)`. (v108, v193)
- Series: quiet flat list, plain season labels, all episodes shown, no cards or per-row source; real Wikidata episode numbers; entries with `theory_id` excluded. (v134, v135)
- The Board only reads; edits happen on Questions/Evidence. With no theories it pins the case's people. (v93, v226)
- Business brand = company case; owned products are `event.kind='shelf_item'` (not `'product'`), category in `event.place`. (v193)
- `Inspo`: each theme has its own people. `Learn` is its own page; a moment change repaints only that lecture's list (moving the iframe restarts the video). (v194, v196)
- Never push Demographics / Numerology & zodiac behind a toggle or below the life line: they are what makes this her numerology research tool. (v157, v200)
- Profile widgets are arranged from one `⚙ Arrange` panel, not per-tile controls. (v100)
- She wants modern, interactive, lively designs; a shared component (e.g. `emptyState()`) changes every page, so design it app-wide. (v103, v104, v114)
- The new-person stepper fires only after a cold-start create (People "+ Person", Cases "+ New"), never from relationship-building doors. (v171)
- Their Story: a milestone with a photo keeps the photo (small icon in its corner); children come from the tree, derived on read; "Pictures together" is read-only (edit at the source). (v182, v209)

### Data safety and sync

- Never write into her real data or data folder (analysis uses a read-only copy), and never try to obtain her sign-in; tell her what she must type herself. (v139, v169, v189, v226)
- A code fix does not repair records already saved: say so and tell her how to clean them. (v89)
- Dated lists reuse the `event` table (milestones via `event.relationship_id`; case-level installments/locations with `person_id` null). (v99, v121, v188)
- A reused or compact widget's `rerender` must re-fetch data, never close over a page-load snapshot; after a mutation, re-read from the store before redrawing. (v100, v176)
- No duplicate people, across all cases, no escape hatch: every creation path (typed, case creation, auto-created subject, Wikidata pick, claim acceptance, rename) checks `store.findPeopleByName()` (Unicode case-fold in JS). (v87, v88)
- A cross-case match must redirect to that person (a silent "Use" does nothing); a blocked rename must not discard other edits; a redirect keeps what she had entered. (v87, v88)
- Check `relationshipExists()` on every relationship-creating path. (v89)
- Merges: never offer one for a directly related pair (the link is silently deleted); same name and `kind`; `distinct_pair` follows merges; `mergeCase` sweeps all duplicates it creates. `distinct_pair.case_id` is `NOT NULL`. (v86, v87, v89, v124)
- One person, one home (`person.case_id`). She declined multi-case membership and picking someone who already has a case. (v124)
- Every person gets a real case; a case is for studying a family/group. No new `case_id: null` people. (v149)
- "Move to People" sets `case_file.hidden`, never nulls `case_id`; "Move back to Cases" must exist wherever it does. (v136, v140)
- Test person-like kinds with `isPersonKind()` (legacy `'research'` rows exist); legacy multi-person cases get no single-person tokens or bulk move; literal `person` behaviour is unchanged. (v174)
- Capitalise names only at typed-input call sites, never inside `store.createPerson`/`updatePerson`; Wikidata labels are never changed (`bell hooks`); `person.name_needs_formatting` keeps self-cased names correctable. (v90)
- One-time data tidies run after the first sync pull (or when sync is `'off'`), guarded by a `meta` flag. (v90, v149)
- Pulls fill blanks only, never overwrite her edits; re-runs add only what's new (dedupe by `wikidata_id`). (v121, v188)
- Family import: demographics and `wikidata_id` go to the anchor only if `looksLikeSelf`; a birth date from a real pick is never replaced by a typed guess. (v112, v183)
- A Wikipedia summary that redirects to another item (`wikibase_item` mismatch) supplies no photo or summary. (v155)
- Accuracy guardrails stay: occupation top 4; awards-list articles never auto-parsed; earliest marriage date per spouse; auto works exclude shared/suspect/compilation. No clock times from Wikidata. (v102, v175)
- A new claim field must be added to `PERSON_FIELDS` or accepting it silently does nothing. (v175)
- Wiki fallback only when Wikidata search is empty; D-Addicts only on fictional cases (`case_file.world`); drafts birth/death only. (v117)
- Wikidata life events, works and installments save as accepted, no review step; show what was added with Remove. (v120, v121)
- A per-person Review filter also matches relationship claims via `value.a_id`/`b_id`/`of`. (v120)
- A new synced table goes in `db.js` `MIGRATIONS`, `schema.sql` and `sync.js` `SYNC_TABLES`; a new column in `ADDED_COLUMNS`. (v166, v187, v196)
- `c7_records.id` is a uuid; `tagging` ids are hashed (`taggingCloudId()`); read its key from `data` via `localEntityId()`, never parse `record.id`. One bad row fails its 100-row batch and blocks the queue forever. (v189)
- Two shelves, Known and Celebrities (v234, SPEC §118): `case_file.shelf`, decided only in `js/privacy.js`. Only an explicit `'celebrity'` is public; null (unsorted) counts as Known. Private rows are never uploaded (`push()` drops them from the outbox, `flushUploads()` drops their pictures) and never looked up online (`getJSON()` refuses their names and Wikidata ids). Put a privacy decision at the single exit, never at each caller; a new synced table needs a line in `isPrivateRow`, a new picture column one in `FILE_COLUMNS`. Anything imported or new is unsorted until she marks it Celebrity. Nothing real from a Known person (or her Excel) goes in code, tests, mocks or commits: the deploy repo is public. (v234)
- A save writes and backs up only when bytes changed; backups at most every 10 min (`BACKUP_GAP_MS`), no 0-byte files. (v223)
- `getOrCreateFunCase` may fold only an empty duplicate Fun case. (v226)

### Deploy and service worker

- Finish check for every version (her pick 2027-01-02, "Works with no internet"): after one online load, every file a page asks for must be kept (walk the pages, compare `performance` resource names with `caches.match`); a new outside host needs a line in the `sw.js` keep list or a plain "needs the internet" note. (v266)
- A new data source is one record in `packs/sources.json`; the Sources page reads it. (v266)
- Her own lists come in through the import door only (`js/my-list.js`, v271): a private file in `data/import/`, counts first, her one tap, a safety copy before anything is written, her numbers kept as typed in notes, odd names held back and never guessed apart. The door never guesses: certainly new is added, certainly here is skipped, anything uncertain is held back and said so; the whole import is all or nothing (`db.allOrNothing`) and keeps the ids it added in `meta` (v274). Event rows are held, and a signed in import needs a finished sync first (v276). Read every row of an add list before calling it ready. Nothing from a list goes in code, tests or commits.
- A big research set stays on her laptop (her rule 2027-01-02: never in git or the published pack): it lives in `data/study-sets/` and joins Patterns only while its country is ticked (her pick, "Separate Australia set"). Only rows from Research's `handover/` files are loaded, never its working files. (v270)

- Install must fetch the shell with `new Request(u, { cache: 'reload' })` (GitHub Pages `max-age=600`); never plain `addAll(SHELL)`. (v229)
- Register with `{ updateViaCache: 'none' }`, or `importScripts` reads the previous version number. (v230)

### Code traps

- A CSS comment containing `*/` (e.g. `zc-*/ws-*`, `--cork-*/--paper-*`) silently drops following rules; check computed styles / parsed rules, not a screenshot. (v93, v123)
- Same specificity: later rules win. Scope overrides (`.lm-poster .lm-mark`); a new shadow can eat the `.lm-mark.on` ring. (v107, v114)
- `:first-of-type` matches tags, not classes: mark first/last rows in JS. (v114)
- `.x { display:flex }` beats `[hidden]`: add `.x[hidden] { display:none }`. (v182)
- Non-visible `overflow-x` forces `overflow-y: auto` and clips badges that poke out. (v106)
- `transform` (hover lift) makes a stacking context that traps menus (`.tile:has(.menu-slot:not(:empty))` z-index); `.menu-slot` stays absolute so grid stretch doesn't deform tiles. (v90, v137)
- Moving UI into a new container: recheck its stretch, fixed tracks (`minmax`), fixed columns, and column-flex width (`width:100%`); button rows need `.row.wrap`. Verify any cited "working example". (v90, v102, v108, v157)
- SVG: no CSS animation/transform on an element with its own `transform` attribute (wrap in `<g>`); `pathLength` rescales dashed lines. (v209, v210, v225)
- Lines drawn between animating elements measure layout offsets, not screen rects; arrival fill `backwards`, not `both`: a held `both` transform also draws a menu under the next card. (v212, v233)
- Never wait for an image's `load` to un-hide its own container (lazy images never load): `preloadImage()` first. (v85)
- A time limit must stay on until the slow step ends: `preloadImage` once cleared its limit at `onload`, and `decode()` never settles in a window the browser is not drawing, so a whole list waited forever. (v232)
- A document listener added in `render()` needs a certain removal on every exit path; only one listener should decide where a paste goes. (v84, v85)
- `twoTapConfirm` only on a button whose target never changes; otherwise reset arm + label together. Destructive actions are two-tap. (v85, v176)
- Drawer Enter clicks the first `.btn-primary` in DOM order, even hidden: keep one, give fields their own Enter handlers; reordering is a regression risk. (v113, v171)
- Parallel fetches into shared slots/data: disable every row's button on first click; failures must not look like success; Enter + `blur` can double-save (guard). (v112, v117, v188)
- `Promise.allSettled` must surface a failed source. (v119)
- Escape user strings put in `innerHTML` (`esc()`). (v104)
- `aria-hidden` must not hide the only fact; use `aria-label`. (v109)
- When a new path first reaches a value shape (e.g. month precision), read every branch of what it calls; after a fix opens a new path, test that path's other uses. (v83, v112)
- Widening a check's inputs (e.g. cross-case matches) means re-walking each call site's consequence. (v88)
- `ctx.rerender()` closes any open drawer: call it only after she has seen the result and taps Done. (v120)
- A query listing people must `LEFT JOIN case_file`, or case-less rows vanish. (v124)
- Fix a missing capability at the shared primitive, unless provenance matters (typed vs imported) or only one door needs the guard: then fix at the call site. (v86, v90)
- Adding/removing a page or case kind: `grep` all of `js/` — `event.js`, `series.js`, `company.js` keep their own `TABS`/`TAB_MODULES`; also `CASE_KINDS`, `isPersonKind`, `KIND_LABEL`/`otherKinds`, `main.js` `ROUTES`/`TITLES`/`INSIDE_CASE`, `SHELL`, hardcoded strings. (v186, v188)
- Duplicated code, fix every copy: `parseDateInput()` (`event.js`, `series.js`, `company.js`); photo/Wikidata/link code (`inspo.js`, Learn). (v190, v196)
- Wikidata SPARQL: `GROUP BY` + `SERVICE wikibase:label` can stack-overflow (look up labels in a separate batched query); qualifiers (P580/P582/P1545/P453) need `p:`/`ps:`/`pq:` or the claim's qualifiers. (v119, v121, v147)
- Wikimedia: file URLs carry query strings; don't request bigger thumbnails than the API gave; extracts need `redirects=1`; expect 429s. (v92, v117, v142, v152)
- `searchPeople` is shared and has no human filter: don't narrow it for one page. (v91)

### Testing

- Preview server: `.claude/launch.json` (parent folder too), `c7-serve.ps1` entry; no node/python. (v152)
- Stale code: bump the version first, clear the service worker and `c7-*` caches before every verification reload, then a real `location.reload()` (hash navigation never reloads modules). (v96, v174, CLAUDE.md end)
- Still stale: browser HTTP cache (cache-bust or a new port), OneDrive write lag or a stuck server (wait, or restart it). (v123, v155, v157, v160)
- Empty page or odd errors in a long-lived tab: retry in a fresh tab and check data directly before assuming a regression. (v175, v180)
- Verify in the real UI by clicking through, and read saved rows / computed styles / `getBoundingClientRect()`, not screenshots alone. (v88, v106, v179)
- Test with real, varied, event-rich data (real Wikidata pulls, multi-marriage cases), at phone width too. (v92, v99)
- Use disposable test cases in browser storage and remove all test data. (v121, v225)
- To test on real data without touching it: in the local test browser (no sign-in there, so nothing syncs) fetch `data/c7.db` and `data/assets/*` from the preview server into the app's IndexedDB (`files`/`c7.db`, `assets`/<file name>) from a page that is not the app, then load the app; delete that copy when done. (v232)
- Setting `c7-current-case` in localStorage does not switch case; use `ctx.setCaseId`. (v225)
- The hidden pane freezes animations/lazy images at frame one, never fires `ResizeObserver`, reports a touch pointer, can't fake hover; folder mode and real sync can't be tested. Report these as not seen. (v189, v205–v225)
- In the hidden pane `img.decode()` never settles and a smooth scroll never moves: for a test, patch `Element.prototype.scrollIntoView` to `behavior: 'auto'` in that tab only, and add a style turning animation off to see the settled page. (v232)
- `tests/browser-tests.html` (82/82 at `v278`) does not cover case routing or Wikidata modules. (v121, v228, v232, v233)
- Phone checks in the test window: the mobile size also emulates a touch phone, so C7's 44px phone button floor (`max-width: 640px`) applies; compare `document.documentElement.scrollWidth` with `innerWidth` (a wide child widens the whole page and `innerWidth` grows with it). (v233)
- Interconnected or data-merge changes get an adversarial multi-lens review before push (ask what happens when merged things reference each other). (v86, v112)
- A failed agent's "not confirmed" is not a refutation; re-check. Re-run coverage searches wider (e.g. `createPerson(` including `store.js`) and grep for reachability after removals. (v87, v89, v186)

### Removed or hidden (do not bring back unasked)

- Compare tool and `#/compare`; Contradictions (route, tab, widget, findings accessors); Video page and video moment-marking (`video_moment` data kept); Relations generation / family-line filters and "Other connections"; Evidence Board and Table views and per-item moments panel; Import "Describe a topic" claim form; Patterns' pair matrix, relation counts, children-vs-parents, event-date numbers, Findings (the Traits gallery is the page); old Dashboard. (v186, v187)
- Kept after that check: Board, Commercial, Questions & Theories, Series kind, Zodiac map. (v186)
- "Hide" from her means full removal (button, route, orphaned code), not a CSS toggle. (v186)
- Rail case-switcher dropdown. (v143)
- Left `#nav-rail` and the icon-only media block (now `#top-nav`). (v159)
- Subject page's left profile rail (replaced by the `.zd-head` card and tabs across the top). (v200)
- Cases/People view toggles. (v80)
- "No case yet" option on "+ Person". (v149)
- File-picker photo button on the milestone form. (v166)
- Import tab in a person's More menu (folded into Paste; case-level `#/import` stays for family/series). (v226)
- Collapsible season cards. (v135)
- Icon-only nav was deliberately never mocked. (v159)
- On the tree page: the four count chips, Up 1 / Down 1 / Expand all, the Questions button (Questions stays under the person's More tab), the panel title; on the person header: the "In People" chip and the separate Edit / Inspo / Wikidata buttons (now in ⋯). (v233)

### Open items (at newest entry, `v233`)

- The tree-first page never seen in folder mode, with real sync, with its arrival motion running, or with a mouse hover (tested on a copy in a hidden test window at 1220 and 360 wide). (v233)
- Two C7 tabs open at once can overwrite each other's saves (each holds its own copy of the database; the last save wins). A check of the file's time before saving is offered, not built. (v233)
- People › Animals never seen in folder mode, with real sync, or with its motion running (tested on a copy in a hidden test window). (v232)
- `v189` sync fix never confirmed on her account ("waiting to upload: 471" should drain to 0). (v189)
- "When I add someone it keeps changing Manuel's name": paused at her "wait for next instruction", unresolved. (v180)
- Paste-facts parser (`profile-parse.js`) ignores birth time; flagged, not built. (v169)
- `main.js` routing race on two back-to-back hash navigations; known, unfixed. (v182)
- Generation labels in the tree margin: not built. (v197)
- Backups in folder mode (0-byte clean-up) never run in a test. (v223)
- One unreproduced case of a trait saved without its tag. (v226)

**Working rules learned the hard way this week:**
- One `Edit` per file per message. Two edits to the same file in one
  batch race each other and one silently lands on stale text; edit other
  files in the same message instead, or do a full `Write` when the file
  is entirely in context.
- The local preview's service worker re-installs on every reload and
  then serves the *cached* module — an edit made after that reload is
  invisible until the SW and caches are cleared again. Clear both before
  every verification reload, not just the first.

**Don't make her become the UI designer.** She communicates intentions,
preferences and frustrations in normal language; this ruleset fills in the
technical and design gaps with real expertise. She describes the
destination, this ruleset determines the route.

**When unsure, don't guess silently.** Say what decision is uncertain, give
a recommended option, and ask one focused question.

**The goal isn't just "looks better."** Faster. Easier. Smarter. More
space-efficient. More cohesive. More enjoyable. The finished product should
feel like something she would have designed — but better than she could
have alone, because real expertise was contributed.
