// Delete Storage objects queued by the database, re-checking ownership of each path.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOwnedPath } from "./lib.ts";
import { RUN_BUDGET_MS, type RunDeps } from "./webhooks.ts";

type StorageRow = { id: string; bucket: string; path: string; user_id: string };

const BATCH = 100;

export async function runStorage(
  admin: SupabaseClient,
  deps: RunDeps = {},
): Promise<{ deleted: number; failed: number }> {
  const now = deps.now ?? Date.now;
  const budget = deps.budgetMs ?? RUN_BUDGET_MS;
  const start = now();
  let deleted = 0;
  let failed = 0;
  for (;;) {
    const { data, error } = await admin.rpc("list_storage_deletions", { p_limit: BATCH });
    if (error) throw new Error(`list_storage_deletions failed: ${error.message}`);
    const rows = (data ?? []) as StorageRow[];
    let batchFailed = 0;
    for (const row of rows) {
      let errMsg: string | null = null;
      if (!isOwnedPath(row.path, row.user_id)) {
        errMsg = "Path is not under the owner's folder";
      } else {
        try {
          const { error: rmErr } = await admin.storage.from(row.bucket).remove([row.path]);
          errMsg = rmErr?.message ?? null;
        } catch (e) {
          errMsg = e instanceof Error ? e.message : String(e);
        }
      }
      const { error: finErr } = await admin.rpc("finish_storage_deletion", { p_id: row.id, p_error: errMsg });
      if (finErr) console.error("finish_storage_deletion failed", row.id, finErr.message);
      if (errMsg === null) deleted++; else { failed++; batchFailed++; }
    }
    // A failed row is re-listed (attempts < 10); stop so each row gets one attempt per run.
    if (batchFailed > 0 || rows.length < BATCH || now() - start >= budget) break;
  }
  return { deleted, failed };
}
