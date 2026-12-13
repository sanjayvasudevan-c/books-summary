# Library Navigator: handoff for the next Claude session

Read this file first. It says what the project is, what is done, what to do next, and the rules to follow.
Everything else in `docs/handoff/` is reference material this file points to.

## 1. What this project is

"Library Navigator" is a college library app (CIT, Chennai) that is being grown into a **digital knowledge app**.
Students find books on a 3D map, borrow by scanning QR codes, and (planned) get search, roadmaps, reels,
club content, a dashboard and an AI librarian. Librarians approve loans, reshelve books and manage content
from an admin side. The owner wants to run it with **no code edits**: reels, podcasts, articles, roadmaps,
books and clubs are managed from an admin page.

Stack: Expo / React Native + NativeWind (Tailwind), Firebase Auth + Firestore + Storage,
FastAPI (backend, planned for Cloud Run, scale to zero), Python import scripts.

Repo: `sanjayvasudevan-c/books-summary`, working branch `sanjay-code/bold-hypatia-gvqf84`.
The app is in `library-app/`. The rest of the repo is the book-summary dataset
(`books/`, `data/`, `scripts/`, root `*.md`); **do not modify those** unless the owner asks.
Real catalog data: `data/CIT_Library_Organized.xlsx` (4,223 titles, 22,840 copies, 18 departments),
`data/titles.csv`, `data/books.json` (only about 116 titles have summaries so far).

## 2. Owner rules (non-negotiable)

1. **Keep the existing frontend look and flow unchanged.** New features get a deliberately plain,
   simple UI so the owner can see how things work. The real UI design comes later.
2. **Mock/emulator data only for now.** Nothing runs against a real Firebase project. Real data
   (the real register, real shelf layout) is loaded only after the frontend design is settled.
   The import and placement scripts must refuse to write anywhere but the emulator unless an explicit flag is given; never pass it.
3. **Mobile-light and cheap to run.** Small bundle, lazy-loaded screens, no heavy libraries,
   packs instead of whole-collection reads (see section 6), Cloud Run scaled to zero.
4. **No-code content operations.** Anything the owner will update (reels, podcasts, articles, roadmaps,
   Tech Weekly, books, clubs) needs an admin screen, validation, preview and publish/unpublish.
5. **No student editors.** The owner's team runs everything. Assistant chats are NOT stored (no logs).
6. Push to GitHub after **every completed task** (see section 7).
7. Code style: functional components and hooks only; styling only with NativeWind classes; no `StyleSheet.create`.

## 3. Status

