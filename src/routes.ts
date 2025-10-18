import type { Env, Event, Talent } from "./types";

type Handler = (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  match: URLPatternResult | null,
) => Promise<Response>;

type Route = {
  method: string;
  pattern: URLPattern;
  handler: Handler;
};

const jsonResponse = (data: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json" },
    ...init,
  });

const routes: Route[] = [
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/health" }),
    handler: async () => jsonResponse({ ok: true }),
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/events" }),
    handler: (request, env) => forwardToStore(request, env, "/events"),
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/events" }),
    handler: (request, env) => forwardToStore(request, env, "/events"),
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/talent" }),
    handler: (request, env) => forwardToStore(request, env, "/talent"),
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/talent/bulk" }),
    handler: (request, env) => forwardToStore(request, env, "/talent/bulk"),
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/demo/seed" }),
    handler: (request, env) => forwardToStore(request, env, "/demo/seed"),
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/demo/autostart" }),
    handler: async (_request, env) => {
      const eventsResponse = await fetchStoreJson(env, "/events");
      if (eventsResponse.status !== 200) {
        return jsonResponse(eventsResponse.data, { status: eventsResponse.status });
      }
      const events = (eventsResponse.data as { events?: Event[] } | null)?.events ?? [];
      if (!events.length) {
        return jsonResponse({ error: "No events available to autostart." }, { status: 400 });
      }

      const firstRole = events
        .flatMap((event) => event.roles.map((role) => ({ event, role })))
        .find(Boolean);

      if (!firstRole?.role) {
        return jsonResponse({ error: "No roles available to autostart." }, { status: 400 });
      }

      const roleId = firstRole.role.id;
      const response = await handleMatchStart(env, firstRole.event, firstRole.role);
      return jsonResponse({ ...response, roleId });
    },
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/match/:roleId/start" }),
    handler: async (request, env, _ctx, match) => {
      const roleId = match?.pathname.groups.roleId;
      if (!roleId) {
        return jsonResponse({ error: "Missing roleId" }, { status: 400 });
      }

      const roleResponse = await fetchStoreJson(env, `/roles/${roleId}`);
      if (roleResponse.status !== 200) {
        return jsonResponse(roleResponse.data, { status: roleResponse.status });
      }

      const { event, role } = roleResponse.data as {
        event: Event;
        role: Event["roles"][number];
      };

      const response = await handleMatchStart(env, event, role);
      return jsonResponse({ ...response, roleId });
    },
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/agent/:roleId" }),
    handler: async (_request, env, _ctx, match) => {
      const roleId = match?.pathname.groups.roleId;
      if (!roleId) {
        return jsonResponse({ error: "Missing roleId" }, { status: 400 });
      }

      const stub = getAgentStub(env, roleId);
      const response = await stub.fetch("https://agent/state");
      const data = await safeJson(response);
      return jsonResponse(data, { status: response.status });
    },
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/agent/:roleId/reply" }),
    handler: async (request, env, _ctx, match) => {
      const roleId = match?.pathname.groups.roleId;
      if (!roleId) {
        return jsonResponse({ error: "Missing roleId" }, { status: 400 });
      }

      const stub = getAgentStub(env, roleId);
      const payload = await request.text();
      const response = await stub.fetch("https://agent/reply", {
        method: "POST",
        headers: { "content-type": request.headers.get("content-type") ?? "application/json" },
        body: payload,
      });

      const data = await safeJson(response);
      return jsonResponse(data, { status: response.status });
    },
  },
];

export async function handleApiRequest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  for (const route of routes) {
    if (route.method !== request.method.toUpperCase()) continue;
    const match = route.pattern.exec(url);
    if (match) {
      return route.handler(request, env, ctx, match);
    }
  }

  return jsonResponse({ error: "Not found" }, { status: 404 });
}

function getAgentStub(env: Env, roleId: string): DurableObjectStub {
  const id = env.AGENT.idFromName(roleId);
  return env.AGENT.get(id);
}

function getStoreStub(env: Env): DurableObjectStub {
  const id = env.DATA_STORE.idFromName("primary");
  return env.DATA_STORE.get(id);
}

async function forwardToStore(request: Request, env: Env, path: string): Promise<Response> {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const headers = cloneHeaders(request.headers);
  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : await request.text();
  return storeRequest(env, method, `${path}${url.search}`, body, headers);
}

async function storeRequest(
  env: Env,
  method: string,
  pathWithQuery: string,
  body?: string,
  headers?: HeadersInit,
): Promise<Response> {
  const stub = getStoreStub(env);
  const url = new URL(`https://store${pathWithQuery}`);
  const init: RequestInit = {
    method,
    headers,
  };
  if (body !== undefined) {
    init.body = body;
  }
  const delegatedRequest = new Request(url.toString(), init);
  return stub.fetch(delegatedRequest);
}

async function fetchStoreJson(env: Env, path: string): Promise<{ status: number; data: unknown }> {
  const response = await storeRequest(env, "GET", path);
  const data = await safeJson(response);
  return { status: response.status, data };
}

function cloneHeaders(source: Headers): Headers {
  const headers = new Headers(source);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("cf-ray");
  headers.delete("cf-connecting-ip");
  headers.delete("cf-ipcountry");
  headers.delete("x-forwarded-for");
  return headers;
}

async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return { error: "Invalid JSON from Durable Object" };
  }
}

async function handleMatchStart(
  env: Env,
  event: Event,
  role: Event["roles"][number],
): Promise<{ message: string; candidates: Talent[] }> {
  const candidateResponse = await fetchStoreJson(env, `/roles/${role.id}/candidates`);
  if (candidateResponse.status !== 200) {
    return { message: "Failed to load candidates", candidates: [] };
  }

  const candidatePayload = candidateResponse.data as { candidates?: Talent[] } | null;
  const candidates = candidatePayload?.candidates ?? [];
  const stub = getAgentStub(env, role.id);
  await stub.fetch("https://agent/state", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: "initialize",
      role,
      event,
      candidates,
    }),
  });

  await stub.fetch("https://agent/contact", { method: "POST" });

  return { message: "Matching started", candidates };
}
