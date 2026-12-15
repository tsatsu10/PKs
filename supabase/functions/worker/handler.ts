// HTTP entry for the scheduled worker. Auth first (401), then method (405), then task (400).
import { parseTask, secretMatches } from "./lib.ts";

export type WorkerDeps = {
  secret: string | undefined;
  runWebhooks: () => Promise<unknown>;
  runStorage: () => Promise<unknown>;
};

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handleWorkerRequest(req: Request, deps: WorkerDeps): Promise<Response> {
  if (!secretMatches(req.headers.get("x-pks-worker-secret"), deps.secret)) return json({ error: "Unauthorized" }, 401);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const task = parseTask(req.url);
  if (!task) return json({ error: "Unknown task" }, 400);
  try {
    const result = await (task === "webhooks" ? deps.runWebhooks() : deps.runStorage());
    return json({ task, ...(result as object) }, 200);
  } catch (e) {
    console.error(`worker task ${task} failed:`, e);
    return json({ error: "Server error" }, 500);
  }
}
