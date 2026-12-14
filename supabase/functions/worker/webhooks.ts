// Claim queued webhook deliveries, send them in parallel, and report each result.
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertResolvesToPublicIp, isWebhookUrlAllowed } from "../_shared/webhook.ts";
import { buildDeliveryRequest, type ClaimedDelivery } from "./lib.ts";

export const redactUrls = (s: string) => s.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s)'"]+/gi, "[url]");
const describeError = (e: unknown) =>
  e instanceof Error ? `${e.name}: ${redactUrls(e.message)}` : redactUrls(String(e));

export type RunDeps = { now?: () => number; budgetMs?: number };
export const RUN_BUDGET_MS = 40_000;

type Deps = { fetch?: typeof fetch; assertPublic?: (host: string) => Promise<void> };

export async function deliverOne(
  row: ClaimedDelivery,
  deps: Deps = {},
): Promise<{ status: number | null; error: string | null }> {
  const doFetch = deps.fetch ?? fetch;
  const assertPublic = deps.assertPublic ?? assertResolvesToPublicIp;
  if (!row.url) return { status: null, error: "No webhook URL" };
  const check = isWebhookUrlAllowed(row.url);
  if (!check.allowed) return { status: null, error: check.reason ?? "Webhook URL not allowed" };
  // Our own guard: its messages are fixed strings about the user's own URL, safe to show.
  try {
    await assertPublic(new URL(row.url).hostname.toLowerCase());
  } catch (e) {
    return { status: null, error: e instanceof Error ? e.message : "Webhook host not allowed" };
  }
  // Network errors can describe internal hosts (DNS rebinding), and last_error is user-visible:
  // log the raw error server-side and return a generic message.
  try {
    const { body, headers } = await buildDeliveryRequest(row, Math.floor(Date.now() / 1000));
    const res = await doFetch(row.url, {
      method: "POST", headers, body, redirect: "manual", signal: AbortSignal.timeout(10_000),
    });
    try { await res.body?.cancel(); } catch (e) { console.error("webhook body cancel failed", row.id, describeError(e)); }
    return { status: res.status, error: null };
  } catch (e) {
    console.error("webhook delivery failed", row.id, describeError(e));
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return { status: null, error: timedOut ? "Timed out after 10 seconds" : "Could not connect" };
  }
}

const BATCH = 50;

export async function runWebhooks(
  admin: SupabaseClient,
  deps: RunDeps & { deliver?: typeof deliverOne } = {},
): Promise<{ claimed: number; delivered: number; failed: number }> {
  const now = deps.now ?? Date.now;
  const budget = deps.budgetMs ?? RUN_BUDGET_MS;
  const deliver = deps.deliver ?? deliverOne;
  const start = now();
  let claimed = 0;
  let delivered = 0;
  // Keep going while batches come back full and there is time left (the kick times out at 60 s).
  for (;;) {
    const { data, error } = await admin.rpc("claim_webhook_deliveries", { p_limit: BATCH });
    if (error) throw new Error(`claim_webhook_deliveries failed: ${error.message}`);
    const rows = (data ?? []) as ClaimedDelivery[];
    const results = await Promise.all(rows.map(async (row) => {
      const result = await deliver(row);
      const { error: finErr } = await admin.rpc("finish_webhook_delivery", {
        p_id: row.id, p_attempt: row.attempts, p_http_status: result.status, p_error: result.error,
      });
      if (finErr) console.error("finish_webhook_delivery failed", row.id, redactUrls(finErr.message));
      return result;
    }));
    claimed += rows.length;
    delivered += results.filter((r) => r.status !== null && r.status >= 200 && r.status < 300).length;
    if (rows.length < BATCH || now() - start >= budget) break;
  }
  return { claimed, delivered, failed: claimed - delivered };
}
