import { handleApiRequest } from "../../../src/routes";
import type { Env } from "../../../src/types";
import { EventRoleAgent } from "../../../src/agent";
import { RosterStore } from "../../../src/store";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api")) {
      const apiUrl = new URL(request.url);
      apiUrl.pathname = url.pathname.replace(/^\/api/, "") || "/";
      const apiRequest = new Request(apiUrl.toString(), request);
      return handleApiRequest(apiRequest, env, ctx);
    }

    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status !== 404) {
        return assetResponse;
      }
    }

    return new Response("Not found", { status: 404 });
  },
};

export { EventRoleAgent, RosterStore };
