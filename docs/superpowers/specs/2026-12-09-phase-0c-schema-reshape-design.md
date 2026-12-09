# Phase 0c: Schema reshape — design

Date: 2026-12-09. Roadmap: `docs/plans/2026-09-26-ultimate-knowledge-base-roadmap.md` (Phase 0c, decision 7, migration rules).

## Why

Today the browser writes the app's own records. It inserts notifications and audit rows itself (6 call sites), and it calls `webhook-deliver` directly. That has four problems:

- If the tab closes, a call fails or an old bundle skips a step, the record is lost or wrong.
- Anyone signed in can insert arbitrary notifications and audit rows for themselves.
- A webhook gets one attempt, with no retry and no record.
- Trash keeps items forever, and slugs are made three different ways.

Phase 0c moves these jobs onto the server. The database becomes the only author of notifications, the audit log and webhook events. Trash gets a date and empties itself. This also unblocks design boards 28 (Trash countdown and Empty trash) and 33 (webhook delivery log and Send test) from the redesign's Appendix A.

## Goals

1. **Trash.** `deleted_at` replaces `is_deleted`. Items in Trash are permanently deleted **30 days** after they were trashed (decision 7, owner accepted 2026-12-09). The Trash page shows a countdown and an Empty trash button.
2. **Server-authored records.** Triggers and RPCs write notifications and audit rows. Webhook events go into a deliveries table, and a worker sends them with retries. The client makes no writes to these tables and does not call `webhook-deliver` for events.
3. **Notifications worth having** (owner picked option B, 2026-12-09):
   - Drop the "you just created this" echoes.
   - Keep "Export completed" and the prompt-output notification.
   - Add "Reminder due", from `remind_at`. Nothing reads `remind_at` today.
4. **Live notification bell.** NotificationCenter updates through Supabase Realtime.
5. **Slugs.** A database trigger makes every slug, the same way for every create path.
6. **The audit log covers** create, Trash, restore, permanent delete and purge (one row per object, including in bulk actions), links, tags, domains, prompt runs and exports.

## Non-goals

- Activity CSV export and an actor filter in the UI (board 34). The `actor_id` column added here makes them easy later.
- Push or email delivery of notifications (decision 8, Phase 3).
- Renaming `integrations` to `webhooks`. Renaming would break old bundles, and the table already does the job.
- Using `slug` in URLs. Routes stay `/objects/:id`.
- Moving the project to the Supabase Pro plan (decision 3 is a Phase 4 concern).

## Anti-goals: these would be failures even if everything "works"

- An old bundle that is still open breaks, or shows errors, during the change (migration rule 1).
- Something in Trash is purged earlier than the user could have expected. Objects already in Trash on the migration date get a full 30 days from that date.
- During the transition, old and new clients both write and produce duplicate notifications or audit rows.
- The bell fills with noise again, for example a notification for every link or tag change.
- A webhook is delivered twice because two workers claimed the same row.

## Constraints

- **Migration rules** (roadmap): expand → migrate → contract across two releases. Every migration ships with pgTAP tests.
- **Local database tests** run on a private PG18 cluster with a Supabase shim (`supabase/local-test/run.sh`), with no Docker. That cluster has **neither `pg_cron`, `pg_net` nor `pgmq`**. CI runs the real Supabase CLI stack, which has them.
- **Storage files can't be deleted from SQL.** `delete_object_permanently` already returns the orphaned files (`{id, filename, storage_key}`) for the client to remove. An unattended purge needs a server function to do the deleting.
- **Supabase free tier:** the project pauses when idle, and scheduled jobs don't run while it is paused. Every job has to be safe to run late or catch up.
- **The client can't read `usage_counters`** (RLS with no policies). Rate limits use the existing `consume_usage` RPC on the server.
- **Exports happen entirely in the browser.** One object can be exported as md, html, docx, json or txt, or as pdf through the print dialog. Bulk export makes a ZIP of md or txt. The server cannot observe any of this. It can only be told about it.
- **Collaborators** can run prompts on shared objects and export them, and editors can change their tags and links. Today every record goes to the person who acted.

