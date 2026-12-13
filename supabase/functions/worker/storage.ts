// Delete Storage objects queued by the database, re-checking ownership of each path.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOwnedPath } from "./lib.ts";

type StorageRow = { id: string; bucket: string; path: string; user_id: string };

export async function runStorage(admin: SupabaseClient): Promise<{ deleted: number; failed: number }> {
  const { data, error } = await admin.rpc("list_storage_deletions", { p_limit: 100 });
  if (error) throw new Error(`list_storage_deletions failed: ${error.message}`);
  const rows = (data ?? []) as StorageRow[];
  let deleted = 0;
  let failed = 0;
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
    if (errMsg === null) deleted++; else failed++;
  }
  return { deleted, failed };
}
