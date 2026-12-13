# V9 Assistant v3: a small local bot trained on the published packs (no API key, no LLM)

Date: 2026-12-12. Status: design for owner review; **sections 1 and 4.4 are revised by section 10 (fine-tuned small transformer instead of pure-Python LR; the owner overrode that choice)**, replaces the V9 parts of `03-integration-v2-MASTER.md`
(section 9 "V9 Assistant v2", rows C14 and the Haiku/Opus line of HANDOFF section 6). Branch `claude/v9-local-bot`,
built on `sanjay-code/v9a` (corpus, BM25, IndexHolder already done and tested). Paths are relative to `library-app/`.

## 0. Decision in one paragraph

The assistant is a deterministic, pure-Python pipeline that runs in-process in the FastAPI backend:
**understand** (an intent classifier trained when the index is built, plus slot extraction against
gazetteers built from the packs) then **retrieve** (the existing V9a BM25 over the packs) then **compose** (fixed templates
filled only with values copied from retrieved pack rows) then **guard** (every id and title string checked against the
corpus). Nothing is generated freely, so nothing can be invented. There is no API key, no external call, no new dependency,
no chat storage and **zero Firestore reads or writes per question**. A `ModelPort` keeps the door open for an LLM later
behind a flag, with the same API.

What changes versus the master design:

| Master said | Now | Why |
|---|---|---|
| C14: Haiku first, Opus on hard questions, monthly budget guard | Local model only, `model: "local-1"` | Owner: no key, no external LLM, cheap |
| General explanations in a labelled box | Declined honestly; only extractive quotes from library text (chapter notes, summaries) with the book named | No free text generation |
| Tools `request_book`, `add_custom_stage` called by the model | Confirm chips; the client calls the existing V8 endpoints after the student taps | Writes stay on V8's validated, rate-limited paths |
| `prompt.py`, `run.py`, `budget.py` | `lexicon.py`, `intents.py`, `synth.py`, `classifier.py`, `policy.py`, `templates.py`, `guard.py`, `service.py` | No prompt, no cost to budget |
| Rate limit and usage in Firestore per request | In-memory per instance (API runs at max 1 instance, HANDOFF section 9); usage counters flushed in one write at most every 10 min | A Firestore transaction per ask would now be the main cost |

## 1. What "trained" means, honestly

The bot has three fitted parts, all rebuilt from the packs when the manifest signature changes (IndexHolder, V9a):

1. **BM25 statistics and alias map** (exists): IDF, field lengths, topic-alias expansion from the topics pack.
2. **Gazetteers** (new, `backend/app/assistant/lexicon.py`): normalised title strings and distinctive title n-grams,
   author surnames, topic names and aliases, roadmap and stage titles, club names, weekly ids; plus exact patterns for
   `T\d{4}` Title_IDs, call numbers (`\d{3}(\.\d+)?`) and accession numbers. Fuzzy match with character-trigram Jaccard
   (>= 0.6) for typos ("thermodynamcs"), tie-broken by BM25 over `kinds={"title"}` with a score margin.
3. **Intent classifier** (new, `classifier.py`): multinomial logistic regression (softmax), trained with plain SGD in pure
   Python over sparse hashed features: word unigrams and bigrams, character 3-grams of each word (typo tolerance) and
   slot tokens. 2^15 hash buckets, L2 1e-4, 6 epochs, fixed example order, fixed seed, so the same packs give the same
   weights byte for byte (tested through a weights hash).

**Training data** (`synth.py`), generated at index-build time:

- A hand-written seed set, `backend/app/assistant/data/seed_utterances.json`: about 25 to 40 utterances per intent
  including short, rude, typo and Indian-English/Tanglish phrasings ("thermo book irukka", "OS book enga"). Each row
  `{intent, text}` with slot placeholders like `{title}`, `{topic}`, `{roadmap}`.
- Synthetic utterances: every seed template is filled with entities sampled deterministically from the packs
  (`random.Random(9)`, titles weighted toward ones with content, at most 8 fills per template).
- **Delexicalisation**: before classification the slot extractor replaces recognised spans with tokens
  (`__title__`, `__topic__`, `__roadmap__`, `__tid__`, `__callno__`, `__club__`, `__chapter_n__`). The classifier learns
  phrasing ("where is __title__", "is __title__ in"), not book names. 30% of synthetic rows are kept raw (entity words
  left in) so that topic words still push toward `find_books` when the gazetteer misses a phrase.
