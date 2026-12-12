# Library Navigator v2: Integrated Design (catalog, shelf memory, knowledge hub, admin CMS)

Date: 2026-12-12. Status: final design for planning. The owner's decisions are fixed (listed in section 0). No owner Q&A was held; my own calls are marked **[A#]**.
Supersedes, where they conflict: `design.md` (P1-P6) and `design-knowledge-hub.md` (P7-P12). Every change is listed in 0.2.
Read-only inputs: `library-app/` at commit `79d1207` (Phase 0 done), `data/books.json` (116 of 4,222 titles summarised: 50 verified, 57 partial, 9 unverified; 80 have chapter lists), `data/titles.csv`, and `data/CIT_Library_Organized.xlsx` (sheets Titles, Copies, Departments; 4,223 titles, 22,840 copies, 680 of them reference copies; no shelf or row data).

---

## 0. Decisions, intent, reconciliations

### 0.1 Fixed owner decisions (summary)
- Real copy ids are accession numbers, with new QR labels. The spreadsheet import and the catalog-loading fix come right after the rules.
- The assistant is cheap model first and escalates only for hard questions. It may give general explanations, labelled "not from a library book". **No chat logs are stored.**
- No student editors, moderators or faculty workflow: the owner/admin team runs everything. Skipped: anonymous custom-stage signals, faculty picks, volunteer contents-page photos, hosted podcast audio (links only). Tech Weekly is drafted, then admin-reviewed, and never auto-published.
- Build all remaining hub features: club hub, reels, roadmaps with custom stages, search, assistant, fun dashboard, Tech Weekly, plus cheap extras.
- **The existing frontend look and flow stay unchanged.** New screens are plain on purpose. Logic lives in services and hooks.
- Mobile-light and cheap: lazy screens, no heavy libraries, versioned catalog packs, Cloud Run scaled to zero, free tiers.
- No-code operations: an admin CMS handles every content type, books, club accounts and settings, with no redeploy.
- Smart shelf allocation with location memory, a seeded first placement for all 22,840 copies, and integration with the existing reshelve flow.
- Mock content ships in v1 through the same data model.

**Intent.** One small app where a student finds what to learn, which real book on which real shelf covers it, and what clubs and the tech world are publishing. One admin team runs it from inside the app. The librarian never has to work out where a book goes.

**Anti-goals** (inherited plus new):
- The app invents a book, a chapter or a shelf.
- Students can see who borrowed what.
- Reels optimise for watch time.
- The Firestore bill grows with each app open.
- Content changes need a developer.
- The new features change how today's screens look.

### 0.2 Changes to the earlier designs (explicit)

| # | Earlier design said | v2 decision | Why |
|---|---|---|---|
| C1 | design.md anti-goal: `LIB1:CS01-1` labels must stay valid | Real copies get `LIB1:ACC-<accNo>` (for example `LIB1:ACC-19903`). The 167 demo copies are deleted after import. The `LIB1:` prefix is kept, so the scanner filter still works. | Owner decision. The demo labels never matched real stock. |
| C2 | `subscribeToBooks` / `subscribeToTitles` stream whole collections | Students read **versioned packs** (gzipped JSON in Cloud Storage) plus one manifest doc. Availability is read on demand from per-department docs. Admin lists are paged queries. | 22,840 reads per open is the main cost trap (hub 2.2). |
| C3 | Firestore vector index (design 3.3); server FTS5 + vectors service with a daytime min-instance (hub 3.1A) | **v1 has no embeddings.** Search runs in the client: MiniSearch over a search pack, with topic-alias expansion. The assistant retrieves with in-memory BM25 over the same pack on Cloud Run (scale to zero). Embeddings stay an optional later add-on. | Cheapest option, with no always-on instance. 4,223 titles is small enough for BM25. |
| C4 | `mod` claim, club member roles, moderation queue, reports, trusted clubs | **Admin only.** Clubs are profile records ("club accounts") with no logins. The moderation framework is dropped. Only a lightweight `feedback` ("report an error") remains. | Owner decision. |
| C5 | Assistant transcripts kept 30 days (hub K12) | **Nothing stored.** History lives only in client memory. The server keeps counters only (rate limit, monthly cost). | Owner decision. |
| C6 | Tech Weekly may auto-publish (hub Q9) | Never. A weekly job creates a draft and an admin publishes it. | Owner decision. |
| C7 | Podcast uploads up to 60 MB | Links only (Spotify, YouTube, SoundCloud, Apple, any https). | Owner decision. |
| C8 | Contents-page scan, plus Open Library TOC fetch | Chapters come only from the books-summary pipeline (`books.json.chapters`), imported through the admin page. No OCR and no TOC API job. | That data source exists and is checked. |
| C9 | Reels: AI-drafted cards, student editors, club video | Cards only, built from books-summary hooks, hotspots and facts plus admin-written cards, with ambient sound. No video in v1. | No editors; mobile-light. |
| C10 | `roadmapSignals` aggregates of custom stages | Dropped. Custom stages are private. | Owner decision. |
| C11 | Faculty picks; leaderboard opt-out (design A7) | Faculty picks are out. Leaderboard is **opt-in**. | Owner decision; privacy. |
| C12 | Summaries hand-written in P3 | Imported from `books.json` into `titleContent`. Editable in the CMS. | The data exists. |
| C13 | Reshelve queue in AsyncStorage on one device | Firestore `reshelveTasks`, with an AsyncStorage cache. | Memory must survive devices. |
| C14 | Assistant default Opus 5.5 | `claude-haiku-5-5` first, escalating to `claude-opus-5-5`, with a monthly budget guard. | Owner decision. |
| C15 | Scheduler: 3 separate P2 jobs, plus 6 hub jobs | Exactly **3 jobs** (`morning`, `nightly`, `weekly`), each fanning out internally. | Stays within the free Scheduler quota. |
| C16 | Phase order P1..P12 | New order in section 9. Catalog import and packs come right after rules. Shelf memory follows. | Owner decision. |

---

## 1. Architecture and how the dots connect

```mermaid
flowchart LR
  subgraph App["Expo app (existing screens unchanged + plain new screens, lazy)"]
    UI["Thin screens"] --> HK["hooks (useX)"] --> SV["services (pure logic + repos)"]
    SV --> PK["packCache (FileSystem, versioned)"]
    SV --> MS["MiniSearch index (built on device)"]
  end
  subgraph FB["Firebase / GCP asia-south1"]
    FS[("Firestore\nmanifest, titles, books, availability,\nshelves, reshelveTasks, locationEvents,\nCMS drafts, userRoadmaps, userStats")]
    GCS[("Cloud Storage\npacks/*.json.gz, ambient/*.m4a,\nexports/*.csv")]
    CR["FastAPI on Cloud Run (min 0)\n/v1/admin/* publish, import, seed-placement\n/v1/assistant/ask, /v1/roadmaps/custom-stage\n/internal/jobs/{morning,nightly,weekly}"]
    SCH["Cloud Scheduler (3 jobs)"]
  end
  LLM["Anthropic API\nHaiku 5.5 -> Opus 5.5"]
  EXT["GitHub search, HN Algolia, RSS"]
  SV -- "manifest (1 read) + own docs" --> FS
  PK -- "download on version change" --> GCS
  SV -- "ID token" --> CR
  CR --> FS & GCS & LLM
  SCH --> CR
  CR -- weekly draft --> EXT
```

**The connecting idea.** Everything hangs off two keys: **`titleId`** (from the spreadsheet `Title_ID`) and **topic slugs** (`topics` vocabulary). Everything a student sees is published by the admin as a **pack**.