## Approaches considered

**Webhook queue**

| | How | Trade-off |
|---|---|---|
| **A. Plain table as the outbox (chosen)** | `webhook_deliveries` rows hold status, attempts and `next_attempt_at`. A worker claims rows with `FOR UPDATE SKIP LOCKED`. | No extension needed, so it can be tested on the local cluster. The same table is the delivery log the Integrations screen shows. Volume is tiny: one user, a few events a minute. |
| B. `pgmq` queue plus a separate log table | The roadmap's wording | Two stores to keep in sync. Can't be tested locally. Visibility timeouts give nothing that `SKIP LOCKED` doesn't at this volume. |
| C. A trigger calls `pg_net` per event (a "database webhook") | Fire and forget from the trigger | No retries we control, and no delivery log. Only testable in CI. |

**Who runs scheduled work**

| | How | Trade-off |
|---|---|---|
| **A. `pg_cron` runs SQL functions; `pg_net` calls one `worker` edge function for work that needs HTTP or Storage (chosen)** | Purging Trash and sending reminders are pure SQL. Webhook sending and Storage deletes go through the `worker` function. | All logic lives in plain functions that can be tested locally by calling them directly. Only the schedule itself is CI-only. |
| B. Everything in edge functions on an external cron (for example GitHub Actions) | | Another moving part, and the logic can't be tested in pgTAP. |

**Getting old clients off the INSERT policies without duplicates**

| | How | Trade-off |
|---|---|---|
| **A. In release 1, a BEFORE INSERT trigger silently discards inserts made as `authenticated`; release 2 drops the policies (chosen)** | Old bundles get a success with no row written, so there are no errors and no duplicates. | Old bundles lose their export notifications until they update, which is acceptable. |

**How the discard trigger tells the browser from the server.** It checks `current_user = 'authenticated'`, which is the database role running the INSERT. It must **not** use `auth.uid()`, `auth.role()` or the JWT claims. The server's own writers are SECURITY DEFINER functions that run inside the user's request, so the user's JWT claims are still set while they insert. Only `current_user` changes, to the function owner. A pgTAP case proves that a SECURITY DEFINER writer called by an authenticated user still gets its row in.
| B. Keep client inserts for one release beside the server's | | Every event shows up twice for a release. |
| C. Drop the policies in release 1 | | Old bundles hit RLS errors, which `logAudit` and `createNotification` swallow. That still breaks rule 1 in spirit. |

## Design

### 1. Trash: `deleted_at`, purge and the Trash page

**Columns.** Add `knowledge_objects.deleted_at timestamptz NULL`.
- Backfill: rows with `is_deleted = true` get `deleted_at = now()` at migration time. That gives them a full 30 days from the migration, which is the anti-goal above.
- Partial index: `(user_id, deleted_at) WHERE deleted_at IS NOT NULL`.

**Release 1: keep the two columns in sync.** A BEFORE INSERT/UPDATE trigger:
- If only `is_deleted` changed (an old bundle), set `deleted_at` to `now()` when trashing and to `NULL` when restoring.
- If only `deleted_at` changed (a new bundle), set `is_deleted = (deleted_at IS NOT NULL)`.
- If both changed and disagree, `deleted_at` wins.

**Rewrite every reader to use `deleted_at`.** That includes:
- every SQL function and policy that reads `is_deleted` (11 migrations reference it)
- the shared-object guard (owner-only delete and restore)
- the frontend data layer (about 14 files)
- `LIST_COLS` and `OBJECT_EXPORT_COLS`

Partial indexes filtered on `is_deleted` are recreated with `WHERE deleted_at IS NULL`:
- from the baseline: `due_at`, `last_viewed` and `status`
- from `20260927000008_rls_and_index_hygiene.sql`: the two `WHERE NOT is_deleted` indexes

`idx_knowledge_objects_is_deleted` was already dropped by that migration, so there is nothing to recreate for it.

**Touch trigger.** Trashing and restoring keep bumping `revision`, as `is_deleted` changes do today. `reminder_notified_at` (§3) is added to `touch_knowledge_object`'s ignored columns. Without that, stamping a reminder would raise a conflict in an open editor and move the object to the top of recent lists.