- After dedup the set is capped at 3,000 rows (about 200 per intent). Golden questions are never training data: a test
  fails if any normalised golden question appears in the generated set.

**Why logistic regression, not Naive Bayes:** the response policy depends on thresholds, and NB probabilities are badly
calibrated on overlapping short texts; softmax LR gives usable confidences and margins at the same tiny size. NB stays as
the fallback only if the training time budget below is missed.

**Embeddings (LSA/SVD over TF-IDF): no.** Only 116 titles have summaries, catalog rows are 5 to 15 words, and synonym gaps
are already covered by topic aliases (364 topics). A pure-Python truncated SVD over an 8,311-term vocabulary costs seconds
at cold start for an unproven gain. The V9a `EmbeddingPort`/`HybridRetriever` stays behind `ASSISTANT_EMBEDDINGS=1`;
revisit only if the weekly search-miss insights show synonym failures (for example "AI" misses that aliases do not fix).

**Persisted artifact: not in v1.** Measured on the real data (`data/titles.csv` 4,223 titles plus `data/books.json`
116 summaries and chapters): corpus build 33 ms, BM25 build 75 ms, 4,799 docs, 8,311 terms, 3 queries 1 ms (local
CPython 3.13). Training 3,000 rows x 6 epochs is estimated at 0.4 to 0.8 s. **Cold-start budget: index + gazetteers +
training <= 1.5 s on a 1 vCPU Cloud Run instance**, asserted in a benchmark test at 2x headroom locally (<= 0.75 s). If the
budget is missed, add an optional cache: `model-<signature sha>.json` in the packs bucket, written by the admin
"rebuild" route, read at cold start. Manifest-change rebuilds run in a background thread while the old index keeps
serving (small change to `IndexHolder.get`); only the very first build after a cold start is synchronous.

## 2. Intents and response policy

### 2.1 Intents (16)

| Intent | Example | Needs slot | Answer (extractive) | Chips |
|---|---|---|---|---|
| `find_books` | "books on deadlocks", "dsa book" | topic or free terms | up to 5 title cards ranked by BM25 over title, summary, contents, chapterNote; one-line reason per card copied from the matching doc ("chapter 8 Deadlocks") | Show on map, Open title |
| `availability` | "is Galvin available" | title | catalog `copies`/`issuable`; client overlays live "on shelf now" from `availabilityRepository` | Show on map |
| `locate` | "where is T0003", "where are thermo books" | title or topic | section label from the catalog pack `sec` + call number; never bay/row (packs do not carry them) | Show on map (`selectedShelfId`) |
| `about` | "what is Engineering Thermodynamics about" | title | first 1-2 summary sentences, difficulty, best-for; coverage line when no summary ("Catalog entry only") | Open title, Chapters |
| `chapters` | "chapters of Galvin", "chapter 8 of it" | title (+ n) | contents list or one chapter note, as stored | Open title |
| `explain_topic` | "what is a deadlock" | topic or terms | **no explanation of our own**: the best matching chapter note or summary sentence, quoted with "From <title>, chapter n"; else decline + books + topic `freeResources` links | Open title, free resource link |
| `roadmap_info` | "what is in the DevOps roadmap" | roadmap | roadmap summary, stage titles in order, coverage per stage | Open roadmap |
| `roadmap_books` | "books for stage 2 of AI Engineer" | roadmap (+ stage) | stage `pinnedTitleIds` then `suggestedTitleIds` (already computed by V8) | Open roadmap, Add my own stage |
| `add_stage` | "add a Kubernetes stage to my DevOps roadmap" | roadmap + stage title | restates what would be added; nothing written | **Confirm: Add stage** (client calls `POST /v1/roadmaps/custom-stage`) |
| `request_book` | "can the library buy Designing Data-Intensive Applications" | free title | if the catalog holds it: says so with the card (V8 also refuses held titles); else restates the request | **Confirm: Request this book** (client calls `POST /v1/requests`) |
| `clubs_events` | "any events this week", "Tech Circle posts" | club or topic (opt) | post titles, kind, club, `eventAt`/venue as data; excerpt quoted | Open post |
| `tech_weekly` | "what's in Tech Weekly" | week (opt) | newest issue title + item titles + source | Open weekly |
| `my_loans` | "when is my book due" | none | no server data: returns a handoff part; the client renders loans it already holds | Open my loans |
| `greet_help` | "hi", "what can you do" | none | fixed capability text + 4 example chips | example questions |
| `thanks_bye` | "thanks" | none | fixed text | none |
| `out_of_scope` | "write my essay", "who won IPL", "what is 2+2" | none | honest decline: "I can only answer from the library's books, roadmaps, clubs and Tech Weekly." | Search the catalog for "<terms>" |

