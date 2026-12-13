// Claim queued webhook deliveries, send them in parallel, and report each result.
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertResolvesToPublicIp, isWebhookUrlAllowed } from "../_shared/webhook.ts";
import { buildDeliveryRequest, type ClaimedDelivery } from "./lib.ts";

type Deps = { fetch?: typeof fetch; assertPublic?: (host: string) => Promise<void> };

export async function deliverOne(
  row: ClaimedDelivery,
  deps: Deps = {},
): Promise<{ status: number | null; error: string | null }> {
  const doFetch = deps.fetch ?? fetch;
  const assertPublic = deps.assertPublic ?? assertResolvesToPublicIp;
  try {
    if (!row.url) return { status: null, error: "No webhook URL" };
    const check = isWebhookUrlAllowed(row.url);
    if (!check.allowed) return { status: null, error: check.reason ?? "Webhook URL not allowed" };
    await assertPublic(new URL(row.url).hostname.toLowerCase());
    const { body, headers } = await buildDeliveryRequest(row, Math.floor(Date.now() / 1000));
    const res = await doFetch(row.url, {
      method: "POST", headers, body, redirect: "manual", signal: AbortSignal.timeout(10_000),
    });
    try { await res.body?.cancel(); } catch { /* best-effort */ }
    return { status: res.status, error: null };
  } catch (e) {
    return { status: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function runWebhooks(admin: SupabaseClient): Promise<{ claimed: number; delivered: number; failed: number }> {
  const { data, error } = await admin.rpc("claim_webhook_deliveries", { p_limit: 50 });
  if (error) throw new Error(`claim_webhook_deliveries failed: ${error.message}`);
  const rows = (data ?? []) as ClaimedDelivery[];
  const results = await Promise.all(rows.map(async (row) => {
    const result = await deliverOne(row);
    const { error: finErr } = await admin.rpc("finish_webhook_delivery", {
      p_id: row.id, p_attempt: row.attempts, p_http_status: result.status, p_error: result.error,
    });
    if (finErr) console.error("finish_webhook_delivery failed", row.id, finErr.message);
    return { ...result, reported: !finErr };
  }));
  const delivered = results.filter((r) => r.status !== null && r.status >= 200 && r.status < 300).length;
  return { claimed: rows.length, delivered, failed: rows.length - delivered };
}
