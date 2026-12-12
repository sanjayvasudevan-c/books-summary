# Library Navigator: independent projection (as of 2026-12-12 09:24 UTC)

How this was put together: I read design.md, design-knowledge-hub.md and design-v2.md, the plans, the ledgers and the git history on `sanjay-code/bold-hypatia-gvqf84`, and I analysed `data/`. I ran no app or test suite myself. The test counts below come from the ledgers.
Labels: **[M]** = measured (git, ledgers, data). **[E]** = my estimate. **[D]** = taken from design-v2. Prices are list prices as of late 2026. Check every **(verify)** item before you budget.

---

## 1. Progress to date

### 1.1 Timeline from git [M]
| Phase | Tasks | Commit span | Wall-clock incl. planning | Subagent tokens (reported) |
|---|---|---|---|---|
| Baseline import | 1 | 04:53 | n/a | n/a |
| P0 hardening | 11 | 04:55 to 05:17 | ~25 min | ~318k |
| V1 rules and identity | 12 | 05:34 to 05:50 | ~22 min | ~331k |
| V2 catalog, accession ids, packs | 13 | 05:57 (T1), **2h55m gap**, then 08:52 to 09:11 | ~21 min on the resumed run | ~155k resumed (first attempt not counted) |
| V3 shelf memory (in progress) | 4/14 committed, plus 1 uncommitted test edit | 09:19 to 09:23 | — | — |

- **Throughput [M]:** about 1.5 to 2 min per task and about 25-30k tokens per task. A phase of 11-14 tasks takes about 20-25 min.
- **Elapsed time [M]:** the session has been running 4.5 h (04:53 to 09:23) to deliver P0+V1+V2 and part of V3. About 1.3 h of that was productive agent time.
- **The stall matters:** the V2 stall cost about 3 h. Orchestration stalls, not task speed, dominate elapsed time. Plan on elapsed time ≈ 2-3x the sum of phase times.

### 1.2 Code size by phase [M] (`git diff --shortstat`)
| Phase | All files | Code only (ts/tsx/py/mjs/rules) | Notes |
|---|---|---|---|
| Baseline app | +25,611 | +11,227 | the imported app |
| P0 | +34,905 / −5,438 | +4,967 / −3,058 | ~31k of the "all files" figure is lockfile (17.9k), snapshot (11.8k) and golden HTML (2.4k). The rest is a refactor. |
| V1 | +2,454 / −300 | +2,308 / −288 | |
| V2 | +4,092 / −399 | +3,617 / −396 | |
| V3 so far | +1,251 / −6 (+207 uncommitted) | +1,007 | 4 of 14 tasks |

The app has grown from about 11k to about 20k lines of code. Projection: V3-V11 add another **28-38k lines [E]**, so the codebase ends at roughly 4-5x the baseline.

### 1.3 Tests (latest ledger figures) [M]
- Jest unit: 180, including 9 snapshot files.
- Emulator integration: 42.
- Firestore rules: 92 (V3 T3).
- Storage rules: 10.
- pytest: 121 passed, 2 skipped, plus V3 additions (config 15, call-number key parity).
- Import-on-emulator: 2.
- Total: about **450 automated tests**. All are green as reported by the coworker.

### 1.4 Delivered vs design [M]
- **P0:** dev quick-login gated and fail-closed; FastAPI ID-token auth plus OIDC for `/internal`; Jest and emulator baseline; AdminCatalogScreen and Map3DView split, with the golden HTML byte-identical.
- **V1:** templated rules from one `COLLEGE_DOMAIN`, with allow/deny tests for every rule; claims-based roles; email-verify gate; `beforeUserCreated` domain guard (import-checked only, **not deployed**); borrower privacy moved to `bookCustody`; collision-safe lending; CI workflow (**never actually run on GitHub**).
- **V2:** idempotent importer over the real register (22,840 copies, 4,223 titles, 18 departments; a re-run writes 0); deterministic catalog pack (**124 KB gz** vs design ~180 KB); manifest cache; local search averaging **7.9 ms on the dev machine**; accession ids; per-department availability; reference copies not issuable; paged admin; title-level reviews; A4 QR label sheet.
  - **Open path measured at 6 doc reads cold and 5 warm** (design target 6-10).
