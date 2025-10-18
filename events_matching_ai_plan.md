# Events Matching AI — Proof of Concept (PoC)

A Cloudflare-native agentic system that matches event roles (FOH engineer, mixing engineer, lighting tech, stagehand, videographer) to available talent, then autonomously conducts outreach, parses replies, negotiates within guardrails, and confirms assignments.

This PoC focuses on the events/festival industry but generalizes to shift management and internal staffing.

---
## Plan 2.0

1. User input (UI on Pages): Minimal web UI built with Next.js on Cloudflare Pages to create events and review matches. A simple chat-like form posts JSON to a **Python Cloudflare Worker** endpoint; no authentication is required for this PoC.

2. LLM (Workers AI via Python): Use **Llama 3.3** on Workers AI to normalize/translate event and talent payloads into the internal schema and to generate email-style messages and summaries. Calls are made from the Python Worker using the Workers AI REST API.

3. Matching via embeddings (Workers AI + Vectorize from Python): Generate text embeddings with Workers AI (e.g., `@cf/baai/bge-base-en-v1.5`). Store vectors in **Cloudflare Vectorize** and run cosine-similarity top‑K queries to shortlist candidates. Persist scores and rationales to **D1**. All Vectorize and D1 interactions are performed from Python.

4. Orchestration & state (Python Workers, Durable Objects, Queues): Implement app logic in a **Python Worker** (Pyodide/WASM runtime). Use a **Durable Object `EventAgent` (Python)** to maintain per‑event negotiation state and locking. Use **Cloudflare Queues** (enqueued from Python) to drive outreach jobs and simulated reply steps with retry/backoff. No external email provider or auth is needed for the PoC.

5. Data (D1 from Python): Use **Cloudflare D1** as the source of truth: `events`, `talent`, `matches`, `threads`, and `offers`. Seed with a small talent dataset. Access and migrations are triggered from the Python Worker.

6. Reply simulation (Python-only, no real email): Instead of sending real emails, simulate candidate replies inside the Python Worker/DO using simple rules (availability, rate bounds, random latency). Store message exchanges in D1 `threads`; Queues trigger the next step based on simulated replies.

MVP outcome: From a simple Pages UI, create an event → shortlist talent via Vectorize → agent logic (in a Durable Object) contacts them with simulated email messages (stored in D1) → negotiates within budget using Queues-driven steps → confirms assignment → UI shows final roster and an LLM-generated summary.
