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
| V4 | Admin content engine (generic CMS), books.json content import, topics and tagging, club accounts, settings | TODO (largest phase, critical path) |
| V5 | Explore entry, search (on-device pack search), title info screen | TODO |
| V6 | Club hub (articles, podcasts, events) and Tech Weekly (weekly draft, admin publishes), with mock seed | TODO |
| V7 | Reels with soft ambient sound, with 5 to 10 mock reels | TODO |
| V8 | Roadmaps with book suggestions, gap detection, custom stages, book requests, 3 mock roadmaps | TODO |
| V9 | Assistant v2 (cheap model first, escalate on hard questions, citation guard, no chat storage) | TODO |
| V10 | Fun dashboard (XP, weekly streaks, badges, recap, opt-in top-readers board) | TODO |
| V11 | Library ops: renew once, due and overdue reminders, push, email | TODO, only depends on V2, projection suggests doing it right after V3 |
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
  plans/P0.md, V1.md, V2.md, V3.md     the task-by-task plans that were executed (use as the template)
  ledgers/V1.md, V2.md, V3.md     what was actually done per task, rulings, measured numbers, caveats
  projection.md                   timeline, human-only work, running cost, risks, what to cut
frontend/                         Expo app (src/screens, src/components, src/services, src/config, src/types)
backend/                          FastAPI (app/), scripts/ (import_catalog, seed_placement, set_admin, seed_emulator), tests/
functions/                        optional beforeUserCreated guard (Identity Platform)
scripts/build-rules.cjs           renders firestore.rules / storage.rules from *.tmpl (generated files are gitignored)
seed/                             editable seed config (shelf-config.json) and fixtures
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
npm run test:emulator    # lending / shelf / catalog transactions on the emulator (--runInBand)
npm run test:import:emulator   # needs PYTHON=<path to a venv python> if `python` is not on PATH
```

From `library-app/backend`: `pytest` (a Python venv with `requirements.txt` plus test deps; emulator-marked tests are skipped unless run through `test:import:emulator`).
The emulators need Java and a one-time jar download. CI is `.github/workflows/library-app-ci.yml` at the repo root (it has never run on GitHub yet).

## 6. Design decisions you must not undo

- **Packs, not collections.** The app reads one manifest plus versioned gzipped content packs (catalog pack is about 124 KB gzipped), and availability on demand from per-department docs. A cold open measured 6 reads, a warm one 5. A regression to whole-collection reads would cost hundreds of dollars a month. The open-path read budget test must stay green.
- **Copy ids use accession numbers.** QR payloads follow the accession format; old demo ids still scan until purged (`--purge-demo` is explicit, never default).
- **Roles come from the `role` custom claim only**, set by the admin-only route or `set_admin.py`. Never writable from the client. Borrower identity lives in the admin-only `bookCustody` collection.
- **Rules are generated** from `firestore.rules.tmpl` and `storage.rules.tmpl` with the college domain from `COLLEGE_DOMAIN`. Every collection needs allow and deny tests, and the guard test fails if a rules block has none.
- **Content is admin-only in Firestore and students read published packs.** One generic CMS engine (field spec to form, client plus server validation, preview, publish/unpublish, schedule, rollback to last 5 versions, CSV/JSON bulk import, one-click removal of sample content).
- **Shelf allocation is deterministic and explainable**, with memory (copy and title location history, learned department pattern, call-number ranges). Rule changes are only suggested to the admin, never auto-applied. Reference copies and full slots are hard limits.
- **Assistant:** cheap model first (Haiku), Opus only if flagged hard and within budget; drops any citation not in the retrieved context; general explanations in a separately labelled box; no chats stored.
- **Reels:** healthy-use limits (sessions of 10, at most 3 a day, quiet hours), XP for actions never for views, soft synthesized ambient loops (about 100 KB each, muted by default, generated by our own script).

## 6a. Defaults awaiting the owner (change only when the owner answers)

- Shelf geometry is an assumption: 17 bays x 7 rows x 35 copies per slot, 7 map shelves as sections. Config lives in `seed/shelf-config.json`. The V3 measurement shows department sizes exceed 17 bays at 80% fill, so real numbers are needed.
- Department-to-section table is the design's proposal.
- Bulk textbooks (for example T4046 195 copies, T4134 190 copies): placed in their department section, split across slots, behind a flag for a separate textbook bank.
- Open owner questions: real shelf geometry; textbook placement; department table confirmation; unsigned pack URLs acceptable?; auto-publish only `verified` books.json entries?; does iOS ship ($99 per year)?
- Assistant budget: projection suggests about 50 USD a month and escalating to Sonnet rather than Opus. Not yet decided.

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

## 8. Next steps, in order

1. V3 is finished. Optional: get real shelf numbers from the owner, edit `seed/shelf-config.json`, re-run `seed_placement.py` (emulator only for now).
2. V11 (renew, reminders, push, email) is small, depends only on V2, and the projection recommends it early. Note: push needs an EAS dev build (not Expo Go); email via Brevo free tier from the FastAPI service; exactly 3 Cloud Scheduler jobs are budgeted.
3. V4 (admin CMS engine), then V5 (Explore + search), then V6/V7/V8 (club hub + Tech Weekly, reels, roadmaps) with the mock seed under `library-app/seed/content`, then V9, V10. Task lists must be written from `design/03-integration-v2-MASTER.md` section 9 (phases, file changes, dependencies).
4. Mock content to ship through the same admin import path (not hard-coded): one tech club, 2 podcast episodes (links and notes), 4 articles, 10 reels built from `data/books.json` hooks/facts, a sample Tech Weekly issue, 3 roadmaps (AI Engineer, DevOps, Full-Stack) using real Title_IDs. CI should fail if a seed points to a title that does not exist.

## 9. Known gaps and risks (be honest about these)

- Nothing has run on a real Firebase project; everything ran on emulators. CI has never run on GitHub. Nothing was tested on a physical device (native gzip decoding of packs, label printing, the 3D map CDN load are unverified). Phase reviews were self-reviews, so an independent review before merging to main is recommended.
- Real Firestore needs the composite indexes in `firestore.indexes.json` deployed before paged queries work.
- Before rules go live in production, the owner must run `backend/scripts/set_admin.py` for the existing admin, set the same college domain in `COLLEGE_DOMAIN`, `EXPO_PUBLIC_COLLEGE_DOMAIN` and Cloud Run, and decide about old loans (they lack `studentUid`). Order and rollback are in `infra/README.md`.
- Only 116 of 4,222 titles have summaries. Reels, roadmaps and chapter search need about 600 to 1,000 summarised titles to feel real. The projection estimates about 35 USD with a cheap web-grounded model; never let an ungrounded model write chapter lists.
- The projection found the assistant costs about 3x the original estimate per question and recommends a monthly cap, plus avoiding a nightly job that scans every book. Read `projection.md` section on cost before building V9 and V11.
- Human-only work that agents cannot do: Firebase project and first deploy, shelf survey, printing and sticking 22,840 QR labels, summary review, store accounts, device testing, security review. Estimates are in `projection.md`.
