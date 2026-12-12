# Library Navigator: Knowledge Hub Design (P7+)

Date: 2026-12-12. Status: draft for owner review (written without owner Q&A; assumptions in section 16, yes/no questions in section 18).
Extends (does not replace): `design.md` (P0-P6) and `plan-phase0.md`. Repo `library-cit` read-only.
Source of truth for scale: `CIT_Library_Organized.xlsx`.

---

## 1. Intent

The owner wants Library Navigator to grow from "borrow and return books" into the college's **digital knowledge app**: the place a student opens to find what to learn, which book in *this* library covers it, what clubs are publishing, and what is happening in tech this week. Six new surfaces: Club Hub, Reels, Roadmaps, Search v2, Assistant v2, Fun Dashboard, plus Tech Weekly.

**The one idea that holds it together:** every content type (title, chapter, roadmap stage, club post, reel, news item) becomes a **knowledge item** with topic tags and a short embedding text. Search, the assistant, reels and roadmaps all read the same index. Building that foundation once (P7) is what keeps the backend light.

**Goals**
- G1 Every learning path ends at a real book on a real shelf, with live availability.
- G2 Search finds titles, authors, topics and (where we honestly can) chapters, in under 300 ms for keyword results, offline-capable for keyword.
- G3 Clubs publish under moderation, without the library staff becoming the bottleneck.
- G4 Short-form learning that students choose over doomscrolling, and that ends.
- G5 Running cost stays in the tens of USD per month, and one developer can operate it.

**Non-goals (P7+)**: hosting full book text or scanned books; a general social network (DMs, follower graphs, public comments on everything); training or fine-tuning models; automated video moderation; replacing the LMS.

**Anti-goals (failure even if it works)**
- The assistant or a roadmap names a book the library does not hold, or a shelf that does not exist (inherits design.md anti-goal).
- The assistant claims to know what is inside a chapter when it only has the catalog entry.
- Reels optimise for watch time: infinite scroll, autoplay chains, streaks for watching.
- A student's reading history, roadmap or reel views become visible to other students without opt-in.
- Tech Weekly republishes copyrighted article text, or fills up with hype, crypto shilling, or vendor marketing.
- Firestore bill grows with every app open (see 2.2).

---

## 2. Facts this design builds on

### 2.1 The real catalog (spreadsheet)

