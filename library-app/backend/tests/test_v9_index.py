from app.assistant.index import DictPackReader, IndexHolder, StorePackReader, relevant
from app.cms.store import MemoryStore
from app.packs.builder import encode_pack
from app.packs.publisher import MemoryPackStorage, Publisher
from tests.v9_fixtures import packs


class Clock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def test_relevant_names():
    assert relevant("catalog") and relevant("weekly-2026-W50") and relevant("hub") and not relevant("search")


def test_index_missing_packs():
    reader = DictPackReader({"catalog": packs()["catalog"]})
    idx = IndexHolder(reader).get()
    assert len(idx.corpus.titles) == 5 and idx.corpus.roadmaps == [] and idx.corpus.posts == []
    assert idx.retriever.search("thermodynamics")[0].doc.title_id == "T0003"


def test_no_manifest_reread_within_ttl_and_rebuild_on_version_bump():
    reader = DictPackReader(packs())
    clock = Clock()
    holder = IndexHolder(reader, ttl_s=60, clock=clock)
    first = holder.get()
    assert reader.manifest_reads == 1
    clock.t = 30
    assert holder.get() is first and reader.manifest_reads == 1
    clock.t = 61
    assert holder.get() is first and reader.manifest_reads == 2  # same versions: same index, no rebuild
    reader.publish("content", {"schema": 1, "rows": []})
    clock.t = 200
    second = holder.get()
    assert second is not first and second.corpus.coverage["T0002"] == "catalog_only"
    assert holder.stats()["builds"] == 2


def test_invalidate_forces_manifest_check():
    reader = DictPackReader(packs())
    holder = IndexHolder(reader, clock=Clock())
    holder.get()
    reader.publish("content", {"schema": 1, "rows": []})
    holder.invalidate()
    assert holder.get().corpus.coverage["T0002"] == "catalog_only"


def test_unreadable_pack_is_skipped():
    reader = DictPackReader(packs())
    reader.broken.add("hub")
    idx = IndexHolder(reader).get()
    assert idx.corpus.posts == [] and "hub" in idx.skipped and idx.corpus.titles


def test_store_reader_reads_published_packs():
    store, storage = MemoryStore(), MemoryPackStorage()
    pub = Publisher(store, storage, now=lambda: "2026-12-12T00:00:00+00:00")
    for name, p in packs().items():
        pub.publish_pack(name, p)
    pub.publish_pack("search", {"schema": 1, "rows": []})
    reader = StorePackReader(store, storage)
    sig = reader.signature()
    assert ("catalog", 1) in sig and not any(n == "search" for n, _ in sig)
    assert reader.read("catalog", 1) == packs()["catalog"]
    idx = IndexHolder(reader).get()
    assert idx.corpus.coverage["T0001"] == "contents_list"
    assert encode_pack(packs()["catalog"]).rows == 5