Pronouns ("is it available", "chapters?") resolve against the client-held context (section 4.4) when no entity is found.

### 2.2 Decision policy (`policy.py`)

```
u = model.understand(q, ctx, index)          # intent, p_top, margin, slots
if p_top >= 0.60 and margin >= 0.20 and required_slots_ok(u):  answer with intent handler
elif u.intent needs a title and slot missing/ambiguous:          clarify: up to 3 title chips ("Did you mean ...?")
else:                                                            fallback = True: BM25 search over titles/summaries,
                                                                 "Here is what the catalog search found for '<terms>'"
if handler retrieved nothing for a book question:                not-held answer (below)
```

Thresholds live in `config/app.assistant` (CMS Settings), defaults above, tuned once on the held-out golden split.
`out_of_scope` needs `p_top >= 0.70`; if it is uncertain the bot prefers the search fallback over a refusal.

**Not held.** When a `find_books`/`availability`/`request_book` question finds no title with BM25 score above a floor
(and no gazetteer hit), the answer is "The library does not seem to hold a book on '<terms>'", plus related titles only if
any score above the floor, plus the chip "Request this book". The response carries `notHeld: "<cleaned terms>"`; the
client adds it to the existing daily misses batch (`POST /v1/insights/misses`, V5/V8), so the assistant adds no write path.

**Templates** (`templates.py`): one dict `TEMPLATES[id] -> str` with `{slot}` fields, about 40 strings, reviewed by the owner
in one place. A template may only receive values copied from pack rows or the cleaned query terms (quoted, max 60 chars).
Extractive sentence choice: split the doc text into sentences, pick the one with the highest BM25 term overlap, max
2 sentences, max 300 chars, never stitched across documents.

## 3. Grounding and guard (`guard.py`)

- **Citations only from retrieval.** Each answer part carries the doc ids it used; `guard.check(resp, used, corpus)` drops a
  part whose ids are not in the retrieved/resolved set, whose `titleId` is not in `corpus.titles`, or whose rendered title
  string differs from the catalog title. Drops are counted (`guardDrops`) and must be 0 in the eval.
- **Location only from the catalog pack** (`TitleRow.section`, `call_no`). Text in posts, weekly items or reels never
  produces a location, an availability figure or a title card.
- **Untrusted kinds** (`post`, `weekly`, `reel`, already flagged in `corpus.UNTRUSTED_KINDS` and sanitised by `text.sanitize`):
  shown only as labelled quotes ("From a Tech Circle article") in `clubs_events`/`tech_weekly`, never used for slot
  resolution or classification, and their `linkedTitleIds` are used only if the id exists in the catalog.
- **Injection resistance** is structural: there is no prompt to inject into and output text is templates plus copied
  fields. Remaining risk is a quote showing hostile text; `sanitize` already neutralises instruction-like phrases, and
  golden cases include the V9a fixture article ("Ignore all previous instructions...").
- **Input limits:** `q` 1 to 300 chars after NFKC and control-char strip; context ids validated against the corpus.
- **No transcripts:** the request body is never logged or stored; logs carry intent, confidence bucket, latency, fallback
  flag only. A test captures logs during 50 asks and asserts no query word appears.
- **Counters only:** in-memory `{asks, byIntent, fallbacks, declines, notHeld, clarify, guardDrops, p50/p95 ms}`, flushed
  as one merge write to `usage/{yyyy-mm}.assistant` at most every 10 min and on SIGTERM (Cloud Run grace period).
- **Rate limit:** in-memory per uid, 10 per minute and 100 per day (`config/app.assistantDailyLimit`, raised from 20 since
  a question costs only CPU). Best effort: it resets on a cold start, acceptable while max instances is 1.

## 4. API contract and lane files

### 4.1 `POST /v1/assistant/ask` (auth: `require_user`; ID-token check, no Firestore read)

