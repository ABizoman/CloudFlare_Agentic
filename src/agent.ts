import type { Env, Event, EventRole, Talent } from "./types";
import {
  draftOutreachMessage,
  generateAssignmentSummary,
  interpretReply,
  type OutreachDraft,
  type ReplyInterpretation,
} from "./llm";
import { scheduleFollowUp, type FollowUpHandle } from "./workflows";

export type AgentStatus = "IDLE" | "CONTACTING" | "WAITING" | "NEGOTIATING" | "CONFIRMED" | "FAILED";

type AgentLogLevel = "info" | "warn" | "error";

type AgentLogEntry = {
  message: string;
  level: AgentLogLevel;
  timestampISO: string;
};

type AgentOutreachDraft = OutreachDraft & {
  talentId: string;
  draftedAtISO: string;
};

type FollowUpState = {
  scheduledAtISO: string;
  workflowRunId?: string;
  status: "scheduled" | "triggered" | "completed" | "cancelled";
};

type StoredInterpretation = ReplyInterpretation & {
  processedAtISO: string;
};

export type AgentSnapshot = {
  roleId: string;
  status: AgentStatus;
  event?: Event;
  role?: EventRole;
  candidates: Talent[];
  assignedTalentId?: string;
  lastMessage?: string;
  updatedAtISO: string;
  log: AgentLogEntry[];
  outreachDrafts: AgentOutreachDraft[];
  followUp?: FollowUpState;
  summary?: string;
  lastInterpretation?: StoredInterpretation;
};

const STORAGE_KEY = "agent-state";
const FOLLOW_UP_DELAY_SECONDS = 15 * 60;

type InitializePayload = {
  action: "initialize";
  role: EventRole;
  event: Event;
  candidates: Talent[];
};

export class EventRoleAgent implements DurableObject {
  private snapshot: AgentSnapshot | null = null;

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: Env,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    await this.ensureSnapshot();

    if (request.method === "GET" && url.pathname === "/state") {
      return this.respondWithSnapshot();
    }

    if (request.method === "POST" && url.pathname === "/state") {
      const errorResponse = await this.initializeFromRequest(request);
      if (errorResponse) {
        return errorResponse;
      }
      return this.respondWithSnapshot();
    }

    if (request.method === "POST" && url.pathname === "/contact") {
      await this.handleContact();
      return this.respondWithSnapshot();
    }

    if (request.method === "POST" && url.pathname === "/reply") {
      const contentType = request.headers.get("content-type") ?? "";
      let payload: unknown;
      if (contentType.includes("application/json")) {
        try {
          payload = await request.json();
        } catch {
          payload = await request.text();
        }
      } else {
        payload = await request.text();
      }

      await this.handleReply(payload);
      return this.respondWithSnapshot();
    }