**Release 2 (contract).** Drop the sync trigger and `is_deleted`.

**Purge.**
- `purge_trash(p_limit int DEFAULT 500)` is SECURITY DEFINER and not executable by `authenticated`. It picks objects where `deleted_at < now() - interval '30 days'` and does three things for each:
  - It moves the files only that object uses into `storage_deletions (id, bucket, path, enqueued_at, attempts, last_error)`. The orphan rule is the same as in `delete_object_permanently`.
  - It writes an `object_purged` audit row. The actor is NULL, meaning the system.
  - It deletes the object.
- It returns the count. It catches up in batches, so a paused project is fine.
- `pg_cron` runs it daily at 03:00 UTC. Part 1 adds `pg_cron` and this schedule only. Web calls (`pg_net`), Vault and the worker arrive in part 3.
- The payload of the `object_purged` row includes the title, because the object no longer exists afterwards.
- **No purge can happen until 30 days after part 1 reaches prod**, because everything already in Trash gets `deleted_at = now()`. Until the worker exists (part 3), purged objects' files simply wait in `storage_deletions`. That is harmless and cleared on the worker's first run.

**Storage path.** The path enqueued for an orphan is `storage_key`, or, when that is NULL, the client's fallback from `getStoragePath` in `frontend/src/lib/storage`: `user_id || '/' || file_id || '/' || filename`. Any `/` or `\` in the filename becomes `_`, and a missing filename becomes `file`. A SQL helper mirrors this exactly, with a pgTAP case for the NULL key.

**`delete_object_permanently`** also enqueues its orphans into `storage_deletions`. It keeps returning `{id, filename, storage_key}` as it does today, so old bundles still delete the files right away. Deleting an object that is already gone from Storage is harmless.

**`empty_trash()`** is a new RPC for the caller's own objects. It is a loop of the same per-object work, with one audit row per object. It returns the count and the orphaned files, in the same `{id, filename, storage_key}` shape as `delete_object_permanently`.

**Who deletes the files.** For "Delete forever" and Empty trash, the client keeps deleting the returned orphans from Storage itself, as `deleteForever.js` does today, so files go immediately. The queued `storage_deletions` rows are the backstop: the worker removes whatever is left, and a file that is already gone counts as done. Unattended purges rely on the worker alone.

**Trash page.**
- Each row shows "Deletes in N days", from `deleted_at`.
- An "Empty trash" button asks for confirmation through the existing Dialog, then calls `empty_trash`.
- The header shows a count.
- `TrashRow` gains `deleted_at` and sorts by it, newest first.

### 2. Server-authored audit log

**Columns.** `audit_logs` gains `actor_id uuid NULL`, the user who acted, set from `auth.uid()`. NULL means the system (cron or purge).

**Whose log a row goes in** (`user_id`). *My call:* actions go where they go today; changes to an object's structure go to its owner.

| Kind of event | `user_id` | Webhooks fire for |
|---|---|---|
| Things a person does with an object: prompt run, export | the **actor**, as today | the actor's integrations |
| Things that happen to an object: create, Trash, restore, delete, purge, link, tag, domain | the **object owner**, with the collaborator in `actor_id` | the owner's (only `object.created` fires, and only the owner creates objects) |

Webhooks never send one user's activity to another user's endpoints. `record_export` writes to the caller, even when the objects belong to several owners.

**Writers.** All are SECURITY DEFINER helpers called from AFTER triggers.

