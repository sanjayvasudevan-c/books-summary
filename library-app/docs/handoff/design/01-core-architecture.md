# Library Navigator: Next-Features Design

Date: 2026-12-12. Status: draft for product-owner review. Source checkout: `library-cit` (read-only).
Inputs: `Agent Context/Feature-Architecture.md`, `Agent Context/Gemini-Instructions.md` (F1, F4, F9-F11, F15, F18, sections 3, 4, 8, 16), `graphify-out/GRAPH_REPORT.md`, and the code in `frontend/src` and `backend/`.

---

## 1. Intent, goals, non-goals

**Why.** The app works as a demo: Firestore-backed borrow, approve and return, a 3D map, local fuzzy search and reviews. It is not safe to put in front of a real campus yet. Any signed-in client can write any document, and `authService.ts` lets a client make itself admin. The owner wants to harden it first, then add library operations, richer catalog content, smart discovery and engagement, roughly in that order.

**Goals (approved, in build order)**
- P0 Hardening: turn off dev quick-login in release builds; decide and harden the backend (FastAPI); add an automated test baseline; split `AdminCatalogScreen` and `Map3DView` with no behaviour change.
- P1 Security: Firestore and Storage rules (only admins approve or edit; students touch only their own data); sign-in limited to the college email domain (configurable).
- P2 Library ops: due-date reminders, overdue push alerts, reminder emails, renew once.
- P3 Catalog content: ISBN barcode scan that fills in title, author and cover; real cover images; a hand-written `summary` field.
- P4 Smart: semantic search that still works when summaries are missing; recommendations ("others also borrowed", popular in your department); an AI librarian that answers from all books' info (RAG).
- P5 Engagement: reading stats, streaks and a top-readers leaderboard; helpful votes on reviews plus moderation; e-books, PDFs and past exam papers with an in-app reader.
- P6 Shelf audit (scan every QR on a shelf, list missing and misplaced books); extension points only for an entrance-to-shelf 3D path.

**Non-goals (explicitly out):** reservations, syllabus mapping, reading lists, offline mode, dark mode, accessibility work, i18n, instant self-checkout. Fines and admin reports are still undecided and are left out of this design entirely.
**Hooks kept in mind (no screens):** reservations and reading lists both key off the new stable `titleId` (section 5). Nothing in this design blocks a `reservations/{titleId_uid}` collection or a `readingLists/{uid}` collection later.

**Anti-goals (would count as failure even if it "works")**
- A student can learn who borrowed a book (today `books.history` and `currentOwner` are readable by every client).
- An AI answer recommends a book the library does not hold, or invents a shelf.
- Email or push spam: duplicate reminders on reruns.
- Printed QR labels have to be reprinted. Copy ids (`LIB1:CS01-1`) must stay valid.

---

## 2. What exists today (facts this design builds on)

| Area | Current state | Consequence |
|---|---|---|
| Data | Firestore `books` (one doc per **physical copy**, id `LIB1:CS01-1`, 167 copies / 160 distinct titles), `activeRequests`, `loans`, `users`, `readLater/{studentId}` | No title-level record. Reviews live in a copy's `ratings[]` array, so reviewing copy 1 does not show on copy 2. |
| Writes | All lending writes are client-side `runTransaction` (`firestoreAdapter.ts`); the student return path updates `books` + `loans`; reviews rewrite the whole `books/{id}` doc | Rules must tightly constrain field diffs, or the writes must move server-side. |
| Identity | Loans and requests are keyed by `studentId` (`STU-9921`), not `uid`. `users/{uid}` is created **by the client**, with `role` set from the email string (`librarian@college.edu` becomes admin) | Privilege escalation. Rules cannot trust `users.role`. |
| Seeding | `ensureBooksSeeded()` writes `books` from the client if the collection is empty | Must be removed: books become admin-write only. |
| Dates | `dueDate` stored as a display string (`"Dec 10, 2026"`) | Cannot be range-queried, so reminders need a `dueAt` Timestamp. |
| Auth | Email/password; `SEEDED_ACCOUNTS` auto-provision when `ALLOW_DEV_QUICK_LOGIN` is true (hard-coded `true` in `config/env.ts`) | Dev backdoor in production. |
| Backend | FastAPI serves JSON-file CRUD, used only when `DATA_PROVIDER='mock'` and `USE_MOCK_DATA=false`; CORS `*` with credentials; no auth | Unused in production mode; insecure if deployed. |
| Map | `Map3DView.tsx` (1332 lines) embeds a ~1200-line Three.js HTML string; loads `three.min.js` r128 **from cdnjs** | Needs network; hard to maintain. Split in P0. |
| Admin | `AdminCatalogScreen.tsx` (1478 lines): tabs `home` (stats + borrow/return queues = Lending Desk), `catalog`, `reshelve`, `profile` + 5 modals | Split in P0. |
| Firebase project files | No `firebase.json`, `firestore.rules`, `firestore.indexes.json` or `functions/` in the repo | Rules and indexes are greenfield. |

---

## 3. Approaches considered

**3.1 Where server logic lives** (emails, reminders, renewals, RAG and embeddings, aggregates)

| Option | Trade-off |
|---|---|
| **A. Keep FastAPI (Python) on Cloud Run as the service layer, plus one tiny Cloud Function for the auth blocking hook.** Firestore events reach Cloud Run through Eventarc; schedules come from Cloud Scheduler with OIDC. **Recommended, and the owner's stated preference.** | One Python codebase that the team already has (D19 in the brief). Python is the natural ecosystem for embeddings and RAG. Scales to zero. Costs: we must verify Firebase ID tokens ourselves, wire Eventarc and Scheduler by hand, and deploy a container. |
| B. Cloud Functions (TypeScript) only; retire FastAPI | Least infrastructure: native triggers, scheduler, secrets and callable auth context. But it throws away the existing backend and the team's Python, and contradicts D19. |
| C. FastAPI only, no Functions | Cannot do `beforeUserCreated` (blocking hooks must be Cloud Functions), and Firestore triggers would need polling. Rejected. |

**Decision (A).** FastAPI is kept and becomes the only place with privileged server logic: emails, push, reminders, overdue alerts, renewals, embeddings, semantic search, the RAG librarian, recommendation and stats batch jobs, ISBN lookup proxying, and role management. The old JSON CRUD routes move to a `dev` router that is mounted only when `APP_ENV=dev`.
Hardening: every non-health route requires `Authorization: Bearer <Firebase ID token>`, verified with `firebase_admin.auth.verify_id_token(token, check_revoked=True)`. The role comes from the `role` custom claim, and the college domain plus `email_verified` are re-checked. App Check tokens are verified when present (enforced later, see risks). CORS is limited to the configured web origins (`CORS_ORIGINS`), `allow_credentials=False` (bearer, not cookies), and methods GET/POST. Native apps do not need CORS at all. Internal routes (`/internal/*` for Scheduler and Eventarc) accept only Google-signed OIDC tokens for a dedicated service account. Per-user rate limits sit on routes that cost money (librarian, semantic search, ISBN lookup) and are stored in `rateLimits/{uid}`.

**3.2 Catalog data shape**

