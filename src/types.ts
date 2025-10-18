export type Talent = {
  id: string;
  name: string;
  roleTags: string[];
  skills: string[];
  minRate?: number;
  maxRate?: number;
  availability: { startISO: string; endISO: string }[];
  notes?: string;
};

export type EventRole = {
  id: string;
  eventId: string;
  roleTag: string;
  mustHaveSkills: string[];
  budgetMin?: number;
  budgetMax?: number;
};

export type Event = {
  id: string;
  name: string;
  startISO: string;
  endISO: string;
  roles: EventRole[];
};

export interface Env {
  AGENT: DurableObjectNamespace;
  DATA_STORE: DurableObjectNamespace;
  AI: unknown;
  WORKFLOW?: unknown;
  ASSETS?: Fetcher;
}
