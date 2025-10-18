# Events Matching AI — Proof of Concept (PoC)

A Cloudflare-native agentic system that matches event roles (FOH engineer, mixing engineer, lighting tech, stagehand, videographer) to available talent, then autonomously conducts outreach, parses replies, negotiates within guardrails, and confirms assignments.

This PoC focuses on the events/festival industry but generalizes to shift management and internal staffing.

---
## Plan 2.0

1. User input: Chat to create an event that is then translated to the desired format + chat to reply to offers (also translated via LLM ot desired format)
2. LLM: we'll use Workers AI (llama 3.0 probably) for the translating into the correct formats 
3. Embeddings: This is the first important part of the project - we will use vector embeddings (Workers AI + Vector Database) to compute cosine similarity (or equivalent mathematical computation) and match relavant jobs to the most relevant people.
3. Need to clear see how i will do the rest

MVP outcome: From a simple UI, create an event → shortlist talent → agent contacts them (simulated email replies) → negotiates within budget → confirms assignment → UI shows final roster and LLM-generated summary.

## Goals & Assignment Fit

- **LLM:** Llama 3.3 on Workers AI for drafting messages, parsing replies, and generating summaries.
- **Workflow / coordination:** Durable Objects (per-role agents) + Workflows (timeouts, retries, cron jobs).
- **User input:** Minimal Pages UI (chat/console); optional Realtime voice.
- **Memory/state:** Durable Object stores agent state; optional Vectorize for embeddings.

MVP outcome: From a simple UI, create an event → shortlist talent → agent contacts them (simulated email replies) → negotiates within budget → confirms assignment → UI shows final roster and LLM-generated summary.

---

## Tech Stack

- **Cloudflare Workers (TypeScript):** API + business logic
- **Durable Objects:** per-role agent/state
- **Workflows:** retries, timeouts, periodic tasks
- **Workers AI:** LLM for drafting and parsing
- **Pages:** minimal frontend
- **Optional:** Vectorize (embeddings), Queues (rate-limiting), Email Workers (real outreach)

---

## Repository Layout

```
events-matching-ai/
├─ apps/
│  ├─ pages/            # UI
│  └─ worker/           # Worker source
├─ src/
│  ├─ agent.ts          # Durable Object state machine
│  ├─ routes.ts         # HTTP routes
│  ├─ matching.ts       # rules + vector search (optional)
│  ├─ llm.ts            # LLM helpers
│  ├─ workflows.ts      # timeout/retry definitions
│  └─ types.ts          # shared types
├─ wrangler.toml        # bindings
└─ README.md            # setup + demo steps
```

---

## Wrangler Bindings

```toml
name = "events-matching-ai"
main = "apps/worker/src/index.ts"
compatibility_date = "2025-10-17"

[[durable_objects.bindings]]
name = "AGENT"
class_name = "EventRoleAgent"

[ai]
binding = "AI"
```

---

## Data Model

```ts
type Talent = {
  id: string;
  name: string;
  roleTags: string[];
  skills: string[];
  minRate?: number;
  maxRate?: number;
  availability: { startISO: string; endISO: string }[];
  notes?: string;
}

type Event = {
  id: string;
  name: string;
  startISO: string;
  endISO: string;
  roles: EventRole[];
}

type EventRole = {
  id: string;
  eventId: string;
  roleTag: string;
  mustHaveSkills: string[];
  budgetMin?: number;
  budgetMax?: number;
}
```

---

## Matching Logic

1. Filter by role, availability, and must-have skills.
2. Sort by rate proximity and skill match.
3. (Optional) Add semantic similarity via Vectorize.

---

## LLM Usage (Workers AI — Llama 3.3)

- **Draft outreach:** Compose concise message (<120 words) with offer and response request.
- **Parse reply:** Extract `{available:boolean, counterRate:number|null, notes:string}` as JSON.
- **Summary:** Generate short confirmation note post-assignment.

---

## Agent State Machine (Durable Object)

```
IDLE → CONTACTING → WAITING ↔ NEGOTIATING → CONFIRMED
                     ↘ timeout → CONTACTING (next)
                     ↘ deadline → FAILED
```

- CONTACTING: send to top candidates.
- WAITING: await replies (simulated).
- NEGOTIATING: handle counters within budget.
- CONFIRMED: save selection and summary.

---

## API Endpoints

```
POST /events               # create event
POST /talent/bulk          # upload talent
POST /match/:roleId/start  # start matching
GET  /agent/:roleId        # get agent state
POST /agent/:roleId/reply  # simulate reply
```

---

## Pages UI

- Simple dashboard to create events, upload talent, and monitor agents.
- Display shortlist, replies, and current status.
- Include “Send fake reply” for testing.

---

## Workflows

- **Timeout poke:** wakes agent after delay to recheck progress.
- **(Stretch)** nightly Vectorize reindex.

---

## MVP Criteria

- Create event + roles.
- Upload talent.
- Start matching → shortlist displayed.
- Agent sends outreach (logs only).
- Simulated replies parsed via LLM.
- Agent negotiates + confirms candidate.
- Summary generated by LLM.

---

## Stretch Goals

- Vectorize ranking.
- Real email via MailChannels.
- Realtime voice interface.
- Queues for throttling.
- Analytics via AI Gateway.

---

## Implementation Order

1. Agent DO skeleton + manual replies.
2. Routes + minimal Pages UI.
3. Integrate LLM parse + draft.
4. Add Workflow timeout.
5. (Optional) Vectorize search.

---

## Demo Script

1. Create event + roles.
2. Upload sample talent.
3. Start matching.
4. Simulate reply → parsed result shown.
5. Agent confirms and generates summary.

---

## Submission Checklist

- Public GitHub repo with README and setup instructions.
- Working Pages + Worker + DO + Workflow.
- Note that outreach is simulated.
- Explicitly reference Workers AI, DOs, Workflows, and state.

