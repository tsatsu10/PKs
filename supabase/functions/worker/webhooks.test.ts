import { assertEquals, assertRejects } from "@std/assert";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deliverOne, runWebhooks } from "./webhooks.ts";
import { runStorage } from "./storage.ts";
import type { ClaimedDelivery } from "./lib.ts";

const row = (over: Partial<ClaimedDelivery> = {}): ClaimedDelivery => ({
  id: "d1", event: "ping", payload: {}, attempts: 1, url: "https://hooks.example.com/x", secret: "s", ...over,
});
const assertPublic = () => Promise.resolve();
const fakeFetch = (status: number, calls?: string[]) =>
  ((url: string | URL | Request) => { calls?.push(String(url)); return Promise.resolve(new Response(null, { status })); }) as typeof fetch;

Deno.test("200 and 500 report status", async () => {
  assertEquals(await deliverOne(row(), { fetch: fakeFetch(200), assertPublic }), { status: 200, error: null });
  assertEquals(await deliverOne(row(), { fetch: fakeFetch(500), assertPublic }), { status: 500, error: null });
});

function quiet<T>(fn: () => Promise<T>): Promise<T> {
  const orig = console.error;
  console.error = () => {};
  return fn().finally(() => { console.error = orig; });
}

Deno.test("thrown error is mapped, raw message not exposed", async () => {
  const f = (() => Promise.reject(new Error("boom 10.0.0.5:5432"))) as typeof fetch;
  assertEquals(await quiet(() => deliverOne(row(), { fetch: f, assertPublic })), { status: null, error: "Could not connect" });
});

Deno.test("timeout is mapped", async () => {
  const f = (() => Promise.reject(new DOMException("t", "TimeoutError"))) as typeof fetch;
  assertEquals(await quiet(() => deliverOne(row(), { fetch: f, assertPublic })), { status: null, error: "Timed out after 10 seconds" });
});

Deno.test("assertPublic rejection is returned, fetch not called, host lower-cased", async () => {
  const calls: string[] = [];
  const hosts: string[] = [];
  const ap = (h: string) => { hosts.push(h); return Promise.reject(new Error("Webhook host resolves to a private address")); };
  const r = await deliverOne(row({ url: "https://Hooks.Example.com/x" }), { fetch: fakeFetch(200, calls), assertPublic: ap });
  assertEquals(r, { status: null, error: "Webhook host resolves to a private address" });
  assertEquals(calls.length, 0);
  assertEquals(hosts, ["hooks.example.com"]);
});

Deno.test("disallowed or missing url never fetches", async () => {
  const calls: string[] = [];
  const a = await deliverOne(row({ url: "http://x.example.com" }), { fetch: fakeFetch(200, calls), assertPublic });
  assertEquals(a.status, null);
  assertEquals(typeof a.error, "string");
  const b = await deliverOne(row({ url: null }), { fetch: fakeFetch(200, calls), assertPublic });
  assertEquals(b.status, null);
  assertEquals(typeof b.error, "string");
  assertEquals(calls.length, 0);
});

Deno.test("logged errors never contain the webhook URL", async () => {
  const url = "https://hooks.example.com/secret/path?token=abc123";
  const logged: unknown[][] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => { logged.push(a); };
  try {
    const err = new TypeError(`error sending request for url (${url}): connection refused`);
    (err as Error & { cause?: unknown }).cause = new Error(`dns error for ${url}`);
    await deliverOne(row({ url }), { fetch: (() => Promise.reject(err)) as typeof fetch, assertPublic });
    const res = { status: 200, body: { cancel: () => Promise.reject(new Error(`cancel ${url}`)) } } as unknown as Response;
    await deliverOne(row({ url }), { fetch: (() => Promise.resolve(res)) as typeof fetch, assertPublic });
  } finally {
    console.error = orig;
  }
  assertEquals(logged.length, 2);
  const text = logged.flat().map((a) => typeof a === "string" ? a : JSON.stringify(a)).join(" ");
  for (const bit of ["hooks.example.com", "secret/path", "abc123", "token="]) assertEquals(text.includes(bit), false, bit);
  assertEquals(logged.flat().some((a) => a instanceof Error), false);
});