| Phase | What | State |
|---|---|---|
| P0 | Hardening: dev-login flag + release guard, FastAPI auth/CORS, Jest/emulator test baseline, split of `AdminCatalogScreen` and `Map3DView` | DONE, pushed |
| V1 | Firestore/Storage rules from one template, role custom claim, `set_admin.py`, borrower data moved to `bookCustody`, lending bug fixes, CI moved to repo root | DONE, pushed |
| V2 | Real catalog import (accession-number copy ids), versioned gzipped packs + manifest, on-device cache, paged admin catalog, reviews moved to `titles/{id}/reviews`, printable QR label sheet | DONE, pushed |
| V3 | Shelf memory and smart placement (allocator, first-placement CSV, reshelve/add-book integration, learned model, shelf audit) | DONE, pushed (14 tasks, HEAD 2eca5c0). Real-register placement on the emulator: 100% of 22,840 copies placed, but 14.1% spill to another section because the assumed 17-bay geometry is too small (suggested bays: ME 26, CE 23, EC 20, CS 13 each, PH 14, REF 11). Geometry and the department table are defaults awaiting the owner (`seed/shelf-config.json`). |
| V4 | Admin content engine (generic CMS), books.json content import, topics and tagging, club accounts, settings | DONE, pushed (19 tasks, HEAD recorded in `ledgers/V4.md`). One field-spec engine shared by TS and Python (same fixtures), roles `editor`/`club_owner`, publish/unpublish/schedule/rollback (last 5), CSV/JSON/books.json/register import, sample removal, 364-topic vocabulary with a rule tagger (file-only hook for a later model batch), settings, team, packs screens. Real data: catalog pack 461,551 B raw / 136,109 B gz (was 123,888 gz, +9.9% for the topics column), content 122,651 gz, chapters 16,859 gz, topics 6,467 gz; 115 of 116 books.json entries imported (49 published, 66 approved from review, 1 not in catalog); 3,683 of 4,223 titles tagged. App entry chunk +5,036 B (+0.22%), CMS screens are a separate 113,674 B lazy chunk. Only visible change: one "Content & settings" row in the admin profile tab (2 snapshots grew by that row, 0 deletions). |
| V5 | Explore entry, search (on-device pack search), title info screen | MERGED (integration phase, partial). Explore, on-device MiniSearch over the catalog pack, title info with summary, topics and chapters from the V4 content/chapters/topics packs (coverage line when absent), lazy-loaded. Missing: ISBN search (needs an isbn13 pack column), topic aliases, chapter/stage/post/reel search, search-miss insights, similar rail, slot highlight on the map. See `ledgers/V5.md` and `ledgers/INTEGRATION.md`. |
| V6 | Club hub (articles, podcasts, events) and Tech Weekly (weekly draft, admin publishes), with mock seed | MERGED on `claude/integration-lanes` (lane gates before merge: Jest 618, pytest 469; merged-branch gates in `ledgers/INTEGRATION-LANES.md`). Mock note writer only; the weekly job (`/internal/jobs/weekly`) is built. See `ledgers/V6.md` |
| V7 | Reels with soft ambient sound, with 5 to 10 mock reels | MERGED on `claude/integration-lanes` (was `claude/v7-finish`). Student pager with 10 card types, sessions of 10, quiet hours, muted sound, no XP for views, 10 mock reels from books.json, 4 generated loops with an emulator upload script, "Generate from book" helper, reel search kind. `seed/content/v0-standins` no longer exists. Not done: `GenerateFromBook` is mounted nowhere (V7 follow-up), reel search kind has no caller yet. See `ledgers/V7.md`. |
| V8 | Roadmaps with book suggestions, gap detection, custom stages, book requests, 3 mock roadmaps | MERGED on `claude/integration-lanes` (was `claude/v8-finish`). Suggest engine, 3 mock roadmaps (real Title_IDs), nightly recompute, custom-stage and requests/insights API with abuse caps, student Roadmaps and My requests screens (lazy), admin Book requests and Insights screens, roadmap stages searchable, `requestVoters` rule, `bookRequests (status, voteCount desc)` index. bookRequests are created only through `POST /v1/requests` (client create rule closed on `claude/integration-fixes`). Gaps: requester uid linkage (see `ledgers/INTEGRATION-LANES.md` M2), lane search kinds are not rendered until the search upgrade. See `ledgers/V8.md`. |
| V9 | Local assistant: extractive, key-free, no chat storage (design `04-v9-local-assistant.md`, revision section 10) | MERGED on `claude/integration-lanes` (was `claude/v9-local-bot`). BM25 + pure-Python intent baseline gated in CI (123 golden questions); fine-tuned MiniLM (ONNX int8) pipeline written but weights NOT TRAINED here (Hugging Face weight download refused by the sandbox network). See `ledgers/V9.md`. |
| V10 | Fun dashboard (XP, weekly streaks, badges, recap, opt-in top-readers board) | MERGED, loans-only subset (integration phase). Level, streak, badges, last-week recap, opt-in board, nightly stats job, push/email preference switches. Missing: XP from reviews, stages and reels, streak freeze, goals, recap push, polyglot by topic. See `ledgers/V10.md`. |
| V11 | Library ops: renew once, due and overdue reminders, push, email | MERGED (integration phase). Renew is one Firestore transaction (concurrent-renew emulator test), loan rules editable in Content, Settings, morning/nightly scheduler jobs (3 budgeted jobs, publish-due folded in), in-app notices, push token registration, push/email switches. Not done: `eas init` + FCM + dev build, Brevo account, deploying the `notifications(uid, createdAt desc)` index, deep link on push tap. See `ledgers/V11.md` and `ledgers/INTEGRATION.md`. |
| Test console + sample data | One dev-only screen to try every feature on emulator data | DONE (see `ledgers/CONSOLE.md`). Opened by one "Try features" button on the student map and one "Test console" row in the admin profile tab, only when `EXPO_PUBLIC_TEST_CONSOLE=true` in a development/preview `__DEV__` build (`app.config.ts` refuses to build production with it). Identity switcher (5 seeded accounts), load/clear sample data (real catalog, placement, books.json summaries, mock CMS content, demo loans in every state), run morning/nightly/publish-due, registry-generated feature list with Open buttons, health checks. Backend routes `/v1/dev/*` exist only with `APP_ENV=dev` + emulator + admin. |
| Scaffold for parallel lanes | Rows, placeholder routes, search-kind registries, seed folder, marked sections | DONE. See section 7a. ExploreHome has rows for Reels, Roadmaps, Clubs, Tech Weekly, My requests, Ask the librarian that open "Coming in phase X" screens. |
| Later | ISBN auto-fill and covers, review helpful-votes and moderation, digital PDFs/e-books, optional embeddings | TODO |

