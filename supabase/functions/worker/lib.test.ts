import { assert, assertEquals } from "@std/assert";
import { buildDeliveryRequest, isOwnedPath, parseTask, secretMatches } from "./lib.ts";

Deno.test("secretMatches", () => {
  assertEquals(secretMatches("abc", "abc"), true);
  assertEquals(secretMatches("abd", "abc"), false);
  assertEquals(secretMatches(null, "abc"), false);
  assertEquals(secretMatches("abc", undefined), false);
  assertEquals(secretMatches("", ""), false);
});

Deno.test("parseTask", () => {
  assertEquals(parseTask("https://x/worker?task=webhooks"), "webhooks");
  assertEquals(parseTask("https://x/worker?task=storage"), "storage");
  assertEquals(parseTask("https://x/worker?task=nope"), null);
  assertEquals(parseTask("https://x/worker"), null);
});

Deno.test("isOwnedPath", () => {
  assertEquals(isOwnedPath("u1/f/a.txt", "u1"), true);
  assertEquals(isOwnedPath("u2/f/a.txt", "u1"), false);
  assertEquals(isOwnedPath("u1/../u2/a.txt", "u1"), false);
  assertEquals(isOwnedPath("u1", "u1"), false);
});

Deno.test("buildDeliveryRequest with secret", async () => {
  const row = { id: "d1", event: "object.created", payload: { objectId: "o" }, attempts: 1, url: "https://x.example.com", secret: "s" };
  const { body, headers } = await buildDeliveryRequest(row, 1700000000);
  assertEquals(headers["X-PKS-Delivery"], "d1");
  assertEquals(headers["X-PKS-Event"], "object.created");
  assertEquals(headers["X-PKS-Timestamp"], "1700000000");
  assertEquals(headers["User-Agent"], "PKS-Webhook/1.1");
  assert(headers["X-PKS-Signature-256"].startsWith("v1="));
  assert(headers["X-PKS-Signature"]);
  const parsed = JSON.parse(body);
  assertEquals(parsed.event, "object.created");
  assertEquals(parsed.payload, { objectId: "o" });
  assertEquals(parsed.timestamp, new Date(1700000000 * 1000).toISOString());
});

Deno.test("buildDeliveryRequest without secret", async () => {
  const row = { id: "d1", event: "ping", payload: {}, attempts: 1, url: "https://x.example.com", secret: null };
  const { headers } = await buildDeliveryRequest(row, 1);
  assertEquals(headers["X-PKS-Signature-256"], undefined);
  assertEquals(headers["X-PKS-Signature"], undefined);
  assertEquals(headers["X-PKS-Delivery"], "d1");
});