- **Deviations accepted by "rulings":**
  - 16 rulings so far (V1: 4, V2: 9, V3: 3).
  - Examples: the pack rebuild/rollback API is deferred to V4; admin old-history is shorter; remote status changes are not pushed to open screens (2-min TTL); profile reviews are capped at 100. All are reasonable, but no second person reviewed them.

### 1.5 Quality notes
1. **Only self-review.** The V2 ledger says "self-review (no subagent tool)". No independent code review, no human review, no security review.
2. **Nothing has run on a real Firebase project.** Emulators do not cover:
   - Identity Platform and blocking functions;
   - real composite-index build times;
   - Storage download URLs and CORS in production;
   - production cold starts;
   - App Check (absent);
   - billing behaviour.
3. **No device testing:**
   - Native gzip decoding of packs, the FileSystem cache, the native label file path and print rendering are explicitly marked unverified in the ledger.
   - The 3D map WebView and MiniSearch performance on a low-end Android phone are unknown. Expect 5-20x slower than 7.9 ms, and index build might be 0.3-1 s cold [E].
4. **The CI workflow file exists but has never run.**
5. **Most real data is still assumed:**
   - Shelf geometry (17 bays x 7 rows x 35 per slot) is an assumption.
   - The department-to-section table is still a default.
   - The content coverage problem is untouched (section 5).
6. **Positive signs:** tests are written alongside code, the open path has read-count assertions, golden and snapshot guards are in place, and the rules are tested row by row. This is above-average discipline for a prototype.

---

## 2. Remaining work: agent projection

Basis: measured ~25-30k tokens and ~2 min per task, task counts derived from the design-v2 scope, plus planning overhead (~5 min per phase). Ranges are best / **likely** / worst. Worst covers one failed or partial attempt (as happened in V2) and a heavier UI phase.

| Phase | Size [D] | Tasks [E] | Agent wall (min) | Tokens [E] | Human owner steps | What could block it |
|---|---|---|---|---|---|---|
| V3 shelf memory (finish) | L | 14 | 20 / **30** / 60 | 250k / **350k** / 600k | Measure real geometry; confirm the department table; choose rearrange vs record-as-is | Assumed geometry makes the seed CSV meaningless; the allocator is fine without it |
| V4 CMS engine and book content | L (largest) | 18-22 | 35 / **50** / 100 | 450k / **600k** / 1.1M | Approve review policy A3; Anthropic key for the Haiku tagging batch (<$1) | Generic form engine plus TS/pydantic parity is the biggest UI surface; no device check of forms |
| V5 Explore, search, title info | M | 11 | 18 / **25** / 45 | 250k / **300k** / 500k | none | MiniSearch performance on a low-end phone (needs a device) |
| V6 club hub and Tech Weekly | M | 12 | 20 / **28** / 55 | 280k / **330k** / 600k | Real club content; GitHub token (optional); RSS list | Sandbox network may block GitHub/HN/RSS, so tests use fixtures |
| V7 reels and ambient sound | M | 12 | 22 / **30** / 60 | 300k / **350k** / 650k | Approve reel cards | Audio on a device untestable here; ffmpeg/scipy availability |
| V8 roadmaps, gaps, requests | M | 12 | 20 / **28** / 50 | 280k / **330k** / 600k | Faculty sanity check of 3 roadmaps | Topic tagging quality from V4 |
| V9 assistant v2 | M | 13 | 25 / **35** / 70 | 330k / **420k** / 800k | Anthropic key and spend limit; budget decision | Golden-set eval needs real API calls (~$1-5 per run) |
| V10 fun dashboard | M | 10 | 15 / **22** / 40 | 220k / **270k** / 450k | none | none significant |
| V11 library ops (renew, reminders, push, email) | M | 12 | 20 / **28** / 55 | 280k / **330k** / 600k | Brevo account plus sender domain; EAS dev build; FCM/APNs keys | Push and email delivery are untestable without real accounts and a device |
| **Total V3-V11** | | ~115 | **3.3 h / 4.6 h / 9 h** | **2.6M / 3.3M / 5.9M** | | |
| Later: ISBN/covers, PDFs, embeddings | S-M, M, S | ~30 | 1 / 1.5 / 3 h | 0.7M / 0.9M / 1.6M | | |
| Integration hardening after the first real deploy and device test [E] | — | 10-20 fixes | 1 / 2 / 5 h | 0.3M / 0.6M / 1.5M | Owner reports bugs | Needs human test reports |
| Opus design/re-plan passes (1-3 more) | — | — | 10 / 20 / 30 min | 0.2M / 0.5M / 0.8M | | |