Critical path: V1 > V2 > (V3 || V4) > V5 > (V6 || V7 || V8) > V9 > V10. Full scope, data model and
file-level change lists for every phase are in `design/03-integration-v2-MASTER.md` (**the master design**).
Where it contradicts the two earlier designs, the master wins (its section 0.2 lists the changes C1 to C16).

## 4. Where everything is

```
docs/handoff/
  HANDOFF.md                      this file
  design/01-core-architecture.md  first architecture (rules, identity, backend)
  design/02-knowledge-hub.md      knowledge hub vision (reels, roadmaps, search, assistant...)
  design/03-integration-v2-MASTER.md   FINAL merged design and phase list  <- read this
  plans/P0.md, V1.md, V2.md, V3.md, V4.md, INTEGRATION.md, CONSOLE.md    the task-by-task plans that were executed (use as the template)
  ledgers/V1.md, V2.md, V3.md, V4.md, V5.md, V6.md, V7.md, V8.md, V9.md, V10.md, V11.md, INTEGRATION.md, INTEGRATION-LANES.md (V6 to V9 merge, review, fixes), CONSOLE.md     what was actually done per task, rulings, measured numbers, caveats
  projection.md                   timeline, human-only work, running cost, risks, what to cut
frontend/                         Expo app (src/screens, src/components, src/services, src/config, src/types)
backend/                          FastAPI (app/), scripts/ (import_catalog, seed_placement, set_admin, seed_emulator), tests/
functions/                        optional beforeUserCreated guard (Identity Platform)
scripts/build-rules.cjs           renders firestore.rules / storage.rules from *.tmpl (generated files are gitignored)
seed/                             editable seed config (shelf-config.json), topics/topics.csv (vocabulary), fixtures (cms-valid/invalid, cms-content mock seeds)
infra/README.md                   deploy notes: Cloud Run, Scheduler, rules rollout, owner steps
```

## 5. How to run the checks (all on emulators; there is no real project)

From `library-app/frontend`:

```
npm install
npm test                 # jest unit and snapshot tests (9 admin snapshots must stay unchanged)
npm run typecheck        # tsc --noEmit
npm run test:rules       # Firestore rules on the emulator
npm run test:rules:storage
npm run test:emulator    # lending / shelf / catalog transactions + the read-budget gate (--runInBand). Needs PACK_PYTHON=<venv python> (or PYTHON); the read-budget suite FAILS, not skips, without it
npm run test:import:emulator   # needs PYTHON=<path to a venv python> if `python` is not on PATH
```

From `library-app/backend`: `pytest` (a Python venv with `requirements.txt` plus test deps; emulator-marked tests are skipped unless run through `test:import:emulator`).
The emulators need Java and a one-time jar download. CI is `.github/workflows/library-app-ci.yml` at the repo root (it has never run on GitHub yet).

## 5a. How to try everything (test console, emulator data only)

Four terminals, all from `library-app/` (use your venv python where `python` is not on PATH, e.g. `PYTHON=/path/to/venv/bin/python`):

```
# 1. emulators (needs Java); first build the rules once
cd frontend && COLLEGE_DOMAIN=college.edu npm run rules:build
npx firebase emulators:start --only firestore,auth,storage --project demo-library

# 2. load the sample data once (about 2 minutes: accounts, real catalog, placement, summaries, mock content, packs, demo loans)
cd frontend && npm run seed:samples

# 3. the API in dev mode (the console routes exist only with APP_ENV=dev and the emulator variables)
cd backend && APP_ENV=dev COLLEGE_DOMAIN=college.edu GCLOUD_PROJECT=demo-library FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 PACKS_BUCKET=demo-library.appspot.com \
  python -m uvicorn main:app --port 8000

# 4. the app on the web
cd frontend && EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN=true EXPO_PUBLIC_TEST_CONSOLE=true \
  EXPO_PUBLIC_USE_EMULATORS=true EXPO_PUBLIC_COLLEGE_DOMAIN=college.edu EXPO_PUBLIC_BACKEND_URL=http://localhost:8000 npx expo start --web
```

