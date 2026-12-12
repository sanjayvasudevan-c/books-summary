# Connect the library app to your own Firebase project

Written 12 Dec 2026 from the repo `sanjayvasudevan-c/books-summary`, branch `sanjay-code/bold-hypatia-gvqf84` (commit `cb4f147`). Paths are inside `library-app/`. Nothing here has been run against a real Firebase project; the code change is covered by unit tests and the emulator gates.

Today the app points at a Firebase project called **library-5f8b2** (in `frontend/src/config/firebase.ts`). Everything else (rules, backend, scripts) takes the project from settings, so switching means: create your project, change one config block, set a handful of settings, then deploy.

Your project rule still applies: real catalog data goes in only after the frontend design is settled. You can connect the project now and keep using sample data.

---

## 1. What to create in the Firebase console

Go to console.firebase.google.com and do these in order.

1. **Create a project.** Pick a name; the console gives it a project ID (for example `cit-library-12345`). Write the ID down; it's used everywhere below. Google Analytics is optional.
2. **Upgrade to the Blaze plan** (pay as you go, a card is needed). See section 6 for what needs it. Set a budget alert right away (Google Cloud console, Billing, Budgets and alerts), for example at $10 a month.
3. **Authentication:** Build, Authentication, Get started, Sign-in method, turn on **Email/Password**. Under Settings, Authorized domains, add the domain the web app will run on later.
4. **Firestore:** Build, Firestore Database, Create database, **production mode**, location **asia-south1 (Mumbai)**. The location can't be changed later.
5. **Storage:** Build, Storage, Get started, same location. Note the **bucket name** shown at the top (usually `<project-id>.firebasestorage.app`). The app's content packs live here.
6. **Web app config:** Project settings (gear icon), General, Your apps, add a **Web app** (the `</>` icon). Copy the `firebaseConfig` block it shows. These values are meant to be public, but the security rules are what protect your data, so step 3 in section 3 matters.
7. **Android app (only for push notifications later):** add an Android app with your package name (for example `in.cit.librarynavigator`) and download `google-services.json`.

## 2. Every place to change in the code

| # | File or setting | What to put |
|---|---|---|
| 1 | `frontend/.env` (copy `frontend/.env.example`) | On branch `sanjay-code/own-firebase` the web config comes from `EXPO_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID` and (optional) `_MEASUREMENT_ID`. Paste your web app's values there; no code edit needed. Left empty, the app keeps library-5f8b2. If you set a new project ID but forget the key, the app logs an error instead of silently mixing two projects. (On the older branch, edit the `firebaseConfig` block in `frontend/src/config/firebase.ts` instead.) |
| 2 | New file `library-app/.firebaserc` (copy `.firebaserc.example` on the new branch) | `{ "projects": { "default": "<your-project-id>" } }` so `firebase deploy` targets your project. (Or add `--project <id>` to every command.) |
| 3 | `frontend/.env` (copy `frontend/.env.example`) and `frontend/eas.json` | `EXPO_PUBLIC_COLLEGE_DOMAIN=<college email domain>`, `EXPO_PUBLIC_USE_EMULATORS=false`, `EXPO_PUBLIC_BACKEND_URL=<your Cloud Run URL from section 3>`. In `eas.json`, replace the two `REPLACE-ME` backend URLs. Keep quick login and the test console off outside development. |
| 4 | Backend settings on Cloud Run (not a file in the repo) | `APP_ENV=prod`, `GCP_PROJECT=<id>`, `PACKS_BUCKET=<bucket name from step 5>`, `COLLEGE_DOMAIN=<domain>`, `CORS_ORIGINS=["https://<web app origin>"]`, `SCHEDULER_SA_EMAIL=<scheduler service account>`, `INTERNAL_AUDIENCE=<Cloud Run URL>`. Optional email: `BREVO_API_KEY` (in Secret Manager) and `MAIL_SENDER`. |
| 5 | `backend/.env.example` | Only an example; update `GCP_PROJECT` and `SCHEDULER_SA_EMAIL` so they don't mislead. Never commit a real `.env`. |
| 6 | `frontend/app.config.ts` | Add `android.package` (same name as step 7) before an Android build. It isn't set today. |
| 7 | `frontend/google-services.json` | Only for push: the file from step 7, plus `eas init` (see `infra/README.md`, "Push notifications"). |

The **college domain** must be the same in three places: `COLLEGE_DOMAIN` when you build the rules, `EXPO_PUBLIC_COLLEGE_DOMAIN` in the app, and `COLLEGE_DOMAIN` on Cloud Run. Only verified emails on that domain can sign in.

## 3. Commands, in order

Tools on your computer: Node 22, Python 3.12, Java (for the emulators), the Firebase CLI (`npx firebase` works from `frontend/`), and the Google Cloud CLI (`gcloud`).