| From | To | Link (data) | Used by |
|---|---|---|---|
| Spreadsheet | titles, books | `Title_ID`, `Acc.No.` to `LIB1:ACC-n` | everything |
| books-summary | titleContent | `title_id`: summary, chapters, key_topics, subjects_served, hook, hotspot_concepts, interesting_facts, similar_in_library, mood_tags | detail, search, reels, assistant |
| titleContent.key_topics + subjects_served + call-number prefix | titles.topics (slugs) | alias match to the `topics` vocabulary (plus a one-off Haiku batch for unsummarised titles) | search facets, roadmap suggestions, reels targeting |
| Roadmap stage | titles | `topics[]` gives the computed `suggestedTitleIds`, plus `pinnedTitleIds`; `coverage` is good, thin, dated or none | roadmaps, gaps, book requests |
| Reel card | title / stage / post / issue | `cta {kind,id}`, `topics[]` | "Find this book", "Open stage" |
| Club post | titles, stages | `linkedTitleIds`, `topics[]` | post page, search, assistant |
| Tech Weekly item | topics, titles | `topics[]`, `linkedTitleIds` (picked by the admin) | issue page, search |
| Search pack | all published kinds | one doc shape `{kind,id,title,text,topics}` | search, assistant retrieval |
| Location memory | title and copy home slot | `books.loc`, `titles.locMemory` | reshelve, add book, map pin, "where is it" in search and assistant |
| Student actions (borrow and return, stage done, reel "learned", review) | userStats | nightly job | XP, badges, streak, recap, leaderboard |
| Roadmap gaps + search misses + assistant "not held" | insights, bookRequests | counters, no user ids | admin purchase list |

**Code layering rule.** Screens hold layout only. Hooks (`useSearch`, `useReelsSession`, `useRoadmap`, `useShelfSuggestion`...) hold state. Services hold pure logic, and repositories hold IO. Every pure module gets Jest tests. A later UI redesign then replaces screens only.

---

## 2. Final scope

| Area | In (v2) | Out / later |
|---|---|---|
| Security | design.md P1 rules, domain sign-in, claims (role admin or student), rules tests | `mod` claim, club roles |
| Catalog | Spreadsheet import (titles, copies, accession ids), versioned catalog and search packs, `availability/{dept}`, paged admin catalog, batch QR label sheet, re-import diff | Demo catalog (deleted) |
| Shelf | Shelf registry (bays, rows, capacity), deterministic allocator, location memory, seeded placement CSV with review loop, reshelve and add-book integration, shelf audit (design P6) on the same memory | 3D pathfinding (interface only, as in design.md) |
| Content data | books.json import into titleContent, topic vocabulary, tag pass | OCR, TOC APIs, hand-summary drive |
| Admin CMS | Generic content engine (draft, validate, preview, publish, unpublish, rollback), per-type forms, CSV/JSON bulk import, club accounts, settings, audit log, sample-content removal | Multi-admin approval chains |
| Club hub | Clubs (admin-made profiles), articles (mini-markdown), podcast episodes (links plus notes), events (date field) | Student publishing, comments, likes, hosted audio, video |
| Reels | 10 card types, vertical swipe sessions, ambient sound (muted by default, quiet hours), save and learned, healthy-use limits | Video reels, AI auto-generation without admin publish |
| Roadmaps | Admin-authored roadmaps, computed book suggestions, coverage and gaps, private custom stages, progress, book request from gap | Aggregated custom-stage signals, AI roadmap drafts (later, optional) |
| Search | Client search over titles, authors, departments, topics, chapters (where imported), stages, posts, reels, Tech Weekly. Exact-id detection. Filters. "Show on map". | Book full text, semantic vectors (later option) |
| Assistant | RAG over packs and titleContent, tiered models, labelled general explanations, citations filtered, rate and budget limits, golden-set eval | Chat storage, write tools beyond "add custom stage" and "request book" |
| Dashboard | XP, levels, weekly streak, badges, goals, weekly recap, opt-in leaderboard, reading stats | Daily streaks, view-based XP |
| Tech Weekly | Weekly draft job (GitHub search, HN, curated RSS), Haiku 2-line notes, admin edit and publish, archive | Auto-publish, arXiv |
| From design.md | P2 ops (renew, reminders, push, email), P3 ISBN autofill and covers (inside the CMS book editor), P5 reviews and votes, P5 digital PDFs | Reservations, reading lists, fines (unchanged non-goals) |
| Extras (cheap) | X1 book requests, X2 "Show on map" everywhere, X3 daily concept card, X4 exam-saver shelf, X5 similar-in-library rail, X6 librarian insights, X7 "back on shelf" alerts | Study circles, project board, flashcards with spaced repetition |

---

## 3. Cost-lean decisions and monthly estimate

**Decisions**
1. **Packs, not collection reads.** `meta/manifest` (1 doc) lists pack versions. Packs live at `packs/<name>.v<n>.json.gz` with `Cache-Control: public, max-age=31536000, immutable`, so each version URL is unique. The client downloads a pack only when its version changes.

   | Pack | Contents | Size |
   |---|---|---|
   | `catalog` | id, title, authors, year, departments, callNo, copies, issuable, home slot, topics, hasContent | ~180 KB gz |
   | `search` | catalog fields plus stage, post, reel and issue docs | ~250 KB gz |
   | `chapters` | lazy, loaded on the first chapter query | ~30 KB now, about 600 KB at full coverage |
   | `hub` | clubs, posts, events | small |
   | `reels` | small | small |
   | `roadmaps` | small | small |
   | `weekly-<yyyy-ww>` | one issue | small |

2. **Firestore reads per student open** are about 6-10:
   - manifest: 1
   - own user doc: 1
   - own loans and requests queries: about 3
   - userStats: 1
   - availability: 1-2 per detail view, cached for 2 minutes

   Admin lists use paged queries (`limit 50`).
3. **Content collections are admin-only in Firestore.** Students never read CMS docs, only packs. This keeps the rules simple and reads flat.
4. **Cloud Run** runs with min-instances 0, 512 MiB, concurrency 40. Cold starts of about 2-4 s are accepted. The assistant shows a typing state.
5. **Three Scheduler jobs**, all on the free quota:
   - `morning` (09:00 IST): due reminders and overdue notices.
   - `nightly` (02:00): stats, XP, badges, leaderboards, roadmap suggestion recompute, availability reconcile, shelf-model counts.
   - `weekly` (Sun 18:00 recap; Mon 06:00 Tech Weekly draft, via a day-of-week branch in `nightly`).