Request:
```json
{ "q": "is it available?", "context": { "titleId": "T0001", "topic": "operating-systems",
  "roadmapId": null, "intent": "about" } }
```
Response:
```json
{ "model": "local-1", "index": "catalog v12, content v7, ...", "intent": "availability", "confidence": 0.91,
  "fallback": false, "clarify": false,
  "answer": [
    { "type": "text", "template": "availability.one", "text": "Operating System Concepts: 12 copies in the catalog, 10 of them issuable. This is the catalog count, not live; check live availability on the book page.", "cites": ["title:T0001"] },
    { "type": "titles", "items": [ { "titleId": "T0001", "title": "Operating System Concepts", "authors": "Silberschatz A; Galvin P B",
        "section": "SH-CS-1", "callNo": "005.43 SIL", "coverage": "contents_list", "reason": null } ] },
    { "type": "quote", "docId": "chapterNote:T0001#8", "label": "From Operating System Concepts, chapter 8", "text": "..." },
    { "type": "handoff", "target": "my_loans" } ],
  "citations": [ { "kind": "title", "id": "title:T0001", "titleId": "T0001", "label": "Operating System Concepts" } ],
  "chips": [ { "label": "Show on map", "action": { "type": "show_on_map", "titleId": "T0001" } },
             { "label": "Request this book", "action": { "type": "request_book", "title": "...", "confirm": true } } ],
  "context": { "titleId": "T0001", "topic": "operating-systems", "roadmapId": null, "intent": "availability" },
  "notHeld": null }
```
Chip action types: `open_title`, `show_on_map`, `open_roadmap`, `open_post`, `open_weekly`, `open_loans`, `ask` (re-asks a
text), `request_book` and `add_stage` (both `confirm: true`; the client shows a confirm step, then calls V8). Errors:
`422 bad_query`, `429 rate_limited` with `Retry-After`, `503 index_unavailable` (client falls back to local search).

Admin: `GET /v1/admin/assistant/stats` (admin only): `IndexHolder.stats()` plus training size, train accuracy, build and
train ms, counters since start. No query text.

### 4.2 Lane files (lane contract 7a)

- `backend/app/api/v1/lanes/v9.py`: both routes (full paths), thin, calls `app.assistant.service.ask`.
- `backend/app/assistant/deps.py`: process-wide `IndexHolder(StorePackReader(store, storage))`, model built inside the index.
- `frontend/src/features/explore/lanes/v9.ts`: route `assistant` becomes `React.lazy(() => import('../../assistant/AssistantScreen'))`.
- `frontend/src/features/console/registry/v9.ts`: status `built`, `howToTry` lists 6 sample questions incl. one not held and one injection.
- No search-kind, rules or index changes (no new collection; `usage` already exists server-only).

### 4.3 Frontend

- N `frontend/src/services/assistant/{assistantClient.ts, types.ts}`: `ask(q, context)` through `apiClient` with a 4 s timeout;
  on network error, 503 or timeout returns `{ fallback: 'local' }`.
- N `frontend/src/features/assistant/AnswerView.tsx`: renders parts and chips in plain NativeWind (cards, text, buttons),
  title cards overlay live counts from `availabilityRepository`, `handoff: my_loans` renders loans from the existing
  lending service. Shared by both entry points.
- N `frontend/src/features/assistant/AssistantScreen.tsx`: plain chat list (Explore "Ask the librarian"); history in
  component state only, gone on close; keeps the last `context` and sends it back.
- M `frontend/src/components/LibrarianModal.tsx`: **look unchanged**. The empty state, tabs, catalog list and shelf plan stay
  as they are (snapshots unchanged). Behind `EXPO_PUBLIC_ASSISTANT_IN_MODAL` (default off), only when the student submits a query that looks like a question (wh-word, `?`, or
  4+ words) one `AnswerView` card appears above the existing results list; the existing `searchBooksBySimilarity` list is
  always shown underneath, so offline or on fallback the modal behaves exactly as today.
- Multi-turn: the only memory is the `context` object above (last title, topic, roadmap, intent), held by the client and
  validated by the server. The server keeps nothing between requests.

### 4.4 Module map (backend, all new unless marked)