**Critical path [D, adjusted]:** V3 → V4 → V5 → (V6 ∥ V7 ∥ V8) → V9 → V10. V4 is on the critical path and is the biggest phase.
- V11 depends only on V2. **Recommendation: run V11 now, in parallel or before V6-V10.** For a library it is worth more than reels.

**What the totals mean:**
- **Agent time:** about 4.6 h of agent wall-clock (best 3.3 h, worst about 9 h). Elapsed time is likely 1-3 working days, because of the 2-3x stall/orchestration factor measured above.
- **Token cost:** roughly 4-5M tokens including hardening and design. At Sonnet 5.5 rates ($2/$10 per MTok) with heavy cache reads, that is roughly **$5-25 [E]** if billed at API rates (not checked against the actual cache split).
- **Human-developer equivalent:** design-v2 sizes (S 2-4, M 5-8, L 9-14 dev-days) give:
  - V1-V10 = 62-98 dev-days (12-20 weeks), consistent with the design's 14-18 weeks;
  - done so far (P0+V1+V2): about 3-5 dev-weeks;
  - **remaining V3-V11: 53-84 dev-days, about 11-17 dev-weeks**, plus later tracks of about 3-5 weeks.
- **Caveat on the equivalence:** human-weeks include integration, device testing, deploy and polish. Agent output is code that passes its own tests on emulators. I estimate it covers about 60-75% of "human done" [E]. The remaining 25-40% is human-calendar-bound (section 3), and agents cannot compress it.

---

## 3. What a human must do

Effort below is in person-hours [E]. "Owner" means someone with the authority and credentials.

| # | Task | Effort | Calendar | Notes |
|---|---|---|---|---|
| H1 | Create the Firebase/GCP project on the Blaze plan: billing account, `asia-south1`, budget alerts, an owner bootstrap of the admin claim | 3-5 h | 1 day | Budget alerts do **not** stop spending |
| H2 | Auth: domain, Identity Platform upgrade (the blocking `beforeUserCreated` function needs it), email templates, verification | 2-4 h | 1 day | |
| H3 | First deploy: rules, indexes, storage rules, Cloud Run (Docker, service accounts, Scheduler OIDC SA, Secret Manager for the Anthropic key), Hosting for admin web | 1.5-3 days | 1 week part-time | Agents write the scripts. A human must hold the credentials and approve IAM. |
| H4 | Production import plus pack upload; spot-check data flags (invalid call numbers, multi-department titles) | 2-4 h | | Guarded script already exists |
| H5 | **Real shelf survey:** sections, bays, rows, copies per slot; confirm the department table | 6-10 h | 1-2 days | Blocks V3's seed from being meaningful |
| H6 | **Placement policy and physical work:**<br>(a) record where books already are, by a scanning audit: ~40 h (600 copies/h);<br>(b) rearrange to the seed plan: 60-115 h | 40-115 h | 2-8 weeks with helpers | The design assumes (b). (a) is much cheaper. |
| H7 | **Print and apply 22,840 QR labels:** 952 A4 sheets at 24 per sheet; 15-20 s per copy | 100-130 h, plus ~₹10-15k materials | 4-8 weeks with 2-3 student helpers | One department (CSE, 4,900 copies) is ~25 h |
| H8 | Content review:<br>• 66 partial/unverified summaries: 5-6 h<br>• each extra 1,000 generated summaries: 50-80 h<br>• replace mock clubs/posts and validate 3 roadmaps: 10-20 h | 15-100+ h | ongoing | Without this the hub features feel empty (section 5) |
| H9 | Ongoing content operations: Tech Weekly review (30-60 min/week), reels publishing, book requests, insights | 1-3 h/week | ongoing | The hidden cost of the "build everything" scope |
| H10 | Store accounts:<br>• Google Play organisation account: $25, D-U-N-S number, identity check<br>• Apple organisation account: $99/yr, D-U-N-S | 4-8 h | **1-4 weeks** (D-U-N-S and verification) | A personal Play account instead needs 12 testers for 14 days of closed testing |
| H11 | EAS: dev build for push, FCM v1 and APNs credentials, store listings, privacy policy, data-safety forms | 1-2 days | | |
| H12 | Device testing:<br>• 3-5 Android phones including one low-end, plus 1-2 iPhones if iOS ships<br>• full regression of the unchanged screens plus the new flows | 3-5 days first pass, then ~1 day per release | | Nothing has run on a device yet |
| H13 | Security review: rules, auth, backend routes, assistant prompt injection, pack URL exposure (A2), dependency audit | 2-4 days internal, or ~$1-3k external | | Only self-review so far |
| H14 | Code review of 45-55k agent-written lines: sample-based, with full reads of rules, auth, transactions and backend auth | 3-6 days | | Cannot read everything (~100 h at 400 lines/h) |
| H15 | Privacy and institutional approval: India DPDP Act notices and consent, retention policy, college IT sign-off | 1-3 days of work | **2-8 weeks** institutional | |
| H16 | Accounts and keys: Anthropic (key plus spend limit), Brevo (SPF/DKIM on a domain), domain purchase | 3-5 h | | |
| H17 | Librarian training, pilot feedback loop, triaging bug reports to agents | 1 day, then 2-4 h/week | | |

