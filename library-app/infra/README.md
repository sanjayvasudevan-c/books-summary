# Infra notes (Phase 0)

## Deploy the API to Cloud Run

Authentication is enforced in the app (Firebase ID token on `/v1/*`, Google OIDC on `/internal/*`),
so the service itself is public (`--allow-unauthenticated`) and the bearer check does the gating.

```
gcloud run deploy library-api \
  --source backend \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars APP_ENV=prod,COLLEGE_DOMAIN=college.edu,GCP_PROJECT=<project>,SCHEDULER_SA_EMAIL=<sa>,INTERNAL_AUDIENCE=<service-url> \
  --set-env-vars '^@^CORS_ORIGINS=["https://<web-origin>"]'
```

`APP_ENV` must stay `prod` (the Dockerfile default): `dev` mounts the unauthenticated JSON CRUD under `/api`.

## Cloud Scheduler -> `/internal/*`

The budget is exactly three Cloud Scheduler jobs. All use the same OIDC settings (`--oidc-service-account-email <SCHEDULER_SA_EMAIL> --oidc-token-audience <INTERNAL_AUDIENCE>`, `--time-zone "Asia/Kolkata"`, `--http-method POST`):

| Job | Schedule (IST) | Route | What it runs |
|---|---|---|---|
| `library-morning` | `0 9 * * *` | `/internal/jobs/morning` | due-soon reminders, overdue notices, scheduled CMS publishing (publish-due) |
| `library-nightly` | `0 2 * * *` | `/internal/jobs/nightly` | `userStats` and monthly leaderboard, scheduled CMS publishing (publish-due). The V8 roadmap recompute also rides on nightly. Later phases add the shelf model and the Sunday recap here. |
| `library-weekly` | `0 6 * * 1` (Monday) | `/internal/jobs/weekly` | the Tech Weekly draft (V6, built; see "Tech Weekly (V6)" below). The third and last budget slot. Do not add a fourth job. |

Publishing is folded into morning and nightly (idempotent, so running it twice a day is safe); there is no separate publish-due job. `POST /internal/jobs/publish-due` and the admin button (`POST /v1/admin/content/run-due`) remain for manual runs. If the packs bucket is not configured the publish step reports `{"skipped": "storage_not_configured"}` and the rest of the job still runs.

```
gcloud scheduler jobs create http library-morning \
  --schedule "0 9 * * *" --time-zone "Asia/Kolkata" \
  --uri https://<service-url>/internal/jobs/morning --http-method POST \
  --oidc-service-account-email <SCHEDULER_SA_EMAIL> \
  --oidc-token-audience <INTERNAL_AUDIENCE>
```

Create `library-nightly` the same way with `--schedule "0 2 * * *"` and `/internal/jobs/nightly`.

`INTERNAL_AUDIENCE` must equal the audience above; the app only accepts tokens issued for `SCHEDULER_SA_EMAIL`.

## Secrets

Nothing secret is in this repo. Put any future keys in Secret Manager and mount them as env vars
(`--set-secrets`). Never commit `.env` files; only `.env.example`.

## Deferred from Phase 0

- `ratelimit.py` (per-user rate limiting): no cost-bearing routes exist yet.
- App Check verification: deferred with the cost-bearing routes.
- `anthropic` and `google-cloud-aiplatform` dependencies: wait for Phase 4.

## Rules rollout and the existing admin (V1)

Firestore/Storage rules key admin rights on the `role: admin` custom claim only. The production admin
was previously identified by the `role` field of their `users/{uid}` document (client-written), so grant
the claim BEFORE the rules go live. Profiles are not rewritten by any of these steps.

1. Grant the claim (owner, once; needs ADC for the project, key kept outside the repo):
   ```
   export COLLEGE_DOMAIN=<college domain, e.g. college.edu>
   python backend/scripts/set_admin.py --email <current admin email> --dry-run
   python backend/scripts/set_admin.py --email <current admin email>
   ```
   Later admins can be granted by an existing admin through `POST /v1/admin/roles`
   (`{"email": "...", "role": "admin"}`); nobody can change their own role.
2. Release the client of this version (role now comes from the claim; unverified emails are signed out).
   The admin signs out and in once, or simply reopens the app: the claim is read with a forced token refresh.
