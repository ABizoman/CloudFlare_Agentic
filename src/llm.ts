import type { Env, Event, EventRole, Talent } from "./types";

export type OutreachDraft = {
  subject: string;
  body: string;
  modelUsed?: string | null;
};

export type ReplyInterpretation = {
  talentId: string;
  available: boolean;
  counterRate: number | null;
  notes?: string;
  rationale: string;
  source: "structured" | "heuristic" | "llm";
  raw?: unknown;
};

const DRAFT_MODEL = "@cf/meta/llama-3.3-8b-instruct";
const PARSE_MODEL = DRAFT_MODEL;
const SUMMARY_MODEL = DRAFT_MODEL;

export async function draftOutreachMessage(
  env: Env,
  context: { event: Event; role: EventRole; talent: Talent },
): Promise<OutreachDraft> {
  const fallback: OutreachDraft = {
    subject: `${context.event.name} — ${context.role.roleTag.toUpperCase()} availability`,
    body: [
      `Hi ${context.talent.name},`,
      "",
      `We're staffing ${context.event.name} and would love to confirm you for the ${context.role.roleTag} slot.`,
      `Let me know if you're available from ${context.event.startISO} to ${context.event.endISO}.`,
      "",
      "Thanks!",
    ].join("\n"),
    modelUsed: null,
  };

  const prompt = [
    "Compose a concise outreach email (<=120 words) for a staffing coordinator.",
    `The event is "${context.event.name}" running ${context.event.startISO} to ${context.event.endISO}.`,
    `The role is ${context.role.roleTag} requiring skills: ${context.role.mustHaveSkills.join(", ") || "general coverage"}.`,
    `The candidate is ${context.talent.name}.`,
    "Respond as JSON with fields {\"subject\": string, \"body\": string}.",
  ].join(" ");

  const aiResult = await callAiForJson<OutreachDraft>(env, DRAFT_MODEL, prompt);
  if (!aiResult) {
    return fallback;
  }

  return {
    subject: aiResult.subject?.trim() || fallback.subject,
    body: aiResult.body?.trim() || fallback.body,
    modelUsed: DRAFT_MODEL,
  };
}

export async function interpretReply(env: Env, input: unknown): Promise<ReplyInterpretation | null> {
  const structured = coerceStructuredReply(input);
  if (structured) {
    return {
      ...structured,
      counterRate: structured.counterRate ?? null,
      rationale: "Structured payload received.",
      source: "structured",
      raw: input,
    };
  }

  const textPayload = typeof input === "string" ? input : tryStringify(input);
  if (!textPayload) {
    return null;
  }

  // Try to parse JSON embedded in text
  try {
    const parsed = JSON.parse(textPayload) as unknown;
    const coerced = coerceStructuredReply(parsed);
    if (coerced) {
      return {
        ...coerced,
        counterRate: coerced.counterRate ?? null,
        rationale: "Parsed JSON payload.",
        source: "heuristic",
        raw: parsed,
      };
    }
  } catch {
    // continue to LLM or heuristic fallbacks
  }

  const prompt = [
    "You are helping a staffing coordinator interpret candidate replies.",
    "Return a JSON object with keys talentId (string|null), available (boolean), counterRate (number|null), notes (string).",
    "If a value is missing, set it to null except notes which can be an empty string.",
    `Reply text: """${textPayload}"""`,
  ].join(" ");

  const aiResult = await callAiForJson<Partial<ReplyInterpretation>>(env, PARSE_MODEL, prompt);
  if (aiResult && aiResult.talentId) {
    return {
      talentId: String(aiResult.talentId),
      available: Boolean(aiResult.available),
      counterRate:
        aiResult.counterRate === undefined || aiResult.counterRate === null
          ? null
          : Number(aiResult.counterRate),
      notes: aiResult.notes ?? "",
      rationale: "LLM interpretation of free-form reply.",
      source: "llm",
      raw: textPayload,
    };
  }

  // Heuristic fallback
  const heuristic = heuristicInterpretation(textPayload);
  if (heuristic) {
    return {
      ...heuristic,
      rationale: "Keyword heuristic parsing.",
      source: "heuristic",
      raw: textPayload,
    };
  }

  return null;
}

