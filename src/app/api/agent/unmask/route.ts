import { agentClient, isLocalRequest } from "@/lib/llm/agent-auth";
import { aiAllowed, namesFor, unmask } from "@/lib/llm/gate";

// Local addition (not upstream broke): swaps the placeholder tokens in a finished answer back to real names, the way
// the chat route does before the user sees a reply. Same agent token as /api/agent/tools, localhost only. The caller
// is a program on this computer showing the answer to the user; the model that wrote the answer never sees this.
const TOKEN = /⟨[MSIAHLG]\d+⟩/g;

export async function POST(request: Request) {
  if (!isLocalRequest(request) || request.headers.get("origin")) return new Response("Forbidden", { status: 403 });
  const a = await agentClient(request.headers.get("authorization")?.replace(/^Bearer /, "") ?? null);
  if (!a || !aiAllowed(a.user)) return new Response("Forbidden", { status: 403 });
  const { text } = (await request.json().catch(() => ({}))) as { text?: unknown };
  if (typeof text !== "string" || text.length > 20000) return Response.json({ error: "Invalid text" }, { status: 400 });
  const names = await namesFor(a.supabase, a.user.id);
  const used: Record<string, string> = {};
  for (const t of text.match(TOKEN) ?? []) {
    const real = names.back.get(t);
    if (real) used[t] = real;
  }
  return Response.json({ text: unmask(text, names), names: used });
}