| Event | Source | action |
|---|---|---|
| Object created | INSERT on `knowledge_objects` | `object_create` (payload: title, type; for a duplicate, `duplicated_from` if the client passes it, see below) |
| Moved to Trash / restored | `deleted_at` NULL ↔ not NULL | `object_delete` / `object_restore` |
| Permanently deleted | `delete_object_permanently`, `empty_trash` | `object_delete_permanent` |
| Purged | `purge_trash` | `object_purged` |
| Link added / removed | INSERT / DELETE on `link_edges` | `link_add` / `link_remove` |
| Tag added / removed | INSERT / DELETE on `knowledge_object_tags` | `tag_add` / `tag_remove` |
| Domain added / removed | INSERT / DELETE on `knowledge_object_domains` | `domain_add` / `domain_remove` |
| Prompt run | INSERT on `prompt_runs` with `status = 'completed'` | `prompt_run` (one row per completed run) |
| Prompt output saved as object | the object INSERT trigger | `object_create`. There is no second `prompt_run` row; today the client writes one (`useRunPrompt.ts:277`), and that call is removed. |
| Export | `record_export` RPC (§4) | `export_run` |

Rules for these writers:
- **Bulk actions** write one row per object. Row-level triggers do this on their own.
- **Cascades:** when a link, tag or domain row is deleted because an object is being deleted, there is no `*_remove` row. The trigger checks whether the parent object still exists. For a link it checks **both** ends: if either `from_object_id` or `to_object_id` is gone, no row is written.
- **Accepted noise** (*my call*, owner agreed 2026-12-09):
  - Creating an object with tags writes `object_create` plus one `tag_add` or `domain_add` per tag or domain, because the client adds them in separate requests.
  - Deleting a tag or domain in Settings writes one `*_remove` per object that had it.
  - Folding these together would need a time-window rule, which isn't worth it.
- **Content edits** are not audited. The versions table already covers them, and today's client doesn't log `object_update` either.
- **Payloads** stay small. Keep the current `sanitizePayload` limits (20 keys, strings up to 500 characters) as a SQL helper.

**`duplicated_from`.** Duplicate today logs `duplicated_from`. The insert trigger can't see where a duplicate came from. *My call:* drop that field rather than add a column. Activity shows "Created" for a duplicate.

**ActivitySection** gains labels for the new actions.

### 3. Server-authored notifications

The notification types from here on:

| type | When | Written by |
|---|---|---|
| `export_completed` | The client reports an export (§4) | `record_export` |
| `prompt_saved` | A prompt output is saved as a new object | `save_prompt_output_as_object` |
| `reminder_due` | An object's `remind_at` has passed | `send_due_reminders()` on a schedule |
| `webhook_failing` | A webhook delivery gave up after its last retry (§5) | The worker's finish RPC |

**Dropped:**
- `object_created` ("Quick capture" and "Object created"), which echoed what you had just done.
- The "Prompt run saved" notification from the Save run button. That button changes nothing on the server, because the run row already exists. *My call*, a refinement of option B: the prompt notification fires only when the output becomes a new object, which is the case where something was created.

**Reminders.**
- Add `knowledge_objects.reminder_notified_at timestamptz NULL`. A trigger clears it whenever `remind_at` changes.
- `send_due_reminders()` runs every minute from `pg_cron`. It selects objects where all of these hold:
  - `remind_at <= now()`
  - `remind_at > now() - interval '7 days'`, so a long pause doesn't produce a flood of stale reminders
  - `reminder_notified_at IS NULL`
  - `deleted_at IS NULL`
- For each, it inserts one notification for the owner, with the title and a link to the object, and stamps `reminder_notified_at`. It is idempotent.

**Realtime.**
- Add `notifications` to the `supabase_realtime` publication. The local shim creates that publication if it is missing.
- NotificationCenter subscribes to `postgres_changes` INSERTs filtered by `user_id=eq.<uid>`. Each event invalidates the unread-count and list queries.
- The subscription is set up once in the shell and torn down on sign-out.
- If Realtime fails, it falls back to refetching on focus, which is today's behaviour.

### 4. `record_export` RPC

`record_export(p_object_ids uuid[], p_format text)` is SECURITY DEFINER.
- **Checks:**
  - every id must be an object the caller can read (owned or shared), checked with one set query
  - the format must be one of: `md`, `html`, `pdf`, `docx`, `json`, `txt`
  - 1 to 10,000 ids. Bulk "All matching current filters" has no cap today, and one call per export keeps one notification per export.