**Total human effort [E]:**
- Pilot (one department): about 15-25 person-days, plus helpers' label work.
- Whole library: about 40-60 person-days, plus 150-250 helper-hours for labels and placement, plus ongoing 2-5 h/week.

**Calendar to launch [E]** (today is 12 Dec 2026; the holiday period and term dates matter):

| Launch | Scope | Best | Likely | Worst |
|---|---|---|---|---|
| **Pilot**: CSE (1,070 titles, 4,900 copies), Android plus admin web, internal testing track | V1-V5 + V11, reshelve memory, labels for CSE only | 3 weeks (early Jan) | **6-8 weeks (early-to-mid Feb 2027)** | 12+ weeks (D-U-N-S, college approvals) |
| **Whole library**: all 22,840 copies, both stores, hub features | V1-V11, real content, all labels | 2.5 months | **4-5 months (Apr-May 2027; realistically the July 2027 term start)** | 6-9 months |

---

## 4. Monthly running cost

### 4.1 Assumptions [E unless marked]
- DAU = 33% of students; 2 opens per day per DAU. Devices with the app installed = 60% of students.
- **Firestore reads per open: 12** once V5-V10 land (measured 5-6 at V2 [M]; adds userStats, prefs, roadmap, activity and availability per detail view).
- Admin reads: 3-6k/day.
- Nightly jobs:
  - **availability reconcile: 22,840 reads/night if implemented as a full scan of `books`.** Flagged: use aggregate `count()` queries or event-driven reconcile and this drops to ~100 reads.
  - stats: 1 read per user, plus loans.
- Firestore free tier: 50k reads/day and 20k writes/day. Over that, ~$0.06-0.07 per 100k reads and ~$0.18 per 100k writes **(verify `asia-south1`)**.
- Writes per day: about 2k / 4k / 7k / 12k across the four tiers (lending 4-5 writes per loan, activity, stats). All inside the free tier.
- Pack egress per device per month: 3.5 MB (catalog pack 124 KB [M]; search pack ~250 KB [D] rebuilt about 12 times a month on CMS publishes; churn).
  - Worst case 8 MB if admins publish daily.
  - Priced at ~$0.12/GB `asia-south1` internet egress (verify). It is $0 if packs move to a US free-tier bucket (A1).