Log in with the Sign In tab (email, password): student `raghu@college.edu` / `student123`, second student `ananya@college.edu` / `student123`,
admin `librarian@college.edu` / `admin123`, editor `editor@college.edu` / `editor123`, club owner `club@college.edu` / `club123` (club `sample-tech-circle`).
Students open the console with "Try features" (top right under Explore); the admin opens "Test console" in the Profile tab. In the console: switch identity,
Load or Clear sample data (admin only), run the morning job (sends the due-soon and overdue notices of the demo loans) and the nightly job (stats), open any feature, run the health checks.
Editors and club owners land on the content screens (no console there): log out to switch again. The loader can be re-run any time (`npm run seed:samples`, or `-- --steps loans`, or `-- --clear`) and is idempotent; Clear removes only data tagged sample.
Mock content for later phases is added in `seed/content/` (section 7a) and appears in the console loader automatically.

## 6. Design decisions you must not undo

- **Packs, not collections.** The app reads one manifest plus versioned gzipped content packs (catalog pack is about 124 KB gzipped), and availability on demand from per-department docs. A cold open measured 6 reads, a warm one 5. A regression to whole-collection reads would cost hundreds of dollars a month. The open-path read budget test must stay green.
- **Copy ids use accession numbers.** QR payloads follow the accession format; old demo ids still scan until purged (`--purge-demo` is explicit, never default).
- **Roles come from the `role` custom claim only**, set by the admin-only route or `set_admin.py`. Never writable from the client. Borrower identity lives in the admin-only `bookCustody` collection.
- **Rules are generated** from `firestore.rules.tmpl` and `storage.rules.tmpl` with the college domain from `COLLEGE_DOMAIN`. Every collection needs allow and deny tests, and the guard test fails if a rules block has none.
- **Content is admin-only in Firestore and students read published packs.** One generic CMS engine (field spec to form, client plus server validation, preview, publish/unpublish, schedule, rollback to last 5 versions, CSV/JSON bulk import, one-click removal of sample content).
- **Shelf allocation is deterministic and explainable**, with memory (copy and title location history, learned department pattern, call-number ranges). Rule changes are only suggested to the admin, never auto-applied. Reference copies and full slots are hard limits.
- **Assistant (V9):** key-free and extractive (BM25 plus an intent baseline, no LLM call, no API key); drops any citation not in the retrieved context; availability answers state the catalog count, not live loans; no chats stored. An LLM is only an optional, later `ModelPort` and needs an owner decision first.
- **Reels:** healthy-use limits (sessions of 10, at most 3 a day, quiet hours), XP for actions never for views, soft synthesized ambient loops (about 100 KB each, muted by default, generated by our own script).

## 6a. Defaults awaiting the owner (change only when the owner answers)

- Shelf geometry is an assumption: 17 bays x 7 rows x 35 copies per slot, 7 map shelves as sections. Config lives in `seed/shelf-config.json`. The V3 measurement shows department sizes exceed 17 bays at 80% fill, so real numbers are needed.
- Department-to-section table is the design's proposal.
- Bulk textbooks (for example T4046 195 copies, T4134 190 copies): placed in their department section, split across slots, behind a flag for a separate textbook bank.
- Open owner questions: real shelf geometry; textbook placement; department table confirmation; unsigned pack URLs acceptable?; auto-publish only `verified` books.json entries?; does iOS ship ($99 per year)?
- Assistant: V9 needs no API budget. Only if the owner later wants an optional LLM `ModelPort` does a monthly budget need deciding (the old 50 USD projection assumed an API assistant).

## 7. How to work (the loop that has been used)