    return new Response("Not Found", { status: 404 });
  }

  async alarm(): Promise<void> {
    await this.ensureSnapshot();
    if (!this.snapshot) return;

    if (this.snapshot.status === "WAITING") {
      this.transition("NEGOTIATING", "Follow-up triggered: no reply received.");
      this.log("Follow-up timeout hit with no confirmed replies.", "warn");
      if (this.snapshot.followUp) {
        this.snapshot.followUp = {
          ...this.snapshot.followUp,
          status: "triggered",
        };
      }
      await this.state.storage.deleteAlarm().catch(() => {});
      await this.persistSnapshot();
      return;
    }

    if (this.snapshot.followUp) {
      await this.resolveFollowUp("completed");
      await this.persistSnapshot();
    }
  }

  private async ensureSnapshot(): Promise<void> {
    if (!this.snapshot) {
      this.snapshot =
        (await this.state.storage.get<AgentSnapshot>(STORAGE_KEY)) ?? this.createInitialSnapshot();
    }
  }

  private createInitialSnapshot(): AgentSnapshot {
    const now = new Date().toISOString();
    return {
      roleId: "unassigned",
      status: "IDLE",
      candidates: [],
      updatedAtISO: now,
      log: [],
      outreachDrafts: [],
    };
  }

  private async initializeFromRequest(request: Request): Promise<Response | null> {
    if (!this.snapshot) {
      this.snapshot = this.createInitialSnapshot();
    }

    const payload = (await request.json().catch(() => null)) as InitializePayload | null;
    if (!payload || payload.action !== "initialize") {
      return new Response(JSON.stringify({ error: "Invalid initialize payload" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }

    this.snapshot = {
      roleId: payload.role.id,
      status: "IDLE",
      event: payload.event,
      role: payload.role,
      candidates: payload.candidates,
      updatedAtISO: new Date().toISOString(),
      log: [],
      outreachDrafts: [],
    };

    this.log(`Initialized agent for role ${payload.role.roleTag}.`);
    await this.persistSnapshot();
    return null;
  }

  private async handleContact(): Promise<void> {
    if (!this.snapshot) return;
    if (!this.snapshot.candidates.length) {
      this.transition("FAILED", "No candidates available to contact.");
      this.log("Matching aborted: no candidates in shortlist.", "warn");
      await this.persistSnapshot();
      return;
    }

    this.transition(
      "CONTACTING",
      `Prepared outreach for ${this.snapshot.candidates.length} candidate(s).`,
    );
    this.log(
      `Queueing outreach for candidates: ${this.snapshot.candidates
        .map((candidate) => candidate.name)
        .join(", ")}`,
    );

    if (this.snapshot.event && this.snapshot.role) {
      const drafts: AgentOutreachDraft[] = [];
      for (const candidate of this.snapshot.candidates) {
        const draft = await draftOutreachMessage(this.env, {
          event: this.snapshot.event,
          role: this.snapshot.role,
          talent: candidate,
        });
        drafts.push({
          ...draft,
          talentId: candidate.id,
          draftedAtISO: new Date().toISOString(),
        });
        this.log(`Drafted outreach for ${candidate.name}.`);
      }
      this.snapshot.outreachDrafts = drafts;
    } else {
      this.snapshot.outreachDrafts = [];
      this.log("Missing event or role context; outreach drafts skipped.", "warn");
    }

    const followUpHandle: FollowUpHandle = await scheduleFollowUp(
      this.env,
      this.snapshot.roleId,
      FOLLOW_UP_DELAY_SECONDS,
    );
    await this.state.storage.setAlarm(Date.now() + FOLLOW_UP_DELAY_SECONDS * 1000);
    this.snapshot.followUp = {
      scheduledAtISO: followUpHandle.scheduledAtISO,
      workflowRunId: followUpHandle.workflowRunId,
      status: "scheduled",
    };
    this.log(
      `Scheduled follow-up for ${followUpHandle.scheduledAtISO}${
        followUpHandle.workflowRunId ? ` (run ${followUpHandle.workflowRunId})` : ""
      }.`,
    );

    this.transition("WAITING", "Awaiting replies (simulated).");
    await this.persistSnapshot();
  }

  private async handleReply(payload: unknown): Promise<void> {
    if (!this.snapshot) return;
    const interpretation = await interpretReply(this.env, payload);

    if (!interpretation || !interpretation.talentId) {
      this.log("Received reply that could not be interpreted.", "warn");
      this.transition("NEGOTIATING", "Unable to interpret reply payload.");
      await this.persistSnapshot();
      return;
    }

    const processedAtISO = new Date().toISOString();
    this.snapshot.lastInterpretation = { ...interpretation, processedAtISO };
    this.log(
      `Reply interpreted via ${interpretation.source}. ${interpretation.rationale}`,
    );

    const talent = this.snapshot.candidates.find((t) => t.id === interpretation.talentId);
    if (!talent) {
      this.transition("NEGOTIATING", "Reply received from unknown talent.");
      this.log(
        `Unable to match reply to talentId=${interpretation.talentId}.`,
        "warn",
      );
      await this.persistSnapshot();
      return;
    }

    if (interpretation.available) {
      this.snapshot.assignedTalentId = talent.id;
      if (this.snapshot.event && this.snapshot.role) {
        const summary = await generateAssignmentSummary(this.env, {
          event: this.snapshot.event,
          role: this.snapshot.role,
          talent,
        });
        this.snapshot.summary = summary;
      }

      this.transition("CONFIRMED", `Confirmed ${talent.name} (${interpretation.source}).`);
      this.log(
        `Marked ${talent.name} as confirmed. Counter: ${
          interpretation.counterRate ?? "n/a"
        }. Notes: ${interpretation.notes ?? "n/a"}`,
      );
      await this.resolveFollowUp("completed");
    } else {
      this.transition(
        "NEGOTIATING",
        `Candidate ${talent.name} unavailable or countered.`,
      );
      this.log(
        `Candidate ${talent.name} unavailable. Counter: ${
          interpretation.counterRate ?? "none"
        }. Notes: ${interpretation.notes ?? "n/a"}`,
        "warn",
      );
      await this.resolveFollowUp("completed");
    }

    await this.persistSnapshot();
  }

  private transition(next: AgentStatus, message?: string): void {
    if (!this.snapshot) return;
    this.snapshot = {
      ...this.snapshot,
      status: next,
      lastMessage: message,
      updatedAtISO: new Date().toISOString(),
    };
  }

  private async persistSnapshot(): Promise<void> {
    if (!this.snapshot) return;
    await this.state.storage.put(STORAGE_KEY, this.snapshot);
  }

  private respondWithSnapshot(): Response {
    return new Response(JSON.stringify(this.snapshot), {
      headers: { "content-type": "application/json" },
    });
  }

  private async resolveFollowUp(status: "completed" | "cancelled"): Promise<void> {
    if (!this.snapshot?.followUp) return;
    this.snapshot.followUp = {
      ...this.snapshot.followUp,
      status,
    };
    await this.state.storage.deleteAlarm().catch(() => {});
  }

  private log(message: string, level: AgentLogLevel = "info"): void {
    if (!this.snapshot) return;
    const entry: AgentLogEntry = {
      message,
      level,
      timestampISO: new Date().toISOString(),
    };
    this.snapshot.log = [...this.snapshot.log, entry];
  }
}
