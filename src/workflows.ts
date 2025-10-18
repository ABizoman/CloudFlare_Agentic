import type { Env } from "./types";

export type FollowUpHandle = {
  scheduledAtISO: string;
  workflowRunId?: string;
};

export async function scheduleFollowUp(
  env: Env,
  roleId: string,
  delaySeconds: number,
): Promise<FollowUpHandle> {
  const scheduledAt = new Date(Date.now() + delaySeconds * 1000).toISOString();
  const workflow = env.WORKFLOW as
    | {
        start?: (
          name: string,
          payload?: Record<string, unknown>,
          options?: Record<string, unknown>,
        ) => Promise<Record<string, unknown> | void>;
      }
    | undefined;

  if (workflow?.start) {
    try {
      const result = await workflow.start(
        "agent-follow-up",
        { roleId },
        { scheduledTime: scheduledAt },
      );
      const workflowRunId = extractWorkflowRunId(result);
      return { scheduledAtISO: scheduledAt, workflowRunId };
    } catch {
      // Fall back to local scheduling if the Workflows binding is unavailable.
    }
  }

  return { scheduledAtISO: scheduledAt };
}

function extractWorkflowRunId(result: Record<string, unknown> | void): string | undefined {
  if (!result) return undefined;
  const candidates = ["id", "workflowRunId", "workflow_run_id", "runId"];
  for (const key of candidates) {
    const value = result[key];
    if (typeof value === "string") {
      return value;
    }
  }
  return undefined;
}