| Option | Trade-off |
|---|---|
| **A. Add a title level: `titles/{titleId}` holds content (summary, cover, ISBN, embedding, rating aggregates, borrow counts); `books/{copyId}` keeps physical state and gains `titleId`.** Recommended. | One summary, cover and embedding per title; reviews per title (fixes today's per-copy bug); recommendations work at title level. Needs a one-time migration, and two docs to read for detail views. |
| B. Keep per-copy docs and duplicate content on every copy | No migration, but summaries and embeddings are duplicated N times, edits fan out, and recommendations double-count copies. |

**3.3 Vector store:** **Firestore vector search** (`findNearest`, a vector index on `titles.embedding`) is recommended: no new vendor, and the catalog is small (around 160 titles). Rejected: Pinecone or pgvector (new vendor and ops), and on-device cosine (the query still needs a server-side embedding, so it saves nothing).

**3.4 Push:** **Expo Push Service** (`expo-notifications`; tokens stored on `users/{uid}`; the backend posts to Expo's push API) is recommended over raw FCM/APNs because Expo handles both platforms with one token type. Constraint: remote push does not work in Expo Go, so from P2 the app needs an EAS development build.

**3.5 PDF reader:** **pdf.js inside `react-native-webview`**, bundled locally, is recommended. It matches the existing WebView pattern and works in Expo Go and on web. Rejected: `react-native-pdf` (native module, so it needs a dev build and does not cover web).

---

## 4. Architecture overview

```
Expo app (RN + NativeWind)
 ├─ repositories (types/index.ts contracts) ── Firestore SDK: reads + rule-constrained writes
 │     (book, lending, review, notification, digital, audit)
 ├─ apiClient.ts ──HTTPS + Firebase ID token──▶ FastAPI on Cloud Run  (/v1/*)
 └─ expo-notifications (push token -> users/{uid}.pushTokens)

Firebase / GCP
 ├─ Auth (+ Identity Platform) ── beforeUserCreated Cloud Function (Python): domain + verified email
 ├─ Firestore ── rules (generated from template with COLLEGE_DOMAIN) ── Eventarc ──▶ FastAPI /internal/events/*
 ├─ Storage ── covers/, digital/ (rules: read = college user, write = admin)
 ├─ Cloud Scheduler (3 jobs, Asia/Kolkata, OIDC) ──▶ FastAPI /internal/jobs/*
 └─ Secret Manager ── BREVO_API_KEY, ANTHROPIC_API_KEY (mounted into Cloud Run)

External: Brevo (email), Expo Push, Open Library + Google Books (ISBN),
          Vertex AI embeddings (gemini-embedding-001), Anthropic Messages API (librarian)
```

**Where each feature lives**

| Feature | Client | Firestore rules / direct writes | FastAPI | Cloud Function |
|---|---|---|---|---|
| Domain sign-in | sign-up form, domain hint, verify-email gate | `email_verified` + domain on every rule | re-checks per request | `beforeUserCreated` |
| Roles | reads claim after `getIdToken(true)` | `token.role == 'admin'` | `POST /v1/admin/roles` sets claim; bootstrap script | - |
| Borrow request / return request | existing transactions | constrained student writes | - | - |
| Approve / decline / confirm return | existing admin transactions | admin only | - | - |
| Renew once | Renew button | loans are not student-writable | `POST /v1/loans/{id}/renew` | - |
| Reminders, overdue alerts, emails | notifications inbox | `notifications` own-read | Scheduler jobs + mail/push senders | - |
| ISBN autofill, covers | barcode scan, form autofill | admin writes `titles` | `GET /v1/isbn/{isbn}` (merge + cache); cover copy to Storage | - |
| Summary | admin editor, detail view | admin writes | re-embed on title write (Eventarc) | - |
| Semantic search | hybrid merge, keyword fallback | - | `POST /v1/search/semantic` | - |
| Recommendations | Detail + Home rails | read aggregate docs | nightly job | - |
| AI librarian | `LibrarianModal` chat | - | `POST /v1/librarian/ask` | - |
| Stats, streaks, leaderboard | Profile + Leaderboard screen | read own stats + public board | nightly job | - |
| Reviews, votes, moderation | own review / vote / report writes | constrained writes | aggregate trigger, auto-hide on reports | - |
| E-books / papers / reader | list + pdf.js reader | admin writes metadata | - | - |
| Shelf audit | continuous scan + diff | admin writes `shelfAudits` | - | - |

**Why the backend owns emails, reminders and RAG:** these need secrets (mail, LLM and embedding keys), schedules, idempotent retries, and data across all users (reminders scan everyone's loans; RAG reads the whole catalog). None of that is safe or possible on the client. Firestore rules cannot send mail, and putting API keys in the app bundle would leak them.

---

## 5. Firestore data model additions

Timestamps are Firestore `Timestamp` (UTC). Day boundaries are computed in `Asia/Kolkata`. Fields marked (legacy) are kept for UI compatibility and are no longer authoritative.

```ts
// NEW titles/{titleId}  (titleId = "T" + zero-padded sequence, from counters/titles in a transaction)
Title {
  id; title; author; category; isbn13?; isbn10?; publisher?; publishedYear?; pageCount?;
  description?;               // short blurb (existing field, moved up from copies)
  summary?;                   // owner's hand-written long summary (P3)
  externalDescription?;       // from Open Library / Google Books, used for embeddings only
  coverUrl?;                  // Storage download URL (P3); coverSource: 'isbn'|'upload'|'none'
  tags?: string[];
  copyIds: string[]; copyCount; availableCount;             // maintained in lending transactions
  averageRating; ratingsCount;                               // from visible reviews (trigger)
  borrowCount;                                               // lifetime, nightly
  embedding?: VectorValue(768); embeddingSource?: 'summary'|'description'|'metadata';
  embeddedTextHash?;                                         // skip re-embedding when unchanged
  alsoBorrowed?: {titleId, score}[];                         // top 10, nightly (P4)
  hasSummary: boolean; updatedAt; updatedBy;
}

// CHANGED books/{copyId}  (copy ids unchanged; QR labels stay valid)
+ titleId; + shelfId/row (unchanged)
- history, currentOwner  -> moved to bookCustody (privacy)
  status; unavailableUntil (kept: public "back on" date only)
- ratings/averageRating/ratingsCount -> moved to titles + reviews subcollection

// NEW bookCustody/{copyId}   (admin read; borrower may read own)
{ uid, studentId, studentName, loanId, borrowedAt, dueAt, history: BookHistoryEntry[] }

// CHANGED loans/{loanId}
+ studentUid; + titleId; + department (denormalised, used for recommendations)
+ issuedAt: Timestamp; + dueAt: Timestamp; (dueDate string kept, legacy)
+ renewals: number (0|1); + renewedAt?; + reminderSentAt: Timestamp|null;
+ overdueNotifiedAt: Timestamp|null; + overdueNotifyCount: number

// CHANGED activeRequests/{reqId}: + studentUid; + titleId
// CHANGED readLater/{uid} (was keyed by studentId; migrated)

// CHANGED users/{uid}
+ pushTokens: string[]; + showOnLeaderboard: boolean (default true, see A7)
+ notificationPrefs: { email: boolean; push: boolean }
  role: kept as a display mirror only; the authority is the custom claim

// NEW studentIds/{studentId} -> { uid }      uniqueness reservation, create-once
// NEW titles/{titleId}/reviews/{uid}         one review per user per title
Review { uid, studentName, rating 1..5, comment, createdAt, updatedAt,
         status: 'visible'|'hidden'|'removed', helpfulCount, reportCount, titleId }
// NEW titles/{titleId}/reviews/{uid}/votes/{voterUid}    { createdAt }
// NEW titles/{titleId}/reviews/{uid}/reports/{reporterUid} { reason, createdAt }

// NEW notifications/{id}  { uid, type:'due_soon'|'overdue'|'renewed'|'approved'|'review_hidden',
//                           loanId?, title, body, createdAt, readAt: Timestamp|null }
// NEW mailLog/{id}       { to, template, loanId?, status:'queued'|'sent'|'failed', attempts, lastError?, sentAt? }
// NEW config/rules       { loanDays:14, renewalDays:14, maxRenewals:1, reminderLeadDays:1,
//                           reminderHourIST:9, overdueHourIST:10, overdueRepeatDays:3,
//                           overdueMaxNotices:5, staffDigestEmails:[], librarianDailyLimit:20 }
// NEW auditLog/{id}      append-only { actorUid, action, target, before, after, at }

// P4/P5 aggregates (server-written only)
// deptPopular/{deptSlug}       { titles: {titleId, count}[], window:'90d', updatedAt }
// userStats/{uid}              { totalReturned, thisMonth, thisYear, byCategory:{}, currentStreakWeeks,
//                                longestStreakWeeks, lastActiveWeek, updatedAt }
// leaderboards/{period}        period = 'month-2026-12' | 'sem-2026-odd'
//                              { entries: {uid, name, department, count}[] (top 50, opted-in only) }
// users/{uid}/readingDays/{yyyy-mm-dd}  { minutes, itemIds[] }  (reader sessions, for streaks)

// P5 digital content
// digitalItems/{id} { kind:'ebook'|'pdf'|'exam_paper', title, titleId?, department?, courseCode?,
//                     year?, semester?, examType?, storagePath, sizeBytes, pageCount?, uploadedBy,
//                     createdAt, visible: boolean }

// P6
// shelfAudits/{id} { shelfId, startedBy, startedAt, finishedAt, scannedIds[], found[], missing[],
//                    misplaced:{copyId, recordedShelfId}[], onLoanPresent[], unknown[], resolutions[] }

// infra
// rateLimits/{uid} { librarian:{day, count}, semantic:{minute, count}, isbn:{day,count} }
// isbnCache/{isbn} { merged metadata, sources, fetchedAt }
// counters/titles  { next }
```

**Migration (P1, one-off script `backend/scripts/migrate_v2.py`, idempotent, dry-run flag, 500-op batches):**
1. Group copies by ISBN if present, else by normalised `title|author`, into `titles`. Set `books.titleId`.
2. Move `books.ratings[]` into `titles/{t}/reviews/{uid}`. Map `studentId` to `uid` via `users`; reviews with no match are kept under a `legacy-{studentId}` id. Status is `visible`.
3. Move `history` and `currentOwner` into `bookCustody`.
4. Backfill `loans` and `activeRequests` with `studentUid`, `titleId`, `issuedAt`, `dueAt` (parse with the same logic as `parseLibraryDate`), `renewals: 0`, `reminderSentAt: null`, `overdueNotifiedAt: null`.
5. Rekey `readLater/{studentId}` to `readLater/{uid}`.
6. Set custom claims from current `users.role` for known admins only.

**Composite and vector indexes (`firestore.indexes.json`)**

| Collection | Fields | Used by |
|---|---|---|
| loans | studentUid ASC, status ASC | My books, history |
| loans | status ASC, dueAt ASC | reminders, overdue jobs |
| loans | titleId ASC, issuedAt DESC | recommendations (batch job also full-scans; small) |
| activeRequests | type ASC, status ASC | admin queues (exists implicitly today) |
| activeRequests | studentUid ASC, type ASC, status ASC | student pending |
| activeRequests | bookId ASC, status ASC | `getRequestForBook` |
| books | shelfId ASC, status ASC | shelf audit |
| books | titleId ASC | title detail |
| reviews (collection group) | status ASC, reportCount DESC | moderation queue |
| reviews | status ASC, helpfulCount DESC | "most helpful" sort |
| titles | hasSummary ASC, title ASC | admin "missing summary" filter |
| notifications | uid ASC, createdAt DESC | inbox |
| digitalItems | kind ASC, department ASC, year DESC | library browser |
| titles | **vector** `embedding` 768-dim COSINE | semantic search, RAG (created with `gcloud firestore indexes composite create --field-config=field-path=embedding,vector-config='{"dimension":"768","flat":"{}"}'`) |

---

## 6. Security rules outline (`firestore.rules`, generated)

`firestore.rules.tmpl` contains `__COLLEGE_DOMAIN__`. `scripts/build-rules.mjs` substitutes `COLLEGE_DOMAIN` from env at deploy time (rules cannot read env). The same value feeds `EXPO_PUBLIC_COLLEGE_DOMAIN` (client UX only), the Cloud Function and Cloud Run.

```
function authed()   { return request.auth != null && request.auth.token.email_verified == true
                        && request.auth.token.email.matches('.*@__COLLEGE_DOMAIN__$'); }
function isAdmin()  { return authed() && request.auth.token.role == 'admin'; }
function me()       { return request.auth.uid; }
function onlyKeys(k){ return request.resource.data.diff(resource.data).affectedKeys().hasOnly(k); }

match /titles/{t}            { allow read: if authed(); allow write: if isAdmin(); }
match /books/{c}             { allow read: if authed();
                               allow create, delete: if isAdmin();
                               allow update: if isAdmin()
                                 || (authed() && onlyKeys(['status'])                       // student return request
                                     && resource.data.status == 'borrowed'
                                     && request.resource.data.status == 'return_pending'
                                     && get(/databases/$(database)/documents/bookCustody/$(c)).data.uid == me()); }
match /bookCustody/{c}       { allow read: if isAdmin() || (authed() && resource.data.uid == me());
                               allow write: if isAdmin(); }
match /activeRequests/{r}    { allow read: if isAdmin() || (authed() && resource.data.studentUid == me());
                               allow create: if authed() && request.resource.data.studentUid == me()
                                 && request.resource.data.status == 'pending'
                                 && request.resource.data.type in ['borrow','return'];
                               allow update, delete: if isAdmin(); }
match /loans/{l}             { allow read: if isAdmin() || (authed() && resource.data.studentUid == me());
                               allow update: if isAdmin()
                                 || (authed() && resource.data.studentUid == me() && onlyKeys(['status'])
                                     && resource.data.status == 'active'
                                     && request.resource.data.status == 'return_pending');
                               allow create, delete: if isAdmin(); }
match /users/{u}             { allow read: if isAdmin() || (authed() && u == me());
                               allow create: if authed() && u == me() && request.resource.data.role == 'student'
                                 && request.resource.data.email == request.auth.token.email
                                 && existsAfter(/databases/$(database)/documents/studentIds/$(request.resource.data.studentId));
                               allow update: if authed() && u == me()
                                 && onlyKeys(['name','department','pushTokens','showOnLeaderboard','notificationPrefs']); }
match /studentIds/{s}        { allow read: if authed(); allow create: if authed() && request.resource.data.uid == me(); }
match /readLater/{u}         { allow read, write: if authed() && u == me(); }
match /titles/{t}/reviews/{u}{ allow read: if authed() && (resource.data.status == 'visible' || u == me() || isAdmin());
                               allow create, update: if authed() && u == me()
                                 && request.resource.data.rating is int && request.resource.data.rating >= 1
                                 && request.resource.data.rating <= 5 && request.resource.data.comment.size() <= 1000
                                 && request.resource.data.status == (resource == null ? 'visible' : resource.data.status)
                                 && request.resource.data.helpfulCount == (resource == null ? 0 : resource.data.helpfulCount)
                                 && request.resource.data.reportCount  == (resource == null ? 0 : resource.data.reportCount);
                               allow delete: if authed() && u == me();
                               allow update: if isAdmin() && onlyKeys(['status']); }
  match /votes/{v}           { allow read: if authed(); allow create, delete: if authed() && v == me() && u != me(); }
  match /reports/{r}         { allow create: if authed() && r == me(); allow read: if isAdmin(); }
match /notifications/{n}     { allow read: if authed() && resource.data.uid == me();
                               allow update: if authed() && resource.data.uid == me() && onlyKeys(['readAt']); }
match /userStats/{u}         { allow read: if authed() && (u == me() || isAdmin()); allow write: if false; }
match /leaderboards/{p}, /deptPopular/{d}  { allow read: if authed(); allow write: if false; }
match /users/{u}/readingDays/{d} { allow read, write: if authed() && u == me(); }
match /digitalItems/{i}      { allow read: if authed() && (resource.data.visible || isAdmin()); allow write: if isAdmin(); }
match /shelfAudits/{a}       { allow read, write: if isAdmin(); }
match /config/{d}            { allow read: if authed(); allow write: if isAdmin(); }
match /auditLog/{a}, /mailLog/{m}, /rateLimits/{r}, /isbnCache/{i}, /counters/{c}
                             { allow read: if isAdmin(); allow write: if false; }   // server only
```

Notes. Rules are not filters, so every client query must include the matching `studentUid == uid` clause; the lending repository changes accordingly. `reviews` rules have two `update` statements in this sketch; in the real file they are merged into one `allow update` with an `||`. Rules cannot enforce "no other pending borrow for this copy"; the admin approval transaction already re-checks `status == on_shelf`, which is sufficient.
**Storage rules:** `covers/**` read `authed()`, write admin; `digital/**` read `authed()`, write admin, `contentType == 'application/pdf'`, size < 50 MB.
**Domain sign-in, three layers:** (1) `beforeUserCreated` blocking function rejects other domains (requires the Identity Platform upgrade); (2) rules require domain + `email_verified`; (3) FastAPI re-checks. The client shows a domain hint and a "verify your email" gate (`sendEmailVerification`, reload, then `getIdToken(true)`). If the Identity Platform upgrade is declined, layers 2 and 3 alone still block all data access; unverified or off-domain accounts just see the gate.

---

## 7. Key interfaces (`frontend/src/types/index.ts`)

```ts
// Auth
interface IAuthRepository {               // existing + :
  sendVerificationEmail(): Promise<void>;
  reloadAndRefreshClaims(): Promise<UserProfile | null>;   // getIdToken(true), read claim role
  registerPushToken(token: string): Promise<void>;
  updatePreferences(p: Partial<Pick<UserProfile,'showOnLeaderboard'|'notificationPrefs'>>): Promise<void>;
  // switchRoleForDev stays optional and is only present when DEV_QUICK_LOGIN is enabled
}

// Catalog (IBookRepository extended; copy methods unchanged in signature)
interface IBookRepository {
  ...existing;
  subscribeToTitles(listener: (titles: Title[]) => void): () => void;
  getTitle(titleId: string): Promise<Title | null>;
  getTitleForCopy(copyId: string): Promise<Title | null>;
  createTitleWithCopies(input: TitleInput, copies: { shelfId: string; row: number }[]): Promise<{ title: Title; copies: Book[] }>;
  updateTitleContent(titleId: string, patch: Partial<TitleContent>): Promise<Title>;  // summary, description, cover, isbn
  uploadCover(titleId: string, localUri: string): Promise<string>;
  lookupIsbn(isbn: string): Promise<IsbnLookupResult | null>;                         // via FastAPI
  // addOrUpdateBookReview -> moved to IReviewRepository (kept as a deprecated shim during P1)
}
type TitleContent = Pick<Title,'summary'|'description'|'coverUrl'|'isbn13'|'publisher'|'publishedYear'|'pageCount'|'tags'>;

// Lending
interface ILendingRepository {
  ...existing;   // queries switch to studentUid internally; signatures keep optional studentId for mocks
  renewLoan(loanId: string): Promise<StudentLoan>;           // FastAPI; throws RenewalError{code:'already_renewed'|'overdue'|'not_active'}
  canRenew(loan: StudentLoan): { ok: boolean; reason?: string };   // client-side hint only
}

interface IReviewRepository {
  subscribeToReviews(titleId: string, sort: 'recent'|'helpful', l: (r: Review[]) => void): () => void;
  upsertMyReview(titleId: string, rating: number, comment: string): Promise<void>;
  deleteMyReview(titleId: string): Promise<void>;
  toggleHelpful(titleId: string, reviewUid: string): Promise<boolean>;
  report(titleId: string, reviewUid: string, reason: string): Promise<void>;
  getModerationQueue(): Promise<Review[]>;                                   // admin
  setStatus(titleId: string, reviewUid: string, s: Review['status']): Promise<void>;   // admin
}

interface INotificationRepository { subscribe(l: (n: AppNotification[]) => void): () => void; markRead(id: string): Promise<void>; }

interface ISearchProvider {
  keyword(titles: Title[], q: string): Title[];                              // existing searchService, offline-capable
  semantic(q: string, opts?: { category?: string; limit?: number }): Promise<SemanticHit[]>;   // FastAPI
}
interface SemanticHit { titleId: string; score: number; quality: 'summary'|'description'|'metadata'; }

interface IRecommendationRepository {
  alsoBorrowed(titleId: string): Promise<Title[]>;            // reads titles.alsoBorrowed, falls back to semantic neighbours
  popularInDepartment(department: string): Promise<Title[]>;
}

interface ILibrarianAssistant {
  ask(question: string, history: { role: 'user'|'assistant'; text: string }[]): Promise<LibrarianAnswer>;
}
interface LibrarianAnswer { text: string; citedTitleIds: string[]; fallback: boolean; }

interface IStatsRepository { getMyStats(): Promise<UserStats | null>; getLeaderboard(period: string): Promise<LeaderboardEntry[]>;
                             logReadingSession(itemId: string, minutes: number): Promise<void>; }
interface IDigitalLibraryRepository { list(f: { kind?: DigitalKind; department?: string; year?: number }): Promise<DigitalItem[]>;
                                      getDownloadUrl(item: DigitalItem): Promise<string>;
                                      upload(meta: DigitalItemInput, localUri: string): Promise<DigitalItem>; }   // admin
interface IShelfAuditRepository { getExpected(shelfId: string): Promise<Book[]>;
                                  diff(shelfId: string, scanned: string[], all: Book[]): ShelfAuditResult;      // pure
                                  submit(r: ShelfAuditResult): Promise<string>;
                                  resolveMisplaced(copyId: string, newShelfId: string, row: number): Promise<void>; }

// Extension point for the deferred 3D path (P6): types only, no implementation
interface IPathfinder { findPath(from: { x: number; z: number }, toShelfId: string): { x: number; z: number }[] | null; }
// ShelfItem gains optional accessPoint?: { x: number; z: number }; LayoutConfig gains optional walkableGrid?
// Map bridge reserves message types 'showPath' | 'clearPath' (ignored by the scene until implemented)
```

Every new interface gets a `Local*` mock next to its Firestore implementation, keeping the existing `DATA_PROVIDER` switch working.

**FastAPI routes (`/v1`, bearer auth):** `POST /loans/{id}/renew`, `GET /isbn/{isbn}`, `POST /search/semantic`, `POST /librarian/ask`, `POST /admin/roles` (admin), `POST /admin/titles/{id}/reembed` (admin). Internal (OIDC): `/internal/jobs/due-reminders`, `/internal/jobs/overdue-alerts`, `/internal/jobs/nightly`, `/internal/events/title-written`, `/internal/events/review-written`, `/internal/events/vote-written`, `/internal/events/loan-written`.

---

## 8. Feature designs (essentials only)

**Renew once (P2).** The server checks: the loan is `active` (not `return_pending`), `studentUid == caller`, `renewals < maxRenewals` (1), `dueAt >= start of today IST` (no renewing once overdue, assumption A3), and the copy has no pending borrow request from someone else. In one transaction it sets `dueAt += renewalDays`, `renewals++`, `reminderSentAt = null`, `overdueNotifiedAt = null`, updates the legacy `dueDate` string, `bookCustody.dueAt`, `books.unavailableUntil` and `activeRequests.dueDate`, then writes `auditLog` and a `renewed` notification. It is self-service, with no admin approval (assumption A2). UI: a Renew button in `CollectionBookCardModal`, disabled with a reason when not allowed.

**Reminders and overdue (P2).**
- `due-reminders`, 09:00 IST: loans where `status=='active'` and `dueAt` falls within tomorrow (IST), skipping any with `reminderSentAt` set. For each, re-read the loan, send push + email + in-app notification, then set `reminderSentAt`. A rerun never double-sends; a missed day is caught because the query also includes `dueAt <= tomorrow end` with `reminderSentAt == null` and `dueAt >= today start`.
- `overdue-alerts`, 10:00 IST: active loans with `dueAt < today start`. Push + in-app on day 1, then every `overdueRepeatDays`, up to `overdueMaxNotices` (assumption A4). Email on day 1 only. One staff digest email (`staffDigestEmails`) plus a push to admins. `return_pending` loans are excluded.
- Mail: Brevo transactional API from Python, templated (due reminder, overdue notice, staff digest, renewal confirmation), recorded in `mailLog` with 3 retries and backoff. Push: Expo push API in batches of 100; tokens Expo reports as invalid are removed from `users.pushTokens`.

**ISBN scan and covers (P3).** In the admin Add/Edit Title form, "Scan ISBN" opens the camera with `barcodeTypes: ['ean13']` (expo-camera, works in Expo Go). The client calls `GET /v1/isbn/{isbn}`, and the server merges results: Open Library `/isbn/{isbn}.json` (+ author and works lookup) first, then Google Books `volumes?q=isbn:` for anything missing; cached in `isbnCache`. The form is prefilled; the admin confirms. On save, if a cover URL was found, the server's `title-written` event downloads it into `covers/{titleId}.jpg` (Open Library rate-limits ISBN-based hotlinking, so we never hotlink) and sets `coverUrl`. The admin can also pick a photo instead (`expo-image-picker`), which matters for Indian textbooks with poor Open Library coverage. Covers render via `expo-image` with caching; with no cover, it falls back to today's pastel letter cover.

**Summary (P3).** `titles.summary` is a multiline admin editor (max 4000 chars) with a "Missing summaries" filter (`hasSummary == false`) in Catalog. `BookDetailModal` shows summary, then description, then nothing. Every save triggers re-embedding.

**Semantic search (P4).**
- Embedding text = `title | author | category | tags | summary || description || externalDescription`, in that priority order.
- `embeddingSource` records which tier was used, so titles without summaries still embed on metadata (degrade gracefully) and results carry a `quality` flag.
- Query flow: rate-limit check, embed the query (Vertex `gemini-embedding-001`, `outputDimensionality: 768`, task type `RETRIEVAL_QUERY`; documents use `RETRIEVAL_DOCUMENT`), `findNearest` top 20, threshold 0.55 (tune), return hits.
- Client: shows keyword **Matches** first (existing `searchService`, now over titles), then **Related** semantic hits not already matched. On timeout (3 s), error, or offline it shows keyword results only, with a small "smart results unavailable" note.

**Recommendations (P4).** The nightly job:
- (a) Co-borrow: for each student, the set of titles borrowed in the last 365 days; count pairs; score = `count / sqrt(nA*nB)`; keep pairs with at least 2 distinct students (privacy and noise); write the top 10 to `titles.alsoBorrowed`.
- (b) Department popularity: loans in the last 90 days grouped by `loans.department`; top 20 written to `deptPopular`.
- Cold start: if `alsoBorrowed` is empty, the client asks the semantic endpoint for the title's own embedding neighbours (`/search/semantic` with `{similarToTitleId}`), then falls back to same category sorted by rating.
- UI: an "Others also borrowed" rail in `BookDetailModal`; a "Popular in {department}" rail on `HomeScreen`.

**AI librarian (P4).**
- `POST /librarian/ask` embeds the question and pulls the top 8 titles via `findNearest`, plus a keyword pass over title and author (catches exact names).
- Context per title: id, title, author, category, shelf label + row (from `layout.json` categories), live `availableCount`, `unavailableUntil`, summary or description (truncated to 800 chars), average rating.
- The system prompt says: answer only from the provided catalog; cite titles by id in a JSON list; say plainly when the library does not hold something.
- The model is called with structured output `{answer, citedTitleIds}`; the server drops any cited id not in the context set (no hallucinated books).
- Limits: 20 questions per user per day; last 6 turns of history. Untrusted user text never goes into the system prompt.
- Client: `LibrarianModal` renders the answer plus tappable book chips (existing shelf and detail tap-through). On error or rate limit it falls back to today's local `searchBooksBySimilarity` behaviour, with `fallback: true`.
- Model: default `claude-opus-5-5` (Anthropic Messages API, Python SDK, low effort for chat, `stop_reason == "refusal"` handled with server-side fallbacks enabled). The owner may choose `claude-haiku-5-5` to cut cost by ~40x (section 10).

**Reading stats, streaks, leaderboard (P5).** All derived server-side, nightly.
- Stats: returned loans (total, month, year, by category).
- Streak (assumption A6): consecutive ISO weeks (IST) with at least one *active day*. An active day is having a book on loan, or a reader session of 5+ minutes logged in `readingDays`.
- Leaderboard: books returned in the period, counting only loans held 2+ days (anti-gaming); top 50 opted-in users; periods are the month and the semester.
- Screens: Profile stats block (replaces the plain `Active | Pending | Returned` row with a richer one), a new `LeaderboardScreen` reached from Profile, and a "show me on leaderboard" toggle.

**Review votes and moderation (P5).** Reviews are visible immediately (post-moderation, assumption A5).
- Other students can mark a review helpful (one vote doc per voter) or report it. The `vote-written` and `review-written` events keep `helpfulCount`, `reportCount` and the title's rating aggregate (visible reviews only) up to date.
- When `reportCount >= 3`, the review is set to `hidden` and lands in the admin queue. The admin restores it (`visible`) or removes it (`removed`); the author gets a `review_hidden` notification.
- A basic profanity wordlist check on write auto-hides pending admin review.
- UI: helpful and report actions in `BookDetailModal`; a sort toggle; a Moderation section in the admin Lending Desk/Home.

**E-books, PDFs, past papers (P5).**
- The admin uploads a PDF (`expo-document-picker`) with metadata to Storage `digital/{id}.pdf` plus a `digitalItems` doc. Students browse a Digital tab section in Collections, filtered by kind, department and year.
- The reader is `PdfReaderScreen`: a WebView with locally bundled pdf.js, given a short-lived download URL; the file is cached via `expo-file-system` for fast re-open (not an offline mode).
- Sessions of 5+ minutes write `readingDays` (feeds streaks). Only content the college holds rights to is uploaded (risk R6).

**Shelf audit (P6).**
- The admin picks a shelf, which opens the scanner in continuous mode (debounce 1.5 s; ignores duplicates and non-`LIB1:` codes). The session persists to AsyncStorage so it can resume.
- Finishing runs a pure `diff()`: found / missing (expected `on_shelf` but not scanned) / misplaced (scanned, but recorded on another shelf) / on loan but present / unknown.
- Results are saved to `shelfAudits`. Per-item actions: move the record here (writes `books.shelfId/row` + `auditLog`) or flag for retrieval.
- It reuses the existing admin "Audit" button area and the QR scanner components.

**3D path (deferred).** Only the `IPathfinder` interface, optional `accessPoint` / `walkableGrid` layout fields and reserved bridge message types (section 7). No algorithm or UI.

---

## 9. Per-phase file-level change list

Paths are relative to the repo root. **N** = new, **M** = modified.

### Phase 0: Hardening (before any feature)
**0a Dev quick-login off in production**
- M `frontend/src/config/env.ts`: read `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN`, `EXPO_PUBLIC_BACKEND_URL`, `EXPO_PUBLIC_COLLEGE_DOMAIN`, `EXPO_PUBLIC_USE_EMULATORS`. `ALLOW_DEV_QUICK_LOGIN = flag && APP_ENV !== 'production'`. If the flag is on and `!__DEV__`, log `console.error` and force it to false.
- N `frontend/app.config.ts` (replaces `app.json`): **throws** (failing `eas build` / `expo export`) when `APP_ENV=production` and `ALLOW_DEV_QUICK_LOGIN=true`; prints a warning for `preview` builds.
- N `frontend/eas.json`: `development` / `preview` / `production` profiles with env values.
- N `frontend/src/services/devAccounts.ts`: move `SEEDED_ACCOUNTS` here. M `authService.ts`: import it only behind the flag; delete the auto-provision and email-based admin promotion paths. M `AuthScreen.tsx`, `ProfileScreen.tsx`: hide Quick Test Accounts when the flag is off.
- N `frontend/.env.example`.

**0b Backend decision and hardening (FastAPI kept)**
- M `backend/main.py`: settings-driven CORS (`CORS_ORIGINS`, no credentials), mount routers `v1`, `internal`, and `dev` (only when `APP_ENV=dev`).
- N `backend/app/settings.py` (pydantic-settings: `APP_ENV, COLLEGE_DOMAIN, CORS_ORIGINS, GCP_PROJECT, SCHEDULER_SA_EMAIL, ...`).
- N `backend/app/auth.py`: `require_user` / `require_admin` dependencies (ID-token verify, revocation, domain, `email_verified`, claim), and `require_google_oidc` for internal routes.
- N `backend/app/firebase.py` (firebase-admin init). N `backend/app/ratelimit.py`.
- M `backend/app/api/endpoints.py` becomes `backend/app/api/dev_mock.py` (legacy JSON CRUD, dev only). N `backend/app/api/v1/__init__.py`, `backend/app/api/internal/__init__.py`.
- N `backend/Dockerfile`, `backend/.env.example`. M `backend/requirements.txt` (+ firebase-admin, pydantic-settings, httpx, anthropic, google-cloud-aiplatform, pytest).
- N `frontend/src/services/apiClient.ts`: fetch wrapper adding the ID token; timeouts; typed errors. M `frontend/src/services/api.ts` to use it in mock+backend mode.
- N `infra/README.md`: deploy commands (Cloud Run, Scheduler jobs, Eventarc triggers, secrets).

**0c Automated tests (baseline before refactor)**
- N `frontend/jest.config.js` (preset `jest-expo`). M `frontend/package.json` (+ jest, jest-expo, @testing-library/react-native, @firebase/rules-unit-testing, firebase-tools dev dep; scripts `test`, `test:rules`, `test:emulator`).
- N `frontend/src/services/__tests__/searchService.test.ts`: tokenisation, word order independence, typo tolerance threshold, empty query, ranking (title > author > category).
- N `frontend/src/services/__tests__/qrEngine.test.ts`: known vectors (fixed input to expected matrix size and finder patterns), `LIB1:` payload round trip via a decoder dev-dep (`jsqr`) on the rendered matrix, PNG CRC/adler checks.
- N `frontend/src/utils/__tests__/dateUtils.test.ts`: `parseLibraryDate` for ISO and `"Dec 10, 2026"`, remaining/overdue days around midnight IST, month boundaries.
- N `frontend/src/services/__tests__/lending.emulator.test.ts` (runs against the Firestore emulator via `EXPO_PUBLIC_USE_EMULATORS`; M `config/firebase.ts` adds `connectFirestoreEmulator`/`connectAuthEmulator`). Cases: borrow request, then approve, sets book `borrowed` + loan `active` + request `approved`; double approve gives exactly one loan; approve when the copy is no longer `on_shelf` throws; return request, then confirm, sets `on_shelf` + `returned`; decline return restores `active`/`borrowed`; two students requesting the same copy (the second is rejected); later phases add renew-once (second renew fails).
- N `firebase/tests/rules.test.ts` (after P1 rules exist; a skeleton is written in P0): one test per rules row in section 6. These include: a student reading another student's loan is denied; a student self-promoting `role` is denied; a student writing `books.title` is denied; a student review with `helpfulCount: 99` is denied; an off-domain or unverified token is denied everywhere.
- N `backend/tests/test_auth.py`, `test_renew.py`, `test_jobs_idempotent.py` (pytest + emulator; reminders rerun sends nothing new).
- N `.github/workflows/ci.yml`: typecheck, jest unit tests, emulator suite (rules + lending), pytest.

**0d Pure refactors, no behaviour change** (each a separate PR, verified by the 0c tests plus a manual smoke checklist)
- `AdminCatalogScreen.tsx` (1478 lines) becomes:
  - N `frontend/src/screens/admin/AdminShell.tsx`: tab state, data loading (`loadCatalog`, subscriptions), bottom nav, shared modals. `AdminCatalogScreen.tsx` stays as a re-export so `App.tsx` is unchanged.
  - N `screens/admin/LendingDeskTab.tsx`: current `home` tab (3D preview, stats, borrow/return queues, approve/decline handlers).
  - N `screens/admin/CatalogTab.tsx`: current `catalog` tab (search, list, add/edit/delete).
  - N `screens/admin/ReshelveTab.tsx` + `screens/admin/GuidedReshelveModal.tsx` (full-screen map modal + guided card + `RESHELVE_STORAGE_KEY` logic).
  - N `screens/admin/AdminProfileTab.tsx`.
  - N `components/admin/AddBookModal.tsx`, `components/admin/BookAuditTrailModal.tsx`, `components/admin/TermsModal.tsx`.
  - N `components/icons/AdminIcons.tsx` (`HistoryIcon`, `CheckMarkIcon`, `Cube3DIcon`, `ChevronLeft/RightIcon`, `ProfileAvatar`, `TermsDocIcon`, `LogoutArrowCircleIcon`, `CloseXIcon`).
  - N `screens/admin/useAdminData.ts` (hook holding books / categories / layout / pending queues + handlers).
- `Map3DView.tsx` (1332 lines) becomes:
  - N `components/map3d/Map3DView.tsx`: RN/web wrapper, WebView/iframe, bridge send/receive (lines ~16-85 today). Old path re-exports it.
  - N `components/map3d/scene/buildSceneHtml.ts`: assembles the HTML document (head, CSS) from parts.
  - N `components/map3d/scene/sceneScript.ts`: the Three.js scene JS as a string export, split by section into `scene/materials.js.ts`, `scene/campus.js.ts` (paths, corridor, buildings), `scene/libraryRoom.js.ts` (room, shelves, desks, librarian), `scene/interaction.js.ts` (camera, controls, raycast, message handlers).
  - N `components/map3d/bridge.ts`: typed message unions (`MapInbound`, `MapOutbound`), including reserved `showPath`/`clearPath`.
  - The CDN script tag for three r128 is kept as-is (no behaviour change). Bundling it locally is listed under risks as a follow-up.

### Phase 1: Security and data foundation
- N `firebase.json`, `.firebaserc`, `firestore.rules.tmpl`, `storage.rules`, `firestore.indexes.json`, `scripts/build-rules.mjs`, `scripts/seed-emulator.ts` (dev accounts with claims, emulator only).
- N `functions/` (Python): `main.py` with `before_user_created` (domain + `email_verified`; sets the default `role: 'student'` claim), `requirements.txt`.
- N `backend/scripts/migrate_v2.py`, `backend/scripts/set_admin.py`. N `backend/app/api/v1/admin.py` (`POST /roles`).
- M `frontend/src/types/index.ts`: `Title`, `TitleInput`, `Review`, `BookCustody`, loan/request/user field additions, `IReviewRepository`, extended `IAuthRepository`/`IBookRepository`.
- M `services/firestoreAdapter.ts`: remove `ensureBooksSeeded`; queries by `studentUid`; approve/confirm/decline transactions also write `bookCustody`, `dueAt`, `issuedAt`, `titles.availableCount`; student return writes only allowed fields; `addBook` becomes `createTitleWithCopies` (copy ids still from `generateNextBookId`).
- N `services/reviewRepository.ts` (+ local mock). M `components/BookReviewModal.tsx`, `BookDetailModal.tsx`, `CollectionsScreen.tsx`, `ProfileScreen.tsx` (reviews history) to use it.
- M `services/authService.ts`: client `users` create with `studentIds` reservation in a batch; `sendEmailVerification`; claims-based role; domain check (`APP_CONFIG.COLLEGE_DOMAIN`).
- M `screens/AuthScreen.tsx`: sign-up form returns (domain-limited: name, roll number, department, email, password), plus a verify-email gate state. M `App.tsx`: route on `emailVerified` + claim role.
- M `services/readLaterService.ts`: key by `uid`. M `services/lendingService.ts` (local mock parity).
- N `frontend/src/services/__tests__/rules` coverage completed in `firebase/tests/rules.test.ts`.

### Phase 2: Library ops
- N `backend/app/api/v1/loans.py` (renew), `backend/app/api/internal/jobs.py` (due-reminders, overdue-alerts), `backend/app/services/mail.py` (Brevo + templates in `backend/app/templates/*.html`), `backend/app/services/push.py` (Expo), `backend/app/services/notify.py` (fan-out + `notifications` + `mailLog`), `backend/app/services/timeutil.py` (IST day bounds).
- M `frontend/package.json` (+ expo-notifications, expo-device); M `app.config.ts` (notifications plugin, Android channel).
- N `frontend/src/services/pushService.ts` (permission, token, `registerPushToken`, foreground handler). N `services/notificationRepository.ts`. N `screens/NotificationsScreen.tsx` (bell entry on `HomeScreen`).
- M `services/lendingService.ts` / `firestoreAdapter.ts` (`renewLoan` via `apiClient`, `canRenew`). M `components/CollectionBookCardModal.tsx` (Renew button + states), `screens/CollectionsScreen.tsx` (renewed badge).
- M `screens/ProfileScreen.tsx` (notification preferences). N `config/rules` seed in `scripts/seed-emulator.ts` + prod seeding note.

### Phase 3: Catalog content
- N `backend/app/api/v1/isbn.py`, `backend/app/services/isbn_sources.py` (Open Library, Google Books, merge), `backend/app/api/internal/events.py` (`title-written`: cover copy to Storage, re-embed stub until P4).
- M `frontend/package.json` (+ expo-image, expo-image-picker). N `components/admin/IsbnScanSheet.tsx` (expo-camera EAN-13). M `components/admin/AddBookModal.tsx` (Scan ISBN, autofill, cover preview/upload, summary editor). N `components/admin/TitleContentEditor.tsx` (edit summary/cover of existing titles). M `screens/admin/CatalogTab.tsx` (Missing-summary filter, title vs copy grouping).
- N `components/BookCover.tsx` (expo-image with pastel fallback). M `BookDetailModal.tsx`, `ShelfBooksModal.tsx`, `CollectionsScreen.tsx`, `CollectionBookCardModal.tsx` to use `BookCover` and show summary.

### Phase 4: Smart features
- N `backend/app/services/embeddings.py` (Vertex client, text builder, hash), `backend/app/services/vector.py` (`find_nearest`), `backend/app/api/v1/search.py`, `backend/app/api/v1/librarian.py`, `backend/app/services/rag.py` (context builder, prompt, citation filter), `backend/app/api/internal/jobs.py` (+ `nightly`: co-borrow, dept popularity), `backend/scripts/backfill_embeddings.py`.
- M `services/searchService.ts` (operates on `Title`, exports `keyword`), N `services/searchProvider.ts` (hybrid merge, timeout, fallback). M `components/ShelfBooksModal.tsx`, `screens/HomeScreen.tsx` (Matches / Related sections).
- N `services/recommendationRepository.ts`; M `BookDetailModal.tsx` (Others also borrowed rail), `HomeScreen.tsx` (Popular in department rail).
- N `services/librarianAssistant.ts`; M `components/LibrarianModal.tsx` (chat thread, chips, fallback banner).

### Phase 5: Engagement and content
- M `backend/app/api/internal/jobs.py` nightly (+ userStats, streaks, leaderboards). M `backend/app/api/internal/events.py` (+ review-written, vote-written aggregates, auto-hide, profanity list `backend/app/data/wordlist.txt`).
- N `services/statsRepository.ts`, `screens/LeaderboardScreen.tsx`; M `ProfileScreen.tsx` (stats + streak + leaderboard toggle and entry).
- M `services/reviewRepository.ts` (votes, report, moderation); M `BookDetailModal.tsx` (helpful/report, sort); N `screens/admin/ModerationPanel.tsx` (inside LendingDeskTab).
- M `frontend/package.json` (+ expo-document-picker). N `assets/pdfjs/` (pinned pdf.js build), `screens/PdfReaderScreen.tsx`, `services/digitalLibraryRepository.ts`, `components/DigitalLibrarySection.tsx` (in Collections), `components/admin/DigitalUploadModal.tsx` (in CatalogTab).

### Phase 6: Shelf audit and path hooks
- N `services/shelfAuditRepository.ts` (+ pure `diff` with unit tests `__tests__/shelfAudit.test.ts`), `screens/admin/ShelfAuditScreen.tsx`, `components/admin/AuditResultList.tsx`. M `QRScannerScreen.native.tsx` / `.web.tsx` (continuous-scan mode prop, `onScan` callback), `screens/admin/AdminShell.tsx` (entry point).
- N `services/navigation/IPathfinder.ts` (interface only). M `types/index.ts` (`accessPoint?`, `walkableGrid?`). M `components/map3d/bridge.ts` (reserved types already added in P0).

---

## 10. External services and costs (verify current pricing before launch)

| Service | Use | Plan / cost estimate (one college, ~3,000 students, ~200 titles) |
|---|---|---|
| Firebase **Blaze** (pay as you go) | Required for Cloud Functions, Cloud Run, Scheduler, Eventarc, new Storage buckets | Free quotas likely cover usage; set a **budget alert** (e.g. INR 1,000/month) |
| Identity Platform upgrade | `beforeUserCreated` blocking hook | Free tier covers ~50k MAU (verify) |
| Cloud Run (FastAPI) | API + jobs + events | Within free tier (2M requests/month); scale to zero, so expect cold starts of 1-3 s (min-instances 0; set 1 at ~USD 10-15/month if latency matters) |
| Cloud Scheduler | 3 jobs (due, overdue, nightly) | 3 jobs free per billing account; USD 0.10/job/month beyond |
| Firestore | Data + vector search | Free tier 50k reads/day; nightly jobs read all loans (small). Vector queries billed as reads |
| Cloud Storage | Covers + PDFs | ~5 GB free in eligible regions; PDFs are the main growth |
| Brevo | Transactional email | Free 300/day; reminders + overdue for 3,000 students fit. Needs a verified sender domain (SPF/DKIM) |
| Expo Push | Push notifications | Free |
| EAS Build | Dev/production builds (push needs a dev build) | Free tier (queued builds) is enough |
| Open Library / Google Books | ISBN metadata, covers | Free; Google Books key optional (keep it in Secret Manager) |
| Vertex AI `gemini-embedding-001` | Title + query embeddings | Negligible: ~200 titles x ~300 tokens once, plus queries (pennies/month; verify price) |
| Anthropic Messages API | AI librarian | Per question ~3k input + ~400 output tokens. `claude-opus-5-5` ($4 / $20 per MTok) is about USD 0.02/question, so ~USD 20 per 1,000 questions. `claude-haiku-5-5` ($0.10 / $0.50) is about USD 0.0005/question. Capped by the 20/day/user limit. Model choice is the owner's call |

---

## 11. Risks and mitigations

| # | Risk | Mitigation |
|---|---|---|
| R1 | Rules break existing client flows (rules are not filters; legacy docs lack `studentUid`) | Migration runs **before** rules deploy; emulator rules tests; staged deploy (rules in test project first) |
| R2 | Remote push needs an EAS dev build; the team currently uses Expo Go | Switch to a dev build at the start of P2; email + in-app inbox still work in Expo Go |
| R3 | Identity Platform upgrade not approved | Rules + FastAPI already block off-domain/unverified users; the blocking hook is defence in depth |
| R4 | Cold starts on Cloud Run make the librarian and renew feel slow | Client spinners; min-instances 1 if needed; search falls back after 3 s |
| R5 | RAG hallucination or prompt injection via reviews/summaries | Context is catalog fields only (no review text in v1); citation ids filtered server-side; "not in catalog" instruction; rate limits |
| R6 | Copyright on e-books and past papers | Admin-only upload; a "rights confirmed" checkbox stored on `digitalItems`; takedown = `visible:false` |
| R7 | Leaderboard privacy (DPDP Act) and gaming | Opt-out toggle (default visible; owner may flip to opt-in, A7); 2-day minimum loan; only name + department shown |
| R8 | Co-borrow recommendations reveal individual borrowing | Minimum 2 distinct students per pair; aggregates only |
| R9 | Email to spam / Brevo daily cap | Verified domain; push + in-app as second channel; `mailLog` with retries |
| R10 | Three.js loaded from cdnjs (network dependency, supply chain) | Unchanged in P0 (no behaviour change); follow-up: bundle a pinned build locally |
| R11 | Migration groups two editions into one title, or splits one title | Dry run prints the groupings for admin review; ISBN wins when present; admin can split/merge titles later via `updateTitleContent` + copy reassignment |
| R12 | Client still writes lending transactions (not fully server-authoritative) | Rules constrain every field diff; moving approve/return to FastAPI later is possible behind the same `ILendingRepository` |
| R13 | Refactor regressions in the large screens | Tests first (0c), split in small PRs, manual smoke checklist per tab |

---

## 12. Recommended phase order and dependencies

```
P0a dev-login flag ─┐
P0c tests baseline ─┼─▶ P0d refactors (need tests) ─┐
P0b FastAPI harden ─┘                              ├─▶ P1 rules + domain + migration ─┬─▶ P2 ops (renew, reminders, push, email)
                                                    │                                 ├─▶ P3 catalog content ─▶ P4 smart (needs summaries/embeddings, titles)
                                                    │                                 │                         └─▶ P5 engagement (stats need P2 loans fields; votes need P1 reviews)
                                                    │                                 └─▶ P6 shelf audit (needs P0d scanner/admin split)
```

1. **P0a + P0c in parallel**, then **P0b**, then **P0d**. P0 must land before feature work. P0c's emulator lending tests become the regression net for P1.
2. **P1** depends on P0b (role endpoint, auth dependency) and the P0c rules-test harness. Run the migration first, then indexes, then rules.
3. **P2** depends on P1 (`dueAt`, `studentUid`, claims, `notifications` rules).
4. **P3** depends on P1 (`titles`). It can run in parallel with P2 if staffed.
5. **P4** depends on P3 (summaries, `externalDescription`, the title-written event) and P2's nightly-job plumbing.
6. **P5** depends on P1 (reviews subcollection) and P2 (loan timestamps).
7. **P6** depends on P0d (scanner and admin split) and P1 (admin-only writes). It can slot anywhere after P1, but the owner asked for it last.

---

## 13. Assumptions (my calls; please check)

- A1 Sign-in stays email/password (adds sign-up, domain-limited, with email verification). Google sign-in is not added now because it needs a dev build and Workspace confirmation.
- A2 Renewal is self-service and instant (no admin approval), limited to one renewal of `renewalDays` (14) from the current due date.
- A3 A loan cannot be renewed once overdue or while a return is pending.
- A4 Overdue push repeats every 3 days, at most 5 notices; email only on day 1; staff get one daily digest.
- A5 Reviews publish immediately; 3 reports auto-hide pending admin review (post-moderation).
- A6 A streak is weekly (consecutive ISO weeks with loan or reader activity), not daily, because the app has no daily reading signal for physical books.
- A7 Leaderboard is opt-out (default visible, name + department). The owner may choose opt-in for privacy.
- A8 Students may self-register on the domain (no import-only member list). Roll number uniqueness is enforced via `studentIds`.
- A9 Loan period stays 14 days; `config/rules` holds all tunables; no holiday calendar yet.
- A10 FastAPI is kept (approved). One Python Cloud Function exists only for the blocking hook.
- A11 The AI librarian default model is `claude-opus-5-5`; switching to `claude-haiku-5-5` for cost is the owner's decision.
- A12 Region: `asia-south1` for Cloud Run, Scheduler and Firestore (if the Firestore DB already lives elsewhere, Cloud Run follows the DB region).
- A13 Titles are grouped by ISBN, else normalised title + author; copy ids and QR labels never change.

## 14. Left to the builder

Exact UI layouts (follow the existing NativeWind style in `Feature-Architecture.md`), email copy, the semantic threshold value, prompt wording, pdf.js build choice, smoke-checklist contents, and CI caching.