6. **No new paid vendors.** Email via Brevo free (300/day). Push via Expo (free). LLM via the Anthropic Messages API. Plain Messages API, not Managed Agents: Managed Agents keeps session history, and the owner wants no chat storage.
7. **Budget guard.** The server tracks `usage/{yyyy-mm}.assistantUsd`. Over `config/app.assistantMonthlyBudgetUsd` (default 25), escalation to Opus stops. Over 1.5x the budget, the assistant falls back to search-only answers. A GCP budget alert is set at INR 2,500.
8. **Hosting.** Firebase project on the Blaze plan. Firestore and Cloud Run in `asia-south1`. Admin web on Firebase Hosting (the same Expo app's web export; admins can use phone or web). Packs bucket: the default bucket. If egress shows up on the bill, move packs to a `us-central1` bucket inside the Storage free tier [A1].

**Monthly estimate** (3,000 students, ~1,000 daily active users, 2 opens per day; prices from the claude-api skill table for Haiku 5.5 at $0.10/$0.50 and Opus 5.5 at $4/$20 per MTok; verify GCP prices before launch):

| Item | Assumption | USD/month |
|---|---|---|
| Firestore reads | ~20k student + ~5k admin + ~10k jobs per day, about the 50k/day free tier | 0-2 |
| Firestore writes and storage | <5k writes/day; <1 GB | 0-1 |
| Cloud Storage and egress | packs ~0.7 MB first download, ~3 MB/device/month in updates, 3k devices about 9 GB; ambient sound ~0.4 MB once | 0-2 |
| Cloud Run | ~15k requests, ~20k vCPU-s (free tier 180k) | 0-1 |
| Scheduler | 3 jobs | 0 |
| Assistant | ~9k questions; 85% Haiku (~4k in, 0.5k out, about $0.0007 each) = $6; 15% Opus capped by budget (about $0.03 each) is up to $25 | 10-30 |
| Tech Weekly and one-off tagging | Haiku; tagging via Message Batches (50% off), under $1 one-off | <1 |
| Email, push, EAS builds | free tiers | 0 |
| **Total running** | | **~USD 12-35 (about INR 1,000-3,000)** |
| Fixed, outside the monthly run | Google Play $25 once; Apple Developer $99/year (about $8/month) if iOS ships | |

Without Opus escalation the bill is about USD 5-10/month.

---

## 4. Data model and security rules (new or changed only)

Base: design.md section 5. Changes: `titles` come from the spreadsheet, and `books` gain accession and location fields. All timestamps are Firestore `Timestamp`.

```ts
// CHANGED titles/{titleId}            titleId = spreadsheet Title_ID ("T0001")
Title { id; title; authors: string[]; publisher?; year?; edition?; departments: string[]; primaryDept;
  callNo?; callNoClean?; callNoValid: boolean; isbn13?; copyCount; issuableCount; referenceCount;
  topics: {slug, source:'summary'|'ddc'|'llm'|'admin'}[];  hasContent: boolean;
  locMemory?: { home?: Slot; counts: Record<SlotKey, number> /* top 5 */; lastAt };
  dataFlags: string[]; updatedAt; updatedBy }
type Slot = { shelfId: string; bay: number; row: number };  type SlotKey = `${string}:B${number}:R${number}`;

// CHANGED books/{copyId}              copyId = "LIB1:ACC-<accNo>"
+ accNo: number; + titleId; + resourceType: 'issuable'|'reference'; + loc: Slot & { confirmedAt; confirmedBy; source:'seed'|'suggest'|'override'|'audit'|'manual' } | null
+ lastSeenAt?; status gains 'withdrawn'.  shelfId/row kept as mirrors of loc (existing UI reads them).

// NEW titleContent/{titleId}          admin-write; published fields copied into packs
{ summary, chapters: string[], keyTopics, prerequisites, difficulty, subjectsServed, bestFor, hook, moodTags,
  hotspots: {concept, angle}[], facts: string[], similar: titleId[], verification, editionNote, sources: string[],
  status: 'draft'|'needs_review'|'published', importedFrom:'books-summary'|'admin', importedAt }

// NEW availability/{deptSlug}         ~18 docs; written inside lending transactions (admin) + nightly reconcile
{ counts: Record<titleId, number /* on-shelf issuable */>, backOn: Record<titleId, string /* ISO date */>, updatedAt }

// NEW meta/manifest                   { packs: Record<name, {v:number, url, sha256, bytes, publishedAt}>, configV }
// NEW config/app                      { quietHours:{start:'22:00', end:'07:00'}, reelSessionSize:10, reelSessionsPerDay:3,
//                                       assistantDailyLimit:20, opusPerUserPerDay:3, assistantMonthlyBudgetUsd:25,
//                                       models:{cheap:'claude-haiku-5-5', deep:'claude-opus-5-5'}, xpWeeklyCap:300, ambientDefault:'soft-pad' }

// SHELF MEMORY (section 6)
shelves/{shelfId}      { label, mapItemId, bays, rows, slotCapacity, slots: Record<'B03R2', {cap, used}>, zoneDepts: string[] }
config/shelfRules      { v, deptDefault: Record<dept, shelfId[]>, callRanges: {shelfId, bay, from, to}[], referencePolicy:'top_row_same_bay'|'ref_shelf',
                         fillTarget: 0.8, nearFull: 0.9, bulkCopyThreshold: 40 }
locationEvents/{id}    append-only { copyId, titleId, from: Slot|null, to: Slot, reason:'seed'|'reshelve'|'add'|'move'|'audit',
                         suggested?: {slot: Slot, rule, score}, accepted: boolean, overrideNote?, actorUid, at }
reshelveTasks/{id}     { copyId, titleId, title, status:'pending'|'done'|'skipped', suggestion: Suggestion, createdAt, doneAt?, doneBy?, finalSlot? }
shelfModel/dept        server-only { counts: Record<dept, Record<`${shelfId}:B${n}`, number>>, processedUntil }
placementRuns/{id}     { createdAt, by, status:'draft'|'applied', csvPath, summary: Record<shelfId,{copies, cap, fillPct}>, diffCounts }

// CMS (all: status 'draft'|'published'|'archived', isMock, version, updatedAt, updatedBy, publishedAt?, publishAt?)
topics/{slug}          { name, aliases[], parent?, ddcPrefixes[], freeResources: {label,url,kind}[] }
clubs/{clubId}         { name, slug, tagline, description, logoUrl?, links:{label,url}[], contactEmail?, order }
posts/{postId}         { clubId, kind:'article'|'podcast'|'event', title, excerpt(<=280), body? (mini-markdown <=20k),
                         audioUrl?/videoUrl? (external, allowlisted or https), durationMin?, showNotes?, eventAt?, venue?,
                         topics[], linkedTitleIds[], linkedRoadmapIds[], coverUrl? }
reels/{reelId}         ReelCard (section 8.2)
roadmaps/{roadmapId}   { slug, title, domain, summary, level, estWeeks, order,
                         stages: Stage[] /* embedded, max 15 */ }
  Stage { id, order, title, description(<=500), topics[], outcomes[] (<=5), pinnedTitleIds[], suggestedTitleIds[] (server),
          coverage:'good'|'thin'|'dated'|'none' (server), freeResources[] (<=5), optional, estHours }
weeklyIssues/{yyyy-ww} { title, intro, items: {kind:'news'|'repo', title, url, source, note(<=240), topics[], linkedTitleIds[],
                         repo?:{stars, language, license}}[], candidates: same[] (job output, not published) }
feedback/{id}          student create-only { kind:'reel'|'title'|'post'|'issue', targetId, reason, uid, createdAt }   // no reading by students
bookRequests/{id}      { title, author?, topic?, roadmapStageRef?, requestedBy(uid), voteCount, status:'open'|'ordered'|'arrived'|'declined', adminNote? }
  /votes/{uid}
auditLog/{id}          server-only { actorUid, action, target, summary, at }

// STUDENT-OWNED
userRoadmaps/{uid}/items/{roadmapId} { startedAt, lastActiveAt, stageProgress: Record<stageId,{status:'todo'|'doing'|'done', doneAt?}>,
                                       customStages: {id, title, afterStageId, topics[], suggestedTitleIds[], coverage}[] /* <=5 */, hiddenStageIds[] }
users/{uid}/private/prefs   { soundOn:false, leaderboardOptIn:false, goals:{booksPerMonth?, stagesPerMonth?} }
users/{uid}/private/activity { week:'2026-W50', reelsLearned:n, reelsSaved: reelId[] (<=200), sessionsToday:{date,n} }
userStats/{uid}        server-only { xp, level, weekStreak, freezeUsedMonth, badges[], monthReturned, totalReturned, stagesDone,
                         recap:{week, books, stages, xp, topTopics[]}, updatedAt }
leaderboards/{period}  server-only { entries:{uid, name, dept, xp}[] /* top 20, opted-in */ }
usage/{yyyy-mm}, rateLimits/{uid}, insights/{yyyy-ww} (search misses, not-held counts; no uids)   server-only
```

**Rules outline** (adds to design.md section 6, using its `authed()`, `isAdmin()`, `me()` and `onlyKeys()` helpers):
```
match /meta/{d}, /config/{d}, /availability/{d}, /shelves/{s}       { allow read: if authed(); allow write: if isAdmin(); }   // shelves write also server
match /titles/{t}                         { allow read: if isAdmin(); allow write: if isAdmin(); }   // students use packs; detail via titleContent pack
match /titleContent/{t}, /topics/{x}, /clubs/{x}, /posts/{x}, /reels/{x}, /roadmaps/{x}, /weeklyIssues/{x}
                                          { allow read, write: if isAdmin(); }                         // CMS drafts never student-readable
match /books/{c}                          { allow read: if authed(); ...design.md update rules unchanged }   // single-copy getDoc by QR/accession
match /reshelveTasks/{x}, /locationEvents/{x}, /placementRuns/{x}, /shelfModel/{x}
                                          { allow read: if isAdmin(); allow create, update: if isAdmin();
                                            allow delete: if false; }                                   // locationEvents: update false (append-only)
match /feedback/{x}                       { allow create: if authed() && request.resource.data.uid == me()
                                               && request.resource.data.reason.size() <= 500; allow read: if isAdmin(); }
match /bookRequests/{b}                   { allow read: if authed();
                                            allow create: if authed() && request.resource.data.requestedBy == me()
                                               && request.resource.data.voteCount == 0 && request.resource.data.status == 'open';
                                            allow update: if isAdmin() && onlyKeys(['status','adminNote']); }
  match /votes/{u}                        { allow read: if u == me(); allow create, delete: if authed() && u == me(); }
match /userRoadmaps/{u}/items/{r}         { allow read, write: if authed() && u == me()
                                               && request.resource.data.customStages.size() <= 5; }   // suggestions written by server via API
match /users/{u}/private/{d}              { allow read, write: if authed() && u == me(); }
match /userStats/{u}                      { allow read: if authed() && (u == me() || isAdmin()); allow write: if false; }
match /leaderboards/{p}                   { allow read: if authed(); allow write: if false; }
match /usage/{x}, /rateLimits/{x}, /insights/{x}, /auditLog/{x} { allow read: if isAdmin(); allow write: if false; }
```
Storage rules:
- `packs/**`: read if authed; write server only (the admin SDK bypasses rules).
- `ambient/**`: read if authed; write admin, `audio/mp4`, under 300 KB.
- `cms/img/**`: read if authed; write admin, images under 500 KB.
- `exports/**`: admin only.

Pack URLs are Storage download URLs and need no auth token. They are long random URLs; the content is public-catalog grade [A2].
Every rules row gets one test in `frontend/tests/rules/rules.test.ts`.

**Indexes:**
- `books (titleId, accNo)`
- `books (loc.shelfId, loc.bay, loc.row)`
- `reshelveTasks (status, createdAt)`
- `locationEvents (titleId, at desc)`
- `locationEvents (copyId, at desc)`
- `posts (status, clubId, publishedAt desc)` (admin list)
- `bookRequests (status, voteCount desc)`

---

## 5. Admin CMS (no-code operations)

### 5.1 Engine (one mechanism for every type)
- **Field spec per type.** `frontend/src/cms/specs/<type>.ts` declares each field `{key, label, kind, required, max, options?, refKind?}`. Field kinds: `text`, `longtext`, `markdown`, `url`, `select`, `tags`, `topicRefs`, `titleRefs`, `list<sub-spec>`, `number`, `bool`, `date`, `image`, `audio`.
  - One generic `<ContentForm spec value onChange errors/>` renders every type.
  - `validate(spec, value)` gives `{field, message}[]`, plus per-type extra checks.
  - Examples: title refs must exist in the catalog pack; a URL must be https; a podcast host must be on the allowlist or be explicitly https.
- **Server is authoritative.** Mirror pydantic models live in `backend/app/cms/models.py`. A shared fixture set (`seed/fixtures/cms-valid/*.json`, `cms-invalid/*.json`) runs against both the TS validators (Jest) and pydantic (pytest) in CI. That parity test keeps the two from drifting.
- **Lifecycle.** `draft` > `published` > `archived`, with optional `publishAt`. The nightly job publishes scheduled items.
  - The admin saves drafts straight to Firestore (rules: admin only).
  - **Publish / Unpublish** calls `POST /v1/admin/content/{type}/{id}/publish|unpublish`. The server re-validates, sets status, writes `auditLog`, rebuilds the affected pack, uploads it, and bumps `meta/manifest`.
  - Pack rebuilds are debounced: one rebuild per type per 10 s (an in-process coalescing lock; a "Publish all pending" button exists too).
- **Preview.** "Preview as student" opens the real student component (`ReelCard`, `ArticleView`, `RoadmapView`, `IssueView`, `TitleInfoView`) with the draft object in a modal. This works because student components are pure (props in).
- **Rollback.** The last 5 versions of each pack are kept. "Roll back" re-points the manifest to the previous version, so a bad publish is undone in seconds.
- **Bulk import** (`BulkImportScreen`):
  1. The admin picks type and file (CSV or JSON) with `expo-document-picker`; on web this is a file input.
  2. The client parses it (papaparse for CSV) and maps columns using a per-type column map (`cms/importMaps.ts`, documented in the screen's help text with a downloadable template CSV).
  3. A client-side validation table shows row, field and error.
  4. The admin chooses "Import N valid rows as drafts" or "... and publish".
  5. The client calls `POST /v1/admin/import/{type}` with the rows. The server re-validates, batch-writes 400 per batch, and returns created, updated and rejected rows.
  6. The import is idempotent by natural key: `titleId`, `slug`, or `issue week`.
- **Sample content.** Mock items have `isMock: true` and show a "Sample" badge in admin lists and a small "sample" tag for students. "Remove all sample content" archives them and rebuilds the packs.

### 5.2 Per type

| Type | Admin screens and actions | Validation highlights | Bulk import |
|---|---|---|---|
| **Books / titles** | Catalog admin: search (from the catalog pack) > title page (metadata, topics, copies list paged 50, location memory, content tab), Add title, Add copies (next accession numbers or typed), Withdraw copy, Print labels (batch QR sheet, web print, 24 per A4), ISBN autofill (design P3) | accNo unique; callNo normalised (`callNoClean`) and invalid ones flagged, not blocked; departments from the known list | **Accession register (xlsx or csv)**: diff of new, changed and missing copies; apply. **books-summary `books.json`**: maps to `titleContent` (see below). Topics CSV. |
| **Book content** (titleContent) | Content tab: summary, chapters (list editor), hooks, hotspots, facts, similar, verification badge, Publish | unknown `title_id` rejected; `similar` filtered to existing ids; chapters max 80 | `books.json`: `verified` imports as `published`. `partial` and `unverified` import as `needs_review`, with a "Review queue" list and "Approve selected" [A3]. |
| **Clubs** (accounts) | List, Edit (name, tagline, description, logo upload under 200 KB, links, contact), order, archive | slug unique; links https | CSV of clubs |
| **Articles** | Club > Posts > New article: title, excerpt, body (mini-markdown: `#`, `**`, lists, code, links; live preview), topics, linked titles and roadmaps, cover | body under 20k characters; at least one topic; links https | JSON array of posts |
| **Podcasts** | New episode: title, show notes (mini-markdown), external URL (Spotify, YouTube, SoundCloud, Apple, or any https), duration, topics, linked titles | URL host allowlist or https; no file upload | CSV |
| **Events** | New event: title, date and time, venue, club, link | date in the future when publishing | CSV |
| **Reels** | List with type filter, editor by card type (fields change per type), "Generate from book" (prefills a card from titleContent hook, hotspot or fact; the admin edits), ambient choice, Preview (full-screen swipe), Publish | headline 90 characters max, body 220 characters max; `cta` target exists; fact cards need `sourceUrl` or a titleContent source | JSON (reel cards); "Generate drafts from N books" makes one draft per selected title |
| **Roadmaps** | Editor: header fields, stage list (add, reorder, delete), per stage topics, pinned titles (title picker), free resources. "Recompute suggestions" shows suggested books, coverage chips and a gap list live. | 3-15 stages; each stage at least 1 topic; pinned ids exist; resources https | JSON roadmap |
| **Tech Weekly** | Week list > draft issue: candidates (from the job, each with score and note) > "Add to issue", reorder, edit note, add a manual item (URL, title, note), link titles, Preview, Publish | 5-12 items; note 240 characters max; URL canonical, no trackers | JSON items |
| **Topics** | Vocabulary list, aliases, parent, DDC prefixes, free resources | slug kebab-case unique; alias collisions flagged | CSV |
| **Ambient sounds** | List of loops, upload `.m4a` (under 300 KB, 60 s max), preview, set default | MIME and size | n/a |
| **Settings** | Form over `config/app`: quiet hours, limits, assistant budget, model ids (select from 2 allowed values), XP cap | numeric ranges | n/a |
| **Book requests / insights** | Requests sorted by votes, status change; insights: top search misses and not-held topics per week, roadmap gaps | n/a | CSV export |

Entry point: one new row, "Content & settings", in the existing `AdminProfileTab`, which opens `AdminCmsHome`. That is the only visible change to existing admin screens besides the reshelve card additions (6.6) [A4].

---

## 6. Smart shelf allocation and location memory

### 6.1 Physical model
The 3D map has 7 shelf objects at 50 books each, which is a demo scale. Real stock is 22,840 copies. **Each map shelf therefore becomes a section** with `bays x rows x slotCapacity`. The map look is unchanged. A location is `{shelfId, bay, row}`, shown as "North Shelf 1 · Bay 4 · Row 2".
`ShelfElevationView` keeps showing rows. Bay appears only in text labels.
Default configuration (editable in Shelf Setup): 7 rows, 35 copies per slot, and bays sized so total capacity is 22,840 / 0.8 fill = ~28,550, which gives 17 bays per section [A5]. The owner must enter real numbers (open item 1).

### 6.2 Department-to-section default (seed proposal; editable)

| Section (map shelf) | Departments | Copies |
|---|---|---|
| SH-CS-1 North Shelf 1 | CSE, call numbers 000-005.99 | ~2,450 |
| SH-CS-2 North Shelf 2 | CSE 006+ and no call number, AI-DS, CSBS | ~2,550 |
| SH-EC-1 North Shelf 3 | ECE, BME | ~4,030 |
| SH-ME-1 North Shelf 4 | Mech, Mctr, Maintenance | ~4,980 |
| SH-PH-1 North Shelf 5 | EEE | ~2,760 |
| SH-CE-1 North Shelf 6 | Civil, Garden, Maths, Physics, Chemistry, S&H | ~4,490 |
| SH-REF-1 North Shelf 7 | General, Management, English, plus all 680 reference copies | ~2,270 |

The CSE split point is chosen as the call-number median at seed time. EEE gets its own section because ECE plus EEE (6,660) would overflow a single section. The section `category` and `color` labels in `layout.json` stay as they are (no look change). Section labels shown in admin come from `shelves/{id}.label`. Multi-department titles use `primaryDept`, the first department listed.

### 6.3 Allocator (pure, deterministic, explainable)
`frontend/src/services/shelf/allocator.ts`:
`suggest(input, ctx) -> Suggestion = {best: Candidate, alternatives: Candidate[2], reasons: string[]}`

- input: `{copyId, titleId, callNoClean?, primaryDept, resourceType, currentLoc?}`
- ctx: `{rules, shelves (occupancy), titleMemory, siblingLocs (other copies' loc), neighbours (5 nearest call numbers with loc, from the catalog pack), deptCounts}`

Candidates are generated by rules in priority order. Each carries `{slot, rule, base}`:

| Rule | Condition | Base score | Reason template |
|---|---|---|---|
| R1 copy memory | copy has a confirmed `loc` | 100 | "This copy was last shelved here (12 Nov)" |
| R2 siblings | other copies of the title have a `loc` (mode slot) | 90 | "4 other copies of this title are here" |
| R3 title memory | `titles.locMemory.home` or the top count | 80 | "This title is usually kept here (7 placements)" |
| R4 call-number range | `callNoClean` falls in a `callRanges` entry; row interpolated by position within the range | 70 | "Call no 005.13 is in range 004-005.99 (Bay 3)" |
| R5 neighbours | nearest call-number neighbours' slot (mode) | 60 | "Next to 005.12 Kernighan and 005.14 Stroustrup" |
| R6 department learned | `shelfModel.dept` top bay for primaryDept, row with most free space | 50 x share | "62% of CSE books here were placed in Bay 5" |
| R7 department default | `deptDefault[primaryDept]` first section, first bay with free space | 40 | "Default section for CSE" |
| R8 fallback | any slot with free space nearest the entrance | 10 | "Nearest free space" |

Then:
1. **Hard constraints.** Reference copies follow `referencePolicy` (default: top row of the same bay, else SH-REF-1). A slot with `used >= cap` is not eligible. Its candidate is replaced by the nearest free row in the same bay, then the adjacent bay, keeping the rule label with the suffix "(original row full)".
2. **Score.** `score = base + 5 x (number of other rules agreeing on the same slot) - (fill > nearFull ? 15 : 0)`.
3. **Tie-break.** Lower shelf order, then lower bay, then lower row.
4. **Output.** Best plus 2 alternatives on different slots, each with its reasons.

The same inputs always give the same output. No randomness, no model. Jest covers every rule, full slots, reference copies, ties and an empty memory.

### 6.4 Memory updates (on confirm or override)
`shelfRepository.confirmPlacement(taskOrCopy, finalSlot, suggestion)` runs **one Firestore transaction** (admin):
1. `books/{copy}.loc = finalSlot + {confirmedAt, confirmedBy, source: finalSlot == suggestion.best ? 'suggest' : 'override'}`. The legacy `shelfId` and `row` mirror it.
2. If the slot changed: `shelves` occupancy goes down on the old slot and up on the new one. A slot counts copies assigned to it, including copies on loan, so a borrowed book's space stays reserved and R1 almost always fits.
3. `titles/{t}.locMemory`: counts[slot]++, trimmed to the top 5. `home` becomes the slot holding the majority of current copies.
4. Append to `locationEvents` (with `suggested`, `accepted`, `overrideNote?`).
5. `reshelveTasks/{id}` becomes done.

The nightly job folds new `locationEvents` into `shelfModel/dept`. **Rules are never changed automatically.** When 3 or more overrides in 30 days move one call range to another bay, Shelf Setup shows a card: "Update range 621.38x to Bay 6?" with Apply or Dismiss.

### 6.5 Initial placement of 22,840 copies (seed with review)
`backend/scripts/seed_placement.py` (or `POST /v1/admin/placement/draft` from Placement Review):
1. Group copies by section (6.2). Reference copies follow `referencePolicy`.
2. Sort within a section by (`callNoValid` first, then `callNoClean` in natural DDC order; no call number sorts after, by title), then `titleId`, then `accNo`.
3. Fill bays, then rows, sequentially up to `slotCapacity x fillTarget`, which leaves 20% room to grow. **All copies of one title stay in one slot** when they fit. Titles above `bulkCopyThreshold` (40 copies, for example T4046 with 195) are marked `BULK` and placed across consecutive rows. They are listed for a possible "textbook bank" decision (open item 2).
4. Derive `callRanges` from the result: per bay, the first and last `callNoClean`. Write them as a **draft** `shelfRules` so the live R4 matches the seed exactly.
5. Output `exports/placement-<run>.csv` with columns `accNo, copyId, titleId, title, dept, callNo, shelfId, bay, row, rule, flags`, plus a per-section summary (copies, capacity, fill %).
6. Review loop: the admin downloads the CSV, edits it in Excel if needed, and uploads it back. The server shows a diff (moved counts, capacity overflows rejected per row). "Apply" writes `books.loc` with `source: 'seed'` (batches of 400), recomputes `shelves.slots.used`, writes `titles.locMemory.home`, activates `shelfRules`, and records one `locationEvents` summary per batch, not per copy, to save about 22k writes [A6].

### 6.6 Plugging into existing flows

| Flow | Change (look kept) |
|---|---|
| `useAdminData.confirmReturn` | After a confirmed return, call `shelfService.createReshelveTask(copy)`, which runs the allocator and writes a `reshelveTasks` doc. The local `ReshelveItem` gets `shelfId` and `row` (and new optional `bay`, `reasons`, `alternatives`) from the suggestion. AsyncStorage stays as an offline cache. `reshelveStorage.ts` gains a Firestore sync. |
| `useAdminData.markReshelved` | Calls `confirmPlacement(task, task.suggestion.best)`. A new optional `markReshelvedAt(id, slot, note)` handles overrides. |
| `GuidedReshelveModal` card | Shows the same target text with bay added, then one small grey line with the top reason, plus two text buttons: "Other spots" (2 alternatives) and "Put elsewhere" (shelf, bay and row picker). These are additions inside the existing card [A4]. |
| `AddBookModal` | Pre-fills shelf and row from `suggest()` with the reason underneath. The librarian can still change them. Save then calls `confirmPlacement`. |
| `moveBookRow` | Routed through `confirmPlacement` with reason `move`. |
| 3D map | `selectedShelfId` already highlights the section. Add an optional bridge message `highlightSlot {shelfId, row}`, which the scene ignores until implemented, so the golden HTML stays identical. |
| Shelf audit (design P6) | Scanning a shelf compares against `books.loc` and sets `lastSeenAt`. "Move record here" uses `confirmPlacement` with reason `audit`. |
| Student "where is it" | Catalog pack `home` slot, plus "Show on map" opens the existing map with `selectedShelfId`. |

---

## 7. Simple frontend screens (plain lists and cards)

All new screens are `React.lazy` modules in `src/features/<area>/screens/` and render inside a tiny state-based stack (`src/features/nav/SimpleStack.tsx`; no navigation library). Entry points:
- Student: one "Explore" button added to the `HomeScreen` header, which opens `ExploreHome`.
- Assistant: the existing `LibrarianModal` keeps its UI and switches its service.
- Admin: the "Content & settings" row (5.2).

| Screen | Purpose | Reads |
|---|---|---|
| ExploreHome | Menu: Search, Reels, Roadmaps, Clubs, Tech Weekly, My dashboard, Requests; daily concept card (X3) | manifest; reels pack |
| SearchScreen | One box; grouped results (Books, Chapters, Roadmap stages, Articles and podcasts, Reels, Tech Weekly); filters (department, available now, kind); "Show on map" | search pack (+ chapters pack lazily); availability docs for visible results |
| TitleInfoScreen | Summary, chapters, topics, hook, similar-in-library (X5), copies available, home slot, "Show on map", "Request" if none on shelf, report error | catalog pack, content from search pack entry, `availability/{dept}` |
| ReelsScreen | Vertical full-screen swipe session of N cards; sound toggle; save, learned, CTA; end card | reels pack; `users/{uid}/private/activity`; ambient file |
| RoadmapsList / RoadmapScreen | Roadmaps; stages with books (availability), coverage chips, gaps with free resources and a "Request book" button; mark done; add custom stage (private) | roadmaps pack; `userRoadmaps/{uid}`; availability; `POST /v1/roadmaps/custom-stage` |
| ClubsList / ClubScreen | Club cards; club page with posts and events | hub pack |
| ArticleScreen / EpisodeScreen | Mini-markdown article; podcast episode notes plus "Listen on ..." link | hub pack |
| EventsScreen | Upcoming events sorted by date | hub pack |
| TechWeeklyScreen | Latest issue plus archive list | `weekly-<week>` pack, manifest |
| DashboardScreen | XP, level, streak, badges, goals, last recap, leaderboard (opt-in toggle), sound and quiet-hours prefs | userStats, leaderboards/current, private/prefs |
| MyRequestsScreen | Book requests: own and top-voted, vote | bookRequests (query, limit 30) |
| LibrarianModal (existing UI) | Assistant answers: book chips, a labelled "General explanation, not from a library book" box, fallback | `POST /v1/assistant/ask` |
| **Admin** AdminCmsHome | Type tiles with draft and published counts, pack status and versions, "Publish all pending", "Remove sample content" | CMS collections (count queries), manifest |
| ContentListScreen(type) | Paged list, status filter, publish toggle | `<type>` collection (limit 50) |
| ContentEditorScreen(type) | Generic form, inline errors, Preview, Save, Publish, Unpublish | the doc; catalog pack for refs |
| BulkImportScreen | Pick file, map, validate table, import | none (server write) |
| CatalogAdminScreen / TitleAdminScreen | Search titles, copies, add copies, labels, content tab, location memory timeline | catalog pack; `books where titleId` (paged); `locationEvents` (limit 20) |
| ShelfSetupScreen | Sections, bays, rows, capacity, department defaults, call ranges, range-update cards | `shelves/*`, `config/shelfRules` |
| PlacementReviewScreen | Seed run: summary, download CSV, upload edited CSV, diff, apply | `placementRuns`, `exports/` |
| TechWeeklyEditor | Candidates to issue, publish | `weeklyIssues/{week}` |
| SettingsScreen, RequestsAdmin, InsightsScreen, AssistantUsageScreen | Config form; requests; misses and gaps; month count, cost and budget | `config/app`, `bookRequests`, `insights`, `usage` |

**Dependencies added (total):**

| Package | Size | Used for |
|---|---|---|
| `minisearch` | ~7 KB gz | search |
| `expo-audio` | small | reel ambient |
| `expo-document-picker` | small | admin import |
| `papaparse` | ~7 KB gz | admin only, lazy |

Markdown uses an in-house `MiniMarkdown.tsx` (about 120 lines). Gradients use the existing `react-native-svg`. Nothing else is added.

---

## 8. Mock content spec (v1)

### 8.1 Where seeds live and how they load
`library-app/seed/content/`:
- `clubs.json`
- `posts.json`
- `reels.json`
- `roadmaps.json`
- `techweekly-2026-W50.json`
- `topics.csv`
- `ambient/manifest.json`

Every item has `isMock: true`. Loading happens one of two ways, and both use the same server validators and write path as the admin import:
- `backend/scripts/seed_content.py --target emulator|prod [--publish]` calls the same `cms.service.import_items()` used by `POST /v1/admin/import/{type}`.
- The admin uploads the same files on BulkImportScreen.

Seeds are never imported by screens. CI runs `seed_content.py --dry-run`, so a seed that references a non-existent `titleId` fails the build.

### 8.2 Reels (10 cards, varied types; all reference real titles; text from `books.json`)
Card schema: `{id, type, layout:'gradient'|'cover'|'split'|'stat', palette, headline, body?, bullets?[], front?/back? (quiz), stat?:{value, unit, caption}, titleId?, cta:{kind:'title'|'stage'|'post'|'issue'|'url', id}, sourceNote, topics[], ambient?, durationHintSec}`.

| # | Type | Content (source) |
|---|---|---|
| 1 | hook | T1551 *The C Programming Language*: "The 'hello, world' you typed on day one started in this thin book." CTA title |
| 2 | fact | T1326 *Operating System Concepts*: why it is called the "dinosaur book". CTA title |
| 3 | concept (3 bullets) | T0934 *Database System Concepts*: ACID via the bank-transfer problem; the UPI hook |
| 4 | quiz flip | T0859 *Cryptography and Network Security*: "How can two strangers agree on a secret in public?" with Diffie-Hellman on the back |
| 5 | big number | T4046 *Steam Table*: "374 °C · 221 bar" critical point; "195 copies: one is waiting for you" |
| 6 | analogy | T1643 Forouzan: "Envelopes inside envelopes" (encapsulation) |
| 7 | myth vs fact | T3489 Miller & Freund: central limit theorem ("you need normal data" is a myth) |
| 8 | where to find | T0635 *AIMA*: hook plus a location line **rendered from the catalog pack home slot**, never stored text |
| 9 | roadmap step | DevOps stage "Linux & the shell": "3 books here (2 are dated), 2 free guides". CTA stage |
| 10 | club spotlight | Mock club podcast episode 1. CTA post |

**Feel.** Full-screen vertical pages (`FlatList` with `pagingEnabled`, `snapToInterval = window height`, `decelerationRate="fast"`, `windowSize=3`). Each card has:
- a big type headline, plus an SVG gradient or blurred cover-colour background;
- a progress dots bar, a small title chip, and a bottom action row (Save, Learned, CTA);
- a fade and slide-in animation via the existing reanimated, kept light.

Session rules:
- Sessions of `reelSessionSize` (10). The order is a deterministic shuffle seeded by the date and uid, with no two consecutive cards on the same title or topic.
- After the session, a "Done for now" end card shows 3 topics and "Find these books".
- At most `reelSessionsPerDay` sessions per day. During quiet hours the screen shows "Back tomorrow".
- XP comes only from "Learned" and "Open book", never from views.

### 8.3 Ambient sound (cheap, legal, very light)
- **Produced by our own script, not samples.** `scripts/audio/gen_ambient.py` (numpy + scipy; output encoded with ffmpeg) synthesises 4 loops of 24 s each at 32 kHz mono:
  - `soft-pad`: Cmaj9 sine and triangle pad, 3 s attack, 0.07 Hz tremolo, gentle low-pass at 2 kHz.
  - `rain-hush`: pink noise band-passed at 300-1,200 Hz with slow amplitude drift.
  - `warm-drone`: two detuned sines at 110 and 110.4 Hz, a fifth at 10%, and faint noise.
  - `night-bells`: sparse pentatonic FM bell hits every 3-5 s (fixed seed), with a feedback-delay "reverb".
- **Seamless loops.** The last 2 s are equal-power crossfaded into the start.
- **Quiet output.** Normalised to -20 dBFS peak, then gain at playback 0.25.
- **Encoding.** `ffmpeg -c:a aac -b:a 32k -ac 1` to `.m4a`, about 100 KB each, about 400 KB total.
- Because the audio is generated from code with no third-party samples, the project owns it outright. `ambient/manifest.json` records `{"license":"CC0-1.0, generated by gen_ambient.py", "seed":..., "params":...}`, so anyone can regenerate it.
- **Delivery.** The seed uploads the loops to Storage `ambient/`. The client downloads a loop only on the first unmute and caches it in FileSystem. Nothing is bundled, so the app stays small.
- **Playback.** `expo-audio` player with `loop=true`, a 1.5 s fade-in, and a pause when the user leaves Reels or the app goes to the background.
  - **Muted by default.** The toggle is stored in `private/prefs.soundOn`.
  - **Quiet hours** (`config/app.quietHours`): sound is forced off and the toggle hidden.
  - Respects the device silent switch (iOS `playsInSilentMode: false`).
- Per reel `ambient` overrides the default. Admins can upload new loops (5.2).

### 8.4 Club, podcasts, articles
- **Club:** "CIT Tech Circle" (`isMock`), tagline "Builders, breakers and late-night debuggers", 2 links (placeholder `https://example.org/...`).
- **Podcast episodes** (link and notes only; URLs are `https://example.org/podcast/ep1` placeholders that the admin replaces):
  - Ep 1, "From Hello World to Hired: learning C the hard way", 24 min. Notes link T1551 and T1404.
  - Ep 2, "Why your database never loses your UPI payment", 19 min. Links T0934 and T1035.
- **Articles** (each 400-700 words, written for the seed, mini-markdown, with linked titles):
  1. "Your first week with Linux: 10 commands that matter" (T1203, T0583; topic linux)
  2. "Big-O without tears" (T1155, T0900)
  3. "Docker in 15 minutes: what a container really is" (T1560)
  4. "Reading a datasheet like an engineer" (T2229, T2326)

### 8.5 Roadmaps (real `Title_ID`s, verified against `titles.csv`)
Coverage is computed by the server. Expected results:
- `none` = no matching titles.
- `dated` = matches exist, but the newest is more than 8 years old for tech topics.
- `thin` = one title or one copy.

**AI Engineer**

| Stage | Titles | Coverage |
|---|---|---|
| 1 Python foundations | T1589 Think Python (35), T1200 | good |
| 2 Maths for ML | T3411 Linear Algebra, T3489 Miller & Freund, T1521 Statistics for ML | good |
| 3 Data structures & algorithms | T0900, T1155 | good |
| 4 Classical AI | T0635 AIMA | good |
| 5 Machine learning | T1218, T1214 | good |
| 6 Deep learning | T0944, T1192 | thin |
| 7 NLP | T1277 | thin |
| 8 LLM apps & prompt engineering | none | **none** (free resources) |
| 9 MLOps & deployment | T1560 Docker | thin |

**DevOps**

| Stage | Titles | Coverage |
|---|---|---|
| 1 Linux & the shell | T1203 (2009), T0583 (2005), T0569 kernel (2019) | **dated** (the "Linux gap") |
| 2 Networking | T1643, T0798 | good |
| 3 OS concepts | T1326 | good |
| 4 Git & version control | none | **none** |
| 5 Scripting | T1589 | good |
| 6 Containers | T1560 | thin |
| 7 Kubernetes | none | **none** |
| 8 CI/CD | T0967 Devops Tools (1 copy) | thin |
| 9 Cloud | T0975, T0730 | good |
| 10 Infrastructure as code | none | **none** |

**Full-Stack**

| Stage | Titles | Coverage |
|---|---|---|
| 1 HTML & CSS | T1077, T1079 | good-thin |
| 2 JavaScript | T1229, T1181 | thin |
| 3 Backend | T1360 PHP, T1287 Node (1 copy), T1557 Django (2008) | thin/dated |
| 4 Databases | T0934, T1275 | good |
| 5 Frontend framework | T1311 Angular only; React none | thin |
| 6 Web security | T0859 | good |
| 7 Software engineering | T1507, T1492 | good |
| 8 Deploy | T1560; CI/CD none | thin |

Each gap stage has 2-3 free resources (official docs: kubernetes.io, git-scm.com/book, developer.hashicorp.com, MDN, react.dev) and a "Request a book" button that pre-fills a `bookRequests` doc.

### 8.6 Tech Weekly mock (`2026-W50`)
5 news items and 5 repos, written as samples with `isMock` and `https://example.org/...` URLs, flagged "Sample issue". Each item:
- carries a 2-line "why it matters for students" note;
- has topics;
- has at least one linked title where possible (for example, a container-security news item links T1560, and a Python repo links T1589).

---

## 9. Ordered build phases (planner input)

Sizes: S is about 2-4 dev-days, M about 5-8, L about 9-14. Paths are relative to `library-app/`. N = new, M = modified. Each phase ends green on `npm test`, `npm run typecheck`, rules tests, pytest, and a manual smoke check of the unchanged screens.

**V1 Rules and identity** (design.md P1; size M; depends on P0)
- As design.md section 9 "Phase 1", with these changes:
  - **No demo-data migration.** Drop `migrate_v2.py` steps 1-3. Keep the `studentUid` backfill only if demo loans matter; otherwise wipe them.
  - Rules include the section 4 rows.
- N `firestore.rules.tmpl`, `storage.rules`, `firestore.indexes.json`, `scripts/build-rules.mjs`, `functions/main.py`; M `firebase.json`; N `backend/app/api/v1/admin.py` (roles), `backend/scripts/set_admin.py`.
- M `frontend/tests/rules/rules.test.ts`: replace the `it.todo` entries and add v2 rows.
- M `services/authService.ts`, `screens/AuthScreen.tsx`, `App.tsx` (domain, verify gate, claims).

**V2 Real catalog, accession ids, packs** (size L; depends on V1)
- N `backend/scripts/import_catalog.py`: openpyxl, idempotent, `--dry-run`, 400-op batches. Writes `titles` and `books` (`LIB1:ACC-n`) and `availability/*` (from on-shelf issuable counts), and deletes demo `books`.
- N `backend/app/packs/{builder.py, catalog.py, search.py, storage.py}`: build, gzip, sha256, upload, manifest bump.
- N `backend/app/api/v1/admin_packs.py`: `POST /admin/packs/{name}/rebuild`, `POST /admin/packs/{name}/rollback`.
- N `frontend/src/services/packs/{manifest.ts, packCache.ts}`: download on version change, FileSystem cache, sha check. Tests cover version bump, corrupt file and offline.
- N `services/catalogRepository.ts` (title lookups from the pack), `services/availabilityRepository.ts` (dept doc get with 2-minute memo).
- M `services/firestoreAdapter.ts`:
  - `subscribeToBooks` and `getBooks` change to `getBooksForShelf` / `getBooksForTitle` / `getBookById` (paged queries).
  - Remove `ensureBooksSeeded`.
  - Lending transactions update `availability/{dept}`.
- M `services/api.ts`, `types/index.ts` (Title, Book.accNo, loc, resourceType, Slot).
- M `screens/StudentMapScreen.tsx`, `components/ShelfBooksModal.tsx`, `screens/admin/useAdminData.ts`, `screens/admin/CatalogTab.tsx`: same UI, data from the pack plus paged queries (shelf modal pages 50 by row).
- M `utils/bookId.ts`: accession format plus legacy parse. M `services/qrEngine.ts` tests for the new payload. N `components/admin/LabelSheet.tsx` (web print, 24 per page).
- Reference copies are not borrowable: M lending submit guard plus a rules check.

**V3 Shelf memory and smart allocation** (size L; depends on V2)
- N `frontend/src/services/shelf/{allocator.ts, reasons.ts, callNo.ts (DDC natural sort and normalise), shelfRepository.ts, shelfService.ts}` plus `__tests__/allocator.test.ts`, `callNo.test.ts`.
- N `backend/scripts/seed_placement.py` and `backend/app/api/v1/admin_shelf.py`: placement draft, upload CSV and diff, apply. Shared Python `callno.py` with a parity fixture against `callNo.ts`.
- M `screens/admin/useAdminData.ts` (confirmReturn creates a task; markReshelved and moveBookRow confirm), `screens/admin/reshelveStorage.ts` (Firestore sync), `screens/admin/GuidedReshelveModal.tsx` (reason line, Other spots, Put elsewhere), `components/admin/AddBookModal.tsx` (prefill), `utils/shelfUtils.ts` (`formatSlot` with bay).
- M `components/map3d/bridge.ts`: reserved `highlightSlot`. Golden HTML is unchanged.
- N admin `features/admin/shelf/{ShelfSetupScreen, PlacementReviewScreen, ShelfMemoryPanel}.tsx`.
- Shelf audit (design P6) folded in: N `services/shelfAuditRepository.ts` (pure `diff` with tests), `screens/admin/ShelfAuditScreen.tsx`; M QR scanner continuous mode.
- N nightly step `backend/app/jobs/shelf_model.py`.

**V4 Admin CMS engine and book content** (size L; depends on V2; can run in parallel with V3)
- N `frontend/src/cms/{specs/*.ts, validate.ts, importMaps.ts, ContentForm.tsx, fields/*.tsx, MiniMarkdown.tsx}`, `features/admin/cms/{AdminCmsHome, ContentListScreen, ContentEditorScreen, BulkImportScreen, PreviewModal, SettingsScreen}.tsx`, `features/nav/SimpleStack.tsx`.
- M `screens/admin/AdminProfileTab.tsx`: one "Content & settings" row.
- N `backend/app/cms/{models.py, service.py, publish.py}`, `backend/app/api/v1/admin_content.py` (save-validate, publish, unpublish, import, sample removal), `auditLog` writes.
- N `seed/fixtures/cms-{valid,invalid}/*.json`, plus parity tests on both sides.
- books-summary import: `importMaps.ts` and `service.py` map `books.json` into `titleContent`. Rules: `verified` publishes; `partial` and `unverified` go to `needs_review`.
- N `topics` vocabulary seed (about 300 slugs, from `key_topics`, `subjects_served` and DDC prefixes). N `backend/scripts/tag_titles.py`: alias plus DDC pass, then a Haiku Message Batch for the rest, with constrained slugs and unknown ones rejected.
- Club accounts and Settings types; catalog admin title page with a content tab.
- Add deps `expo-document-picker` and `papaparse` (lazy).

**V5 Explore shell, search, title info** (size M; depends on V4)
- N `features/explore/ExploreHome.tsx`; M `screens/HomeScreen.tsx` (one Explore button).
- N `services/search/{engine.ts (MiniSearch build, serialize to cache), queryParse.ts (exact accNo, ISBN, Title_ID, call no), topicExpand.ts, group.ts}` with tests; `hooks/useSearch.ts`; `features/search/SearchScreen.tsx`; `features/title/TitleInfoScreen.tsx` (Show on map opens the existing map with selectedShelfId); search-miss batching to `POST /v1/insights/misses` (one call per day per device).
- Add dep `minisearch`.

**V6 Club hub and Tech Weekly** (size M; depends on V4)
- N hub pack builder; `features/hub/{ClubsList, ClubScreen, ArticleScreen, EpisodeScreen, EventsScreen}.tsx`; `services/hubRepository.ts`.
- N `backend/app/jobs/tech_weekly.py`:
  - Sources: GitHub search API (`created:>=7d stars:>50`, optional token in Secret Manager), HN Algolia (`points>150`, 7 days), ~15 RSS feeds from `config/newsSources`.
  - Steps: canonicalise, dedup, score, then a Haiku note and topics.
  - Output: candidates in a draft `weeklyIssues/{week}`.
- N `features/admin/cms/TechWeeklyEditor.tsx`, `features/weekly/TechWeeklyScreen.tsx`.
- N `seed/content/{clubs,posts,techweekly-2026-W50}.json`, `backend/scripts/seed_content.py`.

**V7 Reels with ambient sound** (size M; depends on V4, V5)
- N `features/reels/{ReelsScreen.tsx, ReelCard.tsx, cards/*.tsx (10 types), EndCard.tsx}`, `services/reels/{session.ts (deterministic shuffle and limits, tested), ambient.ts}`, `hooks/useReelsSession.ts`.
- Reel generator in the CMS ("Generate from book").
- N `scripts/audio/gen_ambient.py` and `seed/content/ambient/manifest.json`; the seed uploads the loops.
- Add dep `expo-audio`. N `seed/content/reels.json`.

**V8 Roadmaps, gaps, book requests** (size M; depends on V4, V5)
- N `backend/app/roadmaps/{suggest.py (topic and BM25 scoring, recency, coverage), api.py (POST /v1/roadmaps/custom-stage, admin recompute)}`; nightly recompute.
- N `features/roadmaps/{RoadmapsList, RoadmapScreen, AddStageSheet}.tsx`, `services/roadmapRepository.ts`, `hooks/useRoadmap.ts`.
- N `features/requests/MyRequestsScreen.tsx`, admin RequestsAdmin and InsightsScreen.
- N `seed/content/roadmaps.json`, `topics.csv` free resources.

**V9 Assistant v2** (size M; depends on V5, V8)
- N `backend/app/assistant/{retrieve.py (BM25 over search pack and titleContent loaded at cold start), prompt.py, run.py, guard.py (citation filter, title-string strip), budget.py}`, `backend/app/api/v1/assistant.py`.
- Flow:
  1. Haiku 5.5 runs with structured output `{answer, citations[{kind,id}], generalExplanation?, needsDeeperModel}`.
  2. If `needsDeeperModel`, the per-user Opus quota allows it and the budget allows it, the request re-runs on Opus 5.5 at medium effort with server-side refusal fallbacks enabled.
  3. Prompt caching covers system and tools.
  4. Tools: `search_catalog`, `get_title`, `get_roadmap`, `search_hub`, `my_loans`, plus confirm-chip writes `add_custom_stage` and `request_book`.
- No transcript storage anywhere; only `usage` and `rateLimits` counters.
- M `components/LibrarianModal.tsx`: same look; new `services/assistantClient.ts`; general-explanation box; fallback to the local `searchService`.
- N `backend/tests/assistant_golden/*.json` (~100 questions: availability, topic to books, chapter with and without data, not held, injection via an article body, "invent a book"), with a nightly CI sample of 20 where invented titles must be 0.

**V10 Fun dashboard** (size M; depends on V2 loans, V7, V8)
- N `backend/app/jobs/stats.py`:
  - XP rules: returned loan held 2+ days +20; stage done +15 (max 3/week); review +10 once per title; reel learned +2 (cap 10/week); weekly cap from config.
  - Also computes levels, weekly streak with 1 freeze per month, ~15 badges, recap, and the leaderboard (top 20, opted in).
- N `features/dashboard/DashboardScreen.tsx`, `services/statsRepository.ts`.

**V11 Library ops** (design.md P2 unchanged: renew, reminders, push, email; size M). Can start any time after V2. Its jobs go in `morning`.

**Later tracks:** design.md P3 ISBN autofill and covers (into the CMS book editor, S-M); P5 reviews and votes plus digital PDFs (M each); optional embeddings for semantic "related" results (S, only if search misses show a need).

Critical path: V1 > V2 > (V3 ∥ V4) > V5 > (V6 ∥ V7 ∥ V8) > V9 > V10. Roughly 14-18 dev-weeks for one developer.

---

## 10. Open items (short)
1. **Real shelf geometry.** How many bays and rows each section has, and the real copies per slot. The seed uses 17 x 7 x 35 until the owner enters real numbers in Shelf Setup.
2. **Bulk-copy textbooks** (T4046 with 195 copies, T4134 with 190): keep them in their department section, or use a separate "textbook bank" section that is not on the map?
3. **Department-to-section table** (6.2): confirm it, especially EEE having its own section and the reference policy (same bay top row versus SH-REF-1).
4. **Pack URL exposure** [A2]: the catalog pack is readable by anyone holding the URL. Acceptable, or should it go through a signed-URL endpoint (adds a Cloud Run hit per update)?
5. **books.json review policy** [A3]: auto-publish only `verified`? Partial entries have mostly real chapter lists.
6. **iOS release**: decides the $99/year Apple fee.

### My calls (assumptions)
- A1 Packs bucket region can move to a US free-tier bucket if egress costs show up.
- A2 Packs are not secret.
- A3 Only `verified` content auto-publishes.
- A4 The only visible changes to existing screens are: one Explore button (Home), one "Content & settings" row (Admin profile), and the reason line plus two text buttons in the guided reshelve card. AddBookModal is pre-filled only.
- A5 Default shelf capacity of 17 bays x 7 rows x 35.
- A6 Seed writes one event per batch, not per copy.
- A7 Leaderboard is opt-in, top 20, name and department only.
- A8 Mock URLs use `example.org` until the admin replaces them.
- A9 No embeddings in v1.
- A10 Region `asia-south1`.
