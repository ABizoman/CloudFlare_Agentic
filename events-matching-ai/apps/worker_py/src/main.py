"""Entry point for the Python Cloudflare Worker."""

from __future__ import annotations

from typing import Any


async def handle_request(request: Any) -> Any:
  """Placeholder HTTP handler. Integrate KV/D1/AI here."""
    return {
        "status": 200,
        "headers": {"content-type": "application/json"},
        "body": '{"message": "Hello from worker_py"}',
    }