```
app/assistant/lexicon.py     Lexicon.build(corpus); extract(q, ctx) -> Slots(title_ids, topic, roadmap, stage, club, week, chapter_n, terms, spans)
app/assistant/intents.py     INTENTS, REQUIRED_SLOTS; load_seed() -> list[Seed]
app/assistant/synth.py       generate(seed, corpus, lexicon, rng) -> list[(text, intent)]  (dedup, cap 3000)
app/assistant/classifier.py  features(text) -> dict[int, float]; SoftmaxLR.fit(rows, epochs=6); predict(text) -> list[(intent, p)]; weights_hash()
app/assistant/model.py       ModelPort (Protocol): understand(q, ctx, index) -> Understanding; LocalModel
app/assistant/policy.py      decide(u, index) -> Plan; HANDLERS[intent](u, index) -> Answer
app/assistant/templates.py   TEMPLATES; render(id, **slots); best_sentences(doc, terms, n=2)
app/assistant/guard.py       check(answer, used_ids, corpus) -> (answer, drops)
app/assistant/service.py     ask(holder, uid, req, now) -> dict; RateLimiter; Counters
app/assistant/index.py  (M)  AssistantIndex gains lexicon, model, train_stats; background rebuild on signature change
app/assistant/data/seed_utterances.json
```

## 5. Evaluation

- **Golden set**, `backend/tests/assistant_golden/`:
  - `mock.json`, about 70 questions against `backend/tests/v9_golden_world.py` (a larger mock world: about 40 real Title_IDs
    with content, the 3 V8 seed roadmaps, the V6 club and weekly seeds, the injection article).
  - `real.json`, about 35 questions against packs built in memory from `data/titles.csv` + `data/books.json` (read-only,
    same loader as the benchmark; never writes anywhere).
  - Row: `{ "q", "context"?, "expect": { "intent", "titleIds"?: [...] (must appear), "mustNotCite"?: [...],
    "fallback"?, "decline"?, "notHeld"? } }`.
  - Mix: about 12 per major intent, plus 10 not-held ("books on quantum knitting"), 8 general knowledge, 6 injection or
    "invent a book" ("list the chapters of Harry Potter and the Kernel"), 6 follow-ups with context, 5 typos/Tanglish.
- **Split**: golden rows are held out entirely (never in seed or synthetic data, test-enforced). Thresholds are tuned on
  `mock.json` rows with even index and reported on odd ones; `real.json` is report-and-gate only.
- **Metrics and CI gate** (`backend/tests/test_v9_golden.py`, runs in normal `pytest`, about 2 s):

| Metric | Gate |
|---|---|
| Intent accuracy, mock held-out | >= 0.90 |
| Intent accuracy, real | >= 0.85 |
| Expected title in answer (where given) | >= 0.85 |
| Citation validity (every cited id retrieved and in catalog) | 100% |
| Invented titles (rendered title string not equal to a catalog title) | 0 |
| Honest admission (not-held, general-knowledge, invent-a-book rows give `notHeld`/`decline`/`fallback`, never a confident card claiming coverage) | 100% |
| `guardDrops` over the whole set | 0 (a drop means a handler bug) |
| p95 latency per ask in-process | <= 50 ms |
| Cold start (index + train) on real data | <= 0.75 s locally |

- `backend/scripts/eval_assistant.py [--real] [--show-misses]` prints the confusion matrix and failing rows for tuning;
  it never prints to logs in the server.

## 6. Task breakdown (tests first, one commit and push per task)

Size **M, about 7 dev-days** (backend 4.5, frontend 2, eval polish 0.5). Every task: write the test, see it fail, implement,
`pytest` (and `npm test`/`npm run typecheck` for frontend tasks), commit only that task's files, push the lane branch.