- **Rate limit:** `consume_usage(scope 'record_export', 60 per minute)`.
- **Writes:**
  - one `export_run` audit row per call. Payload: format, object count, and the object id when there is exactly one.
  - one `export_completed` notification
  - enqueues `export.completed` webhooks (§5). For a bundle, the webhook payload carries `objectIds` only when there are 500 or fewer, and always carries `count`.
- **PDF keeps today's exception:** the print dialog may be cancelled, so `pdf` writes the audit row only, with no notification and no webhook (as `useObjectExport.ts` does today).

This is still the client's claim, but the server writes and validates it. The client calls it after a successful download, from `useObjectExport` and the bulk ZIP export.

### 5. Webhook outbox and worker

**Table.** `webhook_deliveries`:

| Column | Notes |
|---|---|
| `id` | |
| `user_id` | |
| `integration_id` | FK, `ON DELETE CASCADE` |
| `event` | |
| `payload jsonb` | |
| `status` | `pending` / `delivering` / `delivered` / `failed` / `cancelled` |
| `attempts int` | |
| `next_attempt_at` | |
| `claimed_at` | |
| `last_status int` | |
| `last_error text` | |
| `created_at` | |
| `delivered_at` | |

- RLS: the owner can SELECT. No client writes.
- Index: `(status, next_attempt_at)`.
- Retention: delivered rows older than 30 days are deleted by the daily cron job.

**Enqueue.** `enqueue_webhook_event(p_user_id, p_event, p_payload)` is SECURITY DEFINER and internal.
- It inserts one row per **enabled** webhook integration of that user whose `config.events` is empty or contains the event, deduped by URL (same rule as today).
- Callers:
  - `object.created`: the object INSERT trigger. That includes an object created by Save as object.
  - `prompt_run.completed`: the `prompt_runs` INSERT trigger, when `status = 'completed'`, once per run. `save_prompt_output_as_object` enqueues nothing itself.
  - `export.completed`: `record_export`
- **When `prompt_run.completed` fires changes.** Today it fires when the user clicks Save run or Save as object. From now on it fires when a run completes, whether or not the output is kept. This matches the event's name, and the server can't see the Save run click. *My call*, and a behaviour change for receivers. `createdObjectId` is no longer sent; receivers get `object.created` for the new object.
- **Payload shapes otherwise stay as they are today:**
  - `object.created`: `{objectId, title, type}`
  - `prompt_run.completed`: `{objectId, objectTitle, promptTemplateId}`
  - `export.completed`: `{objectId, title, format}` for one object, or `{count, format, objectIds?}` for a bundle (new)

**`prompt_runs` becomes server-only** (part 2). `run-prompt` inserts its run row with the service-role client, and the `authenticated` INSERT policy on `prompt_runs` is dropped. No client inserts runs; that stopped in −1B. Otherwise any signed-in user could insert a fake `completed` row over REST and trigger audit rows and webhooks.

Today the dropped policy also checks two things, and `run-prompt` must now check both itself before the service-role insert:
- **Read access to the object.** This is already covered: `run-prompt` loads the object with the user's client (RLS), and gets a 404 without access.
- **Template ownership.** When `promptTemplateId` is given, it must be a `prompt_templates` row with `user_id` equal to the caller. If not, the run is recorded with `prompt_template_id = NULL`, which matches today's fallback for a bad template id.

`user_id` on the inserted row is set to the verified caller's id, never taken from the request.

**Worker.**
- A new edge function `worker` with two tasks, `webhooks` and `storage`.
- **Authentication.**
  - The worker is deployed with `verify_jwt = false` (`[functions.worker]` in `supabase/config.toml`). Otherwise the Supabase gateway rejects the scheduled call, which carries no user JWT, before it reaches the function.
  - It accepts only requests whose `x-pks-worker-secret` header matches its `PKS_WORKER_SECRET` environment setting, compared in constant time. Everything else gets a 401.
  - A function can't read Vault, so the same value is stored twice: as the function secret (`supabase secrets set`) and as the Vault secret `pks_worker_secret`, which the cron SQL reads to build the request.