- Cloud Run: ~8 s per assistant request (LLM wait), request-based billing, 1 vCPU / 512 MiB. Free tier 180k vCPU-s and 360k GiB-s.
- Assistant: 0.3 questions per DAU per day, so 9 x DAU per month; 85% Haiku 5.5, 15% want Opus 5.5 escalation.
  - Prices [M, claude-api skill]: Haiku $0.10/$0.50, Opus $4/$20, Sonnet 5.5 $2/$10 per MTok.
  - **Design per-question cost:** Haiku $0.0007, Opus $0.03.
  - **My realistic per-question cost:** Haiku **$0.0022** (12k input across 2-3 tool round trips, ~2k output; Haiku 5.5 thinks by default at medium and thinking is billed as output). Opus **$0.10** (15k input, 3k output including thinking, partly cached).
  - **The design underestimates both, by about 3x.**
- Email: due plus overdue notices ≈ 7% of students per day. Brevo free tier is 300/day.

### 4.2 Table (USD/month)
| Item | 500 | 1,500 | 3,000 | 5,000 |
|---|---|---|---|---|
| Firestore reads per day (student + admin + jobs) | 4k+3k+24k = 31k | 12k+4k+26k = 42k | 24k+5k+30k = 59k | 40k+6k+34k = 80k |
| Firestore reads cost | 0 | 0 | 0.2 | 0.6 |
| Firestore writes and storage | 0 | 0 | 0 | 0-0.5 |
| Storage egress (likely / daily-publish worst) | 0.1 / 0.3 | 0.4 / 0.9 | 0.8 / 1.7 | 1.3 / 2.9 |
| Cloud Run (vCPU-s: 14k / 39k / 77k / 126k, all within the free tier) plus Artifact Registry | 0.1-0.5 | 0.1-0.5 | 0.2-1 | 0.3-2 |
| Scheduler (3 jobs), Functions, Auth (<50k MAU), Hosting, Logging | 0 | 0 | 0 | 0 |
| **GCP subtotal** | **~0.2-1** | **~0.5-1.5** | **~1-3** | **~2-6** |
| Questions per month | 1.5k | 4.5k | 9k | 15k |
| Assistant at design rates, Opus capped at $25 | 7.6 | 22.7 | 30.4 | 33.9 |
| **Assistant at realistic rates, Opus capped at $25** | 25.3 | 33.4 | 41.8 | 53.0 |
| Assistant at realistic rates, uncapped (for reference) | 25 | 76 | 152 | 253 |
| Assistant at realistic rates, Haiku only (no escalation) | 3.3 | 9.9 | 19.8 | 33.0 |
| Email (Brevo; notices per day: 35 / 105 / 210 / 350) | 0 | 0 | 0 | 0-25 (over 300/day; verify plan) |
| Push (Expo) | 0 | 0 | 0 | 0 |
| EAS Update OTA, only if used (free tier ~1k MAU; verify) | 0 | 0-19 | 0-19+ | 0-19+ |
| Domain (amortised) | 1 | 1 | 1 | 1 |
| Apple $99/yr (if iOS ships) | 8.3 | 8.3 | 8.3 | 8.3 |
| **Total, likely (realistic assistant, capped, iOS, no OTA)** | **~35** | **~44** | **~53 (₹4.6k)** | **~65-90** |
| Total, lean (Haiku only, Android only) | ~5 | ~12 | ~23 | ~40-65 |

**Flags and underestimates:**
1. **Assistant per-question cost is about 3x the design figure.** The $25 Opus cap holds the bill down, but it means only about 250 Opus answers a month at any scale.
2. **Budget kill-switch bug risk.** The design's 1.5x-budget fallback ($37.50) counts total `assistantUsd`.
   - At realistic rates, 3,000 students (~$42/month) cross it around day 27, and 5,000 students around day 21.
   - After that the assistant goes search-only for everyone.
   - Fix: separate Haiku and Opus budgets, raise the budget to $50-75, or escalate to Sonnet 5.5 (about half Opus cost).
