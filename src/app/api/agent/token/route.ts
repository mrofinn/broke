import { timingSafeEqual } from "node:crypto";
import { isLocalRequest, mintAgentToken } from "@/lib/llm/agent-auth";
import { createAdminClient } from "@/utils/supabase/admin";

// Local addition (not upstream broke): lets one trusted program on this computer (the Aries voice assistant) get an
// agent token without a broke chat session. The token only opens /api/agent/tools, which is read-only, always the
// summary level, and nothing at all in Off mode, so this adds no new AI path around lib/llm/gate.ts.
// Off unless AGENT_BRIDGE_SECRET (32+ characters) is in .env.local. Localhost only, never from a web page.
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function POST(request: Request) {
  const secret = process.env.AGENT_BRIDGE_SECRET ?? "";
  if (secret.length < 32 || !isLocalRequest(request)) return new Response("Not found", { status: 404 });
  if (request.headers.get("origin") || request.headers.get("sec-fetch-site")) return new Response("Forbidden", { status: 403 });
  if (!same(request.headers.get("x-bridge-secret") ?? "", secret)) return new Response("Forbidden", { status: 403 });

  const { data, error } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 50 });
  if (error) return Response.json({ error: "Couldn't list users" }, { status: 500 });
  const want = process.env.AGENT_BRIDGE_EMAIL?.trim().toLowerCase();
  const users = data.users.filter((u) => u.email && (!want || u.email.toLowerCase() === want));
  if (users.length !== 1) {
    return Response.json({ error: users.length ? "More than one account: set AGENT_BRIDGE_EMAIL in .env.local" : "No account yet: sign in to broke first" }, { status: 409 });
  }
  return Response.json({ token: await mintAgentToken(users[0]) });
}
