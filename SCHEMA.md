# Book entry schema (one JSON object per line, JSONL)

{
  "title_id": "T0001",                       // from the input CSV, unchanged
  "title": "...", "authors": "...",          // from the input CSV, unchanged
  "verification": "verified" | "partial" | "unverified",
  "edition_note": "which edition/publisher the chapters refer to, if known",
  "sources": ["https://..."],                // pages you actually used (publisher, Google Books, Open Library, WorldCat, Amazon/Flipkart listing, university syllabus)

  "summary": "3-5 sentences in your own words: what the book is, who it is for, how it is organised, what makes it useful",
  "chapters": ["1. ...", "2. ..."],          // real table of contents; [] if you could not find one (then verification must not be "verified")

  "key_topics": ["..."],                     // 5-10
  "prerequisites": ["..."],                  // 1-4
  "difficulty": "Beginner" | "Intermediate" | "Advanced",
  "subjects_served": ["typical B.E./B.Tech subject names this book is used for, e.g. 'Thermodynamics', 'Digital Signal Processing'"],

  "best_for": "one line: who should borrow this and when",
  "hook": "one catchy line in YOUR OWN words for a reel/quote card (never a quote copied from the book)",
  "mood_tags": ["e.g. exam-saver, deep-dive, quick-revision, inspiring, heartbreak, funny, classic"],

  "hotspot_concepts": [                      // 3-5: the ideas from this book that would make great 30-second reels
    {"concept": "...", "reel_angle": "why it is surprising/useful and how to show it in 30 seconds"}
  ],
  "interesting_facts": ["2-4 genuinely interesting, TRUE things about the book, its author, its history, or its subject (only if you are confident or found a source)"],

  "similar_in_library": [{"title_id": "T0123", "title": "..."}],   // 2-5, ONLY titles that exist in /home/claude/out/titles_for_summary.csv
  "notes": "anything uncertain"
}

Rules
- Write everything in your own words. No passages copied from the book or from websites. Any quote must be under 15 words and attributed.
- Never invent chapter lists, authors, or facts. If unsure, leave it out and lower `verification`.
- Data books / tables (e.g. steam tables): "chapters" = the sections/tables it contains.
- Fiction/general books: chapters may be [] (many novels have untitled chapters); focus on summary (no spoilers of the ending), hook, mood_tags, hotspot moments/themes.