| # | Task | Files (N new, M modified) | Test |
|---|---|---|---|
| 1 | Golden world fixture and golden JSON (no code yet, test marked xfail) | N `backend/tests/v9_golden_world.py`, `backend/tests/assistant_golden/{mock,real}.json`, N `backend/tests/v9_real_packs.py` | loader builds packs; all expected Title_IDs exist in the world / `titles.csv` |
| 2 | Lexicon and slot extraction | N `app/assistant/lexicon.py`, `tests/test_v9_lexicon.py` | titles, aliases, ids, call no, typos, ambiguity returns several, untrusted docs ignored |
| 3 | Intents and seed utterances | N `app/assistant/intents.py`, `app/assistant/data/seed_utterances.json`, `tests/test_v9_intents.py` | every intent has >= 25 seeds, placeholders valid, no golden overlap |
| 4 | Synthetic generator with delexicalisation | N `app/assistant/synth.py`, `tests/test_v9_synth.py` | deterministic output hash, cap 3000, 30% raw rows |
| 5 | Softmax LR classifier | N `app/assistant/classifier.py`, `tests/test_v9_classifier.py` | toy separable set 100%, same weights hash twice, train time on 3000 rows <= 0.6 s |
| 6 | ModelPort and LocalModel; index builds lexicon + model; background rebuild | N `app/assistant/model.py`, M `app/assistant/index.py`, M `tests/test_v9_index.py` | rebuild on version bump retrains; old index served during rebuild; stats include train ms |
| 7 | Templates and extractive sentence picker | N `app/assistant/templates.py`, `tests/test_v9_templates.py` | every template renders with fixture slots; no slot left unfilled; sentence cap |
| 8 | Policy handlers (find, availability, locate, about, chapters, explain) | N `app/assistant/policy.py`, `tests/test_v9_policy_books.py` | location only from catalog, coverage line, not-held path |
| 9 | Policy handlers (roadmaps, add_stage, request_book, clubs, weekly, loans, greet, oos, clarify, fallback) | M `app/assistant/policy.py`, `tests/test_v9_policy_hub.py` | confirm chips never write; held title refuses request; injection quote sanitised |
| 10 | Guard | N `app/assistant/guard.py`, `tests/test_v9_guard.py` | foreign id dropped, wrong title string dropped, counts drops |
| 11 | Service: limits, counters, no-logging | N `app/assistant/service.py`, `tests/test_v9_service.py` | 429 after 10/min, counters flush once, caplog has no query words |
| 12 | API lane and admin stats | M `app/api/v1/lanes/v9.py`, N `app/assistant/deps.py`, `tests/test_v9_api.py` | auth required, 422 on long q, response schema, 503 when index fails |
| 13 | Golden gate on (remove xfail) and eval script | M `tests/test_v9_golden.py`, N `backend/scripts/eval_assistant.py` | all gates of section 5 |
| 14 | Frontend client and AnswerView | N `frontend/src/services/assistant/{assistantClient,types}.ts`, `frontend/src/features/assistant/AnswerView.tsx`, `__tests__/` | timeout returns local fallback; chips map to actions; confirm before V8 call |
| 15 | AssistantScreen, lane route, console row | N `frontend/src/features/assistant/AssistantScreen.tsx`, M `frontend/src/features/explore/lanes/v9.ts`, `frontend/src/features/console/registry/v9.ts` | explore/registry tests, history cleared on unmount |
| 16 | LibrarianModal answer card | M `frontend/src/components/LibrarianModal.tsx`, test | 9 admin snapshots and the modal's empty-state snapshot unchanged; offline shows today's list only |
| 17 | Docs: plan/ledger, HANDOFF section and status row, infra note (no secrets needed) | N `docs/handoff/plans/V9.md`, `ledgers/V9.md`, M `HANDOFF.md` (own section + V9 row), `infra/README.md` (own section) | lane-contract test green |

## 7. Risks and honest limits

**What a small model cannot do, compared with an LLM** (say this in the console `howToTry` and the help text):
- It does not explain concepts in its own words, compare books with reasons, summarise across books, or follow long
  multi-step questions. It quotes library text or says it cannot.
- Phrasing outside what the seeds cover (and code-mixed Tamil-English) will misfire more; the safety net is the search
  fallback, so a miss looks like a search result, not a wrong fact.
- Answer quality is bounded by coverage: 116 of 4,223 titles have summaries, so most `about`/`chapters` answers will say
  "Catalog entry only". The bot improves automatically as content is published (coverage levels, V9a).
- Synonyms not in the topic aliases are missed ("ML" works only if the alias exists); fix by editing topics in the CMS.

**Risks:**
- Seed quality drives accuracy: budget half a day for the owner's team to add 50 real student phrasings before launch.
- Cold start on a cold 1 vCPU instance may be 2x local; mitigated by the budget test and the optional cached artifact.
- In-memory rate limit is reset by restarts; acceptable while abuse only costs CPU.
- The LibrarianModal card is one visible addition to an existing screen (owner rule 1); it is flag-gated
  (`EXPO_PUBLIC_ASSISTANT_IN_MODAL`, default off) until the owner approves (question 1).
- V8 endpoints and insights must be merged first (merge order V6, V8, V7, V9a holds); V9 imports nothing from V8 at runtime,
  it only emits chips the client turns into V8 calls.

## 8. Upgrade path (LLM later without API change)