- **`webhooks` task:**
  - Claim up to 50 due rows through `claim_webhook_deliveries(p_limit)`. That RPC is service role only and uses `FOR UPDATE SKIP LOCKED`; it sets `status = 'delivering'`, `claimed_at = now()` and `attempts + 1`, and reclaims rows stuck in `delivering` for more than 5 minutes.
  - **Read the integration's current settings when sending**, not the ones in force when the event was queued: `enabled`, `config.url` and `webhook_secret`.
    - If the integration is disabled, the row becomes `cancelled` and is not sent.
    - If it no longer subscribes to the event (its `config.events` changed), the row is also `cancelled`. `ping` is exempt.
    - Deleting the integration removes its rows (FK cascade).
    - So turning a webhook off stops its retries within a minute.
  - Send each row with the existing `lib.ts` code (URL allow-list, public-IP check, v1 signature plus legacy signature, 10-second timeout, no redirects).
  - Report each result through `finish_webhook_delivery(p_id, p_status, p_error)`.
- **Retry schedule.** A 2xx response means delivered. Any other result is retried after 1 minute, 5 minutes, 30 minutes, 2 hours and 12 hours.
- **Giving up.** After the 6th failed attempt the row becomes `failed`, and `finish_webhook_delivery` writes a `webhook_failing` notification. It writes at most one per integration per 24 hours.
- **`storage` task:** delete up to 100 `storage_deletions` rows through the Storage API (service role). A row is removed on success or on "not found"; otherwise `attempts` goes up. A row with 10 or more attempts is left for manual inspection.

**Schedules** (migration, Supabase only):

| Added in | When | What runs |
|---|---|---|
| part 1 | daily | `purge_trash()` |
| part 2 | every minute | `send_due_reminders()` (pure SQL, no web call) |
| part 3 | every minute | a `pg_net` POST to `worker?task=webhooks`, **only if** a `webhook_deliveries` row is due. That means `pending` with `next_attempt_at <= now()`, or `delivering` with a stale claim. An idle minute costs no function call. |
| part 3 | daily | delivery retention, then a POST to `worker?task=storage`, only if `storage_deletions` has rows |

The worker URL and secret come from Vault. Their names are `pks_worker_url` and `pks_worker_secret`, and both are set by hand at rollout.

**Latency.** A webhook leaves up to about 60 seconds after its event. *My call:* acceptable for this app. A builder could add an immediate `pg_net` kick at enqueue time later.

**`webhook-deliver` (existing function).**
- In release 1, a call with a user JWT returns `202 {delivered: 0, total: 0, deprecated: true}` and does nothing. Old bundles see no error, and the server already enqueued the real event.
- Its `lib.ts` moves to `_shared/webhook.ts` for the worker.
- Release 2 deletes the function.

**Integrations screen** (board 33, partial):
- Each webhook card shows its last 20 deliveries (time, event, status, HTTP code, error).
- "Send test" calls `send_test_webhook(p_integration_id)`. That RPC is owner only, rate-limited to 10 per minute, and enqueues a `ping` event for that one integration.
- `WEBHOOK_EVENTS` stays the list users can subscribe to. `ping` is not subscribable.

### 6. Slugs

A BEFORE INSERT OR UPDATE OF title, slug trigger on `knowledge_objects`. It also fires on `slug`, so a client can't set a slug by sending one without a title. The trigger:
- It sets `NEW.slug := pks_slugify(NEW.title) || '-' || left(NEW.id::text, 8)`, or `'untitled-' || left(id, 8)` when the title slugifies to nothing.
- Whatever slug the client sent is ignored. Old bundles still send one, and it gets overwritten.
- `pks_slugify` mirrors `frontend/src/lib/slugify.js` exactly. Its test cases come from `frontend/src/lib/objectForm.test.js` (`slugForTitle`). The rules:
  - lower-case
  - strip `[^a-z0-9\s-]`
  - whitespace becomes `-`
  - collapse repeated `-`
  - trim `-` from the ends
  - cut to 120 characters
- If the result clashes with the unique index `(user_id, slug)`, append 4 more characters of the id.

**The title-change rule changes.** The slug follows the title whoever renames the object. Today the shared guard keeps the owner's slug for non-owners; that branch goes, because slugs aren't user-facing. *My call.*

