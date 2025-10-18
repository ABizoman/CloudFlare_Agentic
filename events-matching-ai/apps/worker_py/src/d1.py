"""Thin helpers around the D1 database."""

from __future__ import annotations

from typing import Any, Dict, Iterable, List


async def run_query(
    connection: Any, sql: str, parameters: Iterable[Any] | None = None
) -> List[Dict[str, Any]]:
    """Execute a read-only query against D1."""
    # TODO: Replace with actual D1 binding once connected inside the Worker.
    _ = (connection, sql, parameters)
    return []