3. Build and deploy the rules, with the same domain value everywhere
   (`COLLEGE_DOMAIN` here, `EXPO_PUBLIC_COLLEGE_DOMAIN` in the app, `COLLEGE_DOMAIN` on Cloud Run):
   ```
   cd frontend && COLLEGE_DOMAIN=<domain> npm run rules:build
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
   Rollback: redeploy the previous rules file (`firebase deploy --only firestore:rules` from the old commit).

Existing data after the rollout (no demo-data migration):
- Loans and requests created before V1 have no `studentUid`, so students no longer see them; admins still do.
  Wipe them or backfill `studentUid` from `users` if they matter (V2 replaces the demo catalog anyway).
- Borrower identity on existing `books` docs (`currentOwner`, `history`) is removed the next time a copy
  is approved or returned; until then the books list is stripped of those fields for students on the client,
  but the fields remain readable through the API. Remove them in the console if that matters before V2.
- `readLater/{studentId}` lists are not moved to `readLater/{uid}`.
- Students sign in with the email address they registered with; it must be verified and on the college domain.
- The `beforeUserCreated` blocking function (`functions/`) is optional defence in depth and needs the
  Identity Platform upgrade. Rules and the API already block unverified and off-domain users on their own.

## Real catalog import, packs and labels (V2)

Source of truth: `data/CIT_Library_Organized.xlsx` (4,223 titles, 22,840 copies). Copy ids are `LIB1:ACC-<accNo>`; the old demo ids keep scanning until they are purged.

1. Dry run (reads nothing, writes nothing): `python backend/scripts/import_catalog.py --dry-run` prints the counts it would create.
2. Emulator: start `firebase emulators:start --only firestore,auth,storage --project demo-library`, then `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 python backend/scripts/import_catalog.py --target emulator`. A second run writes nothing (idempotent; counters and lending state are never overwritten).
3. Build the packs: `python backend/scripts/build_packs.py --out packs-out` writes a gzipped columnar catalog pack plus `manifest.json` (about 124 KB gz, 421 KB raw). `packs-out/` is gitignored. Add `--upload emulator --write-manifest` (with `FIREBASE_STORAGE_EMULATOR_HOST`, default 127.0.0.1:9199) to publish to the emulators; the manifest version only changes when the content does.
4. A real project needs all of: `--target project --project <id> --confirm-project <id>` (import) or `--upload project --project <id> --confirm-project <id> --bucket <b>` (packs), plus application default credentials. Without these flags nothing can reach a real project, and production is never the default.
5. Demo copies are kept so printed demo QR labels still work. `--purge-demo` deletes them explicitly once the new labels are in the library.
6. Labels: Admin app, Profile tab, "Print QR labels". Pick an accession range or a department (at most 480 labels per sheet, 24 per A4 page). On web it opens the print dialog; on native it saves an HTML file to print from a desktop browser. Reprint a damaged label by entering its accession number as both ends of the range.
7. Real Firestore needs the composite indexes in `firestore.indexes.json` (`firebase deploy --only firestore:indexes`). The emulator does not.
8. Checks: `npm run test:import:emulator`, `npm run test:emulator` (includes the open-path read budget: cold open reads at most 10 documents), `npm run test:rules`, `npm run test:rules:storage`, `python -m pytest -q` in `backend`.

## Shelf memory, first placement and shelf audit (V3)

What it does: on add-book, return and reshelve the app suggests the exact shelf, bay and row with a one-line reason; the librarian taps Confirm or Choose another. One transaction updates the copy, the slot counter, the title's usual place, the location history and the reshelve task. Rules are never changed automatically; the nightly job only suggests changes and an admin taps Apply.

1. Geometry and department table: edit `seed/shelf-config.json` (shelves, bays, rows, copies per slot, `deptDefault`, `fillTarget`, `referencePolicy`, `textbookBank`). The numbers in the file are defaults awaiting the owner's confirmation: 7 sections x 17 bays x 7 rows x 35 copies, and the department-to-section table from design 6.2. After a change, re-run step 2; the app reads the stored copy in `shelves/*` and `config/shelfRules`.
2. First placement (dry run by default, touches nothing): `python backend/scripts/seed_placement.py` writes `placement-out/placement-<run>.csv` and a summary with coverage, fill per section, copies that spilled to another section (flag `SPILL`), bulk titles (`BULK`) and copies without a call number (`NOCALL`). `placement-out/` is gitignored.
3. Review in Excel: change `shelf`, `bay` or `row` of any line (keep the header; save as CSV). Check it without writing: `python backend/scripts/seed_placement.py --from-csv <file>`. Bad rows (over capacity, unknown copy, reference copy outside the reference area, duplicate accession) are rejected with a reason; valid rows still apply.
4. Apply to the emulator: `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 python backend/scripts/seed_placement.py --from-csv <file> --apply`. A real project needs `--target project --project <id> --confirm-project <id>` and no emulator variable. A second apply writes nothing; copies a librarian already placed are skipped unless `--reseed-confirmed` is given.
5. Nightly learning: `python backend/scripts/run_shelf_model.py` (same guard flags) folds new placement events into `shelfModel/dept` and writes rule-change suggestions to `shelfModel/suggestions`. Schedule it from Cloud Scheduler later; V3 wires no scheduler. Suggestions show under Profile, Shelf tools, Setup.
6. Shelf audit: Profile, Shelf tools, Audit. Pick shelf, bay and row, Load shelf, type or hardware-scan accession numbers (one per line), Compare, optionally Move record here for copies found on the wrong slot, Save audit. Camera scanning is not part of V3.
7. Indexes: `firestore.indexes.json` has four new ones (location queries, tasks, events); deploy with `firebase deploy --only firestore:indexes` for a real project.
8. The owner must confirm: real bays, rows and copies per slot per section; the department-to-section table (CSE is split across two sections by call number 5.133 median); whether textbook bulk titles (T4046, T4134) get their own bank later (`textbookBank`); what to do with the sections that spill (the summary lists `suggestedBays` per section, for example ME 26, CE 23, EC 20 against 17 today).
9. Checks: `npm test`, `npm run typecheck`, `npm run test:emulator`, `npm run test:rules`, `npm run test:rules:storage`, `PYTHON=<venv python> npm run test:import:emulator` in `frontend`; `python -m pytest -q` in `backend`.

## Admin content engine, topics and club accounts (V4)

What it does: admins, editors and club owners manage clubs, articles, podcasts, events, book summaries, topics, reels, roadmaps, Tech Weekly and settings from Profile, "Content & settings" (editors and club owners get the same screens as their whole app). Publishing writes a versioned gzipped pack plus `meta/manifest`; students only read packs.

1. Roles: claims are `admin`, `editor` or `club_owner` (the last one also needs a `clubId` claim). An admin grants them from Content, Team (or `POST /v1/admin/roles` with `{"email": "...", "role": "editor"}` or `{"email": "...", "role": "club_owner", "clubId": "<club id>"}`). The person must have signed in once; the new role applies at their next sign-in (the app forces a token refresh). Nobody can change their own role.
2. Packs bucket: set `PACKS_BUCKET=<bucket>` on Cloud Run. Without it the content routes answer 503 `storage_not_configured` (or `store_not_configured` when no project is set); the Storage emulator is used when `FIREBASE_STORAGE_EMULATOR_HOST` is set.
3. Scheduler: scheduled publishing runs inside the `library-morning` and `library-nightly` jobs (see "Cloud Scheduler" above). It publishes content whose "Publish at" time has passed and rebuilds the packs it touches. Idempotent.
4. Order of deploy: (a) `firebase deploy --only firestore:rules,firestore:indexes` (the rules gained editor and club-owner blocks and the indexes gained two `posts` indexes), (b) the API, (c) the app release. Deploying the app before the rules lets the content screens open but every save is refused.
5. First content: Content, Bulk import. Upload the register (diff first, then apply), `data/books.json` (verified entries publish, partial and unverified go to "To review"), then the topic list from `seed/topics/topics.csv` and run `python backend/scripts/tag_titles.py --source firestore --apply` (emulator only unless the explicit project flags are passed). Tagging marks the catalog pack as waiting; publish it with "Publish all pending".
6. The catalog pack is rebuilt only by "Publish all pending", the Packs screen, or the end of an import, never on each edit, so editing never costs a 4,000-title read. A rebuild reads every title once (about 4,200 documents).
7. Rollback: Content, Published versions keeps the last 5 versions of each pack. Roll back moves the manifest back to that version; the next publish gets a new, higher version number.
8. "Remove sample content" archives every document marked `isMock` and rebuilds the affected packs; real content is untouched and a second run changes nothing.
9. Checks: `npm test`, `npm run typecheck`, `npm run test:rules`, `npm run test:rules:storage`, `npm run test:emulator`, `PYTHON=<venv python> npm run test:import:emulator` in `frontend`; `python -m pytest -q` in `backend`; `python backend/scripts/measure_v4.py` for pack sizes on the real inputs (in memory, touches no project).

## Library ops (V11): renewals, reminders, email

- `POST /v1/loans/{id}/renew` (student ID token): one renewal of `renewalDays` (default 14), refused once overdue or when another student has a pending request for the copy.
- Scheduler job `library-morning` calls `POST /internal/jobs/morning`: due-soon reminders and overdue notices. Every loan is flagged after its notice, so a rerun sends nothing new.
- Tunables live in the Firestore doc `config/rules` (`loanDays`, `renewalDays`, `maxRenewals`, `reminderLeadDays`, `overdueRepeatDays`, `overdueMaxNotices`); defaults apply when it is missing.
- Email is off until `BREVO_API_KEY` and `MAIL_SENDER` (a verified sender) are set on Cloud Run; keep the key in Secret Manager.
- Loans approved before V11 have no `dueAt`; the server falls back to the `dueDate` display string, so they still renew and remind.

## Push notifications (V11, client)

Remote push does not work in Expo Go. Steps for the owner:
1. `eas login`, then `eas init` in `frontend/` (creates the EAS project and adds `extra.eas.projectId` to the app config; until then the app skips registration with status `no_project_id`).
2. Android: add Firebase `google-services.json` for FCM and upload the FCM key to EAS credentials. iOS needs an Apple Developer account.
3. `eas build --profile development --platform android`, install it on a phone, sign in as a student and allow notifications. The token is saved on `users/{uid}.pushTokens` (max 5).

## Nightly stats (V10)

Scheduler job `library-nightly` calls `POST /internal/jobs/nightly`: writes `userStats/{uid}` for every student with loans and `leaderboards/month-YYYY-MM` (opted-in students only; name, department, count and XP).

## Tech Weekly (V6)

The weekly draft job builds a DRAFT `weeklyIssues/{yyyy-ww}` with `candidates`; an admin publishes it in Content, Tech Weekly. Live news sources are off by default (offline fixtures). The note writer is a mock until a model is bound; no key is needed for the mock. It is triggered by `POST /internal/jobs/weekly` (the reserved `library-weekly` scheduler job, Monday 06:00 IST; still within the 3-job budget).

## Roadmaps and book requests (V8)

- Roadmaps are authored in Content, Roadmaps (V4 editor) and reach students through the `roadmaps` pack. Suggestions and coverage are computed by the server: the nightly job recomputes them, and Content, Insights has "Recompute book suggestions now" (needs the `catalog` pack published). Publish pending packs afterwards.
- Student routes (ID token): `POST /v1/roadmaps/custom-stage` (6 a minute, 30 a day, 5 per roadmap), `POST /v1/requests` (3 a minute, 5 a day, 20 open; a repeat title counts as a vote; a held title is refused), `GET /v1/requests/mine` (the caller's own requests; the requester is stored only in the server-only `requestOwners/{id}` doc `{uid, status, createdAt}`, never in the student-readable `bookRequests` doc, and the leaderboard entries carry no uid), `POST /v1/requests/{id}/vote` (once per student, counted from the server-only `requestVoters` ledger), `POST /v1/insights/misses` (3 batches a day, no user ids stored). Admin: `POST /v1/admin/requests/{id}/status`, `GET /v1/admin/insights`, `POST /v1/admin/roadmaps/recompute`. The limiter writes `rateLimits/*`.
- Student progress is in `users/{uid}/private/roadmapProgress`. No new scheduler job and no new secret.
- Deploy order: `firebase deploy --only firestore:rules,firestore:indexes` (new rules `requestVoters` and `requestOwners`, new index `bookRequests (status, voteCount desc)`; the "most wanted" list fails until the index is built), then the API, then the app. With max instances above 1 the rate limiter and voter ledger use transactions, but keep the API at 1 instance until the manifest lock is a transaction (see V4 risks).
- Emulator check: `cd frontend && npm run test:rules`; run it on its own (do not wrap it in another `emulators:exec` on the same port).

**One-off migration (requester privacy).** Docs written before this change still carry `requestedBy` in `bookRequests` and `uid` in `leaderboards/*.entries`; students can read both until they are cleaned. Only emulator data exists so far, so run it there (and once on prod if real docs ever exist, before deploying the rules). With `FIRESTORE_EMULATOR_HOST` set, from `backend/`:

```python
from firebase_admin import firestore, initialize_app
initialize_app(); db = firestore.client()
for d in db.collection("bookRequests").stream():
    v = d.to_dict()
    if "requestedBy" in v:
        db.collection("requestOwners").document(d.id).set({"uid": v["requestedBy"], "status": v.get("status", "open"), "createdAt": v.get("createdAt", "")})
        d.reference.update({"requestedBy": firestore.DELETE_FIELD})
for d in db.collection("leaderboards").stream():  # the nightly job rewrites the month doc without uid anyway
    d.reference.set({"entries": [{k: e[k] for k in ("name", "dept", "count", "xp")} for e in d.to_dict().get("entries", [])], "updatedAt": d.to_dict().get("updatedAt")})
```

## Reels and ambient sound (V7)

- Students read the published `reels` pack (rebuilt by "Publish all pending", like the other packs) plus three small documents: `config/app` (session size, sessions per day, quiet hours), `users/{uid}/private/activity` and `private/prefs`. No new Firestore collection, rule, index or scheduler job.
- Healthy-use limits come from Content, Settings: `reelSessionSize` (default 10), `reelSessionsPerDay` (3), `quietHours` (22:00 to 07:00). Quiet hours and the daily limit show "Back tomorrow"; sound is forced off in quiet hours. XP never comes from viewing a reel.
- Ambient loops: four generated CC0 loops (about 101 KB each, `seed/content/v7/ambient/`, regenerate with `scripts/audio/gen_ambient.py`). On the emulator run `python backend/scripts/seed_ambient.py` once (it needs `FIRESTORE_EMULATOR_HOST` and `FIREBASE_STORAGE_EMULATOR_HOST` and refuses anything else); it uploads them to Storage `ambient/` and writes `config/ambient`. The Storage rule allows only admins to write `audio/mp4` under 300 KB. The app downloads a loop only on the first unmute.
- `expo-audio` is a native module: it works in a development or production build, not in Expo Go on every platform. Untested on a device.
- Before the first real release: load the mock reels only on the emulator (`seed/content/v0-standins` is already gone). "Remove sample content" archives them in one click.

## Local assistant (V9): model build and publishing

The assistant needs no secret and no paid API. Without model files it runs the baseline (BM25 + pure-Python intent classifier); with them it uses the fine-tuned MiniLM (ONNX int8) for intent and dense retrieval.

1. Build (any machine with 4 CPU cores, about 25 minutes, network access to huggingface.co for the base weights): `pip install -r backend/requirements-train.txt`, then `PYTHON=<venv python> backend/scripts/assistant/build_model.sh`. It trains, exports, quantises, precomputes document vectors and prints the measured eval. Output: `backend/models/assistant-v1/` (gitignored, about 23 MB ONNX + 4 MB vectors).
2. Publish to Cloud Storage (serve-time files only): `build_model.sh --publish gs://<project>-assistant/assistant-v1` (files: `model.int8.onnx`, `tokenizer.json`, `intent_head.npz`, `doc_vectors.npz`, `meta.json`, `eval.json`). Use a private bucket in the API's region; the Cloud Run service account needs `roles/storage.objectViewer` on it.
3. Deploy: the default API image installs only `backend/requirements.txt` and runs the baseline. The model image also installs `backend/requirements-model.txt` (onnxruntime, tokenizers, numpy: about 140 MB, measured 74 + 12 + 57 MB) with `docker build --build-arg WITH_MODEL=1 backend/`; without those packages (or without the weights) the app imports nothing from them and falls back to BM25 + the intent classifier. Then either copy the folder into the image before `docker build` (`gsutil cp -r gs://<project>-assistant/assistant-v1 backend/models/`, simplest, +27 MB image) or mount the bucket read-only with a Cloud Storage volume and set `ASSISTANT_MODEL_DIR` to the mount path. The API reads the files once at index build; no per-question storage access.
4. Env: `ASSISTANT_MODEL_DIR` (default `backend/models/assistant-v1`), `ASSISTANT_NEURAL=0` forces the baseline (rollback switch, no redeploy of weights). Keep Cloud Run at 1 vCPU, max instances 1 (in-memory rate limit); memory 512 MB is enough for the quantised model.
5. Cost: zero Firestore reads or writes per question; the index rebuilds from the published packs (already cached for students). Re-run the build when the pack content changes a lot; small publishes re-embed new documents at index build (up to 400).

