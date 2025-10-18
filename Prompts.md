This is a document dedicated to showing the Extent of AI use to build this PoC project by showing eevery prompt used to build it.

These prompts were run through *OpenAI's Codex IDE* extension using ChatGPT 5 codex models.

1. please initialise the file structure into this if you think that it is a good plan: events-matching-ai/
├─ apps/
│  ├─ web/                         # Next.js (Pages) frontend
│  │  ├─ app/
│  │  │  ├─ page.tsx               # Create event + list events
│  │  │  └─ events/[id]/page.tsx   # Event detail (shortlist, thread, roster)
│  │  ├─ lib/api.ts                # fetch helpers to Worker endpoints
│  │  ├─ lib/schemas.ts            # zod payloads
│  │  └─ components/{EventForm.tsx,ShortlistTable.tsx,ThreadView.tsx}
│  └─ worker_py/                   # Python Cloudflare Worker (single runtime)
│     ├─ src/
│     │  ├─ main.py                # HTTP routes + tiny in-process state machine
│     │  ├─ ai.py                  # Workers AI calls (Llama 3.3 + embeddings)
│     │  ├─ d1.py                  # thin helpers for D1 queries
│     │  ├─ matching.py            # brute-force cosine over vectors in D1
│     │  └─ rules.py               # reply simulation logic
│     ├─ wrangler.toml
│     └─ requirements.txt
├─ infra/
│  └─ d1/
│     ├─ schema.sql                # tables (events, talent, matches, threads, offers, vectors)
│     └─ seed.sql                  # small demo dataset
└─ README.md

2. 