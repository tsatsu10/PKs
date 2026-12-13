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

Deno.test("thrown error returns message", async () => {
  const f = (() => Promise.reject(new Error("boom"))) as typeof fetch;
  assertEquals(await deliverOne(row(), { fetch: f, assertPublic }), { status: null, error: "boom" });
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