For each phase: (1) write a plan with the `writing-plans` skill into `docs/handoff/plans/Vn.md` using the style of `plans/V2.md` (bite-sized tasks, exact paths, tests first, one commit per task);
(2) execute it with `executing-plans`, keeping a ledger in `docs/handoff/ledgers/Vn.md` (per task: result, verification, rulings, caveats);
(3) after **each task** run its gate, then `git add` only that task's files, commit, and `git push origin sanjay-code/bold-hypatia-gvqf84`.
Rules: never force-push or rebase; if a push is rejected, `git fetch origin <branch> && git merge --no-edit FETCH_HEAD` and push again; retry network errors up to 4 times with backoff.
Never commit `node_modules`, `.env` files, secrets, service-account keys, generated rules files or large generated packs/CSVs (the 2.2 MB placement CSV is gitignored).
Run every verification for real. If something cannot run in the sandbox, record **NOT RUN** honestly; never fake a pass. If a task's gate fails twice, stop and report.
Commit message trailers used so far (follow the current session's attribution instructions if they differ):
`Co-Authored-By: Claude <noreply@anthropic.com>` and a `Claude-Session:` link.

Suggested split that worked well: an Opus agent for architecture, a Sonnet agent for plan then execution, one phase per agent, an independent Opus reviewer when a phase is large. Do not run two agents committing in the same working tree at once.

## 7a. Parallel lane contract (V6 clubs and Tech Weekly, V7 reels, V8 roadmaps and requests, V9 assistant)

The scaffold phase created every shared seam once, so lanes can be built in parallel (one git worktree and branch each, started from the
same commit) without editing the same files. A lane edits only the files below that carry its own number, plus append-only edits in
the marked sections of the shared files. A lane never edits another lane's files and never edits the aggregators.

| Seam | Lane-owned file (replace its content freely) | Shared aggregator (never edited again) |
|---|---|---|
| Explore home rows and routes | `frontend/src/features/explore/lanes/vN.ts` (`LANE = { rows, routes }`; swap `placeholder(...)` for a `React.lazy` screen) | `lanes/index.ts`, `ExploreHome.tsx`, `ExploreStack.tsx` |
| Test console feature rows | `frontend/src/features/console/registry/vN.ts` (flip `status`, `howToTry`, `target`) | `registry/index.ts` |
| Client search kinds | `frontend/src/services/search/kinds/vN.ts` (`KINDS_VN`) | `kinds.ts`, `kinds/index.ts` |
| Server search kinds (search pack builders) | `backend/app/packs/kinds/vN.py` (`KINDS = [SearchKindDef(...)]`) | `search_kinds.py` |
| API routes | `backend/app/api/v1/lanes/vN.py` (`router`, full paths) | `lanes/__init__.py`, `v1/__init__.py` |
| Mock content | `seed/content/vN/<type>.json` (every row `isMock: true`, real Title_IDs; see `seed/content/README.md`) | `backend/scripts/seed_content.py` |
| Screens, services, backend packages | your own folders, for example `features/<area>/`, `services/<area>/`, `backend/app/<area>/` | none |
| Tests and ledger | your own test files, `docs/handoff/plans/VN.md`, `ledgers/VN.md` | none |

Shared files and how to touch them (append-only, inside your marked block, so the merge keeps both sides):

- `backend/app/api/internal/__init__.py`: scheduler hooks go between `# --- VN begin ---` and `# --- VN end ---`.
- `firestore.rules.tmpl`: match blocks go between `// --- VN begin ---` and `// --- VN end ---` (before the default deny; never edit existing blocks).
- `firestore.indexes.json` and `frontend/package.json` (and its lock, V7 only for `expo-audio`): append entries only, never reorder or change existing ones.
- `infra/README.md` and this file: add one section with your phase in its heading at the end; do not edit other sections (the status table row of your phase is the one allowed edit here).

Working rules: the plan and ledger are your own; push only your own branch; use your own emulator ports (`firebase emulators:exec ... --project demo-vN` with a per-lane port override) so parallel emulator tests do not collide; the merge agent folds lanes back with `git merge --no-ff` in the order V6, V8, V7, V9a and runs every gate after each merge. `backend/tests/test_lane_contract.py` fails if a marked section disappears; the explore and registry tests fail if a route key has no console row.

## 8. Next steps, in order

1. V4 is finished. What V5 (Explore, search, title info) consumes: the published `content` pack (summaries, key topics, difficulty by title id), the `chapters` pack (for chapter search), the `topics` pack (364 topics with aliases and free resources) and the `topics` column of the `catalog` pack (ordered slugs per title). The `search` pack and MiniSearch are V5 work (not built). The preview registry `PREVIEWS[type]` in `src/features/admin/cms/PreviewModal.tsx` falls back to a plain preview until the student components exist; register the real components there as V6 to V8 build them. Student-side reads of content packs need a `contentRepository` next to `catalogRepository` (same manifest, cache and decoder pattern).
2. Integration is DONE (`ledgers/INTEGRATION.md`): V5, V10 (loans only) and V11 are merged and gated. What remains of them: V11 owner steps (EAS project, FCM, Brevo, notifications index, push deep link), V10 extras (XP from reviews/stages/reels, streak freeze, goals, recap push), V5 upgrade (search pack, ISBN, aliases, chapter search, miss insights). The scheduler budget is 3 jobs (`library-morning`, `library-nightly`, reserved `library-weekly`); new periodic work goes into the nightly job by weekday, not into new jobs.
3. Next: the search upgrade, then V6/V7/V8 (club hub + Tech Weekly, reels, roadmaps), then V9, V10. Their content is created through the V4 admin screens and bulk import (mock seeds are in `seed/fixtures/cms-content/`, all `isMock`, removable in one click). Task lists must be written from `design/03-integration-v2-MASTER.md` section 9.
4. Open V4 follow-ups (see `ledgers/V4.md`, "Deferred minors"): ambient audio and image upload in the editor (URLs only today), book-requests and insights lists, the TechWeeklyEditor candidate picker, a user list in the Team screen, Android hardware back inside the content screens, native file picker never run on a device.
5. Mock content to ship through the same admin import path: V4 added one club, topics, 2 articles, one podcast, one reel, one roadmap and a weekly issue. Still wanted: 10 reels built from `data/books.json` hooks/facts, 3 roadmaps (AI Engineer, DevOps, Full-Stack) using real Title_IDs. CI should fail if a seed points to a title that does not exist.

## 9. Known gaps and risks (be honest about these)

- Nothing has run on a real Firebase project; everything ran on emulators. CI has never run on GitHub. Nothing was tested on a physical device (native gzip decoding of packs, label printing, the 3D map CDN load are unverified). Phase reviews were self-reviews, so an independent review before merging to main is recommended.
- V4 risks: the manifest is updated read-modify-write guarded only by an in-process lock, so two Cloud Run instances publishing at the same moment could lose an update (keep max instances at 1 for the API until a transaction is added); the native file picker and the lazy chunk were never run on a device or in a browser; client reference checks read the 364 topic docs once per admin session.
- Real Firestore needs the composite indexes in `firestore.indexes.json` deployed before paged queries work.
- Before rules go live in production, the owner must run `backend/scripts/set_admin.py` for the existing admin, set the same college domain in `COLLEGE_DOMAIN`, `EXPO_PUBLIC_COLLEGE_DOMAIN` and Cloud Run, and decide about old loans (they lack `studentUid`). Order and rollback are in `infra/README.md`.
- Only 116 of 4,222 titles have summaries. Reels, roadmaps and chapter search need about 600 to 1,000 summarised titles to feel real. The projection estimates about 35 USD with a cheap web-grounded model; never let an ungrounded model write chapter lists.
- The projection found the assistant costs about 3x the original estimate per question and recommends a monthly cap, plus avoiding a nightly job that scans every book. Read `projection.md` section on cost before building V9 and V11.
- Human-only work that agents cannot do: Firebase project and first deploy, shelf survey, printing and sticking 22,840 QR labels, summary review, store accounts, device testing, security review. Estimates are in `projection.md`.

## 10. V9 local assistant (lane notes)

The assistant answers only from the published packs: `POST /v1/assistant/ask` (`backend/app/api/v1/lanes/v9.py`, code in `backend/app/assistant/`). No API key, no external call, nothing stored.
Two model paths behind one API: the baseline (BM25 + pure-Python intent classifier, always available, what CI tests) and the optional fine-tuned small transformer (ONNX int8, files in `backend/models/`, not in git; build with `backend/scripts/assistant/build_model.sh`, publish per `infra/README.md`). Missing files fall back to the baseline. The LibrarianModal answer card is behind `EXPO_PUBLIC_ASSISTANT_IN_MODAL` (default off) until the owner approves. Confirmed chips (request a book, add a stage) call the V8 endpoints, which are not in this lane. Read `ledgers/V9.md` for measured numbers and what is NOT RUN.