export async function generateAssignmentSummary(
  env: Env,
  context: { event: Event; role: EventRole; talent: Talent },
): Promise<string> {
  const fallback = `${context.talent.name} confirmed for ${context.role.roleTag} at ${context.event.name}.`;
  const prompt = [
    "Generate a short confirmation summary (<40 words) for a staffing coordinator.",
    `Event: ${context.event.name} (${context.event.startISO} to ${context.event.endISO}).`,
    `Role: ${context.role.roleTag}.`,
    `Talent: ${context.talent.name}.`,
    "Respond with plain text only.",
  ].join(" ");

  const aiText = await callAiForText(env, SUMMARY_MODEL, prompt);
  return aiText ?? fallback;
}

async function callAiForJson<T>(env: Env, model: string, prompt: string): Promise<T | null> {
  const response = await callAi(env, model, prompt);
  if (!response) return null;
  return safeJsonParse<T>(response);
}

async function callAiForText(env: Env, model: string, prompt: string): Promise<string | null> {
  const response = await callAi(env, model, prompt);
  if (!response) return null;
  return response.trim() || null;
}

async function callAi(env: Env, model: string, prompt: string): Promise<string | null> {
  const ai = env.AI as { run?: (model: string, input: unknown) => Promise<unknown> } | undefined;
  if (!ai?.run) {
    return null;
  }

  try {
    const result = await ai.run(model, {
      messages: [
        { role: "system", content: "You are an assistant for events staffing automation." },
        { role: "user", content: prompt },
      ],
      max_tokens: 400,
      temperature: 0.2,
    });

    if (typeof result === "string") {
      return result;
    }

    if (result && typeof result === "object") {
      if ("response" in result && typeof (result as { response: unknown }).response === "string") {
        return (result as { response: string }).response;
      }
      if ("text" in result && typeof (result as { text: unknown }).text === "string") {
        return (result as { text: string }).text;
      }
    }
  } catch {
    // Ignore runtime errors so the agent can continue with fallbacks.
  }

  return null;
}

function coerceStructuredReply(input: unknown):
  | { talentId: string; available: boolean; counterRate?: number | null; notes?: string }
  | null {
  if (!input || typeof input !== "object") return null;
  const data = input as Record<string, unknown>;
  if (typeof data.talentId !== "string") return null;
  if (typeof data.available !== "boolean") return null;

  const counterRate =
    data.counterRate === null || data.counterRate === undefined
      ? undefined
      : Number(data.counterRate);
  const notes = typeof data.notes === "string" ? data.notes : undefined;

  return {
    talentId: data.talentId,
    available: data.available,
    counterRate: Number.isFinite(counterRate) ? counterRate : undefined,
    notes,
  };
}

function heuristicInterpretation(text: string): Omit<ReplyInterpretation, "rationale" | "source" | "raw"> | null {
  const lower = text.toLowerCase();
  const available = /\bok\b|\byes\b|\bavailable\b|\bconfirmed\b/.test(lower);
  const unavailable = /\bno\b|\bunavailable\b|\bcannot\b|\bcan't\b|\bout\b/.test(lower);

  if (!available && !unavailable) {
    return null;
  }

  const counterMatch = lower.match(/(\d+(\.\d+)?)/);
  const counterRate = counterMatch ? Number(counterMatch[1]) : null;

  const talentMatch = text.match(/talent:? (\w+)/i);
  const talentId = talentMatch ? talentMatch[1] : "";

  return {
    talentId,
    available,
    counterRate,
    notes: text.trim(),
  };
}

function safeJsonParse<T>(input: string): T | null {
  try {
    return JSON.parse(input) as T;
  } catch {
    return null;
  }
}

function tryStringify(input: unknown): string | null {
  if (typeof input === "string") return input;
  try {
    return JSON.stringify(input);
  } catch {
    return null;
  }
}
