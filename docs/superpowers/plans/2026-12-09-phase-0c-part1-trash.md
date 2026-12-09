# Phase 0c Part 1: Trash Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `knowledge_objects.is_deleted` with `deleted_at`. Purge Trash 30 days after an object was trashed. Give the Trash page a countdown, a count and Empty trash. Old app bundles keep working throughout.

**Architecture:**
- **Compatibility.** A BEFORE trigger keeps `is_deleted` and `deleted_at` in sync during release 1, so old bundles (which write `is_deleted`) and new ones (which write `deleted_at`) both work.
- **One delete path.** Every hard-delete path (`delete_object_permanently`, the new `empty_trash`, the new `purge_trash`) goes through one internal helper. It writes audit rows, queues orphaned Storage files in `storage_deletions` and deletes the rows.
- **Scheduling.** `pg_cron` runs the purge daily. The worker that drains `storage_deletions` comes in part 3; until then, the client still removes files itself after "Delete forever" and Empty trash.

**Tech Stack:**
- Postgres (Supabase), pgTAP, `pg_cron`
- React 19 + TanStack Query, vitest, Playwright

**Spec:** `docs/superpowers/specs/2026-12-09-phase-0c-schema-reshape-design.md`: §1 Trash, Releases, Deploy order, Suggested parts (part 1), CSS budget, Testing.

## Global Constraints

- **Retention.** Trash retention is **30 days**: SQL `interval '30 days'`; client `TRASH_RETENTION_DAYS = 30`.
- **Backfill.** Rows with `is_deleted = true` at migration time get `deleted_at = now()`, never an older time.
- **Backward compatibility.** Every migration must work with the old frontend still open (migration rule 1). `is_deleted` stays in this part; release 2 drops it.
- **No `pg_net`, Vault or `worker` function in this part.** Only `pg_cron` is added.
- **CSS.** The budget stays at `maxBytes: 142000` (`frontend/css-budget.json`; main is 141,875). This part's CSS must net out, and `npm run check:css` must pass. Raising the limit needs the owner's approval.
- **Tests with migrations.** Every migration ships with pgTAP tests in `supabase/tests/database/`. They run locally with `bash supabase/local-test/run.sh` (start the cluster first; see memory "PKS local DB tests") and in CI with `supabase test db`.
- **vitest.** Run it locally with `--maxWorkers=2`; the machine runs out of memory otherwise.
- **Copy.** Follow the glossary: "Move to Trash", "Delete forever", "Restore".
- **Audit rows** written here use `entity_type = 'knowledge_object'`, with actions `object_delete_permanent` (Delete forever, Empty trash) and `object_purged` (the 30-day purge). The payload is `{"title": <title cut to 500 chars>}`.
- **Storage bucket** is `pks-files` (`FILES_BUCKET` in `frontend/src/lib/storage.js`).
- **Deploy order** (spec, Releases):
  1. CI green.
  2. Back up prod with `pg_dump`.
  3. Push this part's migrations to prod.
  4. Merge (Vercel deploys the frontend on merge).

## Review Focus

1. **A client sends a backdated or future `deleted_at`** (clock skew, or someone trying to get a purge early). Expected: a client write (`current_user = 'authenticated'`) to `deleted_at` is stored as the server's `now()`. Test in Task 1.
2. **A shared editor tries to trash or restore the owner's object by writing `deleted_at`.** Expected: rejected with 42501, as `is_deleted` is today. Test in Task 1.
3. **One file is attached to a trashed object and to a live one,** and the trashed one is emptied or purged. Expected: the file row stays and nothing is queued for it. Test in Task 3.
4. **A file row has a NULL or empty `storage_key`** and its object is purged. Expected: the queued path is the client's fallback, `<user_id>/<file_id>/<filename with / and \ as _>`, and `file` when the filename is empty. Test in Task 3.
5. **An object is past its 30 days but not yet purged** (the purge runs once a day, and a paused project delays it). Expected: the countdown says "Deletes today", never a negative or "0 days". Test in Task 6.

