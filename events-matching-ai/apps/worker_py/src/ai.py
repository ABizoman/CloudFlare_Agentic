"""Workers AI helper functions."""

from __future__ import annotations

from typing import Any, Dict


async def generate_event_brief(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Stub for calling Workers AI text generation models."""
    # TODO: Integrate with actual Cloudflare Workers AI client.
    return {"brief": f"AI draft for event {payload.get('name', 'unknown')}."}
