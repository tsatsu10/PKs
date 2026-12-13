import { assertEquals } from "@std/assert";
import { deliverOne } from "./webhooks.ts";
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
