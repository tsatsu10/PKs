import { assertEquals } from "@std/assert";
import { handleWorkerRequest } from "./handler.ts";

function setup(secret: string | undefined, opts: { throws?: boolean } = {}) {
  const ran: string[] = [];
  const deps = {
    secret,
    runWebhooks: () => { ran.push("webhooks"); if (opts.throws) throw new Error("x"); return Promise.resolve({ claimed: 0 }); },
    runStorage: () => { ran.push("storage"); return Promise.resolve({ deleted: 0 }); },
  };
  return { ran, deps };
}
const req = (path: string, headers: Record<string, string> = {}, method = "POST") =>
  new Request(`https://x/worker${path}`, { method, headers });

Deno.test("401 without valid secret, nothing runs", async () => {
  for (const [h, s] of [[{}, "s"], [{ "x-pks-worker-secret": "bad" }, "s"], [{ "x-pks-worker-secret": "s" }, undefined]] as const) {
    const { ran, deps } = setup(s);
    const res = await handleWorkerRequest(req("?task=webhooks", { ...h }), deps);
    assertEquals(res.status, 401);
    assertEquals(ran.length, 0);
  }
});

Deno.test("401 before 405", async () => {
  const { deps } = setup("s");
  assertEquals((await handleWorkerRequest(req("?task=webhooks", {}, "GET"), deps)).status, 401);
});

Deno.test("405 on GET with secret", async () => {
  const { deps } = setup("s");
  assertEquals((await handleWorkerRequest(req("?task=webhooks", { "x-pks-worker-secret": "s" }, "GET"), deps)).status, 405);
});

Deno.test("400 unknown task", async () => {
  const { ran, deps } = setup("s");
  assertEquals((await handleWorkerRequest(req("?task=nope", { "x-pks-worker-secret": "s" }), deps)).status, 400);
  assertEquals(ran.length, 0);
});

Deno.test("runs only the requested task", async () => {
  const h = { "x-pks-worker-secret": "s" };
  let t = setup("s");
  const res = await handleWorkerRequest(req("?task=webhooks", h), t.deps);
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { task: "webhooks", claimed: 0 });
  assertEquals(t.ran, ["webhooks"]);
  t = setup("s");
  assertEquals((await handleWorkerRequest(req("?task=storage", h), t.deps)).status, 200);
  assertEquals(t.ran, ["storage"]);
});

Deno.test("500 when task throws", async () => {
  const { deps } = setup("s", { throws: true });
  assertEquals((await handleWorkerRequest(req("?task=webhooks", { "x-pks-worker-secret": "s" }), deps)).status, 500);
});