3. **The nightly availability reconcile as a full scan** costs 22.8k reads/night. That is half the free tier on its own. Cheap to fix, but it should be fixed.
4. **Catastrophic case:** a regression back to whole-collection reads (22,840 reads per open) at 3,000 students is about 46M reads/day, **about $800-900/month**. The V2 read-count test guards this. Keep it in CI and actually run CI.
5. **Email at 5,000 students** exceeds the Brevo free tier. Go push-first and email only for overdue.
6. Firebase Storage on new projects needs Blaze, and its free egress applies only to US buckets. `asia-south1` packs cost cents, not dollars, at this scale.

### 4.3 One-time costs [E]
| Item | USD |
|---|---|
| Google Play | 25 |
| Apple (first year) | 99 |
| Label sheets and toner, 952 A4 sheets (polyester or laminated: $300-600) | 120-220 |
| Summary generation for the remaining 4,106 titles (section 5.3) | 3 (Haiku, ungrounded) to 470 (Sonnet, grounded) |
| Topic tagging (Haiku Message Batch) | <1 |
| Assistant golden-set eval runs during V9 | 5-20 |
| Agent build tokens for the rest of the build, at API rates | 5-25 |
| A low-end Android test phone (if none available) | ~100 |
| External security review (optional) | 1,000-3,000 |
| **Total excluding the security review** | **~$360-960** |

Human labour (section 3) is by far the largest one-time cost.

---

## 5. Projected outcomes

### 5.1 What users can do at each milestone
| After | Students | Librarians/admins | Realistic caveat |
|---|---|---|---|
| **V3** | Nothing new visible. "Where is it" stays at shelf level. | A return creates a reshelve task with section, bay and row plus a reason; "other spots" / "put elsewhere"; Add Book is pre-filled; placement CSV for all 22,840 copies with a review loop; shelf audit; memory improves with overrides | Only valid once the real geometry is entered and the physical placement matches the records |
| **V4** | Nothing visible (data lands in packs) | No-code CMS: edit summaries and chapters, import books.json (50 published, 66 in a review queue), topics, clubs, settings, audit log, rollback | Largest phase; form UX untested on a device |
| **V5** | Explore button; search over 4,223 titles, authors, departments, topics; exact accession/ISBN/Title_ID/call number lookup; "available now" filter; title page; Show on map | Search-miss insights | **97.3% of title pages have no summary.** Chapter search covers 80 titles (1.9%). |
| **V8** (with V6, V7) | Club pages (mock until clubs supply content); Tech Weekly; reels: 10 mock cards plus drafts generated from 116 titles; 3 roadmaps with coverage chips; "Request a book" | Tech Weekly editor (weekly labour), reel generator, request triage, insights for the purchase list | Engagement depends entirely on content supply and admin time |
| **V10** (with V9) | Assistant answers with cited library books plus labelled general explanations; XP, streaks, badges, opt-in leaderboard, weekly recap | Assistant usage and cost screen | Assistant quality is capped by 116 summaries. For 97% of titles it only knows metadata. |
| **V11** (anytime) | Renew, due reminders by push and email | Overdue automation | Probably the **highest-value feature for a library**; it is last in the queue |

### 5.2 Measurable targets
| Metric | Current | Target | Source |
|---|---|---|---|
| Firestore reads per open | 6 cold / 5 warm [M] | ≤12 after V10; alert at >20 | CI read-count test plus GCP metrics |
| Catalog pack size | 124 KB gz [M] | ≤200 KB; search pack ≤350 KB | builder output |
| Local search latency | 7.9 ms avg on dev machine [M] | p95 <150 ms on a low-end Android; index build <1 s cold, cached afterwards | device profiling (not done) |
| Placement coverage | 0% real | 100% of copies with `loc` after seed apply; ≥30% audit-confirmed in term 1; suggestion acceptance ≥80% | `locationEvents` accepted ratio |
| Summary coverage (titles / copies) | 116/4,222 = 2.7% / 17.7% of copies [M] | Phase 1: top 1,000 titles = ~64% of copies [M] | books.json |
| Chapter coverage | 80 titles [M] | ~900-1,000 titles | |
| Assistant | — | 0 invented titles in the golden set; median latency <6 s warm (+3 s cold); ≤$0.003 per Haiku answer; escalation ≤10% | golden set, `usage` doc |
| Reels | 10 mock | ≥200 published cards before launch, at least 30 per major department | CMS counts |
| Monthly bill | — | under $60 at 3,000 students | GCP budget plus Anthropic console |
| Adoption (pilot) | — | ≥40% of CSE students weekly active by week 4; ≥50% of returns go through the reshelve suggestion | analytics |

