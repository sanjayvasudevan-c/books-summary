from app.packs.search_kinds import MAX_TEXT, SearchKindDef

# Search kinds of lane V8. The lane owns this file.


def _stages(src):
    """One search doc per stage of every published roadmap (the roadmaps pack only holds published ones).
    Id is `roadmapId/stageId`; `parent` is the roadmap id so the app can open the roadmap."""
    for rm in src.pack("roadmaps") or []:
        rid = rm.get("id") or rm.get("slug")
        if not rid:
            continue
        for st in rm.get("stages") or []:
            if not st.get("id") or not st.get("title"):
                continue
            parts = [st.get("description") or "", *(st.get("outcomes") or []), rm.get("domain") or "", rm.get("title") or ""]
            yield {"id": f"{rid}/{st['id']}", "title": f"{st['title']} ({rm.get('title') or rid})",
                   "text": " ".join(p for p in parts if p)[:MAX_TEXT], "topics": [t for t in st.get("topics") or [] if isinstance(t, str)],
                   "parent": rid}


KINDS: list[SearchKindDef] = [SearchKindDef("stage", "Roadmap stages", 30, _stages)]
