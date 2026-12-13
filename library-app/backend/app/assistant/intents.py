"""The 16 intents, their required slots and the seed phrasings (data/seed_utterances.json)."""
from __future__ import annotations

import json
from pathlib import Path

INTENTS = (
    "find_books", "availability", "locate", "about", "chapters", "explain_topic", "roadmap_info", "roadmap_books",
    "add_stage", "request_book", "clubs_events", "tech_weekly", "my_loans", "greet_help", "thanks_bye", "out_of_scope",
)
# slot kinds an intent needs before its handler may answer; "title|topic" means either one
REQUIRED_SLOTS = {
    "availability": "title", "locate": "title|topic|callno", "about": "title", "chapters": "title",
    "roadmap_info": "roadmap", "roadmap_books": "roadmap", "add_stage": "roadmap",
}
# mask tokens replace recognised entity spans (plain words so any tokenizer treats them consistently)
MASK = {"title": "booktitle", "tid": "bookid", "topic": "topicname", "roadmap": "roadmapname", "stage": "stagename",
        "club": "clubname", "callno": "callnumber", "chapter_n": "chapternum", "week": "weekid"}
SEED_PATH = Path(__file__).parent / "data" / "seed_utterances.json"


def load_seed(path: Path = SEED_PATH) -> list[tuple[str, str]]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return [(intent, text) for intent in INTENTS for text in data.get(intent, [])]
