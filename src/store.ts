import type { Env, Event, EventRole, Talent } from "./types";

type RosterSnapshot = {
  events: Record<string, Event>;
  talent: Record<string, Talent>;
};

const STORAGE_KEY = "roster-snapshot";

export class RosterStore implements DurableObject {
  private events = new Map<string, Event>();
  private talent = new Map<string, Talent>();

  constructor(private readonly state: DurableObjectState, _env: Env) {
    this.state.blockConcurrencyWhile(async () => {
      const snapshot = await this.state.storage.get<RosterSnapshot>(STORAGE_KEY);
      if (!snapshot) return;
      this.events = new Map(Object.entries(snapshot.events));
      this.talent = new Map(Object.entries(snapshot.talent));
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    if (method === "GET" && pathname === "/events") {
      return jsonResponse({ events: Array.from(this.events.values()) });
    }

    if (method === "POST" && pathname === "/events") {
      return this.createEvent(request);
    }

    if (method === "GET" && pathname === "/talent") {
      return jsonResponse({ talent: Array.from(this.talent.values()) });
    }

    if (method === "POST" && pathname === "/talent/bulk") {
      return this.addTalent(request);
    }

    if (pathname.startsWith("/roles/")) {
      const [roleId, subresource] = extractRolePath(pathname);
      if (!roleId) {
        return jsonResponse({ error: "Missing roleId" }, { status: 400 });
      }

      if (method === "GET" && !subresource) {
        const found = this.findRole(roleId);
        if (!found.role || !found.event) {
          return jsonResponse({ error: "Role not found" }, { status: 404 });
        }
        return jsonResponse(found);
      }

      if (method === "GET" && subresource === "candidates") {
        const found = this.findRole(roleId);
        if (!found.role || !found.event) {
          return jsonResponse({ error: "Role not found" }, { status: 404 });
        }
        const candidates = this.shortlistCandidates(found.role);
        return jsonResponse({ candidates });
      }
    }

    if (method === "POST" && pathname === "/demo/seed") {
      return this.seedDemoData(request);
    }

    return jsonResponse({ error: "Not found" }, { status: 404 });
  }

  private async createEvent(request: Request): Promise<Response> {
    const payload = (await request.json().catch(() => null)) as Partial<Event> | null;
    if (!payload || !payload.name || !payload.startISO || !payload.endISO) {
      return jsonResponse({ error: "Invalid event payload" }, { status: 400 });
    }

    const eventId = payload.id ?? crypto.randomUUID();
    const roles = (payload.roles ?? []).map((role) => ({
      ...role,
      id: role?.id ?? crypto.randomUUID(),
      eventId,
    }));

    const event: Event = {
      id: eventId,
      name: payload.name,
      startISO: payload.startISO,
      endISO: payload.endISO,
      roles,
    };

    this.events.set(event.id, event);
    await this.persist();
    return jsonResponse({ event }, { status: 201 });
  }

  private async addTalent(request: Request): Promise<Response> {
    const payload = (await request.json().catch(() => null)) as { talent?: Talent[] } | null;
    if (!payload?.talent?.length) {
      return jsonResponse({ error: "Provide a non-empty `talent` array." }, { status: 400 });
    }

    const added: Talent[] = [];
    for (const entry of payload.talent) {
      const talent: Talent = {
        ...entry,
        id: entry.id ?? crypto.randomUUID(),
      };
      this.talent.set(talent.id, talent);
      added.push(talent);
    }

    await this.persist();
    return jsonResponse({ added }, { status: 201 });
  }

  private findRole(roleId: string): { event?: Event; role?: EventRole } {
    for (const event of this.events.values()) {
      const role = event.roles.find((r) => r.id === roleId);
      if (role) {
        return { event, role };
      }
    }
    return {};
  }

  private shortlistCandidates(role: EventRole): Talent[] {
    return Array.from(this.talent.values())
      .filter((candidate) => candidate.roleTags.includes(role.roleTag))
      .slice(0, 3);
  }

  private async persist(): Promise<void> {
    const snapshot: RosterSnapshot = {
      events: Object.fromEntries(this.events),
      talent: Object.fromEntries(this.talent),
    };
    await this.state.storage.put(STORAGE_KEY, snapshot);
  }

  private async seedDemoData(request: Request): Promise<Response> {
    const { force } = ((await request.json().catch(() => ({}))) ?? {}) as { force?: boolean };
    if (this.events.size && this.talent.size && !force) {
      return jsonResponse({
        seeded: false,
        events: Array.from(this.events.values()),
        talent: Array.from(this.talent.values()),
      });
    }

    this.events.clear();
    this.talent.clear();

    const now = Date.now();
    const start = new Date(now + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 8 * 60 * 60 * 1000);

    const demoEvent: Event = {
      id: crypto.randomUUID(),
      name: "Aurora Fields Festival",
      startISO: start.toISOString(),
      endISO: end.toISOString(),
      roles: [
        {
          id: crypto.randomUUID(),
          eventId: "",
          roleTag: "foh",
          mustHaveSkills: ["mixing", "rf coordination", "festival ops"],
          budgetMin: 550,
          budgetMax: 700,
        },
        {
          id: crypto.randomUUID(),
          eventId: "",
          roleTag: "lighting",
          mustHaveSkills: ["hog4", "timecode"],
          budgetMin: 500,
          budgetMax: 680,
        },
      ],
    };
    demoEvent.roles = demoEvent.roles.map((role) => ({ ...role, eventId: demoEvent.id }));
    this.events.set(demoEvent.id, demoEvent);

    const talentPool: Talent[] = [
      {
        id: crypto.randomUUID(),
        name: "Alex Morgan",
        roleTags: ["foh", "systems"],
        skills: ["mixing", "rf coordination", "stage comms"],
        minRate: 600,
        maxRate: 750,
        availability: [
          {
            startISO: start.toISOString(),
            endISO: end.toISOString(),
          },
        ],
        notes: "Prefers digital desks; loves working with touring acts.",
      },
      {
        id: crypto.randomUUID(),
        name: "Riley Chen",
        roleTags: ["lighting"],
        skills: ["hog4", "timecode", "laser safety"],
        minRate: 520,
        maxRate: 700,
        availability: [
          {
            startISO: start.toISOString(),
            endISO: end.toISOString(),
          },
        ],
        notes: "Excellent with immersive rigs; can program on the fly.",
      },
      {
        id: crypto.randomUUID(),
        name: "Jordan Vega",
        roleTags: ["foh", "monitor"],
        skills: ["mixing", "festival ops", "crowd comms"],
        minRate: 500,
        maxRate: 650,
        availability: [
          {
            startISO: start.toISOString(),
            endISO: end.toISOString(),
          },
        ],
        notes: "Strong festival experience; comfortable with short turnarounds.",
      },
      {
        id: crypto.randomUUID(),
        name: "Skyler Díaz",
        roleTags: ["lighting", "video"],
        skills: ["hog4", "resolume", "pixel mapping"],
        minRate: 480,
        maxRate: 620,
        availability: [
          {
            startISO: start.toISOString(),
            endISO: end.toISOString(),
          },
        ],
        notes: "Hybrid operator who can support video playback in a pinch.",
      },
    ];

    for (const talent of talentPool) {
      this.talent.set(talent.id, talent);
    }

    await this.persist();

    return jsonResponse({
      seeded: true,
      events: Array.from(this.events.values()),
      talent: Array.from(this.talent.values()),
    });
  }
}

function extractRolePath(pathname: string): [string | null, string | null] {
  const parts = pathname.split("/").filter(Boolean); // removes empty
  const roleId = parts[1] ?? null;
  const subresource = parts.length > 2 ? parts.slice(2).join("/") : null;
  return [roleId, subresource];
}

function jsonResponse(data: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json" },
    ...init,
  });
}