| Fact | Value | Consequence |
|---|---|---|
| Titles / copies | 4,223 titles, 22,840 copies (22,160 issuable, 680 reference) | 25x the 160 titles design.md sized for. Costs and data loading must be re-sized (2.2). |
| Departments | 18 values incl. multi-dept (`ECE; EEE`); CSE 1,070 titles, ECE 630, Mech 575, EEE 440, Civil 437, General 302 | Department is a multi-valued field (`departments: string[]`). |
| Call numbers | 2,410 titles (57%). Mostly DDC-like (`621.*` 529, `005.*`/`004.*` 330), but ~500 are malformed (`5.74`, `6`, `4`) | DDC prefix gives coarse topics for about half the catalog. Needs a normaliser plus flags. |
| ISBN-13 | 2,753 titles (65%); 1,731 have both ISBN and call no; 791 have neither | TOC/description lookup is possible for at most 65%, and in practice less (Indian editions are thin in Open Library). |
| Summaries, TOC, shelf/row | none | Chapter search and "where is it" need new data sources (sections 6, 9). |
| Recency | 814 titles from 2018+, 414 from 2022+; median year ~2012 | Modern topics are thin: titles matching DevOps 1, Docker 1, Kubernetes 0, Linux 16, cloud 29, ML 23. **Roadmaps will often find no book for a stage.** That is a product feature, not a bug (purchase requests, section 13 #1). |
| Copy ids | Accession numbers (`Acc.No.` 1..22840) | design.md promises `LIB1:CS01-1` labels stay valid. The 167 demo copies are not the real stock, so the real import needs a copy-id decision (Q1). |

### 2.2 A cost trap in today's code
`FirestoreBookRepository.subscribeToBooks` (`frontend/src/services/firestoreAdapter.ts:86`) streams the **whole** `books` collection on every app open. With 22,840 copies that is ~23k document reads per open. At 1,000 daily users x 2 opens, that is ~46M reads/day, against a 50k/day free tier, which comes to several hundred USD/month. design.md's planned `subscribeToTitles` has the same shape (4,223 reads per open).
**Fix (P7, prerequisite for everything here):** the client loads a **versioned catalog snapshot** (gzipped JSON in Cloud Storage, ~0.4 MB) and reads live availability from ~18 small per-department docs (`availability/{dept}`). Firestore listeners remain only for the user's own loans/requests and for admin queues. This is an extension of design.md section 5, not a reversal: `titles/*` stays the source of truth.

---

## 3. Approaches considered (the big forks)

**3.1 Search and retrieval backend**

| Option | Ops weight | Cost at our scale | Keyword+typo | Semantic | Verdict |
|---|---|---|---|---|---|
| A. **Client MiniSearch over the snapshot + FastAPI "search service" holding SQLite FTS5 + an in-memory int8 vector matrix, built nightly into one GCS artifact** | Low (no new vendor, nothing always-on) | ~USD 0-25/mo (Cloud Run; min-instance optional) | Yes (client, offline) and FTS5 server-side for chapters | Yes, brute-force cosine over ~50k vectors in <20 ms | **Recommended** |
| B. Firestore vector search only (design.md 3.3) | Lowest | Reads billed per query | No (Firestore has no full-text) | Yes | Keep as fallback for titles; cannot do keyword or chapters well |
| C. Typesense Cloud / Meilisearch Cloud | Low-medium (new vendor, sync job) | ~USD 20-60/mo minimum tiers (verify) | Excellent | Yes (hybrid) | Good, but pays a fixed fee for ~50k small docs |
| D. Self-hosted Meilisearch/Typesense on a VM | Medium-high (patching, backups, always-on) | ~USD 10-25/mo VM | Excellent | Yes | Too much ops for one developer |

Option A keeps `titles.embedding` in Firestore exactly as design.md specifies; the search service simply loads a copy. At 4k titles, brute force beats an ANN index on both simplicity and recall.

**3.2 How reels are produced**

| Option | Supply | Cost | Quality / risk | Verdict |
|---|---|---|---|---|
| A. **AI-drafted "cards" (text + diagram/emoji/cover, rendered on device) from catalog + TOC + roadmap data, approved by a human editor; plus club-made cards** | High (thousands) | Pennies to generate; ~2 KB each to serve | Factual errors if unreviewed, so approval is mandatory | **Default (P11a)** |
| B. Club-made short videos (<=60 s), pre-moderated | Low and bursty | Storage and egress dominate (section 14.4) | Best engagement; moderation is manual | **Add in P11b, capped at ~20% of the feed** |
| C. AI-generated video (TTS + slides via HyperFrames/Remotion pipeline) | Medium | Render compute ~USD 0.01-0.05 per reel plus egress | Uncanny and samey; violates "varied, not repetitive" | Later experiment only |

**3.3 Club content hosting**: host articles natively (Markdown in Firestore); podcasts **link-first** (Spotify/YouTube/SoundCloud embeds, zero storage) with optional upload (<=60 MB MP3) for clubs without a host. Rejected: a full CMS (Ghost/WordPress) because it means a second auth system and second moderation surface.

**3.4 Assistant architecture**: extend design.md's `POST /librarian/ask` (RAG + structured output) into a **tool-calling agent** with a small fixed tool set and model tiering. Rejected: a pure RAG prompt (cannot answer "is it available now" or "add Linux to my roadmap") and a multi-agent system (cost and latency for no gain at this scale).

---

## 4. Architecture additions

```
Expo app
 ├─ catalogSnapshot (Storage, versioned)  ──▶ MiniSearch (keyword/typo, offline)
 ├─ availability/{dept} listeners (18 small docs)
 ├─ Firestore: clubs, posts, roadmaps, userRoadmaps, reels (published), techWeekly, xp
 └─ apiClient ─▶ FastAPI (Cloud Run)
        /v1/search  /v1/assistant  /v1/roadmaps/*  /v1/reels/feed  /v1/clubs/*  /v1/mod/*
        search service: index.sqlite (FTS5) + vectors.npy (int8) loaded from GCS at boot
Jobs (Cloud Scheduler -> /internal/jobs/*, OIDC; extends design.md's 3 jobs)
  nightly-enrich   : new/changed titles -> ISBN/TOC fetch -> tags -> embeddings
  nightly-index    : Firestore -> index.sqlite + vectors.npy + catalogSnapshot.json.gz -> GCS
  nightly-news     : ingest GitHub/HN/RSS/arXiv -> dedup -> score -> draft
  weekly-recap     : Sun 18:00 IST, XP recap + push
  reels-refill     : nightly, draft cards for under-covered topics -> review queue
Eventarc: post-written, reel-written, report-written -> moderation pre-checks
```

All new privileged logic stays in FastAPI (design.md decision 3.1A). No new vendors except optional ones in 9.3 and 10.

---

## 5. Shared foundation (P7)

### 5.1 Catalog import from the spreadsheet
`backend/scripts/import_catalog.py` (idempotent, dry-run): reads `Titles` + `Copies` with `python -I`/openpyxl.
- `titles/{T0001..}`: keep the spreadsheet `Title_ID` as `titleId` (stable, already unique). Fields from design.md `Title`, plus `departments[]`, `callNo`, `callNoClean`, `callNoValid`, `edition`, `publisher`, `year`, `referenceCopies`, `issuableCopies`, `dataFlags[]` (from the `Flags` column).
- `books/{copyId}`: one per accession number; `accNo`, `titleId`, `resourceType: 'issuable'|'reference'`, `status: 'on_shelf'`, `shelfId: null` (unknown until shelf audit, P6). Copy id format: Q1.
- Reference copies are never borrowable (rules + UI).

### 5.2 Topic vocabulary and tagging
- `topics/{slug}`: a controlled vocabulary of ~300-400 topics (`linux`, `operating-systems`, `docker`, `signals-and-systems`, `thermodynamics`, ...), each with `name`, `aliases[]`, `parent`, `ddcPrefixes[]`, `embedding`. Seeded by AI draft from department syllabi plus roadmap needs, reviewed by an admin once (about 2 hours).
- Title tagging, three passes, stored as `titles.topics: {slug, source, confidence}[]`:
  1. `ddc` from `callNoClean` prefix table (for example `005.43 -> operating-systems`): covers about 50% of titles, high precision.
  2. `llm` batch: Haiku-tier model gets title, authors, year, department, TOC if present, plus the topic list, and must return slugs from the list only (constrained JSON). The server rejects unknown slugs. One-off cost <USD 5 for 4,223 titles.
  3. `human`: admin/club editors fix tags from the title screen; human always wins.
- Quality gate: a 200-title random sample checked by a person before launch; target >=85% precision for `llm` tags.

### 5.3 Knowledge item (index unit)
The search service indexes rows of one shape; Firestore docs stay in their own collections.

| kind | id | text embedded (short) | count (est.) |
|---|---|---|---|
| title | `T0001` | title, authors, departments, topics, summary or description (<=800 chars) | 4,223 |
| chapter | `T0001#c07` | chapter title + parent title (no body text) | 20k-60k (depends on TOC coverage) |
| stage | `R12#s3` | stage title + description + topics | ~500 |
| post | `P...` | title + excerpt + tags | grows ~100/month |
| reel | `RL...` | card text | 1k-3k |
| news | `N...` | headline + our 2-line summary | ~40/week kept |

Embeddings: Vertex `gemini-embedding-001`, 768 dims (same as design.md), int8-quantised in the artifact. Full re-embed of everything: ~70k short texts, roughly 3M tokens, which is pennies (verify price).

### 5.4 Moderation framework (shared by clubs, reels, reviews, posts)
- Roles: custom claims `role: 'student'|'admin'` (design.md) plus a new claim `mod: true` for faculty/student editors (set via `POST /v1/admin/roles`). Club roles live in `clubs/{c}/members/{uid}.role` (`owner|editor|member`) and are checked with `get()` in rules (club roles change too often for claims).
- Lifecycle for every publishable item: `draft -> submitted -> approved|rejected -> published -> hidden|removed`.
- `moderationQueue/{itemKind_itemId}`: `{kind, itemRef, submittedBy, clubId?, autoChecks:{profanity, llmFlags[], links[]}, priority, assignedTo?, createdAt}`.
- Auto pre-checks (Eventarc -> FastAPI): wordlist, a Haiku-tier moderation classifier (harassment, sexual, self-harm, hate, doxxing, spam, academic dishonesty such as leaked exam papers), and link checks (no shorteners; flag non-https). Auto-checks **only flag or route**; they never publish.
- Reports: `reports/{itemKind_itemId}/by/{uid}`. 3 distinct reports auto-hide (same as reviews in design.md A5).
- SLA target: club posts reviewed within 48 h; the queue shows age.

---

## 6. Search v2 (tiered, honest)

### 6.1 What we index (realistic)

| Data | Source | Coverage estimate | Weight |
|---|---|---|---|
| Title, authors, publisher, year, edition, department, call no, ISBN, accession no | spreadsheet | 100% / 57% call no / 65% ISBN | keyword primary |
| Topic tags | 5.2 | ~100% (low confidence where no call no/TOC) | keyword + facet |
| Description | Google Books / Open Library by ISBN | maybe 30-50% of ISBN titles (verify by spike) | semantic |
| Table of contents | Open Library `table_of_contents`, Google Books (rarely has TOC), **contents-page photo scan** (13 #2) | API: likely 10-25% of ISBN titles; scan: whatever volunteers capture (top 500 borrowed titles is a realistic goal) | chapter search |
| Hand-written summary | admin (design.md P3) | small | semantic + assistant |
| Roadmap stages, club posts, reels, news | own data | 100% | cross-content search |

The coverage estimates are guesses; P7 starts with a **1-day spike**: query Open Library and Google Books for 300 random ISBNs from the sheet and measure description and TOC hit rates. Plan tiers from the measured numbers.

### 6.2 Tiers

| Tier | Where | Latency | Handles |
|---|---|---|---|
| T0 exact | client | <10 ms | ISBN, accession no, call no, Title_ID (pattern-detected) |
| T1 keyword + typo + prefix | client MiniSearch over snapshot (title, authors, topics, dept, call no); fields boosted title > topic > author | <50 ms, offline | most queries |
| T2 server hybrid | `POST /v1/search` : FTS5 BM25 (titles + chapters + posts + stages) fused with vector cosine (Reciprocal Rank Fusion, k=60); filters: kind, department, available-only, year | 150-400 ms warm | topics, concepts ("how do hash tables resize"), chapters, cross-content |
| T3 fallback | client | - | No good result: show topic suggestions, "Ask the assistant", and "Request this book" (13 #1) |

The client shows T1 immediately and merges T2 when it arrives (design.md's "Matches / Related" pattern). With a 3 s timeout or offline, T1 only.

### 6.3 Chapter search without book text (the honest version)
- A chapter hit is shown as: **"Chapter 7: Process Synchronization, in *Operating System Concepts* (Silberschatz, 2018)"**, with a source badge: `contents list (Open Library)` / `contents page scanned by library` / `topic match (inferred)`.
- Inferred matches (no TOC, but title tags include the topic) are labelled **"likely covers this topic"** and never shown as a chapter.
- We never generate chapter lists with an LLM and present them as fact. (An AI "probable contents" view is tempting for standard textbooks, but it would fail anti-goal 2. Rejected.)
- Search analytics (`searchMisses` aggregate, no user ids) list the top unmatched queries weekly; that list drives which contents pages volunteers scan next.

### 6.4 Sizing
Index artifact: SQLite FTS5 ~15-40 MB plus vectors (70k x 768 int8) ~55 MB. Cloud Run instance 1 GiB, 1 vCPU; cold start loads from GCS in ~2-4 s. Recommend min-instances 1 during 08:00-22:00 IST via a scheduled scale setting (~USD 10-20/mo), 0 overnight.

---

## 7. Roadmaps

### 7.1 Data model
```ts
// roadmaps/{roadmapId}           public read (college users) when status=='published'
Roadmap { id; slug; title; domain: 'ai-engineer'|'devops'|...; summary; level: 'beginner'|'intermediate';
  authorType: 'admin'|'club'|'ai_draft'; ownerClubId?; status: draft|submitted|published|archived;
  version: number; estWeeks; stageCount; followers: number; updatedAt; reviewedBy }
// roadmaps/{id}/stages/{stageId}   ordered
Stage { order; title; description (<=500); topics: slug[]; outcomes: string[] (<=5);
  pinnedTitleIds: string[];          // curator-chosen, always shown first
  suggestedTitleIds: string[];       // computed nightly (7.3), max 8
  coverage: 'good'|'thin'|'none';    // computed: how well the library covers this stage
  freeResources: {label, url, kind:'docs'|'course'|'video'}[];  // curated, max 5, allowlisted domains
  optional: boolean; estHours }
// userRoadmaps/{uid}/items/{roadmapId}   owner-only
UserRoadmap { roadmapId; versionStarted; startedAt; lastActiveAt;
  stageProgress: { [stageId]: {status:'todo'|'doing'|'done', doneAt?, evidence?: 'borrowed'|'self'|'quiz'} };
  customStages: CustomStage[]; hiddenStageIds: string[]; visibility: 'private'|'friends_later' }
CustomStage { id; title; afterStageId; topics: slug[] (resolved); suggestedTitleIds; createdAt }
// roadmapSignals/{roadmapId}  server-only aggregate: {customStageTopics: {slug: count}}, students >= 5 only
```

### 7.2 Authoring and curation

| Source | Flow | Who publishes |
|---|---|---|
| Admin/faculty | editor screen (web-friendly admin) | admin or `mod` |
| Club | club editor drafts, linked to club page | club owner submits; `mod` approves |
| AI draft | admin types a domain, `POST /v1/roadmaps/draft` asks the model for 6-12 stages, using topic slugs only, and pre-fills book suggestions from the index | always human-reviewed; the AI never publishes |

Start with 8 roadmaps in the departments with most titles and demand: AI Engineer, Data Scientist, Full-stack Web, DevOps/Cloud, Embedded Systems, VLSI, Core Mechanical (CAD/thermal), Power Systems. Version bumps never break user progress: progress is keyed by `stageId`; deleted stages show as "retired".

### 7.3 Stage-to-book linking
Nightly, per stage: candidate titles = union of (a) titles sharing any stage topic (tag match, weighted by tag confidence and source) and (b) vector top-20 against the stage text. Score = 0.5 tag + 0.4 vector + 0.1 recency bonus (titles from the last 8 years for tech topics), then filtered to titles that exist. Keep the top 8 as `suggestedTitleIds`. `coverage`: `good` if >=2 candidates score above threshold, `thin` if 1, `none` if 0.
At read time the client joins with `availability/{dept}`, so live availability is free (no extra reads per book).

### 7.4 "Student adds Linux" flow
1. Student taps "Add a stage", types "Linux".
2. `POST /v1/roadmaps/{id}/custom-stage {title, afterStageId}` resolves topics (alias match, then vector to `topics`), runs 7.3 for the stage, and returns books with availability.
3. If coverage is `none`: show "The library has no book on this yet", free resources for that topic (from `topics/{slug}.freeResources`), and a one-tap **Request a book** (13 #1), prefilled.
4. The custom stage is saved to `userRoadmaps`. Server increments `roadmapSignals` (counted per distinct student). When >=5 students add the same topic to the same roadmap, curators get a "consider adding stage" card. No names are attached.

### 7.5 Progress
- `done` evidence: auto-suggested when the student borrows and keeps a linked book for 7+ days ("Mark Stage 3 done?"); otherwise self-marked. (Quiz evidence later, 13 #5.)
- XP: stage done +30 (max 3 stages/week count for XP, anti-farming). Roadmap complete: badge.
- Visible to the student only; a shareable progress card image is opt-in.

---

## 8. Virtual assistant v2

### 8.1 What it knows (and says it knows)

| Knowledge | Source | Allowed claim |
|---|---|---|
| Book exists, edition, copies, availability, location | catalog + `availability` + `books.shelfId` | Facts. Location = department section + call no; shelf/row **only** when `shelfId` is set (today: never for the real catalog) |
| What a book covers | summary / description / TOC / tags | "According to the contents list / description..." with source |
| Concept explanations | model general knowledge | Allowed, labelled **"General explanation (not from a library book)"**, and must end with a pointer to library titles from search |
| Roadmaps, club posts, Tech Weekly | own data | Facts with links |
| Anything inside a book beyond TOC | none | Must say: "I only have the catalog entry for this book (title, authors, year, contents list). I can't see its pages." |

### 8.2 Tools (server-executed, read-only except two)
`search_catalog(query, filters)`, `get_title(titleId)` (availability, location, TOC excerpt), `search_chapters(query)`, `get_roadmap(slugOrDomain)`, `suggest_books_for_topic(topic)`, `search_club_content(query)`, `get_tech_weekly(week?)`, `my_loans()` (caller only), and two writes behind explicit user confirmation chips: `add_custom_stage(roadmapId, title)` and `request_book(title, reason)`. No tool can borrow or renew (those stay in their own screens).

### 8.3 Grounding rules (enforced in code, not only in the prompt)
1. Structured output `{answer, citations:[{kind,id}], usedGeneralKnowledge: bool}`. The server drops any citation id not returned by a tool in this turn and strips any title-like string not in the cited set (fuzzy match against citations). If stripping removes something, the answer is regenerated once, then falls back.
2. Shelf/row text is rendered by the client from data, never from model text.
3. Untrusted text (club posts, reviews, news) goes into tool results wrapped as data. The system prompt says tool content is not instructions. Club posts are only included after approval.
4. The assistant refuses to write graded assignments wholesale (academic integrity), but explains and points to books.

### 8.4 Cost control
- **Tiering:** a Haiku-tier model routes and answers lookups ("is X available", "books on Y"); escalate to the Opus-tier model (design.md default) only for synthesis (compare books, plan a study path, multi-step) or when the router's confidence is low. Expect ~80/20.
- Prompt caching on the system prompt + tool definitions. Semantic answer cache: normalised question embedding, cosine >0.95, 24 h TTL, cached **without** availability (availability is re-filled at render).
- Limits: 20 questions/user/day (design.md), 6-turn history, max 4 tool calls/turn, 1,200 output tokens.
- Estimate (verify pricing; per-question costs from design.md section 10): 20k questions/month, 80% Haiku (~USD 0.0005) + 20% Opus (~USD 0.02) comes to **~USD 90/month**; all-Haiku ~USD 10; all-Opus ~USD 400.

### 8.5 Evaluation
- Golden set (150 questions, versioned in repo): 50 availability/location, 40 topic-to-books, 20 chapter questions (with and without TOC), 20 "library does not have it", 20 adversarial (prompt injection in a club post, "make up a book", "which shelf" for an unshelved title).
- Metrics, CI-gated nightly on a sample of 30: invented titles = 0 (hard fail), citation validity 100%, honest-admission rate on no-TOC chapter questions >=95%, tool-choice accuracy, p95 latency, cost/question.
- Production: thumbs up/down + "this is wrong" report into the moderation queue; transcripts kept 30 days, opt-out in settings (section 14.5).

---

## 9. Club Content Hub

### 9.1 Model
```ts
clubs/{clubId}  { name; slug; description; logoUrl; advisorEmail; status:'active'|'suspended';
                  trusted: boolean;  // trusted clubs: articles auto-publish after auto-checks; videos never
                  socialLinks; followerCount; createdAt }
clubs/{c}/members/{uid} { role:'owner'|'editor'|'member', addedBy, addedAt }
clubs/{c}/followers/{uid} { at }                       // also mirrored to users/{uid}.followedClubs (<=50)
posts/{postId}  { clubId; authorUid; kind:'article'|'podcast'|'video'|'event'|'resource';
                  title; excerpt(<=280); bodyMd? (<=20k chars, articles); mediaUrl?; externalUrl?;
                  durationSec?; topics: slug[]; linkedTitleIds: string[]; linkedRoadmapIds;
                  eventAt?; status; moderation:{reviewedBy, reviewedAt, reason?};
                  publishedAt; likeCount; saveCount; reportCount }
posts/{p}/likes/{uid}, posts/{p}/saves/{uid}
```
No comments in v1 (moderation load). Clubs are created by admins only (one request form). Each club needs a faculty advisor email for accountability.

### 9.2 Feeds and pages
- **Hub tab:** "From clubs you follow", then "Across campus", then "Events this week" (sorted by `eventAt`). Server-side feed `GET /v1/clubs/feed?cursor=` merges recency with follow boost; it is a plain query plus merge, not ML.
- **Club page:** header, posts by kind, upcoming events, roadmaps the club maintains.
- **Linking:** an article on "Intro to Docker" can attach library titles and a roadmap stage; it then appears in that stage and in search.

### 9.3 Media

| Kind | Default | Limits |
|---|---|---|
| Article | Markdown, images to Storage `clubs/{c}/img/` | <=5 images, <=1 MB each (client-compressed) |
| Podcast | external link with embed (Spotify/YouTube/SoundCloud allowlist) | upload fallback: MP3 <=60 MB, <=10 uploads/club/month |
| Video | goes through Reels (section 10), pre-moderated | <=60 s, <=720p |

---

## 10. Reels ("hotspots")

### 10.1 Card types (variety by construction)

| Type | Example | Source | Needs review |
|---|---|---|---|
| Book hotspot | "This 1978 book defined C. It's on shelf section CSE, 005.13 KER, 3 copies in." | catalog + description | yes (first time per template) |
| Concept in 30 s | "Big-O in one picture" | AI draft from topic + roadmap stage | yes |
| Did you know | "The first computer bug was an actual moth (1947)" | AI draft, must cite a URL source | yes, with source check |
| Roadmap step | "DevOps step 2 of 9: Linux basics. 1 book here, 2 free courses" | roadmap data | no (pure data template) |
| Chapter teaser | "Chapter 7 of *OS Concepts* answers: why do deadlocks happen?" | TOC | yes |
| Quiz flip | Question on front, answer on tap | AI draft from stage outcomes | yes |
| Club spotlight | club-made card or video | club | yes (club videos always) |
| New arrival / back on shelf | "Clean Code is back" | lending data | no |

Cards are JSON `{type, layout, headline, body, accent, iconOrCoverRef, cta:{kind:'title'|'stage'|'post'|'url', id}, sourceUrl?, topics[]}` rendered natively with NativeWind templates (8-10 layouts). No image generation by default; covers and emoji/diagram glyphs keep it light.

### 10.2 Supply (the hard part, honestly)
- Seed target: **~1,200 approved cards** before launch: top 400 titles x 1 hotspot, 300 roadmap/data templates (auto), 400 concept/quiz cards across 150 topics, 100 did-you-know.
- Reviewing at ~40 cards/hour means ~20 person-hours. Plan for 4-6 student editors (XP + certificate) for two weeks. Without editors there is no reels launch; data-only templates (roadmap step, new arrival, back on shelf) can ship alone as a fallback.
- Steady state: ~60 new cards/week (`reels-refill` drafts for topics with the lowest card count or highest search misses). At 10 cards/day/student a heavy user sees ~300/month, so 1,200 + 240/month stays ahead for one semester, but not forever. Repetition then becomes a risk; mitigation is the seen-set (10.3) and an honest "you've seen everything new today" end card.
- Dedup at authoring: reject drafts with cosine >0.90 to any existing card on the same topic.

### 10.3 Ranking (simple, inspectable)
`GET /v1/reels/feed?n=10` builds a **session of 10** from pools: 30% roadmap-linked (user's active roadmaps), 25% department, 20% club, 15% exploration (random topic), 10% fresh/data. Constraints: no two consecutive cards with the same topic or title; no card already seen (`users/{uid}/reelSeen` as a bloom filter blob, refreshed weekly) unless saved; at most 2 videos per session. Score inside a pool = freshness + editor quality flag + small "saved by others" signal. No watch-time optimisation.

### 10.4 Healthy-use design
- Sessions, not infinite scroll: after 10 cards a **"Done for now"** card (what you learned, 3 topics, buttons: "Find these books", "One more set", "Close"). At most 3 sets/day by default (user can raise it to 5); after that, only saved cards.
- No autoplay with sound; videos start muted on tap.
- XP for **actions** (save, open a book from a reel, mark learned), never for views. No reel streaks.
- Quiet hours (23:00-06:00 IST): reels tab shows "Back tomorrow" unless the user turns it off.
- A weekly "time in reels" line in the recap, shown to the user only.

### 10.5 Moderation and video
Club videos: upload to `reels/pending/` -> moderator watches -> approve moves to `reels/public/` with a 480p rendition. Transcoding uses client-side compression before upload (expo-image-picker `videoQuality`, max 720p, ~2-4 Mbps) to avoid a transcoding service; the server only checks duration/size via metadata. A Cloud Run ffmpeg job for 480p renditions is optional (P11b).

---

## 11. Fun dashboard (extends design.md P5)

| Element | Rule | Privacy |
|---|---|---|
| XP | Events: return after 2+ days +20, roadmap stage +30, review +10 (once per title), saved reel opened a book +5, contents-page scan approved +25, club post approved +40; weekly cap 300 | own only |
| Levels | Level n at 100 x n^1.5 XP | own; badge visible on club author byline only |
| Streak | Weekly (design.md A6): any learning action in an ISO week. 1 "freeze" per month | own |
| Badges | ~20: First Borrow, Roadmap Finisher, Polyglot (5 departments), Contents Scanner, Club Contributor, Night Owl excluded (no bad habit badges) | showcase opt-in |
| Goals | user-set: books/month, stages/month; gentle push at mid-month | own |
| Weekly recap | Sunday 18:00 IST push + screen: books, stages, XP, top topics, time in reels | own |
| Leaderboards | **Opt-in** (resolves design.md A7 toward opt-in): monthly by department and by club; shows display name or chosen alias | opt-in only |

Data: `xpEvents/{uid}/e/{id}` (server-written via `POST /v1/xp/claim` or triggers, idempotency key = source event id), `userStats/{uid}` (design.md) gains `xp, level, badges[], weekStreak, goals`.

---

## 12. Tech Weekly

### 12.1 Sources

| Source | Method | Notes |
|---|---|---|
| GitHub repos | GitHub REST search: `created:>=now-14d stars:>50`, plus repos with the largest star gain this week (stars sampled nightly into `repoStars` to compute velocity) | No official "trending" API; scraping the trending page is fragile and against the spirit of ToS. Token in Secret Manager |
| Hacker News | Algolia HN API, `points>150`, last 7 days | Title + link + points only |
| RSS | ~25 curated feeds: GitHub Blog, Google Developers, Android Developers, Python Insider, Rust Blog, Kubernetes Blog, Cloudflare Blog, Mozilla Hacks, Hugging Face blog, IEEE Spectrum, Indian sources (e.g. PIB tech releases, ISRO news) | Feed list in `config/newsSources`, editable |
| arXiv | cs.AI / cs.LG / cs.CL via the arXiv API, max 2 picks/week, only if HN/HF-blog signals cross a threshold | Papers are rarely student-useful raw |
| Club picks | clubs can submit a link | goes through moderation |

### 12.2 Pipeline (nightly ingest, weekly publish)
1. Ingest -> `newsCandidates` (url canonicalised, utm stripped).
2. Dedup: exact canonical URL; title SimHash; embedding cosine >0.88 clusters the same story across sources; keep the best source per cluster.
3. Score = source weight + popularity z-score + repo star velocity + **student-usefulness** from a Haiku-tier rubric: learnable or usable by a student (0-3), free/open (0-2), career/curriculum relevance (0-3), hype/marketing/politics/crypto-price penalty (-3..0). Drop below threshold.
4. Draft: the model writes a 2-sentence "why it matters for students" in our own words, picks topics, and links library titles/roadmap stages via search. No copying of article text beyond the headline.
5. Monday 07:00 IST: draft issue of ~10 items (5 news, 5 repos, max 2 per topic) goes to the tech-club editor queue; a 15-minute review publishes to `techWeekly/{yyyy-ww}`. If no one reviews by Tuesday 12:00, it auto-publishes only items scoring above a high bar (owner choice, Q9).
6. Attribution: source name + link on every item; repos show license and language; HN items link to the HN thread too.

Quality honesty: news for students is noisy, and the rubric will misjudge. The editor step and a "not useful" button feeding weekly source-weight tuning are what make this good. Without an editor it degrades to "HN top + GitHub stars", which is fine but generic.

---

## 13. Additional features (ranked)

| # | Feature | Value (one line) | Effort | Risk | Build first? |
|---|---|---|---|---|---|
| 1 | **Book requests / "library should buy this"** with upvotes, fed by roadmap gaps and search misses | Turns the thin modern catalog into a purchase list the library can act on | S | Low | **Yes** |
| 2 | **Contents-page scan** (admin/volunteer photographs a TOC; vision model extracts chapters; human confirms) | The only honest way to get chapter search for Indian editions | M | Low-med (OCR errors, reviewed) | **Yes** |
| 3 | **Events calendar** from club posts with `eventAt`, add-to-calendar | Single campus "what's on" view; high daily-open value | S | Low | **Yes** |
| 4 | **Saved / "Learn later" across content types** (extends `readLater`) | One place for books, reels, posts, news | S | Low | Yes |
| 5 | Quiz flashcards with spaced repetition from roadmap stage outcomes | Real retention instead of passive scrolling; feeds stage "done" evidence | M | Med (question quality) | After reels |
| 6 | Project ideas board linked to stages and Tech Weekly repos | Bridges learning to building portfolios | M | Low | Later |
| 7 | Study circles per roadmap (small groups, meeting time, no chat in v1) | Peer accountability without a social network | M | Med (moderation) | Later |
| 8 | Hackathon / internship board run by placement cell and clubs | High-value, time-bound info students already hunt for | S | Med (scams, needs verification) | Later |
| 9 | Faculty picks: per-course shelves curated by faculty | Trusted recommendations; **overlaps the reading-lists/syllabus non-goal in design.md** | S | Low | Owner decides (Q12) |
| 10 | Past-paper topic tags linked to books (extends design.md digital items) | "Which book covers Unit 3 of this paper" | M | Med (syllabus mapping was a non-goal) | Owner decides |
| 11 | Audio summaries (TTS) of reels/posts | Commute-friendly learning; accessibility was a non-goal | M | Low | Later |
| 12 | Usage insights for librarians (search misses, gaps, demand by department) | Evidence for acquisitions and shelf layout | S | Low | Yes, with #1 |

---

## 14. Cross-cutting

### 14.1 Firestore additions (summary)
`availability/{dept}`, `catalogMeta/snapshot` (version, url, hash), `topics/{slug}`, `titles.topics|toc|tocSource|departments|callNoClean`, `titles/{t}/toc/{n}` (if a TOC exceeds ~200 entries), `roadmaps/*/stages/*`, `userRoadmaps/{uid}/items/*`, `roadmapSignals/*`, `clubs/*/members|followers`, `posts/*/likes|saves`, `reels/{id}`, `users/{uid}/reelSeen/state`, `moderationQueue/*`, `reports/*/by/*`, `bookRequests/{id}` + `/votes/{uid}`, `techWeekly/{week}`, `newsCandidates/*` (server), `repoStars/*` (server), `xpEvents/{uid}/e/*`, `assistantLogs/{id}` (server, TTL 30 d), `searchMisses/{week}` (server, aggregated).

### 14.2 Security rules outline (adds to design.md section 6)
```
function isMod()        { return authed() && (request.auth.token.mod == true || isAdmin()); }
function clubRole(c)    { return get(/databases/$(database)/documents/clubs/$(c)/members/$(me())).data.role; }
function isClubEditor(c){ return authed() && exists(/databases/$(database)/documents/clubs/$(c)/members/$(me()))
                            && clubRole(c) in ['owner','editor']; }

match /availability/{d}, /catalogMeta/{d}, /topics/{t}  { allow read: if authed(); allow write: if false; }
match /clubs/{c}            { allow read: if authed(); allow create, delete: if isAdmin();
                              allow update: if isAdmin() || (isClubEditor(c) && clubRole(c)=='owner'
                                 && onlyKeys(['description','logoUrl','socialLinks'])); }
  match /members/{u}        { allow read: if authed(); allow write: if isAdmin() || (isClubEditor(c) && clubRole(c)=='owner'
                                 && request.resource.data.role in ['editor','member']); }
  match /followers/{u}      { allow read: if isClubEditor(c) || u == me(); allow create, delete: if u == me(); }
match /posts/{p}            { allow read: if authed() && (resource.data.status == 'published'
                                 || isMod() || isClubEditor(resource.data.clubId));
                              allow create: if isClubEditor(request.resource.data.clubId)
                                 && request.resource.data.status in ['draft','submitted']
                                 && request.resource.data.authorUid == me() && request.resource.data.likeCount == 0;
                              allow update: if (isClubEditor(resource.data.clubId) && resource.data.status in ['draft','submitted','rejected']
                                 && request.resource.data.status in ['draft','submitted']
                                 && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['likeCount','saveCount','reportCount','moderation','publishedAt']))
                                 || (isMod() && onlyKeys(['status','moderation','publishedAt'])); }
  match /likes/{u}, /saves/{u} { allow read: if u == me(); allow create, delete: if authed() && u == me(); }
match /roadmaps/{r}         { allow read: if authed() && (resource.data.status == 'published' || isMod()
                                 || (resource.data.ownerClubId != null && isClubEditor(resource.data.ownerClubId)));
                              allow write: if isMod() || (isClubEditor(request.resource.data.ownerClubId)
                                 && request.resource.data.status in ['draft','submitted']); }
  match /stages/{s}         { allow read: if authed(); allow write: if isMod() || /* club editor of parent, draft only */ false; }
match /userRoadmaps/{u}/items/{r} { allow read, write: if authed() && u == me()
                                 && !('suggestedTitleIds' in request.resource.data.customStages); }  // server fills suggestions
match /reels/{id}           { allow read: if authed() && resource.data.status == 'published' || isMod();
                              allow write: if isMod(); }          // club reel submissions go through /v1/clubs/{c}/reels
match /users/{u}/reelSeen/{d} { allow read, write: if authed() && u == me(); }
match /bookRequests/{b}     { allow read: if authed(); allow create: if authed() && request.resource.data.requestedBy == me()
                                 && request.resource.data.voteCount == 0 && request.resource.data.status == 'open';
                              allow update: if isAdmin() && onlyKeys(['status','adminNote']); }
  match /votes/{u}          { allow create, delete: if authed() && u == me(); allow read: if u == me(); }
match /reports/{k}/by/{u}   { allow create: if authed() && u == me(); allow read: if isMod(); }
match /moderationQueue/{q}  { allow read: if isMod(); allow write: if false; }   // server writes; mods act via /v1/mod
match /techWeekly/{w}       { allow read: if authed(); allow write: if false; }
match /xpEvents/{u}/e/{e}   { allow read: if u == me(); allow write: if false; }
match /newsCandidates/{x}, /repoStars/{x}, /assistantLogs/{x}, /searchMisses/{x}, /roadmapSignals/{x}
                            { allow read: if isAdmin(); allow write: if false; }
```
Notes: the stage-write rule for club editors needs the parent roadmap `get()`; written out in full in the real file. Counters (`likeCount`, `followers`) are maintained server-side by Eventarc triggers. Rules tests extend `frontend/tests/rules/rules.test.ts` (plan D3), one test per row.

### 14.3 FastAPI endpoints (new, `/v1`, bearer auth; extends design.md routes)

| Route | Who | Purpose |
|---|---|---|
| `POST /search` | user | T2 hybrid search `{q, kinds[], filters, limit}` |
| `GET /catalog/snapshot` | user | redirect to current signed snapshot URL + version |
| `POST /assistant/ask` | user | supersedes `/librarian/ask` (kept as alias) |
| `POST /roadmaps/draft` | mod | AI draft of a roadmap |
| `POST /roadmaps/{id}/custom-stage` | user | resolve topics, suggest books, save |
| `POST /roadmaps/{id}/publish` | mod | version bump + recompute suggestions |
| `GET /reels/feed` | user | one session of 10 |
| `POST /reels/{id}/event` | user | `save|learned|open_cta|not_useful` (no view tracking beyond seen-set) |
| `POST /clubs/{c}/posts/{p}/submit` | club editor | moves to queue, runs auto-checks |
| `POST /clubs/{c}/media/upload-url` | club editor | signed upload URL with size/type limits |
| `POST /clubs/{c}/reels` | club editor | submit card or video |
| `GET /mod/queue`, `POST /mod/{kind}/{id}/decision` | mod | approve / reject (reason) / hide / remove |
| `POST /admin/topics`, `POST /admin/titles/{id}/tags` | admin/mod | vocabulary + tag fixes |
| `POST /admin/toc-scan` | admin/mod/volunteer | photo of contents page -> extracted chapters draft |
| `POST /book-requests/{id}/status` | admin | ordered / declined / arrived (notifies voters) |
| `POST /xp/claim` | user | idempotent client-originated XP (e.g. reel save), validated server-side |
| Internal (OIDC) | scheduler | `/internal/jobs/nightly-enrich`, `nightly-index`, `nightly-news`, `weekly-news-draft`, `weekly-recap`, `reels-refill`; events `post-written`, `report-written`, `reel-written`, `vote-written` |

### 14.4 Storage and cost estimates (one college, ~3,000 students, ~1,000 DAU; verify all prices)

| Item | Estimate |
|---|---|
| Firestore docs | ~27k catalog (titles+copies), ~1k topics/roadmaps/stages, users ~3k, posts ~1k/yr, reels ~3k, xpEvents ~200k/yr (small). Total storage <1 GB |
| Firestore reads with snapshot fix | ~1,000 DAU x ~60 reads/day = ~60k/day: about at the free tier; **~USD 0-5/mo** (versus several hundred without the fix, 2.2) |
| Catalog snapshot egress | 0.4 MB x re-download only on version change (~weekly) x 3,000 = ~1.2 GB/week: negligible |
| Search index artifact | ~100 MB in GCS; Cloud Run 1 GiB instance: **USD 10-25/mo** with daytime min-instance |
| Club media | articles' images + podcast uploads ~2-4 GB/yr |
| Reels | cards: KB-scale. Videos at 480p ~1.5 MB/30 s; 1,000 DAU x 2 videos/day = ~90 GB/mo egress, **~USD 10-15/mo**; 5x that if video dominates, hence the 20% cap |
| Embeddings | one-off ~3M tokens plus ~0.3M/month: cents |
| LLM: assistant | ~USD 10-90/mo depending on tiering (8.4) |
| LLM: enrichment, reels drafts, news scoring | one-off <USD 20; steady <USD 10/mo (Haiku-tier; Opus-tier only for roadmap drafts) |
| GitHub/HN/RSS/arXiv | free (GitHub token, rate limits fine for nightly) |
| **Total steady state** | **~USD 40-150/month**, dominated by the assistant model choice and video share |

### 14.5 Privacy (DPDP Act 2023 aware)
- Default-private: roadmaps, progress, XP, reel activity, assistant chats. Leaderboards and showcases opt-in.
- Aggregates only with minimum group sizes (roadmap signals >=5 students; co-borrow >=2 per design.md).
- Retention: assistant logs 30 days (for eval and abuse review), reel seen-set weekly-rolled, news/search miss logs without user ids.
- Club membership lists visible to signed-in college users only; follower lists visible only to club editors.
- A "Download / delete my data" endpoint added in P9 (covers new collections).

### 14.6 Abuse and moderation risks

| Risk | Mitigation |
|---|---|
| Club posts with harassment, politics flame wars, leaked exam papers | pre-moderation for untrusted clubs; advisor accountability; LLM pre-check routes "exam/answer key" to priority review; club suspension switch |
| Spam/fake club accounts | admins create clubs; members added by club owners; no self-serve clubs |
| Prompt injection via club text into the assistant | approved content only; wrapped as data; citations filtered (8.3) |
| Reel factual errors | human approval; source URL required for did-you-know; "report error" on every card; errors retire the card and lower the drafting template's weight |
| Book-request brigading | one vote per user; admin status updates; no free-text public comments |
| XP farming | weekly cap; loans 2+ days; server-validated events; stage XP max 3/week |
| Copyright (podcasts, videos with music, news text) | upload terms checkbox; moderators reject copyrighted music; news stores only headline + own summary + link |

---

## 15. Phase proposal (after design.md P0-P6)

| Phase | Scope | Depends on | Size |
|---|---|---|---|
| **P7 Knowledge foundation** | spreadsheet import (5.1), snapshot + `availability` (2.2), topic vocabulary + tagging, TOC/description enrichment spike then job, search service + T0-T3 (section 6), moderation framework (5.4), book requests (13 #1) + librarian insights (13 #12) | P1 (rules, titles, claims), P3 (ISBN pipeline), P4 embeddings code | L |
| **P8 Roadmaps** | model, 8 seeded roadmaps, AI drafts with review, custom stages, progress, coverage + gap-to-request loop | P7 | M |
| **P9 Assistant v2** | tool-calling, tiering, caching, grounding filter, eval set in CI, data export/delete | P7, P8 (roadmap tools); extends P4 librarian | M |
| **P10 Club Hub** | clubs, members, posts (article/podcast/event), feeds, pages, events calendar (13 #3), mod queue UI | P1, P7 moderation framework. **Parallel with P8** | M |
| **P11 Reels + dashboard v2** | P11a cards (data templates first, then reviewed AI cards), session feed, healthy-use rules, XP/badges/goals/recap; P11b club videos | P7 (topics/index), P8 (roadmap cards), P10 (club cards), P5 (stats) | L |
| **P12 Tech Weekly** | ingest, dedup, score, draft, editor review, publish | P7 (index for linking), P10 (tech-club editor roles) | M |
| P13 (later) | contents-page scan at scale (13 #2, can start inside P7 as a tool), flashcards, project board, study circles | as listed | - |

Dependency sketch:
```
P1 ─┬─ P3 ─┬─ P4 ─┐
    │      └──────┴─▶ P7 ─┬─▶ P8 ─▶ P9
    └─────────────────────┼─▶ P10 ─┬─▶ P12
                          └────────┴─▶ P11 (also needs P5, P8)
```
**Reorder proposal:** the 2.2 snapshot fix and the spreadsheet import are needed the moment the real catalog goes in, so they should move forward into P1/P3 rather than wait for P7 (Q2). P6 shelf audit becomes more valuable: it is the only route to shelf/row data for 22,840 copies.

### Top-5 build order (recommended)
1. **Catalog import + snapshot/availability fix** (P7 core): correctness and cost; everything reads it.
2. **Search v2 tiers T0-T2 + topic tags** (P7): the most-used feature; unlocks roadmaps and the assistant.
3. **Roadmaps + book requests** (P8 + 13 #1): the owner's signature idea, and it turns catalog gaps into action.
4. **Assistant v2 with grounding + eval** (P9): "extremely powerful" safely, built on 1-3.
5. **Club Hub + events** (P10): opens the content supply that reels and Tech Weekly later depend on.
Reels (P11) and Tech Weekly (P12) come after, because both depend on human editors and content supply that P10 creates.

---

## 16. Assumptions (my calls, not owner-confirmed)
- K1 ~3,000 students, ~1,000 daily active users at maturity; ~20 active clubs.
- K2 The spreadsheet replaces the demo catalog; demo `books` docs are discarded.
- K3 Spreadsheet `Title_ID` (`T0001`) becomes the permanent `titleId` (design.md proposed a counter; same format).
- K4 Location answers show department + call number until shelf audits fill `shelfId`.
- K5 Model tiering: Haiku-tier first, Opus-tier escalation (design.md default was Opus everywhere).
- K6 Leaderboards become opt-in (owner said "opt-in"; resolves design.md A7).
- K7 Reels launch with text/visual cards only; club video follows; no AI video.
- K8 No comments or DMs anywhere in v1.
- K9 Clubs are created by admins; each needs a faculty advisor; untrusted clubs are pre-moderated.
- K10 Moderators are a new claim (`mod`), granted by admins to faculty and selected student editors.
- K11 Tech Weekly is weekly (nightly ingest), reviewed by a tech-club editor.
- K12 Assistant transcripts are kept 30 days for evaluation, with user opt-out.
- K13 Region stays `asia-south1`; all new jobs run in IST.

## 17. Left to the builder
Card layouts and visual style (follow the existing NativeWind look), exact score weights and thresholds (tune on real data), wordlists, RSS feed list contents, topic vocabulary wording, badge art, prompt wording, golden-set questions beyond the categories in 8.5, and the snapshot format details (fields, compression).

## 18. Open questions for the owner (yes/no)
See the reply summary; the same list:
1. Q1 Should real copies use accession numbers as ids (`LIB1:ACC-19903`), which means printing new QR labels for the real stock (the demo labels never matched real books anyway)?
2. Q2 Move the spreadsheet import and the catalog snapshot fix forward into P1/P3, ahead of P4-P6?
3. Q3 Is it OK for the assistant to give general concept explanations (clearly labelled as not from a library book)?
4. Q4 Use a cheap model first and escalate to the expensive one only for hard questions (~USD 90/month instead of ~400)?
5. Q5 Will the library or clubs provide 4-6 student editors for reels and Tech Weekly review (XP + certificate)?
6. Q6 Launch reels with cards only, and add club videos later?
7. Q7 Hard limit of 3 reel sessions (30 cards) per day and quiet hours 23:00-06:00 by default?
8. Q8 Faculty advisor approval required for every new club?
9. Q9 Let Tech Weekly auto-publish high-scoring items if no editor reviews by Tuesday noon?
10. Q10 Allow podcast/audio uploads to our storage (with caps), not only external links?
11. Q11 Collect volunteer photos of contents pages to power chapter search?
12. Q12 Allow "faculty picks" per course, even though reading lists and syllabus mapping were non-goals in design.md?
13. Q13 Can students' custom roadmap stages feed anonymous aggregate signals (>=5 students) to curators?
14. Q14 Keep assistant chats for 30 days for quality checks (with opt-out)?
15. Q15 Should book requests be visible to all students with vote counts (versus private to the librarian)?
