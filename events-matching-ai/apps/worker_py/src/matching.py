"""Vector matching helpers."""

from __future__ import annotations

from typing import Iterable, Tuple


def cosine_similarity(lhs: Iterable[float], rhs: Iterable[float]) -> float:
    """Compute cosine similarity between two vectors."""
    from math import sqrt

    lhs_tuple: Tuple[float, ...] = tuple(lhs)
    rhs_tuple: Tuple[float, ...] = tuple(rhs)

    dot = sum(a * b for a, b in zip(lhs_tuple, rhs_tuple))
    lhs_norm = sqrt(sum(a * a for a in lhs_tuple))
    rhs_norm = sqrt(sum(b * b for b in rhs_tuple))
    if lhs_norm == 0 or rhs_norm == 0:
        return 0.0
    return dot / (lhs_norm * rhs_norm)
