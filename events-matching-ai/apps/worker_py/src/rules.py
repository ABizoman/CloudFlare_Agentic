"""Conversation simulation rules."""

from __future__ import annotations

from typing import Dict, List


def simulate_reply(thread: List[Dict[str, str]]) -> Dict[str, str]:
    """Return a dummy reply based on the last planner message."""
    if not thread:
        return {"author": "system", "body": "No conversation yet."}

    last_message = thread[-1]
    if last_message.get("author") == "planner":
        return {
            "author": "talent",
            "body": f"Heard: {last_message.get('body', '').strip()}",
        }

    return {"author": "system", "body": "Waiting for planner input."}
