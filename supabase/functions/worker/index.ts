// PKS Edge Function: scheduled worker (webhook delivery + queued Storage deletion). Called by pg_cron via pg_net.
import { getAdminClient } from "../_shared/supabase.ts";
import { handleWorkerRequest } from "./handler.ts";
import { runStorage } from "./storage.ts";
import { runWebhooks } from "./webhooks.ts";

Deno.serve((req) =>
  handleWorkerRequest(req, {
    secret: Deno.env.get("PKS_WORKER_SECRET"),
    runWebhooks: () => runWebhooks(getAdminClient()),
    runStorage: () => runStorage(getAdminClient()),
  })
);