---

## File structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261209000001_trash_deleted_at.sql` | Create: column, backfill, sync trigger, indexes |
| `supabase/migrations/20261209000002_trash_readers.sql` | Create: functions and policies rewritten from `is_deleted` to `deleted_at` |
| `supabase/migrations/20261209000003_trash_hard_delete.sql` | Create: `storage_deletions`, helpers, `delete_object_permanently`, `empty_trash`, `purge_trash` |
| `supabase/migrations/20261209000004_trash_purge_schedule.sql` | Create: `pg_cron` and the daily job (skipped when `pg_cron` isn't available) |
| `supabase/tests/database/23_trash_deleted_at.test.sql` … `26_trash_purge_schedule.test.sql` | Create: one pgTAP file per migration |
| `frontend/src/data/database.types.ts` | Modify by hand: new column, table and RPCs |
| `frontend/src/lib/trashRetention.ts` (+ `.test.ts`) | Create: countdown maths and label |
| `frontend/src/data/trash.ts` (+ new `trash.test.ts`) | Modify: `deleted_at` list, count, `emptyTrash` |
| `frontend/src/pages/trash/deleteForever.js` | Modify: extract `removeOrphanFiles` |
| `frontend/src/pages/Trash.jsx`, `Trash.test.jsx` | Modify: countdown, count, Empty trash |
| The other `is_deleted` frontend files (Task 5 list) | Modify: read and write `deleted_at` |
| `frontend/e2e/smoke.e2e.ts` | Modify: assert the countdown; poll `deleted_at` |

---

### Task 1: `deleted_at` column and sync trigger

**Files:**
- Create: `supabase/migrations/20261209000001_trash_deleted_at.sql`
- Test: `supabase/tests/database/23_trash_deleted_at.test.sql`

**Interfaces:**
- Produces:
  - column `public.knowledge_objects.deleted_at timestamptz NULL`
  - trigger function `public.sync_trash_columns()`, used by trigger `trg_knowledge_objects_sync_trash`, which fires BEFORE INSERT OR UPDATE FOR EACH ROW. The name sorts after `trg_knowledge_objects_guard` and before `trg_knowledge_objects_updated_at`, so the guard sees the client's raw values.
  - index `idx_ko_user_trashed ON knowledge_objects (user_id, deleted_at DESC, id DESC) WHERE deleted_at IS NOT NULL`, used by the Trash keyset list

- [ ] **Step 1: Write the failing test** `23_trash_deleted_at.test.sql`, in the style of `06_permanent_delete.test.sql`: `BEGIN; SELECT plan(N); … SELECT * FROM finish(); ROLLBACK;` with `tests.create_user` / `tests.act_as`. Assertions:
  - `has_column('public','knowledge_objects','deleted_at')`
  - **Old client trashes** (as alice): `UPDATE … SET is_deleted = true` gives `deleted_at` not null and within 1 minute of `now()`.
  - **Old client restores:** `SET is_deleted = false` gives `deleted_at IS NULL`.
  - **New client trashes** (as alice): `SET deleted_at = '2000-01-01'` gives `is_deleted = true`, and `deleted_at` is not `2000-01-01` but within 1 minute of `now()`. This is Review Focus 1.
  - **New client restores:** `SET deleted_at = NULL` gives `is_deleted = false`.
  - **Both columns sent and disagreeing:** `SET is_deleted = false, deleted_at = now()` gives `is_deleted = true`. `deleted_at` wins.
  - **Server writes keep their time:** as postgres (after `RESET ROLE`), `SET deleted_at = now() - interval '40 days'` keeps that exact value.
  - **INSERT** with `is_deleted = true` gets `deleted_at` set; INSERT with `deleted_at` set gets `is_deleted = true`.
  - **Shared editor** (Review Focus 2): bob, an editor through `share_permissions`, gets `throws_ok` 42501 for `UPDATE … SET deleted_at = now()` on alice's object.
  - **Backfill:** checked in a separate statement by comparing `count(*) WHERE is_deleted <> (deleted_at IS NOT NULL)` to 0 across the table.
  - **Indexes:** `has_index` for `idx_ko_user_trashed`. The five partial indexes listed in Step 3 now have `deleted_at IS NULL` in `pg_indexes.indexdef` and no `is_deleted`.

- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: `23_trash_deleted_at` fails at `has_column`.

- [ ] **Step 3: Write the migration.**
  - **Column and backfill:** `ALTER TABLE … ADD COLUMN deleted_at timestamptz`, then `UPDATE … SET deleted_at = now() WHERE is_deleted`. The backfill touches rows through the touch trigger. That is acceptable: those rows are trashed, and bumping `revision` on them is harmless.
  - **`sync_trash_columns()` rules** (plpgsql, `SET search_path = public`, not SECURITY DEFINER):
    - INSERT: if `deleted_at` is not null, set `is_deleted = true`; else if `is_deleted`, set `deleted_at = now()`.
    - UPDATE, `deleted_at` changed: set `is_deleted = (deleted_at IS NOT NULL)`. Then, if `current_user = 'authenticated'` and `deleted_at` is not null, set `deleted_at = now()`.
    - UPDATE, only `is_deleted` changed: set `deleted_at = CASE WHEN is_deleted THEN now() END`.
  - **Indexes:** drop and recreate each partial index with `deleted_at IS NULL` in place of its `is_deleted` predicate, same columns and names:
    - `idx_knowledge_objects_last_viewed`
    - `idx_knowledge_objects_due_at`
    - `idx_knowledge_objects_status`
    - `idx_ko_user_updated_live`
    - `idx_ko_user_pinned_updated_live`

    Then add `idx_ko_user_trashed`.
  - `REVOKE EXECUTE ON FUNCTION public.sync_trash_columns() FROM PUBLIC, anon, authenticated;`

- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: "All tests successful". Tests 01–22 still pass unchanged, which shows old-client `is_deleted` writes still work.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261209000001_trash_deleted_at.sql supabase/tests/database/23_trash_deleted_at.test.sql
git commit -m "feat(db): deleted_at with is_deleted sync for Trash"
```

### Task 2: Rewrite the SQL readers to use `deleted_at`

**Files:**
- Create: `supabase/migrations/20261209000002_trash_readers.sql`
- Test: `supabase/tests/database/24_trash_readers.test.sql`

**Interfaces:**
- Consumes: `deleted_at` from Task 1.
- Produces: the same function signatures and return types as today. None changes.

- [ ] **Step 1: Write the failing guard test** `24_trash_readers.test.sql`:
  - `is((SELECT array_agg(proname ORDER BY proname) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.prosrc ~ 'is_deleted'), ARRAY['search_knowledge_objects_with_snippets','sync_trash_columns']::name[], 'only the sync trigger and the snippets JSON key mention is_deleted')`
  - `is((SELECT count(*)::int FROM pg_policies WHERE schemaname = 'public' AND (qual ~ 'is_deleted' OR with_check ~ 'is_deleted')), 0, 'no policy reads is_deleted')`
  - **Behaviour checks, written against `deleted_at`:**
    - bob can't read alice's shared object once it has `deleted_at` set (`can_read_object` = false)
    - `count_knowledge_objects(NULL,…)` for alice excludes her trashed object
    - `search_knowledge_objects_with_snippets` rows still carry the `is_deleted` key, and also a `deleted_at` key
- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: the first assertion fails and lists 14 functions.
- [ ] **Step 3: Write the migration.** Generate each current definition from the local DB, with `SELECT pg_get_functiondef(p.oid) … WHERE prosrc ~ 'is_deleted'` for these 14 functions:

  `can_edit_object`, `can_read_object`, `count_knowledge_objects`, `delete_object_permanently`, `get_dashboard_activity`, `get_dashboard_stats`, `get_object_links_batch`, `save_prompt_output_as_object`, `search_knowledge_objects`, `search_knowledge_objects_with_snippets`, `snapshot_knowledge_object`, `suggest_linked_objects`, `suggest_tags_for_object_fallback`, `touch_object_view`.

  Rewrite each body by these rules only:
  - `X.is_deleted = false` and `NOT X.is_deleted` become `X.deleted_at IS NULL`
  - a bare true test (`AND is_deleted`) becomes `deleted_at IS NOT NULL`
  - in `search_knowledge_objects_with_snippets`'s JSON, keep `'is_deleted', lim.deleted_at IS NOT NULL` and add `'deleted_at', lim.deleted_at` (adding the column to `lim`'s select list if it isn't `ko.*`)
  - **`delete_object_permanently`:** only swap its `is_deleted` test here. Task 3 replaces it.
  - **Policies:** recreate the three with the same names, commands and roles, with the same substitution:
    - "Users can read own knowledge_objects"
    - "Users can update own knowledge_objects" (USING and WITH CHECK)
    - "Owners and editors can read versions"
  - Keep every function's `SECURITY DEFINER` / `INVOKER` setting, `search_path` and existing GRANT/REVOKE. Diff each rewritten body against the original: the only differences must be these substitutions.
- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: "All tests successful", including 01–23.
- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261209000002_trash_readers.sql supabase/tests/database/24_trash_readers.test.sql
git commit -m "refactor(db): SQL readers use deleted_at"
```

### Task 3: One hard-delete path: Delete forever, Empty trash, purge

**Files:**
- Create: `supabase/migrations/20261209000003_trash_hard_delete.sql`
- Test: `supabase/tests/database/25_trash_hard_delete.test.sql`
- Modify: `supabase/tests/database/06_permanent_delete.test.sql`, only if the returned array's ordering changes. Keep the shape.

**Interfaces:**
- Consumes: `deleted_at` (Task 1).
- Produces:
  - **Table** `public.storage_deletions (id uuid PK default gen_random_uuid(), bucket text NOT NULL default 'pks-files', path text NOT NULL, enqueued_at timestamptz NOT NULL default now(), attempts int NOT NULL default 0, last_error text)`. RLS is enabled with no policies, and all privileges are revoked from anon and authenticated.
  - **`public.pks_storage_path(p_user_id uuid, p_file_id uuid, p_filename text, p_storage_key text) RETURNS text`**, IMMUTABLE. It returns `p_storage_key` when it isn't null or empty, and otherwise mirrors `getStoragePath`: `p_user_id || '/' || p_file_id || '/' || translate(coalesce(nullif(p_filename,''),'file'), '/\', '__')`.
  - **`public.pks_audit(p_user_id uuid, p_action text, p_entity_id uuid, p_payload jsonb) RETURNS void`**, SECURITY DEFINER, internal. It inserts into `audit_logs` with `entity_type = 'knowledge_object'`. Part 2 reuses it.
  - **`public.pks_hard_delete_objects(p_ids uuid[], p_action text) RETURNS jsonb`**, SECURITY DEFINER, internal. It is set-based (one statement per step, no per-row loop). In order:
    - finds files attached only to objects in `p_ids`, owned by each object's owner
    - inserts their `pks_storage_path(...)` into `storage_deletions`
    - deletes those `files` rows
    - writes one `pks_audit(owner, p_action, id, {"title": left(title,500)})` per object
    - deletes the objects

    It returns the orphans as `[{"id","filename","storage_key"}]`, ordered by file id, or `[]`.
  - **`public.delete_object_permanently(p_object_id uuid) RETURNS jsonb`**: same checks and error as today, then `pks_hard_delete_objects(ARRAY[p_object_id], 'object_delete_permanent')`.
  - **`public.empty_trash() RETURNS jsonb`**: `{"deleted": <int>, "files": <orphans>}` for the caller's objects with `deleted_at IS NOT NULL`. `GRANT EXECUTE` to authenticated.
  - **`public.purge_trash(p_limit int DEFAULT 500) RETURNS int`**: objects with `deleted_at < now() - interval '30 days'`, oldest first, up to `p_limit`, deleted with action `object_purged`. Returns the count. EXECUTE goes to `service_role` only.
  - `pks_audit` and `pks_hard_delete_objects` are revoked from PUBLIC, anon and authenticated.

- [ ] **Step 1: Write the failing test** `25_trash_hard_delete.test.sql`. Fixtures: alice has objects A (trashed 31 days ago), B (trashed 29 days 23 hours ago), C (live) and D (trashed now); bob has one object trashed 31 days ago. Set the times as postgres, which Task 1 allows. Files: `f1` only on A (`storage_key` NULL, filename `a/b.pdf`); `f2` on A and C; `f3` only on D (`storage_key` `k/d`). Assertions:
  - `pks_storage_path(u, f, 'a/b.pdf', NULL)` = `u || '/' || f || '/a_b.pdf'`; `(…, '', NULL)` ends in `/file`; `(…, 'x', 'k/x')` = `'k/x'`
  - `purge_trash()` returns 2: alice's A and bob's object. B and D stay, and so does C.
  - after the purge, `storage_deletions` holds exactly alice's fallback path for `f1` (Review Focus 4). `f2` is still in `files` and not queued (Review Focus 3).
  - `audit_logs` has `object_purged` rows: one for A with `user_id` alice and `payload->>'title'` A's title, and one for bob's object with `user_id` bob
  - **Empty trash** as alice: `empty_trash()` returns `deleted` = 2 (B and D) and `files` = `[{"id": f3, "filename": …, "storage_key": "k/d"}]`. C survives, and bob's rows are untouched (seed bob a second trashed object for this). `k/d` is queued.
  - `empty_trash()` again returns `{"deleted": 0, "files": []}`
  - `delete_object_permanently` on a trashed object writes an `object_delete_permanent` audit row and queues its orphan
  - as alice, `throws_ok` on `SELECT public.purge_trash()` (permission denied, 42501), and on direct `SELECT` from `storage_deletions`
- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: fails at the `pks_storage_path` assertion (function missing).
- [ ] **Step 3: Write the migration** with the interfaces above. `empty_trash` gathers the caller's trashed ids, so it needs no ownership check beyond `user_id = auth.uid()`. If `auth.uid()` is null, it raises 42501.
- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: "All tests successful". `06_permanent_delete` passes with its exact expected jsonb.
- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261209000003_trash_hard_delete.sql supabase/tests/database/25_trash_hard_delete.test.sql
git commit -m "feat(db): one hard-delete path with storage queue, empty_trash and purge_trash"
```

### Task 4: Daily purge schedule

**Files:**
- Create: `supabase/migrations/20261209000004_trash_purge_schedule.sql`
- Test: `supabase/tests/database/26_trash_purge_schedule.test.sql`

**Interfaces:**
- Consumes: `public.purge_trash()` (Task 3).
- Produces: the cron job `pks-purge-trash`, schedule `0 3 * * *`, command `SELECT public.purge_trash();`.

- [ ] **Step 1: Write the test.** If `to_regnamespace('cron')` is null, `skip('pg_cron not available locally', 1)`. Otherwise:

  `is((SELECT schedule || ' ' || command FROM cron.job WHERE jobname = 'pks-purge-trash'), '0 3 * * * SELECT public.purge_trash();', 'daily purge is scheduled')`.

  Use pgTAP's `skip` inside a `CASE`, or two `SELECT`s guarded by a DO block that sets a temp result. Either pattern is fine; the test must report one passing or skipped assertion in both environments.
- [ ] **Step 2: Write the migration.** In a `DO $$ … $$` block:
  - if `pg_available_extensions` has `pg_cron`, run `CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;`
  - then unschedule any existing `pks-purge-trash` and `cron.schedule('pks-purge-trash', '0 3 * * *', 'SELECT public.purge_trash();')`
  - otherwise `RAISE NOTICE 'pg_cron not available; purge not scheduled'`

  Use dynamic `EXECUTE` for the `cron.*` calls, so the block also compiles where the `cron` schema doesn't exist.
- [ ] **Step 3: Run it locally.** Run `bash supabase/local-test/run.sh`. Expected: "All tests successful", with 26 skipped. CI's `supabase test db` must show it passing; check it on the PR run.
- [ ] **Step 4: Commit.**
```bash
git add supabase/migrations/20261209000004_trash_purge_schedule.sql supabase/tests/database/26_trash_purge_schedule.test.sql
git commit -m "feat(db): schedule the daily Trash purge with pg_cron"
```

### Task 5: Frontend reads and writes `deleted_at`

**Files:**
- Modify `frontend/src/data/database.types.ts` by hand:
  - `deleted_at: string | null` in `knowledge_objects` Row, and optional in Insert and Update
  - the same in the two SETOF `knowledge_objects` function returns (around lines 1155 and 1217)
  - the `storage_deletions` table
  - `empty_trash: { Args: never; Returns: Json }`
- Modify:
  - `src/data/createObject.ts` (optimistic row: `deleted_at: null`; keep `is_deleted: false` out)
  - `src/data/dashboard.ts`
  - `src/data/dueSoon.ts`
  - `src/data/exports.ts`, including `OBJECT_EXPORT_COLS`, which swaps `is_deleted` for `deleted_at`. JSON exports then carry `deleted_at`.
  - `src/data/objectDetail.ts`: `ObjectRow`, the check select, link-target trashed detection, the picker list
  - `src/data/objects.ts` (`LIST_COLS`)
  - `src/features/object/types.ts`
  - `src/features/object/useObjectPage.ts`
  - `src/features/object/save/queueCore.ts`
  - `src/features/object/save/saveQueue.ts`
  - `src/features/object/save/testHarness.ts`
  - `src/features/object/testUtils.tsx`
  - `src/features/object/hooks/useObjectActions.ts`
  - `src/features/objects/hooks/useDashboardBulkActions.js`
  - `e2e/smoke.e2e.ts`
  - every test file listed by `grep -rln is_deleted frontend/src frontend/e2e`
- Test: `frontend/src/test/reviewGuards.test.ts` (add a guard)

**Interfaces:**
- Consumes: the `deleted_at` column. The server sets the trash time, so clients send any non-null value.
- Produces: in `ObjectRow` (`src/data/objectDetail.ts`), `deleted_at: string | null` replaces `is_deleted: boolean`. "Is in Trash" is `row.deleted_at != null` everywhere.

- [ ] **Step 1: Write the failing guard.** In `reviewGuards.test.ts`, add `it('no frontend source reads or writes is_deleted', …)`. It scans `src/**/*.{ts,tsx,js,jsx}` with the same file-walking helper the other guards use, excludes `database.types.ts`, and expects no match for `/is_deleted/`. Test files are included, so fixtures move too.
- [ ] **Step 2: Run it and make sure it fails.** Run `cd frontend && npx vitest run src/test/reviewGuards.test.ts --maxWorkers=2`. Expected: FAIL, listing about 24 files.
- [ ] **Step 3: Replace every use.**
  - filters `.eq('is_deleted', false)` become `.is('deleted_at', null)`, and `.eq('is_deleted', true)` becomes `.not('deleted_at', 'is', null)`
  - writes `{ is_deleted: true }` become `{ deleted_at: new Date().toISOString() }`, and `{ is_deleted: false }` becomes `{ deleted_at: null }`
  - fixtures `is_deleted: false` become `deleted_at: null`, and `is_deleted: true` becomes `deleted_at: '2026-12-01T00:00:00Z'`
  - test assertions on query ops change to match: `dueSoon.test.ts` expects `['is', ['deleted_at', null]]`
  - in `e2e/smoke.e2e.ts`, `isDeleted` selects `deleted_at` and returns `data?.deleted_at != null`
- [ ] **Step 4: Run the checks.** Run `cd frontend && npx vitest run --maxWorkers=2 && npm run typecheck && npm run lint`. Expected: all pass, guard included.
- [ ] **Step 5: Commit.**
```bash
git add -A frontend/src frontend/e2e
git commit -m "refactor(frontend): read and write deleted_at instead of is_deleted"
```

### Task 6: Trash page: countdown, count, Empty trash

**Files:**
- Create: `frontend/src/lib/trashRetention.ts`, `frontend/src/lib/trashRetention.test.ts`, `frontend/src/data/trash.test.ts`
- Modify:
  - `frontend/src/constants/index.js` (add `TRASH_RETENTION_DAYS = 30`)
  - `frontend/src/data/trash.ts`
  - `frontend/src/data/keys.ts` (add `qk.trash.count()`, which is `['trash', 'count']`)
  - `frontend/src/pages/trash/deleteForever.js`
  - `frontend/src/pages/Trash.jsx`, `frontend/src/pages/Trash.test.jsx`
  - `frontend/src/features/settings/sections/ActivitySection.tsx` (labels)

**Interfaces:**
- Consumes:
  - `empty_trash()` returns `{deleted: number, files: OrphanFile[]}` (Task 3)
  - Task 5's `deleted_at` writes
- Produces:
  - `daysUntilPurge(deletedAt: string, now?: number): number`: `Math.max(0, Math.ceil((Date.parse(deletedAt) + TRASH_RETENTION_DAYS * 86_400_000 - now) / 86_400_000))`
  - `purgeLabel(days: number): string`: `0` gives `'Deletes today'`, `1` gives `'Deletes in 1 day'`, and `n` gives `` `Deletes in ${n} days` ``
  - `type TrashRow = { id: string; type: string; title: string; deleted_at: string }`
  - `useTrashList(userId)` uses keyset column `deleted_at`, ordered by `deleted_at desc, id desc`
  - `useTrashCount(userId: string | null)`: a query on `qk.trash.count()` using `select('id', { count: 'exact', head: true })` with the trash filter. It returns `number | undefined`.
  - `emptyTrash(): Promise<{ deleted: number; files: OrphanFile[] }>`
  - `type OrphanFile = { id: string; filename: string; storage_key: string | null }`
  - `removeOrphanFiles(orphans: OrphanFile[], userId: string): Promise<boolean>`: true means some files were left. `deleteObjectsForever` uses it internally.

- [ ] **Step 1: Write the failing tests.**
  - **`trashRetention.test.ts`**, with `now = Date.parse('2026-12-31T12:00:00Z')`:
    - deleted `2026-12-31T12:00:00Z` gives 30
    - `2026-12-01T13:00:00Z` (29 days 23 hours ago) gives 1
    - `2026-12-01T12:00:00Z` gives 0
    - `2026-11-01T00:00:00Z` (past due, not yet purged) gives 0 (Review Focus 5)
    - `purgeLabel` for 0, 1 and 12 gives the exact strings above
  - **`trash.test.ts`**, using the mocked `db` pattern from `dueSoon.test.ts`:
    - the list query has ops `['not', ['deleted_at','is',null]]` and orders by `deleted_at`
    - `setTrashed(ids, u, false)` sends `{ deleted_at: null }`
    - `emptyTrash` calls `rpc('empty_trash')` and returns its data
  - **`Trash.test.jsx`** additions, with rows given `deleted_at`:
    - a row deleted 18 days before the faked now shows `Deletes in 12 days`
    - the column header is `Deletes`
    - with a count of 3 and nothing selected, the description reads `3 objects · Deleted forever 30 days after they’re moved here`, and an `Empty trash` button is shown
    - clicking it opens a dialog titled `Empty trash?`, with message `This deletes all 3 objects in Trash and their attached files forever. You can’t undo this.`
    - confirming calls `emptyTrash`, then `removeOrphanFiles` with the returned files, and shows the toast `3 objects deleted forever`
    - if `removeOrphanFiles` resolves `true`, the toast `Deleted, but some attached files couldn’t be removed.` appears instead
    - with 0 objects (the empty state), there is no `Empty trash` button
    - while rows are selected, the existing selection actions replace `Empty trash`
  - **`ActivitySection`:** an entry with action `object_purged` renders `Deleted after 30 days in Trash`, and `object_delete_permanent` renders `Deleted forever`. Add these to its existing test file.
- [ ] **Step 2: Run them and make sure they fail.** Run `cd frontend && npx vitest run src/lib/trashRetention.test.ts src/data/trash.test.ts src/pages/Trash.test.jsx src/features/settings --maxWorkers=2`. Expected: FAIL.
- [ ] **Step 3: Implement the interfaces above.**
  - `Trash.jsx` shows `purgeLabel(daysUntilPurge(o.deleted_at))` in the existing `.trash-when` cell, with `title={`Moved to Trash ${formatRelativeTime(o.deleted_at)}`}`.
  - The count line goes in the existing `.trash-desc` paragraph, which shows the old text while the count is loading.
  - `Empty trash` is `<Button size="sm" variant="danger">` in `Page` `actions` when `n === 0 && count > 0`.
  - The dialog reuses the existing `ConfirmDialog` instance, with `confirm` gaining `kind: 'delete' | 'empty'`.
  - After emptying: invalidate `['trash']` (list and count) and the object lists, then focus the page heading as the existing focus logic does when no rows remain.
  - Check that `invalidateObjectLists` already invalidates the `['trash']` prefix. If it only invalidates `qk.trash.list()`, widen it to `['trash']`.
  - **No new CSS classes.** Run `npm run check:css` and confirm it is ≤ 142000.
- [ ] **Step 4: Run the checks.** Run `cd frontend && npx vitest run --maxWorkers=2 && npm run typecheck && npm run lint && npm run lint:css && npm run check:css`. Expected: all pass, and check:css reports at most 142000 bytes.
- [ ] **Step 5: Commit.**
```bash
git add frontend/src
git commit -m "feat(trash): countdown, count and Empty trash"
```

### Task 7: E2E, docs and branch verification

**Files:**
- Modify: `frontend/e2e/smoke.e2e.ts` (the test `move to trash, undo, then trash and restore`)
- Modify: `docs/plans/2026-09-26-ultimate-knowledge-base-roadmap.md` (decision 7 row)

- [ ] **Step 1: Extend the e2e test.** After `page.goto('/trash')`, assert `await expect(row).toContainText('Deletes in 30 days')` before clicking Restore. E2E runs in CI only (memory "E2E Playwright").
- [ ] **Step 2: Mark decision 7 decided.** Change the roadmap's decision 7 row to `✅ **Decided 2026-12-09: 30 days.**`, keeping the table's style.
- [ ] **Step 3: Run the full local verification.**
  - `bash supabase/local-test/run.sh`: "All tests successful"
  - `cd frontend && npx vitest run --maxWorkers=2 && npm run typecheck && npm run lint && npm run lint:css && npm run check:css && npm run build`: all pass
- [ ] **Step 4: Commit.**
```bash
git add frontend/e2e/smoke.e2e.ts docs/plans/2026-09-26-ultimate-knowledge-base-roadmap.md
git commit -m "test(e2e): Trash countdown; roadmap decision 7 decided"
```
- [ ] **Step 5: Hand off for release** (owner go-ahead needed for each step):
  1. Push the branch and open the PR.
  2. Wait for CI to be green, including `database`, which shows test 26 passing, and `e2e`.
  3. Back up prod with the PowerShell `pg_dump` recipe.
  4. Push the 4 migrations to prod.
  5. Check that `cron.job` has `pks-purge-trash`.
  6. Merge.

## Notes for part 2

- `audit_logs.actor_id` (part 2) should default to `auth.uid()`. The purge's rows then get NULL (the system), and `empty_trash` / `delete_object_permanently` rows get the caller, with no changes to this part's functions.
- `pks_audit` is the writer to reuse.