**Backfill.** Rows with a NULL or empty slug get one. Other existing slugs are not rewritten by the migration. They do get rewritten in the new format the next time a save includes the title, which the save queue's patches usually do. That covers the New object page's old timestamp-style slugs too. It is harmless, because nothing links by slug.

**Client.** Stop computing or sending `slug`. Remove `slugify` use from `ObjectNew` and `slugForTitle` from the save queue. `slugify.js` is deleted if nothing else uses it.

### 7. Client changes (release 1)

- **Remove** `lib/audit.js`, `lib/notifications.js` and `lib/webhooks.js`, and all their call sites (QuickCaptureForm, ObjectNew, useObjectActions, useObjectExport, useRunPrompt, useDashboardBulkActions).
- **Add** `recordExport(ids, format)` in `data/`. Call it after a successful export. A failure is logged and doesn't block the download.
- **Read and write `deleted_at`** everywhere the client used `is_deleted`, including the save queue and the bulk actions.
- **NotificationCenter:** add the Realtime subscription and render the new types, each with its own icon and link target.
- **Guard test.** A source-scan test fails if `frontend/src` (tests excluded) contains any of:
  - `.from('notifications').insert`
  - `.from('audit_logs')` followed by a write
  - `functions.invoke('webhook-deliver'`

  This follows the existing `reviewGuards.test.ts` pattern.
- **Ordering between parts.** Part 2 removes the audit and notification calls. It **keeps** `deliverWebhookEvent` and its call sites, so webhooks don't go dark if part 2 reaches prod before part 3. Part 2's `record_export` doesn't enqueue webhooks yet. Part 3 removes `lib/webhooks.js`, adds the enqueue calls, and adds the `webhook-deliver` clause to the guard test.

## Releases

| Release | Contains |
|---|---|
| **R1, expand** (parts 1–3 below, merged in order; each is its own PR) | New columns and tables. Sync trigger. Server writers. Discard triggers on client inserts into `audit_logs` and `notifications`. `webhook-deliver` made a no-op. Worker and schedules. New client. |
| **R2, contract** (at least 7 days after the last R1 part reaches prod, and after the UpdatePrompt has had a chance to reach open tabs) | Drop `is_deleted` and the sync trigger. Drop the client INSERT policies and the discard triggers. Delete the `webhook-deliver` function. Limit notifications to reading and marking read, using **column privileges**, because RLS can't restrict columns: replace the "manage own" policy with SELECT and UPDATE policies scoped to the owner, then `REVOKE INSERT, UPDATE, DELETE ON notifications FROM authenticated` and `GRANT UPDATE (read_at) ON notifications TO authenticated`. |

`min_client_version` is not needed: every R1 change is backward compatible, by design.

**Deploy order for every part.** No CI job deploys migrations or edge functions; they are pushed by hand. Vercel deploys the frontend as soon as a PR merges to main. So each part ships in this order:
1. CI green on the PR.
2. Back up prod with the PowerShell `pg_dump` recipe.
3. Push the part's migrations to prod.
4. Deploy its edge functions and set any secrets.
5. Merge.

The migrations are backward compatible, so the old frontend runs fine against the new schema in between. The reverse is not true: the new frontend reads `deleted_at`, `actor_id` and so on.

## Suggested parts (one PR each)

1. **Trash.** `deleted_at` plus the sync trigger, reader rewrite, `storage_deletions`, `purge_trash`, `empty_trash`, `pg_cron` and the daily purge schedule, and the Trash page. No `pg_net`, Vault or worker.
2. **Records.** `actor_id`, the audit triggers, the notification types, reminders and their every-minute schedule, `record_export`, the slug trigger, the discard triggers, `prompt_runs` server-only, client audit and notification call-site removal plus the guard test (without the webhook clause), and Realtime in the bell.
3. **Webhooks and the worker.** `pg_net`, the Vault secrets, the `worker` function (`verify_jwt = false`, both tasks), `webhook_deliveries`, enqueue, the claim and finish RPCs, the conditional schedules, `webhook-deliver` made a no-op, the delivery log, and Send test.
4. **Contract (R2).**

