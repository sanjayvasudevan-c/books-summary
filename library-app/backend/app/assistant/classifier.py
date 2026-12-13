"""Pure-Python softmax logistic regression over hashed sparse features: the always-available intent baseline.

Trained with plain SGD, a fixed example order and a fixed seed, so the same data gives the same weights byte for byte.
"""
from __future__ import annotations

import hashlib
import math
import random
import re
import zlib

BUCKETS = 1 << 15
_W = re.compile(r"[a-z0-9_]+")


def features(text: str) -> dict[int, float]:
    ws = _W.findall(text.lower())
    f: dict[int, float] = {}

    def add(key: str) -> None:
        h = zlib.crc32(key.encode()) % BUCKETS
        f[h] = f.get(h, 0.0) + 1.0

    for i, w in enumerate(ws):
        add("u:" + w)
        if i + 1 < len(ws):
            add("b:" + w + " " + ws[i + 1])
        if len(w) >= 5:
            p = f"^{w}$"
            for j in range(len(p) - 2):
                add("c:" + p[j:j + 3])
    add("first:" + (ws[0] if ws else ""))
    add("n:" + str(min(len(ws), 12)))
    norm = 1.0 / math.sqrt(sum(v * v for v in f.values()) or 1.0)
    return {k: v * norm for k, v in f.items()}


class SoftmaxLR:
    def __init__(self, classes: tuple[str, ...] | list[str]) -> None:
        self.classes = list(classes)
        self.k = len(self.classes)
        self.w: dict[int, list[float]] = {}
        self.b = [0.0] * self.k

    def _logits(self, f: dict[int, float]) -> list[float]:
        z = list(self.b)
        for h, v in f.items():
            row = self.w.get(h)
            if row:
                for c in range(self.k):
                    z[c] += row[c] * v
        return z

    @staticmethod
    def _softmax(z: list[float]) -> list[float]:
        m = max(z)
        e = [math.exp(x - m) for x in z]
        s = sum(e)
        return [x / s for x in e]

    def fit(self, rows: list[tuple[str, str]], epochs: int = 6, lr: float = 1.2, l2: float = 1e-4, seed: int = 9) -> "SoftmaxLR":
        rng = random.Random(seed)
        data = [(features(t), self.classes.index(y)) for t, y in rows]
        order = list(range(len(data)))
        for ep in range(epochs):
            rng.shuffle(order)
            rate = lr / (1 + 0.5 * ep)
            for i in order:
                f, y = data[i]
                p = self._softmax(self._logits(f))
                for c in range(self.k):
                    g = p[c] - (1.0 if c == y else 0.0)
                    if abs(g) < 1e-4:
                        continue
                    self.b[c] -= rate * g
                    for h, v in f.items():
                        row = self.w.get(h)
                        if row is None:
                            row = self.w[h] = [0.0] * self.k
                        row[c] -= rate * (g * v + l2 * row[c])
        return self

    def predict(self, text: str) -> list[tuple[str, float]]:
        p = self._softmax(self._logits(features(text)))
        return sorted(zip(self.classes, p), key=lambda x: (-x[1], x[0]))

    def weights_hash(self) -> str:
        h = hashlib.sha256()
        for k in sorted(self.w):
            h.update(f"{k}:" .encode() + ",".join(f"{x:.9f}" for x in self.w[k]).encode())
        h.update(",".join(f"{x:.9f}" for x in self.b).encode())
        return h.hexdigest()[:16]