### 5.3 The content coverage problem [M plus E]
- **Current coverage [M]:** 116 summaries of 4,222 titles, and every one of them is in the top 500 titles by copy count.
- **Department skew [M]:**
  - CSE 24/1,070, Mech 15/575, EEE 18/440, Civil 4/437.
  - **General 0/302, Management 0/103, Mctr 0/36.**
  - A Civil student would see about 25 possible reel cards in total.
- **Reel supply [E]:**
  - One summarised title yields about 5-7 candidate cards (1 hook, about 3 hotspots, about 3 facts), so 116 titles give about 600-800 drafts.
  - Each draft still needs admin review at ~30 s per card: 4,000 cards ≈ 33 h.
  - A daily user at 1-3 sessions of 10 cards burns 300-900 cards a month. Department-relevant supply runs out within weeks for most departments.
  - **To feel real: about 600-1,000 summarised titles, weighted by department,** which gives 3,000-6,000 cards.
- **Chapter search** needs chapters for the most-used titles. The top 1,000 by copies covers 64% of physical stock [M]. Chapters pack ≈ 150-200 KB.
- **Roadmaps depend less on summaries.** Suggestions run on topic tags, which a cheap Haiku batch can produce for all 4,223 titles for under $1. But **9 of 27 mock stages have no books ("none") and several are "dated".** Those gaps are a real finding for the purchase list.
- **Cost and time to generate the rest [E]:** books.json averages 4.6 KB per title (~1.5k output tokens).

| Approach | Per title | All 4,106 titles | Top 1,000 | Risk |
|---|---|---|---|---|
| Haiku 5.5, metadata only, Batch API (50% off) | ~$0.0008 | ~$3 | ~$1 | **Invented chapters.** This violates the anti-goal "the app invents a chapter". Use it only for hooks and topics, never chapters. |
| Haiku 5.5 with web search/fetch grounding | ~$0.035 | ~$145 | ~$35 | Moderate; must keep sources plus a `verification` field |
| Sonnet 5.5 grounded | ~$0.115 | ~$470 | ~$115 | Lower; same pipeline as the existing books-summary work |

  - Agent time: hours with batching.
  - **Human review is the real cost:** 50-80 h per 1,000 titles at 3-5 min each.
  - **Recommendation:** grounded Haiku for the top 1,000 by copies with department quotas. Sonnet for the 66 needing review and for disputed titles. Topics-only for the long tail.

---

## 6. Risk register
| # | Risk | P | I | Mitigation |
|---|---|---|---|---|
| R1 | Real Firebase behaves differently from emulators (Identity Platform, indexes, Storage URLs/CORS, IAM, cold starts) | High | Med | Stand up a staging project **now** and deploy V1-V2 before V4 |
| R2 | Device-only bugs (native gzip, FileSystem cache, WebView 3D map, MiniSearch on low-end, audio, push) | High | Med-High | EAS dev build plus one low-end Android this week; device smoke test each phase |
| R3 | Content gap (2.7% of titles) makes hub, reels, assistant and chapter search feel hollow | Certain | High | Generation plus review pipeline; limit launch scope to features that work on metadata |
| R4 | Shelf geometry and placement assumptions wrong; physical rearrangement never happens; records drift from reality | High | High | Survey first; prefer "record as-is" by audit; seed only per department |
| R5 | Admin bandwidth: no-code CMS still needs people (Tech Weekly, reels, reviews, requests); content goes stale and students stop opening | High | Med-High | Cut ongoing-labour features from v1; name an owner per content type with a weekly time budget |
| R6 | Self-review only; 16+ silent rulings; 45-55k lines nobody has read | Med | Med-High | Independent reviewer agent per phase (cheap), plus a human review of rules, auth, transactions and backend auth |
| R7 | Security gaps: no App Check, pack URLs public (A2), assistant prompt injection via article bodies, `/internal` OIDC misconfiguration | Med | High | Security review (H13); App Check before launch; injection cases in the golden set (designed) |
| R8 | Firestore read regression causes a bill spike (~$800+/month); budget alerts do not cap spend | Low-Med | High | Keep the read-count test in CI and make CI actually run; daily usage alert; optional budget-to-Pub/Sub kill switch |
| R9 | Assistant cost and budget logic trips the global fallback mid-month; Haiku answer quality is weak | Med | Med | Separate budgets; Sonnet escalation; measure with the golden set before launch |
| R10 | Store and organisation verification delays (D-U-N-S); Play testing rules | Med | Med (calendar) | Start H10 now; pilot on Android internal testing plus admin web |
| R11 | Agent orchestration stalls or partial runs (V2 lost about 3 h) | Med | Low | Phase ledgers already allow resume; checkpoint per task |
| R12 | Privacy and compliance (DPDP Act), college IT policy | Low-Med | Med | Privacy notice, retention policy; leaderboard opt-in and no chat logs already help |
| R13 | Key-person risk: one owner holds credentials, decisions and content | Med | Med | Second admin account; runbooks (V2 has one) |