type Call = { name: string; args: Record<string, unknown> };
function fakeAdmin(batches: unknown[][], opts: { removed?: string[][]; removeFails?: boolean } = {}) {
  const calls: Call[] = [];
  let claimIdx = 0;
  const admin = {
    rpc(name: string, args: Record<string, unknown>) {
      calls.push({ name, args });
      if (name === "claim_webhook_deliveries" || name === "list_storage_deletions") {
        return Promise.resolve({ data: batches[claimIdx++] ?? [], error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
    storage: {
      from: (_bucket: string) => ({
        remove: (paths: string[]) => { opts.removed?.push(paths); return Promise.resolve({ error: opts.removeFails ? { message: "nope" } : null }); },
      }),
    },
  };
  return { admin: admin as unknown as SupabaseClient, calls };
}
const claimRows = (n: number, attempts = 2) =>
  Array.from({ length: n }, (_, i) => row({ id: `r${i}`, attempts }));
const deliver200 = () => Promise.resolve({ status: 200, error: null });

Deno.test("runWebhooks: rpc names and args, stops on a short batch", async () => {
  const { admin, calls } = fakeAdmin([claimRows(2, 3)]);
  const r = await runWebhooks(admin, { deliver: (rw) => Promise.resolve(rw.id === "r0" ? { status: 200, error: null } : { status: 500, error: null }) });
  assertEquals(r, { claimed: 2, delivered: 1, failed: 1 });
  assertEquals(calls[0], { name: "claim_webhook_deliveries", args: { p_limit: 50 } });
  assertEquals(calls.slice(1), [
    { name: "finish_webhook_delivery", args: { p_id: "r0", p_attempt: 3, p_http_status: 200, p_error: null } },
    { name: "finish_webhook_delivery", args: { p_id: "r1", p_attempt: 3, p_http_status: 500, p_error: null } },
  ]);
});

Deno.test("runWebhooks: loops while batches are full, sums counts", async () => {
  const { admin, calls } = fakeAdmin([claimRows(50), claimRows(50), claimRows(3)]);
  const r = await runWebhooks(admin, { deliver: deliver200, now: () => 0 });
  assertEquals(r, { claimed: 103, delivered: 103, failed: 0 });
  assertEquals(calls.filter((c) => c.name === "claim_webhook_deliveries").length, 3);
});

Deno.test("runWebhooks: stops at the time budget even with full batches", async () => {
  const { admin, calls } = fakeAdmin([claimRows(50), claimRows(50), claimRows(50)]);
  let t = 0;
  const r = await runWebhooks(admin, { deliver: deliver200, now: () => (t += 25_000), budgetMs: 40_000 });
  assertEquals(calls.filter((c) => c.name === "claim_webhook_deliveries").length, 2);
  assertEquals(r.claimed, 100);
});

Deno.test("runWebhooks: claim error throws", async () => {
  const admin = { rpc: () => Promise.resolve({ data: null, error: { message: "bad" } }) } as unknown as SupabaseClient;
  await assertRejects(() => runWebhooks(admin), Error, "claim_webhook_deliveries failed: bad");
});

const stRow = (i: number, over: Record<string, string> = {}) =>
  ({ id: `s${i}`, bucket: "files", path: `u1/f${i}`, user_id: "u1", ...over });

Deno.test("runStorage: rpc args, removes owned paths, short batch stops", async () => {
  const removed: string[][] = [];
  const { admin, calls } = fakeAdmin([[stRow(1), stRow(2)]], { removed });
  assertEquals(await runStorage(admin), { deleted: 2, failed: 0 });
  assertEquals(calls[0], { name: "list_storage_deletions", args: { p_limit: 100 } });
  assertEquals(removed, [["u1/f1"], ["u1/f2"]]);
  assertEquals(calls[1], { name: "finish_storage_deletion", args: { p_id: "s1", p_error: null } });
  assertEquals(calls.length, 3);
});

Deno.test("runStorage: a foreign path is never removed and is reported", async () => {
  const removed: string[][] = [];
  const { admin, calls } = fakeAdmin([[stRow(1, { path: "u2/secret" })]], { removed });
  assertEquals(await runStorage(admin), { deleted: 0, failed: 1 });
  assertEquals(removed.length, 0);
  assertEquals(calls[1].name, "finish_storage_deletion");
  assertEquals(calls[1].args.p_id, "s1");
  assertEquals(typeof calls[1].args.p_error, "string");
});

Deno.test("runStorage: remove error is reported", async () => {
  const { admin, calls } = fakeAdmin([[stRow(1)]], { removeFails: true });
  assertEquals(await runStorage(admin), { deleted: 0, failed: 1 });
  assertEquals(calls[1].args, { p_id: "s1", p_error: "nope" });
});

Deno.test("runStorage: loops on full batches and stops at the budget", async () => {
  const full = () => Array.from({ length: 100 }, (_, i) => stRow(i));
  const a = fakeAdmin([full(), full(), [stRow(1)]]);
  assertEquals((await runStorage(a.admin, { now: () => 0 })).deleted, 201);
  assertEquals(a.calls.filter((c) => c.name === "list_storage_deletions").length, 3);
  const b = fakeAdmin([full(), full(), full()]);
  let t = 0;
  await runStorage(b.admin, { now: () => (t += 25_000), budgetMs: 40_000 });
  assertEquals(b.calls.filter((c) => c.name === "list_storage_deletions").length, 2);
});

Deno.test("runStorage: a failure in a full batch ends the run (one attempt per row per run)", async () => {
  const full = Array.from({ length: 100 }, (_, i) => stRow(i));
  const { admin, calls } = fakeAdmin([full, full], { removeFails: true });
  const r = await runStorage(admin, { now: () => 0 });
  assertEquals(r.failed, 100);
  assertEquals(calls.filter((c) => c.name === "list_storage_deletions").length, 1);
});
