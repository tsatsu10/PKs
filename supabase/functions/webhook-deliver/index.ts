// PKS Edge Function: deprecated no-op.
// Webhook events are now enqueued server-side (webhook_deliveries outbox) and sent by the
// `worker` function. This endpoint stays only so an old, still-open client bundle that calls it
// keeps working without visible errors. Release 2 deletes this function.

import { corsHeaders } from "../_shared/cors.ts";
import { json } from "../_shared/http.ts";
import { getUserClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const cors = corsHeaders();
  if (!cors) {
    console.error("PKS_APP_ORIGIN is not set; refusing to serve");
    return new Response("Server misconfigured", { status: 500 });
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const reply = (body: unknown, status = 200) => json(body, status, cors);

  try {
    const auth = await getUserClient(req);
    if (!auth) return reply({ error: "Unauthorized" }, 401);
    // Body deliberately not read: the server already enqueued the event.
    return reply({ delivered: 0, total: 0, deprecated: true }, 202);
  } catch (e) {
    console.error("webhook-deliver error:", e);
    return reply({ error: "Server error" }, 500);
  }
});
