"""Deterministic t-wise covering arrays for combination tests (no third-party dependency)."""

from __future__ import annotations

from itertools import combinations, product
from typing import Any


def _tuples(sizes: list[int], strength: int) -> set[tuple[tuple[int, ...], tuple[int, ...]]]:
    return {
        (cols, vals)
        for cols in combinations(range(len(sizes)), strength)
        for vals in product(*(range(sizes[c]) for c in cols))
    }


def covering(factors: dict[str, list[Any]], strength: int = 2) -> list[dict[str, Any]]:
    """Return rows so that every combination of `strength` factor values occurs at least once.

    Greedy and fully deterministic: the same factors always give the same rows in the same
    order. With `strength` >= number of factors this is the full cartesian product.
    """
    names = list(factors)
    sizes = [len(factors[n]) for n in names]
    if any(s == 0 for s in sizes):
        raise ValueError("every factor needs at least one value")
    if strength >= len(names):
        return [dict(zip(names, combo, strict=True)) for combo in product(*factors.values())]
    uncovered = _tuples(sizes, strength)
    col_sets = list(combinations(range(len(names)), strength))
    rows: list[dict[str, Any]] = []
    while uncovered:
        cols, vals = min(uncovered)
        row: list[int | None] = [None] * len(names)
        for c, v in zip(cols, vals, strict=True):
            row[c] = v
        for c in range(len(names)):
            if row[c] is not None:
                continue
            best_v, best_gain = 0, -1
            for v in range(sizes[c]):
                row[c] = v
                gain = sum(
                    1
                    for k in col_sets
                    if c in k
                    and all(row[i] is not None for i in k)
                    and (k, tuple(row[i] for i in k)) in uncovered
                )
                if gain > best_gain:
                    best_v, best_gain = v, gain
            row[c] = best_v
        for k in col_sets:
            uncovered.discard((k, tuple(row[i] for i in k)))
        rows.append({n: factors[n][row[i]] for i, n in enumerate(names)})  # type: ignore[index]
    return rows


def missing(
    factors: dict[str, list[Any]], rows: list[dict[str, Any]], strength: int = 2
) -> list[tuple[tuple[int, ...], tuple[int, ...]]]:
    """Return the value tuples `rows` fail to cover (empty list = full coverage)."""
    names = list(factors)
    index = [{repr(v): i for i, v in enumerate(factors[n])} for n in names]
    seen = {
        (k, tuple(index[i][repr(r[names[i]])] for i in k))
        for r in rows
        for k in combinations(range(len(names)), min(strength, len(names)))
    }
    want = _tuples([len(factors[n]) for n in names], min(strength, len(names)))
    return sorted(want - seen)