**CSS budget.** The limit is 142,000 bytes in `frontend/css-budget.json`, and main is at 141,875, so there are 125 bytes of headroom. Each part's new styles (Trash countdown and Empty trash in part 1; new notification rows in part 2; the delivery log and Send test in part 3) must **net out within that part**, by reusing existing primitives (`Card`, `ui-table`, `Badge`, `Page` header actions) and cutting styles they replace. Raising the limit needs the owner's approval for that part; the plan doesn't assume one.

Parts 2 and 3 both touch the object INSERT trigger; part 3 adds the enqueue call to it.

## Testing

- **pgTAP, local and CI.** Coverage for:
  - the sync trigger in both directions
  - the purge boundary (29 days 23 hours kept, 30 days 1 minute purged)
  - orphan-file enqueue
  - `empty_trash` RLS
  - every audit trigger, including bulk updates and the cascade skip
  - reminder idempotency, the reset on change and the 7-day window
  - `record_export` validation and rate limit
  - enqueue matching and URL dedupe
  - claims: a claimed row isn't returned by a second claim, stale claims are reclaimed, and disabled or unsubscribed integrations become `cancelled`. True concurrency can't be shown in a single pgTAP session; use `dblink` for a second connection if it's available in both local and CI, otherwise rely on the sequential test plus `SKIP LOCKED` in review.
  - the discard trigger lets a SECURITY DEFINER writer through when called as `authenticated`
  - `run-prompt` (Deno test): a template owned by someone else is recorded as `prompt_template_id = NULL`
  - the retry schedule and give-up notification
  - the slug trigger against the cases in `objectForm.test.js`
  - the discard triggers
  - R2's policy matrix
- **Not runnable locally:** `pg_cron` and `pg_net` don't exist on the local cluster. The schedule migration checks `pg_available_extensions` and skips itself there; the functions it schedules are tested by calling them directly. CI's `database` job checks that the jobs exist in `cron.job`.
- **Worker:** Deno unit tests for its task routing and secret check. Signature and URL checks keep their existing `lib.test.ts`.
- **Frontend:** vitest for the Trash countdown and Empty trash, the delivery log, Send test, the bell's Realtime invalidation (mocked channel), the new notification renderers, the guard test, and `recordExport` calls.
- **E2E:** one Playwright test: trash an object, see "Deletes in 30 days", restore it.

## Exit criteria (from the roadmap, made checkable)

- The guard test passes. After R2, pgTAP shows `authenticated` cannot INSERT into `notifications` or `audit_logs`, and cannot write `webhook_deliveries`.
- pgTAP shows audit rows for:
  - a bulk Trash and bulk restore of 3 objects (3 rows each)
  - a link add and remove
  - a tag add and remove
- In prod, after rollout:
  - a reminder set 2 minutes ahead arrives in the bell without a reload
  - a webhook to a test endpoint is delivered and appears in the delivery log
  - a failing endpoint produces `webhook_failing` after the last retry. This can be checked with a shortened schedule in a test, not by waiting 15 hours.

## Rollout notes

- Part 1: a migration enables `pg_cron`.
- Part 3, before its migrations are pushed:
  - Generate one random secret.
  - Run `supabase secrets set PKS_WORKER_SECRET=…`.
  - Create the Vault secrets `pks_worker_url` (the worker's URL) and `pks_worker_secret` (the same value).
  - Deploy `worker`.
  - A migration then enables `pg_net` and adds the schedules.
- Every part follows the deploy order under Releases. Production migrations follow the existing PowerShell `pg_dump` backup recipe (memory: Phase 0a1 rollout).
- Record decision 7 as decided (30 days, 2026-12-09) in the roadmap's decisions table.

## Left to the builder

- Trigger and function names, file layout, migration split within each part.
- Exact icons and copy for the new notification types and Activity labels. Follow the glossary: "Move to Trash", "Notifications".
- Whether the Trash count comes from a count query or the list.
- Batch sizes and timeouts within the limits above.