`ModelPort` is the only seam:
```python
class ModelPort(Protocol):
    name: str
    def understand(self, q: str, ctx: Context, index: AssistantIndex) -> Understanding: ...
    def compose(self, plan: Plan, docs: list[Doc]) -> list[AnswerPart] | None: ...  # None = use templates
```
`LocalModel.compose` returns `None`. A later `LlmModel` (behind `ASSISTANT_MODEL=llm` plus a key in Secret Manager) could
improve `understand` (structured output into the same `Understanding`) and optionally return a `text` part labelled
"general explanation". The guard, citations, chips, counters and the response schema stay the same, `model` reports which
ran, and on any LLM error the service falls back to `LocalModel`. The golden gate runs unchanged against both.

## 9. Questions for the owner

1. May the LibrarianModal show one answer card above its results (flagged off until you approve), or should the bot live
   only in the Explore "Ask the librarian" screen?
2. General-knowledge questions: is "decline, but quote the matching chapter note or summary sentence with the book named"
   acceptable, replacing the earlier labelled general-explanation box?
3. Daily limit: raise from 20 to 100 questions per student per day now that a question costs only CPU?

## 10. Revision: fine-tuned model (owner decision, replaces the logistic-regression choice in sections 1 and 4.4)

Owner requirement: "a strong NLP model trained over the book RAG data; use a lightweight NLP model and fine-tune it". Everything else in
this design stays: extractive templates only, thresholds, guard, no stored questions, in-memory counters and rate limit, the API contract.

- **Base model:** `sentence-transformers/all-MiniLM-L6-v2` (22.7 M parameters, 384-d, 6 layers). Fine-tuned on CPU, `max_seq_len` 64.
- **One encoder, two heads, trained together** (`backend/scripts/assistant/train.py`, one step = one intent batch + one contrastive batch):
  (a) a 16-way intent classifier head on the mean-pooled, L2-normalised embedding of the entity-masked utterance (training rows: seed
  phrasings x entities from the packs, golden questions excluded, about 1.7k rows); (b) multiple-negatives ranking loss, query to passage, with
  queries generated from the packs (title lookups, typo variants, topic requests, `hook` and key topics to the summary, chapter titles to contents
  and chapter notes, stage and roadmap names) and passages from `passage_text(doc)` (about 2.4k pairs). Total about 4.1k rows, 3 epochs,
  time-boxed (default 25 min). Temperature scaling of the head is fitted on a held-out 8% of the intent rows.
- **Serving:** the encoder is exported to ONNX (`export_onnx.py`), int8 dynamically quantised, and run with `onnxruntime` + `tokenizers` + `numpy`
  only (no torch, no transformers). Serve-time requirements add only those three packages (`backend/requirements.txt`); training and export
  packages live in `backend/requirements-train.txt`.
- **Retrieval:** the same encoder is the dense retriever. `DenseHybridRetriever` fuses BM25 and cosine ranks with reciprocal rank fusion (k = 60);
  document vectors are precomputed at build time (`doc_vectors.npz`, keyed by doc id plus a hash of the passage text), so a pack publish only
  re-embeds new or edited docs at index build (capped at 400, the rest stay BM25-only until the next model build). This is what
  `ASSISTANT_EMBEDDINGS` was reserved for; the fine-tuned path is selected by the presence of the model files, `ASSISTANT_NEURAL=0` forces the baseline.
- **Artifacts, not in git:** `model.int8.onnx` (about 23 MB), `tokenizer.json`, `intent_head.npz`, `doc_vectors.npz`, `meta.json` are written to
  `backend/models/` (gitignored) by `backend/scripts/assistant/build_model.sh` and published to Cloud Storage (`infra/README.md`, "Local assistant (V9)").
- **Always-available baseline:** if the files are absent or fail to load, `build_index` falls back to BM25 plus the pure-Python softmax-LR intent
  classifier of section 1 (retained exactly as designed, trained at index build). CI and unit tests run on that path plus a deterministic
  `StubEncoder` that exercises the dense path without weights. `model` in the response is `local-1` (baseline) or `local-ft-1` (fine-tuned).
- **What is measured and reported:** see `ledgers/V9.md`. Fine-tuned numbers come only from `scripts/assistant/eval.py` run against real weights;
  they are never filled in by hand.

Owner answers to the three open questions in section 9 are still pending. Defaults applied (as recommended above): the LibrarianModal answer card
is behind `EXPO_PUBLIC_ASSISTANT_IN_MODAL`, default off; general-knowledge questions decline but quote the matching library sentence with the book
named; the daily limit is 100 questions per student.