## 7. Top 5 decisions for the owner now
1. **Create a staging Firebase project (Blaze) this week**, and give a human the deploy credentials. Deploy V1-V2 and run on one real Android device before V4 starts. This turns "emulator-green" into "works".
2. **Shelf reality:**
   - Do the shelf survey (H5).
   - Choose **record-as-is by audit** (~40 h) or **rearrange to the seed plan** (60-115 h). I recommend record-as-is plus the allocator for future returns.
   - Decide the textbook-bank question for the bulk-copy titles.
3. **Launch scope and order:**
   - Pilot = CSE, Android plus admin web, with V3 + V4-lite (books.json import, topics, catalog admin) + V5 + V11.
   - Move V11 ahead of V6-V10.
   - Gate V6/V7/V10 on pilot data and on a named content owner.
4. **Content budget:**
   - Fund grounded generation for the top ~1,000 titles (about $35-115).
   - Name who reviews them (50-80 h) and confirm the A3 policy (only `verified` auto-publishes).
   - Never let an ungrounded model write chapters.
5. **Assistant and money:**
   - Set the assistant budget to about $50/month with separate Haiku and escalation budgets. Escalate to Sonnet 5.5 rather than Opus, or postpone V9 until search-miss data exists.
   - Decide iOS now: it starts the D-U-N-S and Apple clock.

## 8. Verdict
- **GO for the core**: secure catalog, packs, accession QR, shelf memory, search and title info, renew and reminders.
  - It is technically on track, cheap to run (about $5-25/month without the assistant, even at 5,000 students) and directly useful to librarians and students.
- **CONDITIONAL / NO-GO for the full hub at launch** (reels, Tech Weekly, dashboard, assistant with Opus). Agents can build it in hours; that is not the constraint. The binding constraints are:
  - content: 2.7% coverage;
  - admin labour: ongoing weekly;
  - physical work: labels and placement, 150-250 h;
  - real-environment and device validation: none so far.
- **Smallest valuable launch** (likely 6-8 weeks to a CSE pilot):
  1. V1-V3 (done or nearly done) plus geometry entered from the survey.
  2. V4-lite: books.json import, review queue, topics tagging, catalog admin. Skip the generic engine for clubs, reels and weekly for now.
  3. V5: search, title info, Show on map.
  4. V11: renew, push reminders, overdue notices.
  5. Labels and an audit for one department, plus device testing and the security review.
- **Cut first if time or money is tight**, in this order:
  1. Tech Weekly (labour plus external APIs);
  2. fun dashboard and leaderboard;
  3. ambient sound;
  4. podcasts and articles (keep club profiles only);
  5. Opus escalation (Haiku-only or search-only assistant).
  - Reels: keep them only if at least 200 reviewed cards exist.
- **Uncertainty:**
  - Agent time estimates are ±50% (well measured for 3 phases, but UI-heavy phases are new territory).
  - Human calendar estimates are ±2x, dominated by institutional approvals and helper availability.
  - Costs: the infrastructure side is solid (cents to a few dollars); the assistant is the only material variable.
