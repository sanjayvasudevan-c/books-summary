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

```
gcloud scheduler jobs create http library-nightly \
  --schedule "0 2 * * *" --time-zone "Asia/Kolkata" \
  --uri https://<service-url>/internal/ping --http-method POST \
  --oidc-service-account-email <SCHEDULER_SA_EMAIL> \
  --oidc-token-audience <INTERNAL_AUDIENCE>
```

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
