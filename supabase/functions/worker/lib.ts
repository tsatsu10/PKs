// PKS worker helpers: secret check, task parsing, path ownership, delivery request building.
import { legacySignature, signPayload } from "../_shared/webhook.ts";

export type ClaimedDelivery = {
  id: string;
  event: string;
  payload: unknown;
  attempts: number;
  url: string | null;
  secret: string | null;
};

/** Constant-time compare when lengths match; false when no secret is configured. */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!expected || given === null) return false;
  const enc = new TextEncoder();
  const a = enc.encode(given);
  const b = enc.encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function parseTask(url: string): "webhooks" | "storage" | null {
  let task: string | null;
  try { task = new URL(url).searchParams.get("task"); } catch { return null; }
  return task === "webhooks" || task === "storage" ? task : null;
}

/** True when the path sits under `<userId>/` and has no `..` segment. */
export function isOwnedPath(path: string, userId: string): boolean {
  if (!userId || !path.startsWith(`${userId}/`)) return false;
  return !path.split("/").includes("..");
}

export async function buildDeliveryRequest(
  row: ClaimedDelivery,
  timestamp: number,
): Promise<{ body: string; headers: Record<string, string> }> {
  const body = JSON.stringify({
    event: row.event,
    payload: row.payload ?? {},
    timestamp: new Date(timestamp * 1000).toISOString(),
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "PKS-Webhook/1.1",
    "X-PKS-Event": row.event,
    "X-PKS-Timestamp": String(timestamp),
    "X-PKS-Delivery": row.id,
  };
  if (row.secret) {
    headers["X-PKS-Signature-256"] = `v1=${await signPayload(row.secret, timestamp, body)}`;
    headers["X-PKS-Signature"] = await legacySignature(row.secret, body);
  }
  return { body, headers };
}
