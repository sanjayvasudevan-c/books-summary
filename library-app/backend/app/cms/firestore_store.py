"""Firestore adapter for the CmsStore port (google-cloud-firestore; emulator uses anonymous credentials)."""
from __future__ import annotations

from typing import Iterable

BATCH = 400


class FirestoreStore:
    def __init__(self, project: str, emulator: bool) -> None:
        from google.cloud import firestore

        if emulator:
            from google.auth.credentials import AnonymousCredentials

            self.client = firestore.Client(project=project, credentials=AnonymousCredentials())
        else:
            self.client = firestore.Client(project=project)
        self._fs = firestore

    def get(self, col, id):
        snap = self.client.collection(col).document(id).get()
        return snap.to_dict() if snap.exists else None

    def get_many(self, col, ids: Iterable[str]):
        ids = list(ids)
        out = {}
        for i in range(0, len(ids), 300):
            refs = [self.client.collection(col).document(x) for x in ids[i:i + 300]]
            for snap in self.client.get_all(refs):
                if snap.exists:
                    out[snap.id] = snap.to_dict()
        return out

    def set(self, col, id, data, merge=False):
        self.client.collection(col).document(id).set(data, merge=merge)

    def commit(self, ops):
        for i in range(0, len(ops), BATCH):
            batch = self.client.batch()
            for col, doc_id, data, merge in ops[i:i + BATCH]:
                batch.set(self.client.collection(col).document(doc_id), data, merge=merge)
            batch.commit()

    def delete(self, col, id):
        self.client.collection(col).document(id).delete()

    def list_ids(self, col):
        return sorted(d.id for d in self.client.collection(col).select([]).stream())

    def list(self, col, *, where=(), order_by=None, limit=None):
        from google.cloud.firestore_v1.base_query import FieldFilter

        q = self.client.collection(col)
        for f, op, v in where:
            q = q.where(filter=FieldFilter(f, op, v))
        if order_by:
            desc = order_by.startswith("-")
            q = q.order_by(order_by.lstrip("-"), direction=self._fs.Query.DESCENDING if desc else self._fs.Query.ASCENDING)
        if limit:
            q = q.limit(limit)
        return [{"id": d.id, **d.to_dict()} for d in q.stream()]