```bash
# 0. sign in and pick the project
npx firebase login
gcloud auth login
gcloud config set project <your-project-id>

# 1. turn on the Google Cloud services the backend needs
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  cloudscheduler.googleapis.com secretmanager.googleapis.com

# 2. service accounts: one the API runs as, one the scheduler uses
gcloud iam service-accounts create library-api
gcloud iam service-accounts create library-scheduler
gcloud projects add-iam-policy-binding <your-project-id> \
  --member serviceAccount:library-api@<your-project-id>.iam.gserviceaccount.com --role roles/firebase.admin

# 3. build and deploy the security rules, indexes and storage rules
cd library-app/frontend && COLLEGE_DOMAIN=<domain> npm run rules:build
cd .. && npx firebase deploy --only firestore:rules,firestore:indexes,storage --project <your-project-id>

# 4. deploy the backend to Cloud Run (from library-app/)
gcloud run deploy library-api --source backend --region asia-south1 --allow-unauthenticated \
  --service-account library-api@<your-project-id>.iam.gserviceaccount.com \
  --set-env-vars APP_ENV=prod,COLLEGE_DOMAIN=<domain>,GCP_PROJECT=<your-project-id>,PACKS_BUCKET=<bucket>,SCHEDULER_SA_EMAIL=library-scheduler@<your-project-id>.iam.gserviceaccount.com,INTERNAL_AUDIENCE=<service-url> \
  --set-env-vars '^@^CORS_ORIGINS=["https://<web-origin>"]'
# The first deploy prints the service URL. Deploy once more with INTERNAL_AUDIENCE set to that URL,
# and put the same URL in EXPO_PUBLIC_BACKEND_URL.

# 5. the two scheduled jobs (times in IST)
gcloud scheduler jobs create http library-morning --location asia-south1 --schedule "0 9 * * *" \
  --time-zone "Asia/Kolkata" --http-method POST --uri <service-url>/internal/jobs/morning \
  --oidc-service-account-email library-scheduler@<your-project-id>.iam.gserviceaccount.com --oidc-token-audience <service-url>
gcloud scheduler jobs create http library-nightly --location asia-south1 --schedule "0 2 * * *" \
  --time-zone "Asia/Kolkata" --http-method POST --uri <service-url>/internal/jobs/nightly \
  --oidc-service-account-email library-scheduler@<your-project-id>.iam.gserviceaccount.com --oidc-token-audience <service-url>

# 6. make the first admin (the account must exist and have signed in once)
gcloud auth application-default login
gcloud auth application-default set-quota-project <your-project-id>
cd backend && COLLEGE_DOMAIN=<domain> GOOGLE_CLOUD_PROJECT=<your-project-id> \
  python scripts/set_admin.py --email <admin email> --dry-run
COLLEGE_DOMAIN=<domain> GOOGLE_CLOUD_PROJECT=<your-project-id> python scripts/set_admin.py --email <admin email>

# 7. run the app against your project
cd ../frontend && npx expo start --web      # with the .env from section 2
```

**Loading data into the real project** (only when you decide to): the import and placement scripts refuse anything but the emulator unless you pass `--target project --project <id>` (`backend/scripts/import_catalog.py`, `seed_placement.py`, `tag_titles.py`). The simpler route is the admin screens: Content, Bulk import (register first, then `books.json`, then topics), then "Publish all pending". Sample content is loaded only by the dev tools and never goes to a real project.

## 4. Things that will trip you up

- **There is no sign-up screen yet.** Accounts must exist and have a **verified** email on the college domain, or the app signs them out. Users added by hand in the Firebase console are not verified, so you need either the registration screen wired up (the code exists in `authService.ts` but has no screen) or a small admin script that creates verified accounts. This is the first thing to sort before real users.
- **Indexes:** paged lists fail on real Firestore until `firestore.indexes.json` is deployed (step 3). Index builds can take a few minutes.
- **Deploy order:** rules and indexes first, then the backend, then the app. An app released before the rules can open screens but every save is refused.
- **`APP_ENV` must be `prod` on Cloud Run.** `dev` turns on unauthenticated test routes.
- **Push notifications** need an EAS development build, `google-services.json` and an FCM key in EAS; Expo Go can't receive them.
- **The optional sign-up guard function** in `functions/` needs the paid Identity Platform upgrade. It's extra protection only; the rules and the API already block unverified and off-domain users.
- **Old project data** in library-5f8b2 doesn't move automatically. The new project starts empty.

## 5. What stays the same

You don't need to change the emulator setup (`demo-library`), the tests, the rules templates or any screen. Development can keep running on the emulators exactly as in `HANDOFF.md` section 5a.

## 6. What needs the Blaze plan

| Needs Blaze | Works on the free Spark plan |
|---|---|
| Cloud Run (the backend API) | Authentication (email and password) |
| Cloud Scheduler (the 2 daily jobs) | Firestore (within the free daily quota) |
| Secret Manager (email and AI keys) | Firebase Hosting for a web build |
| Cloud Build and Artifact Registry (used by `gcloud run deploy --source`) | |
| Cloud Storage bucket for the content packs (Firebase asks for Blaze before creating a bucket on new projects) | |
| Cloud Functions (the optional sign-up guard) | |

The project's own estimate is a few cents to a few dollars a month for Google Cloud itself at college scale; the bigger cost later is the AI librarian, which isn't built yet.
