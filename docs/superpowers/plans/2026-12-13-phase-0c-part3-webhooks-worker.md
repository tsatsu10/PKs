# Phase 0c Part 3: Webhooks and the Worker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The database queues every webhook event in `webhook_deliveries`, and a scheduled `worker` edge function sends them with retries and removes queued Storage files. The client stops calling `webhook-deliver`, and the Integrations screen gains a delivery log and "Send test".

**Architecture:**
- **Outbox.** `enqueue_webhook_event` inserts one row per matching, enabled webhook (deduped by URL). Triggers call it for `object.created` and `prompt_run.completed`, and `record_export` calls it for `export.completed`.
- **Worker.** `pg_cron` calls `pks_kick_worker(task)` every minute (webhooks) and daily (storage). That function POSTs to the `worker` function through `pg_net` only when there is work, reading the URL and secret from Vault. The worker claims rows through service-role RPCs, sends them with the existing signing and SSRF code (moved to `_shared/webhook.ts`), and reports each result back. The retry schedule and the give-up notification live in SQL, where pgTAP tests them.
- **Old bundles.** `webhook-deliver` answers `202 {delivered: 0, total: 0, deprecated: true}` and does nothing, because the server already queued the event.

**Tech Stack:**
- Postgres (Supabase), pgTAP, `pg_cron`, `pg_net`, Vault
- Deno edge functions `worker` and `webhook-deliver`
- React 19 + TanStack Query, vitest

**Spec:** `docs/superpowers/specs/2026-12-09-phase-0c-schema-reshape-design.md`: §5 (Webhook outbox and worker), §3 (`webhook_failing`), §4 (the `export.completed` enqueue), §7 (the part 3 ordering note and the guard test), Releases, Suggested parts (part 3), CSS budget, Testing, Exit criteria, Rollout notes.

## Global Constraints

- **Backward compatibility** (migration rule 1). An old bundle that is still open must keep working with no visible errors. It may still call `webhook-deliver`.
- **Events and payloads**, unchanged from today except where noted:
  - `object.created`: `{objectId, title, type}`
  - `prompt_run.completed`: `{objectId, objectTitle, promptTemplateId}`. It fires once per completed run, whether or not the output is kept. `createdObjectId` is no longer sent.
  - `export.completed`: `{objectId, title, format}` for one object, or `{count, format, objectIds?}` for a bundle. `objectIds` is included only when there are 500 or fewer. Never for `pdf`.
  - `ping`: `{integrationId, message: 'This is a test event from PKS.'}`. Not subscribable; only `send_test_webhook` creates it.
- **Request body sent to receivers:** `{event, payload, timestamp}`, as today. Headers as today (`Content-Type`, `User-Agent: PKS-Webhook/1.1`, `X-PKS-Event`, `X-PKS-Timestamp`, and with a secret `X-PKS-Signature-256: v1=<hex>` plus the legacy `X-PKS-Signature`). New: `X-PKS-Delivery: <delivery id>`, the same on every retry, so a receiver can drop repeats.
- **Matching:** an integration receives an event when `type = 'webhook'`, `enabled`, `config.url` is a non-empty string, and `config.events` matches. Read `coalesce(config, '{}')`, because `config` is nullable and client-written. `events` matches when `jsonb_typeof(config->'events') <> 'array'` (missing, null, a string, an object: all count as "all events", as today's JS does), when the array is empty, or when it contains the event. Matches are deduped by `pks_webhook_url_key(config.url)`, keeping the oldest integration (`created_at`, then `id`).
- **A webhook problem never blocks a user's write.** Every enqueue call from a trigger or from `record_export` sits in `BEGIN … EXCEPTION WHEN others THEN RAISE WARNING … END`, so a bad integration row loses at most that event, never the object, the run row or the export record.
- **Statuses:** `pending`, `delivering`, `delivered`, `failed`, `cancelled`.
- **Attempts:** at most 6 for events, 1 for `ping`. `attempts` counts claims. After failed attempt *n* (1–5) the row waits **1 minute, 5 minutes, 30 minutes, 2 hours, 12 hours**. A claim older than **5 minutes** is stale and can be reclaimed.
- **Batch sizes:** 50 deliveries and 100 Storage rows per worker run. Storage rows with `attempts >= 10` are left for manual inspection.
- **`webhook_failing`:** written when an event row (not `ping`) becomes `failed`. At most one per integration per 24 hours. `related_type = 'integration'`, `related_id` = the integration id. It links to `/settings/integrations`.
- **Rate limit:** `send_test_webhook` uses `consume_usage(uid, 'send_test_webhook', 10, 60)`.
- **Retention:** `delivered` rows older than 30 days are deleted daily.
- **Worker secret:** header `x-pks-worker-secret`, env `PKS_WORKER_SECRET`, Vault secrets `pks_worker_url` and `pks_worker_secret`. The worker runs with `verify_jwt = false`.
- **Tests with migrations.** Every migration ships with pgTAP tests in `supabase/tests/database/`. Run them locally with `bash supabase/local-test/run.sh` (start the cluster first; see memory "PKS local DB tests"), and in CI with `supabase test db`. The local cluster has no `pg_cron`, `pg_net` or Vault.
- **vitest** runs locally with `--maxWorkers=2`.
- **Deno:** `deno test --config supabase/functions/deno.json --allow-env supabase/functions` (no `--allow-net`).
- **CSS.** No new styles: the delivery log uses `AdaptiveDialog`, `ui-table` and `Badge`. `npm run check:css` must pass with `maxBytes: 142000` unchanged.

## Review Focus

1. **A webhook row with odd `config`**: `config` NULL, or `events` a string, null or an object (the client writes `config`). Expected: creating an object, recording a run and exporting all still succeed; such a webhook counts as subscribed to all events. Test in Task 1.
2. **A webhook is turned off or deleted while its events wait for a retry.** Expected: within one claim, its rows become `cancelled` (turned off, or no longer subscribed) or disappear (deleted, by FK cascade), and nothing is sent. Turning it back on does not resurrect cancelled rows. Test in Task 2.
3. **Two webhooks point at the same URL, written differently** (`https://Hooks.example.com/x/` and `https://hooks.example.com/x`). Expected: one delivery row per event. Test in Task 1.
4. **The worker dies mid-send**, leaving a row in `delivering`. Expected: it is reclaimed after 5 minutes. When that worker's late report arrives after the reclaim, it is ignored, because it names an older attempt. A row stuck in `delivering` on its last attempt becomes `failed` instead of being retried forever. Tests in Task 2.
5. **An endpoint is down while a burst of events is queued** (a bulk create). Expected: each event gives up after its 6th attempt, and the user gets one `webhook_failing` notification per webhook per 24 hours, even though the worker finishes those rows in parallel transactions. An advisory lock per integration makes the check-then-insert safe. Test in Task 2 (sequential; the lock is checked in review).

---

## File structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261213000001_webhook_outbox.sql` | `webhook_deliveries`, `pks_webhook_url_key`, `enqueue_webhook_event`, the object and prompt-run enqueue triggers, `record_export` redefined to enqueue |
| `supabase/migrations/20261213000002_webhook_worker_rpcs.sql` | Claim and finish RPCs, Storage RPCs, retention, `pks_kick_worker`, `send_test_webhook` |
| `supabase/migrations/20261213000003_worker_schedule.sql` | `pg_net`, and the two `pg_cron` jobs (skipped without `pg_cron`) |
| `supabase/tests/database/33_webhook_outbox.test.sql` … `35_worker_schedule.test.sql` | One pgTAP file per migration |
| `supabase/functions/_shared/webhook.ts` (+ `.test.ts`) | Moved from `webhook-deliver/lib.ts`: SSRF guards, signing, URL normalising |
| `supabase/functions/webhook-deliver/index.ts` | Deprecated no-op |
| `supabase/functions/worker/{index,handler,lib,webhooks,storage}.ts` (+ tests) | The worker |
| `supabase/config.toml`, `.github/workflows/ci.yml` | `[functions.worker]`; `deno check` the worker |
| `frontend/src/lib/webhooks.js` and its 5 call sites | Removed |
| `frontend/src/test/recordsGuard.test.ts` | Adds the `webhook-deliver` clause |
| `frontend/src/data/webhookDeliveries.ts` (+ test), `data/keys.ts`, `data/database.types.ts` | Delivery log query and `sendTestWebhook` |
| `frontend/src/features/settings/sections/IntegrationsSection.tsx` (+ test) | "Send test" and "Delivery log" |
| `frontend/src/features/shell/NotificationRow.tsx`, `frontend/src/pages/Notifications.jsx` | `webhook_failing` icon and link |

---

### Task 1: Outbox table, enqueue, and the enqueue triggers

**Files:**
- Create: `supabase/migrations/20261213000001_webhook_outbox.sql`
- Test: `supabase/tests/database/33_webhook_outbox.test.sql`

**Interfaces:**
- Consumes: `record_export` (`20261210000005_record_export.sql`), which is redefined here with the enqueue added and nothing else changed.
- Produces:
  - **Table `public.webhook_deliveries`:**

    | Column | Type |
    |---|---|
    | `id` | `uuid PK DEFAULT gen_random_uuid()` |
    | `user_id` | `uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE` |
    | `integration_id` | `uuid NOT NULL REFERENCES integrations ON DELETE CASCADE` |
    | `event` | `text NOT NULL` |
    | `payload` | `jsonb NOT NULL DEFAULT '{}'` |
    | `status` | `text NOT NULL DEFAULT 'pending'`, CHECK in the 5 statuses |
    | `attempts` | `int NOT NULL DEFAULT 0` |
    | `next_attempt_at` | `timestamptz NOT NULL DEFAULT now()` |
    | `claimed_at`, `delivered_at` | `timestamptz` |
    | `last_status` | `int` |
    | `last_error` | `text` |
    | `created_at` | `timestamptz NOT NULL DEFAULT now()` |

    - RLS on. One policy: owner SELECT (`user_id = auth.uid()`). `REVOKE INSERT, UPDATE, DELETE` from `anon, authenticated`.
    - Indexes: `(status, next_attempt_at)` and `(integration_id, created_at DESC)` for the log.
  - **`public.pks_webhook_url_key(p_url text) RETURNS text`**, IMMUTABLE. It mirrors `normalizeWebhookUrl` in `_shared/webhook.ts`: lower-case scheme and host, drop a `:443` port with `https` (`:80` with `http`), drop the fragment, strip trailing `/` from a path longer than `/`, give an empty path `/`, and sort query parameters by name with `ORDER BY name COLLATE "C", ordinality` (JS sorts by code unit; equal names keep their order). Input that doesn't parse as `scheme://host…` comes back unchanged. **It must never normalise more than JS does**: JS also drops userinfo, resolves `..`, re-encodes the query and punycodes hosts, and SQL skipping those only means a missed dedupe, while normalising something JS keeps would merge two different endpoints.
  - **`public.enqueue_webhook_event(p_user_id uuid, p_event text, p_payload jsonb) RETURNS int`**: SECURITY DEFINER, revoked from `PUBLIC, anon, authenticated`. It inserts one `pending` row per matching integration (Global Constraints) and returns the count.
  - **Triggers** (functions SECURITY DEFINER, `SET search_path = public`, revoked from clients):
    - `trg_knowledge_objects_webhook_insert`, AFTER INSERT on `knowledge_objects`: `object.created` to `NEW.user_id`.
    - `trg_prompt_runs_webhook`, AFTER INSERT on `prompt_runs`, `WHEN (NEW.status = 'completed')`: `prompt_run.completed` to `NEW.user_id`, with `objectTitle` read from the object.
  - **`record_export`**: after its notification, unless `p_format = 'pdf'`, it calls `enqueue_webhook_event(v_uid, 'export.completed', …)` with the payload from Global Constraints. `objectIds` holds the distinct ids.

- [ ] **Step 1: Write the failing test** `33_webhook_outbox.test.sql`. Set up alice with webhooks as postgres. Assertions:
  - **`pks_webhook_url_key`** (the same table as Task 4's Deno test):

    | Input | Key |
    |---|---|
    | `'https://Hooks.Example.com/x/'` | `'https://hooks.example.com/x'` |
    | `'https://hooks.example.com/x?b=2&a=1'` | `'https://hooks.example.com/x?a=1&b=2'` |
    | `'https://hooks.example.com/x?b=1&a=2&b=0'` | `'https://hooks.example.com/x?a=2&b=1&b=0'` |
    | `'https://hooks.example.com/x#frag'` | `'https://hooks.example.com/x'` |
    | `'https://hooks.example.com'` | `'https://hooks.example.com/'` |
    | `'https://hooks.example.com:443/x'` | `'https://hooks.example.com/x'` |
    | `'https://hooks.example.com:8443/x'` | `'https://hooks.example.com:8443/x'` |
    | `'https://hooks.example.com/x?B=1&a=2'` | `'https://hooks.example.com/x?B=1&a=2'` |
    | `'not a url'` | `'not a url'` |

  - **Matching:** alice has webhooks A (all events, `events: []`), B (`events: ['export.completed']`), C (disabled), D (`type = 'generic'`), and E (no `url`). An object INSERT as alice queues exactly 1 `object.created` row, for A, with payload `{objectId, title, type}`.
  - **Odd `config`** (Review Focus 1): with extra webhooks H (`events: "object.created"`, a string), I (`events: null`) and J (`config` NULL, URL-less, so never matched), an object INSERT as alice `lives_ok` and queues rows for A, H and I. A `completed` run and a `record_export` call also `lives_ok`.
  - **Dedupe** (Review Focus 2): webhook F at `https://Hooks.example.com/x/` and G at `https://hooks.example.com/x`, both all-events. `enqueue_webhook_event(alice, 'object.created', '{}')` queues 1 row for F and G together (plus A's).
  - **Prompt run:** a `completed` run inserted as postgres queues 1 `prompt_run.completed` row with `objectTitle`. A `failed` run queues none.
  - **Export:** `record_export` as alice:
    - one object, `md`: 1 `export.completed` row for A and 1 for B, payload `{objectId, title, format: 'md'}`.
    - `pdf`: 0 rows.
    - a bundle of 2: payload `count` 2 and `objectIds` of length 2.
    - a bundle of 501 objects: payload has `count` 501 and no `objectIds` key.
  - **Another user's events never reach alice's webhooks:** bob creates an object; alice's webhooks get no row.
  - **Client access:** as alice, `SELECT` sees her rows only; `INSERT INTO webhook_deliveries` throws 42501; `SELECT enqueue_webhook_event(…)` throws 42501.

- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: 33 fails, because the table doesn't exist.

- [ ] **Step 3: Write the migration** with the interfaces above.

- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: all files pass, 31 (`record_export`) included.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261213000001_webhook_outbox.sql supabase/tests/database/33_webhook_outbox.test.sql
git commit -m "feat(db): webhook_deliveries outbox; server enqueues object, prompt-run and export events"
```

### Task 2: Worker RPCs, retries, Send test

**Files:**
- Create: `supabase/migrations/20261213000002_webhook_worker_rpcs.sql`
- Test: `supabase/tests/database/34_webhook_worker_rpcs.test.sql`

**Interfaces:**
- Consumes: `webhook_deliveries`, `enqueue_webhook_event`'s matching rule (Task 1); `storage_deletions` (`20261209000003_trash_hard_delete.sql`); `consume_usage`.
- Produces. Every function is SECURITY DEFINER with `SET search_path = public`. All but `send_test_webhook` are revoked from `PUBLIC, anon, authenticated` and granted to `service_role`.
  - **`claim_webhook_deliveries(p_limit int DEFAULT 50) RETURNS TABLE (id uuid, event text, payload jsonb, attempts int, url text, secret text)`.** A plpgsql function with three separate statements (not one statement of data-modifying CTEs, whose later parts would not see the earlier updates), in order:
    1. Rows that are `pending`, or `delivering` with a stale claim, become `cancelled` when their integration is disabled or not a webhook (`last_error 'Webhook turned off'`), or, for events other than `ping`, no longer subscribes to the event (`'No longer subscribed'`).
    2. Stale `delivering` rows already at their maximum attempts become `failed` (`last_error 'Worker stopped before finishing'`). Event rows get the same `webhook_failing` notification, with the same dedupe, as a failure reported through finish.
    3. Up to `p_limit` rows that are `pending` with `next_attempt_at <= now()`, or stale `delivering`, are locked `FOR UPDATE SKIP LOCKED` (oldest `next_attempt_at` first) and set to `delivering`, `claimed_at = now()`, `attempts + 1`. They are returned with the integration's **current** `config->>'url'` and `webhook_secret`.
  - **`finish_webhook_delivery(p_id uuid, p_attempt int, p_http_status int, p_error text) RETURNS text`.** It acts only when the row is `delivering` and `attempts = p_attempt`; otherwise it changes nothing and returns the current status (NULL when the row is gone, for example after its integration was deleted; the worker treats NULL as fine). Then:
    - `p_error IS NULL` and a 2xx status: `delivered`, `delivered_at = now()`, `last_status` = the status, `last_error = NULL`.
    - Otherwise it records `last_status` and `last_error` (`p_error`, or `'HTTP <status>'`, cut to 500 characters). Below the maximum attempts it goes back to `pending` with `next_attempt_at` from the schedule. At the maximum it becomes `failed`, and for events other than `ping` it calls the notification helper below.
    - It returns the new status.
  - **`pks_notify_webhook_failing(p_integration_id uuid, p_event text) RETURNS void`** (internal, revoked from everyone but the owner). It takes `pg_advisory_xact_lock(hashtext('webhook_failing:' || p_integration_id))`, then writes the `webhook_failing` notification (Global Constraints) unless one exists for that integration in the last 24 hours. Title `'Webhook failing'`, body `“<integration name cut to 60>” could not receive <event> after 6 attempts.` The insert is direct (not `pks_notify`, which would set `related_type 'knowledge_object'`), with the same `auth.users` guard. The lock is what keeps parallel finishes from writing one notification each.
  - **`list_storage_deletions(p_limit int DEFAULT 100) RETURNS TABLE (id uuid, bucket text, path text, user_id uuid)`.** First, rows whose `path` doesn't start with `user_id || '/'` get `attempts = 10` and `last_error 'Path outside the owner folder'`. Then it returns up to `p_limit` rows with `attempts < 10`, oldest first.
  - **`finish_storage_deletion(p_id uuid, p_error text) RETURNS void`.** `p_error IS NULL` deletes the row. Otherwise `attempts + 1` and `last_error` (cut to 500).
  - **`prune_webhook_deliveries() RETURNS int`.** Deletes `delivered` rows with `delivered_at < now() - interval '30 days'`.
  - **`pks_kick_worker(p_task text) RETURNS text`.** Not granted to `service_role` either (cron runs as postgres).
    - Unknown task: 22023.
    - `'idle'` when there is nothing to do: for `webhooks`, no `pending` row with `next_attempt_at <= now()` and no stale `delivering` row; for `storage`, no `storage_deletions` row with `attempts < 10`.
    - `'unavailable'` when `to_regnamespace('net')` is NULL.
    - `'unconfigured'` when `vault.decrypted_secrets` lacks either `pks_worker_url` or `pks_worker_secret` (or the `vault` schema is missing).
    - Otherwise `'queued'`, after `net.http_post(url := <pks_worker_url> || '?task=' || p_task, headers := {Content-Type, x-pks-worker-secret}, body := '{}', timeout_milliseconds := 60000)`.
    - `net` and `vault` are reached only through `EXECUTE`, so the function compiles where they don't exist.
    - The Vault read and the post sit in an `EXCEPTION WHEN others` block that returns `'error'` (with a `WARNING`), so a Vault permission problem or a `pg_net` failure never fails the caller's transaction.
  - **`send_test_webhook(p_integration_id uuid) RETURNS uuid`**, granted to `authenticated`. Errors in this order:
    1. No `auth.uid()`: 42501.
    2. Not the caller's webhook integration: 42501, "Webhook not found".
    3. Disabled: 22023, "Turn this webhook on to send a test."
    4. `consume_usage(uid, 'send_test_webhook', 10, 60)` limited: P0001, "Too many tests. Try again in a minute."

    It inserts one `ping` row for that integration (no URL dedupe), calls `pks_kick_worker('webhooks')` so the test goes out within seconds (ignoring its result: if the kick can't run, the every-minute job still picks the ping up), and returns the new row's id.

- [ ] **Step 1: Write the failing test** `34_webhook_worker_rpcs.test.sql`. Use a helper that sets a row's `next_attempt_at` (or `claimed_at`) into the past to stand in for waiting. Assertions:
  - **Claim:** 2 due rows and 1 future row. The first claim returns 2, with `attempts` 1, the current URL and the secret. A second claim right after returns 0 (the claimed rows are `delivering`, not stale).
  - **Current settings** (Review Focus 1): after enqueue, the integration's URL changes. The claim returns the new URL.
  - **Cancelled** (Review Focus 1): turning the integration off, then claiming, returns 0 rows and leaves the row `cancelled` with `'Webhook turned off'`. Turning it back on and claiming still returns 0. A row whose integration changed `events` to `['export.completed']` is cancelled for `object.created`; a `ping` row for the same integration is still claimed. Deleting an integration removes its rows.
  - **Retry schedule:** finishing with `(id, 1, 500, NULL)` returns `pending`, `last_error 'HTTP 500'`, and `next_attempt_at` between `now() + 59 seconds` and `now() + 61 seconds`. Repeating claim (after moving `next_attempt_at` to the past) and finish gives waits of 5 minutes, 30 minutes, 2 hours and 12 hours. The 6th failure returns `failed`.
  - **Give-up notification** (Review Focus 5, exit criterion): the 6th failure writes 1 `webhook_failing` notification for alice with `related_type 'integration'` and `related_id` = the integration. A second event row of the same integration failing for the 6th time in the same test writes no second notification.
  - **Delivered:** finishing with `(id, n, 204, NULL)` returns `delivered`, sets `delivered_at` and `last_status` 204, and clears `last_error`. A thrown error, `(id, n, NULL, 'timeout')`, counts as a failure with `last_error 'timeout'`.
  - **Gone row:** `finish_webhook_delivery(gen_random_uuid(), 1, 200, NULL)` returns NULL.
  - **Stale claim** (Review Focus 4): a `delivering` row with `claimed_at` 6 minutes ago is reclaimed with `attempts` 2. Finishing it with the old attempt number 1 returns `delivering` and changes nothing. A stale `delivering` row at `attempts = 6` (for an integration with no recent `webhook_failing`) becomes `failed` on the next claim and writes 1 notification.
  - **Ping:** one failure makes it `failed` with no notification.
  - **Storage:** rows `<alice>/f1/a.txt`, `<bob>/f2/b.txt` with `user_id` = alice, and one at `attempts = 10`. `list_storage_deletions()` returns only the first. The mismatched row now has `attempts = 10` and `'Path outside the owner folder'`. `finish_storage_deletion(id, NULL)` deletes the row; `finish_storage_deletion(id, 'boom')` raises `attempts` by 1.
  - **Retention:** a `delivered` row 31 days old is pruned; one 29 days old and a 31-day-old `failed` row are kept.
  - **Kick:** after `DELETE FROM webhook_deliveries` (earlier cases leave due rows behind), `pks_kick_worker('webhooks')` returns `'idle'`. With a due row it returns `'unavailable'` locally or `'unconfigured'` in CI (assert the result is in those two). `pks_kick_worker('x')` throws 22023.
  - **Send test:** as alice, returns an id; the row is `ping` with `payload->>'integrationId'` set. For a disabled webhook: 22023 and no row. For bob's webhook: 42501. The 11th call in a `DO` loop for a fresh user raises P0001 (count 10 successes).
  - **Client access:** as alice, `throws_ok` 42501 for `claim_webhook_deliveries()`, `finish_webhook_delivery(…)`, `list_storage_deletions()`, `pks_kick_worker('webhooks')`.

- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: 34 fails, because the functions don't exist.

- [ ] **Step 3: Write the migration** with the interfaces above. Keep the delays in one `CASE attempts` expression in `finish_webhook_delivery`, and the maximum as `CASE WHEN event = 'ping' THEN 1 ELSE 6 END`, used by both the claim and the finish.

- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: all files pass.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261213000002_webhook_worker_rpcs.sql supabase/tests/database/34_webhook_worker_rpcs.test.sql
git commit -m "feat(db): claim/finish RPCs with retry schedule and webhook_failing; storage RPCs; send_test_webhook"
```

### Task 3: Schedules

**Files:**
- Create: `supabase/migrations/20261213000003_worker_schedule.sql`
- Test: `supabase/tests/database/35_worker_schedule.test.sql`

**Interfaces:**
- Consumes: `pks_kick_worker`, `prune_webhook_deliveries` (Task 2).
- Produces:
  - `CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions` when `pg_available_extensions` has it; a `NOTICE` otherwise.
  - Job `pks-worker-webhooks`, `'* * * * *'`, `SELECT public.pks_kick_worker('webhooks');`
  - Job `pks-worker-daily`, `'30 3 * * *'`, `SELECT public.prune_webhook_deliveries(); SELECT public.pks_kick_worker('storage');`
  - Same skip-when-missing `DO` block, with unschedule-if-present, as `20261210000004_reminder_schedule.sql`.

- [ ] **Step 1: Write the failing test** `35_worker_schedule.test.sql`: copy `26_trash_purge_schedule.test.sql` with `plan(2)`, one `is` per job comparing `schedule || ' ' || command` with the values above.

- [ ] **Step 2: Run it.** Run `bash supabase/local-test/run.sh`. Expected: 35 skips locally (no `pg_cron`). It will fail in CI until the migration exists.

- [ ] **Step 3: Write the migration.**

- [ ] **Step 4: Run it.** Run `bash supabase/local-test/run.sh`. Expected: all files pass; 35 skips. CI runs it for real on the PR.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261213000003_worker_schedule.sql supabase/tests/database/35_worker_schedule.test.sql
git commit -m "feat(db): pg_net and worker schedules (every-minute webhooks, daily storage and retention)"
```

### Task 4: Shared webhook code, and `webhook-deliver` becomes a no-op

**Files:**
- Move: `supabase/functions/webhook-deliver/lib.ts` → `supabase/functions/_shared/webhook.ts`, `lib.test.ts` → `_shared/webhook.test.ts` (`git mv`)
- Modify: `supabase/functions/webhook-deliver/index.ts`

**Interfaces:**
- Produces: `_shared/webhook.ts` keeps `isPrivateIpV4`, `parseIpV6`, `isPrivateIpV6`, `isWebhookUrlAllowed`, `assertResolvesToPublicIp`, `signPayload`, `legacySignature`, `normalizeWebhookUrl`, `dedupeByUrl`. It drops `WEBHOOK_EVENTS`, `MAX_PAYLOAD_BYTES`, `isAllowedEvent` and `countDelivered` with their tests, since nothing will use them.

- [ ] **Step 1: Move the files and write the failing test.** In `_shared/webhook.test.ts`, add `normalizeWebhookUrl` cases for every row of Task 1's key table (the same inputs and outputs). Remove the tests of the dropped exports.

- [ ] **Step 2: Run it and make sure the new cases pass or fail for the right reason.** Run `deno test --config supabase/functions/deno.json --allow-env supabase/functions/_shared`. Expected: the moved tests pass. If a key-table row fails, the table (and Task 1's SQL) is wrong, not the JS: fix the table in both places to what `normalizeWebhookUrl` returns, and note it in the commit.

- [ ] **Step 3: Rewrite `webhook-deliver/index.ts`.** Keep the CORS handling and the `OPTIONS` reply. A request without a valid user gets 401 as today. Any authenticated request gets `202 {delivered: 0, total: 0, deprecated: true}` without reading the body. Add a header comment: release 2 deletes this function.

- [ ] **Step 4: Run and check.** Run `deno test --config supabase/functions/deno.json --allow-env supabase/functions` and `deno check --config supabase/functions/deno.json supabase/functions/webhook-deliver/index.ts`. Expected: PASS, no type errors.

- [ ] **Step 5: Commit.**
```bash
git add -A supabase/functions/_shared supabase/functions/webhook-deliver
git commit -m "refactor(functions): move webhook helpers to _shared; webhook-deliver is a deprecated no-op"
```

### Task 5: The `worker` function

**Files:**
- Create: `supabase/functions/worker/index.ts`, `handler.ts`, `lib.ts`, `webhooks.ts`, `storage.ts`
- Test: `supabase/functions/worker/handler.test.ts`, `lib.test.ts`, `webhooks.test.ts`
- Modify: `supabase/config.toml` (add `[functions.worker]` with `verify_jwt = false` and `import_map = "./functions/deno.json"`), `.github/workflows/ci.yml:163` (add `supabase/functions/worker/index.ts` to `deno check`)

**Interfaces:**
- Consumes: the RPCs from Task 2; `_shared/webhook.ts` (Task 4); `getAdminClient()`.
- Produces:
  - `lib.ts`:
    - `secretMatches(given: string | null, expected: string | undefined): boolean`. False when `expected` is empty or missing. Constant-time over the bytes when the lengths match.
    - `parseTask(url: string): "webhooks" | "storage" | null`, from the `task` query parameter.
    - `isOwnedPath(path: string, userId: string): boolean`: `path` starts with `` `${userId}/` `` and contains no `..` segment.
    - `buildDeliveryRequest(row: ClaimedDelivery, timestamp: number): Promise<{ body: string; headers: Record<string, string> }>` with the body and headers in Global Constraints.
    - `type ClaimedDelivery = { id: string; event: string; payload: unknown; attempts: number; url: string | null; secret: string | null }`.
  - `webhooks.ts`:
    - `deliverOne(row: ClaimedDelivery, deps?: { fetch?: typeof fetch; assertPublic?: (host: string) => Promise<void> }): Promise<{ status: number | null; error: string | null }>`. A missing or disallowed URL returns the reason as `error` without calling `fetch`. A thrown error returns its message. Otherwise it POSTs with `redirect: "manual"` and a 10-second timeout, cancels the response body, and returns the status.
    - `runWebhooks(admin: SupabaseClient): Promise<{ claimed: number; delivered: number; failed: number }>`. It claims with `claim_webhook_deliveries` (limit 50), runs `deliverOne` for all rows in parallel, and reports each through `finish_webhook_delivery(id, attempts, status, error)`. A NULL return (the row is gone) is not an error.
  - `storage.ts`: `runStorage(admin: SupabaseClient): Promise<{ deleted: number; failed: number }>`. It lists with `list_storage_deletions` (limit 100). For each row it re-checks `isOwnedPath` (a failure is reported as an error and nothing is deleted), calls `admin.storage.from(bucket).remove([path])`, and reports through `finish_storage_deletion(id, error?.message ?? null)`. An object that is already gone returns no error, so it counts as deleted.
  - `handler.ts`: `handleWorkerRequest(req: Request, deps: { secret: string | undefined; runWebhooks: () => Promise<unknown>; runStorage: () => Promise<unknown> }): Promise<Response>`.
    - Wrong or missing `x-pks-worker-secret`, or no configured secret: 401.
    - Not `POST`: 405.
    - Unknown task: 400.
    - Otherwise 200 with `{ task, ...result }`. A thrown error is logged and returns 500.
  - `index.ts`: `Deno.serve((req) => handleWorkerRequest(req, { secret: Deno.env.get("PKS_WORKER_SECRET"), runWebhooks: () => runWebhooks(getAdminClient()), runStorage: () => runStorage(getAdminClient()) }))`.

- [ ] **Step 1: Write the failing tests.**
  - `lib.test.ts`:
    - `secretMatches("abc", "abc")` true; `("abd", "abc")`, `(null, "abc")`, `("abc", undefined)` and `("", "")` false.
    - `parseTask("https://x/worker?task=webhooks")` gives `"webhooks"`; `?task=nope` and no parameter give `null`.
    - `isOwnedPath("u1/f/a.txt", "u1")` true; `"u2/f/a.txt"`, `"u1/../u2/a.txt"` and `"u1"` false.
    - `buildDeliveryRequest` with a secret: headers include `X-PKS-Delivery` = the row id, `X-PKS-Event`, and `X-PKS-Signature-256` starting `v1=`; the body parses to `{event, payload, timestamp}`. Without a secret: no signature headers.
  - `webhooks.test.ts` (fake `fetch`, `assertPublic` that resolves):
    - A 200 response gives `{status: 200, error: null}`; a 500 gives `{status: 500, error: null}`.
    - A `fetch` that throws `"boom"` gives `{status: null, error: "boom"}`.
    - `url: "http://x.example.com"` gives the HTTPS error, and `fetch` is never called. `url: null` gives an error, and `fetch` is never called.
  - `handler.test.ts` (stub tasks that record calls):
    - No header, a wrong header, and `secret: undefined`: 401, and no task runs.
    - `GET` with the right secret: 405.
    - `?task=nope`: 400.
    - `?task=webhooks`: 200, and only `runWebhooks` ran. The same for storage.
    - A task that throws: 500.

- [ ] **Step 2: Run them and make sure they fail.** Run `deno test --config supabase/functions/deno.json --allow-env supabase/functions/worker`. Expected: modules not found.

- [ ] **Step 3: Implement the five modules and the config and CI changes.**

- [ ] **Step 4: Run and check.** Run `deno test --config supabase/functions/deno.json --allow-env supabase/functions` and `deno check --config supabase/functions/deno.json supabase/functions/worker/index.ts`. Expected: PASS, no type errors.

- [ ] **Step 5: Commit.**
```bash
git add supabase/functions/worker supabase/config.toml .github/workflows/ci.yml
git commit -m "feat(functions): worker sends queued webhooks with retries and deletes queued Storage files"
```

### Task 6: Client stops calling `webhook-deliver`

**Files:**
- Delete: `frontend/src/lib/webhooks.js`
- Modify: `features/capture/QuickCaptureForm.tsx:95`, `pages/ObjectNew.jsx:181`, `features/object/hooks/useObjectExport.ts:64-67`, `features/object/hooks/useRunPrompt.ts:244,270`, `constants/index.js:3,43` (comments now point at `enqueue_webhook_event`), `frontend/src/test/recordsGuard.test.ts`
- Test: the tests that mock `lib/webhooks`: `QuickCaptureDialog.test.tsx`, `AiPanel.test.tsx`, `useObjectExport.test.tsx`, `ObjectPageMobile.test.tsx`, `ObjectPage.test.tsx`, `ObjectNew.test.jsx`, `QuickCapture.test.jsx`

- [ ] **Step 1: Write the failing test.** In `recordsGuard.test.ts`:
  - Add the pattern `/functions\s*\.invoke\(\s*['"]webhook-deliver['"]/` with its known-bad sample, like the existing two. The `\s*` before `.invoke` matters: `lib/webhooks.js` breaks the line between `functions` and `.invoke`.
  - Add `expect(fs.existsSync(path.join(src, 'lib/webhooks.js'))).toBe(false)` beside the two existing `existsSync` checks.

- [ ] **Step 2: Run it and make sure it fails.** Run `cd frontend && npx vitest run --maxWorkers=2 src/test/recordsGuard.test.ts`. Expected: FAIL on `lib/webhooks.js`.

- [ ] **Step 3: Remove the module and every `deliverWebhookEvent` call and import.** In `useRunPrompt.ts`, Save run keeps closing the panel and resetting state; it just sends nothing. Remove the `lib/webhooks` mocks and any assertions on `deliverWebhookEvent` from the listed tests.

- [ ] **Step 4: Run and check.** Run `cd frontend && npm run lint && npm run typecheck && npx vitest run --maxWorkers=2`. Expected: all pass, and `grep -rn "deliverWebhookEvent\|lib/webhooks" frontend/src` finds nothing.

- [ ] **Step 5: Commit.**
```bash
git add -A frontend/src
git commit -m "feat(client): stop calling webhook-deliver; the server queues webhook events"
```

### Task 7: Delivery log, Send test, and the `webhook_failing` notification

**Files:**
- Create: `frontend/src/data/webhookDeliveries.ts` (+ `.test.ts`)
- Modify: `frontend/src/data/keys.ts:77`, `frontend/src/data/database.types.ts`, `frontend/src/features/settings/sections/IntegrationsSection.tsx`, `frontend/src/features/shell/NotificationRow.tsx`, `frontend/src/pages/Notifications.jsx:82`
- Test: `IntegrationsSection.test.tsx`, `NotificationCenter.test.tsx`

**Interfaces:**
- Consumes: `webhook_deliveries` SELECT and `send_test_webhook` (Tasks 1–2).
- Produces:
  - `qk.integrations.deliveries(id: string)` = `['integrations', 'deliveries', id]`.
  - `type DeliveryRow = { id: string; event: string; status: 'pending' | 'delivering' | 'delivered' | 'failed' | 'cancelled'; attempts: number; last_status: number | null; last_error: string | null; created_at: string; delivered_at: string | null }`.
  - `useWebhookDeliveries(integrationId: string | null)`: the 20 newest rows for that integration (`order('created_at', { ascending: false }).limit(20)`), selecting `next_attempt_at` too, enabled when the id is set. `refetchInterval` is 3000 ms while any row is about to change: `delivering`, or `pending` with `attempts = 0` or `next_attempt_at` within the next minute. Otherwise off (a row waiting 12 hours for a retry doesn't poll).
  - `sendTestWebhook(integrationId: string): Promise<void>`: `db.rpc('send_test_webhook', { p_integration_id: integrationId })`; it throws the error.
  - **Types:** add `webhook_deliveries` (Row, Insert and Update, in the generator's shape, like `storage_deletions`) and `send_test_webhook` to `database.types.ts`. The service-role functions stay out, as prod's generator omits them.

**Integrations screen.** The card menu gains, for webhooks:
- **Send test.** Shown only when the webhook is on (`Menu` has no disabled items, and adding one would need CSS the budget doesn't have). If it was turned off in another tab, the server's "Turn this webhook on to send a test." reaches the user. On success: toast "Test event queued", and the delivery log opens for that webhook. On error: the message through `notifyError`.
- **Delivery log.** The spec puts the last 20 deliveries on each card; the plan puts them in a dialog instead, because rows inside the card would need new CSS beyond the budget. An `AdaptiveDialog` titled `Deliveries: <name>` with a `ui-table`: Time (relative, full date in `title`), Event, Status (a `Badge`), HTTP, Error. Empty: "No deliveries yet." Status labels and tones:

  | status | Label | tone |
  |---|---|---|
  | `pending`, `attempts = 0` | Queued | neutral |
  | `pending`, `attempts > 0` | Retrying | warning |
  | `delivering` | Sending | neutral |
  | `delivered` | Delivered | success |
  | `failed` | Failed | danger |
  | `cancelled` | Cancelled | neutral |

**Notification.** `webhook_failing` uses lucide `TriangleAlert`. A row with `related_type = 'integration'` links to `/settings/integrations` in the bell, and gets a "View webhooks" button on the Notifications page.

- [ ] **Step 1: Write the failing tests.**
  - `webhookDeliveries.test.ts`:
    - `sendTestWebhook('i1')` calls rpc `send_test_webhook` with `{ p_integration_id: 'i1' }`, and rejects with the rpc's error.
    - The deliveries query selects from `webhook_deliveries` filtered by `integration_id`, newest first, limit 20.
  - `IntegrationsSection.test.tsx`:
    - The menu of an enabled webhook has "Send test" and "Delivery log". "Send test" calls `sendTestWebhook` with its id, then shows the dialog.
    - For a disabled webhook, the menu has "Delivery log" but no "Send test".
    - `sendTestWebhook` rejecting with "Turn this webhook on to send a test." shows that message.
    - The log renders a `failed` row as "Failed" with its HTTP code and error, a `delivered` row with its HTTP code, a `pending` row with `attempts 2` as "Retrying", and an empty list as "No deliveries yet."
  - `NotificationCenter.test.tsx`: a `webhook_failing` row with `related_type 'integration'` links to `/settings/integrations`.

- [ ] **Step 2: Run them and make sure they fail.** Run `cd frontend && npx vitest run --maxWorkers=2 src/data/webhookDeliveries.test.ts src/features/settings/sections/IntegrationsSection.test.tsx src/features/shell/NotificationCenter.test.tsx`. Expected: the module is missing and the new cases fail.

- [ ] **Step 3: Implement it.**

- [ ] **Step 4: Run and check.** Run `cd frontend && npm run lint && npm run typecheck && npx vitest run --maxWorkers=2 && npm run build && npm run check:css`. Expected: all pass, and the CSS stays at or under 142,000 bytes.

- [ ] **Step 5: Commit.**
```bash
git add frontend/src
git commit -m "feat(client): webhook delivery log and Send test; webhook_failing notifications"
```

---

## Rollout (owner, after the branch review)

`webhook-deliver` must turn into a no-op only **after** the migrations are in, so no event is lost. Between the two steps an event can be delivered twice (once by the old function, once by the worker). That window is a minute or two, and losing events would be worse.

One accepted loss: a tab still running a bundle from before part 2 (475f20a) sends `export.completed` only through `webhook-deliver`, and doesn't call `record_export`. After step 6 those exports send no webhook until the tab updates. Nothing errors, so migration rule 1 holds.

1. CI green on the PR, the `database` job included (it runs 35 for real). Commit the `database-types` artifact if the job warns of drift.
2. Back up prod with the PowerShell `pg_dump` recipe (memory: Phase 0a1 rollout).
3. Generate one random secret. Run `supabase secrets set PKS_WORKER_SECRET=<it>` in your own terminal (not in the chat). In the dashboard's Vault, create `pks_worker_url` = `https://qtsxnipmbuvfflifvusn.supabase.co/functions/v1/worker` and `pks_worker_secret` = the same secret.
4. `supabase functions deploy worker`. Nothing calls it until the schedule exists.
5. Push migrations `20261213000001`–`20261213000003`.
6. `supabase functions deploy webhook-deliver` (the no-op).
7. Check. `'idle'` proves nothing about the setup, because the kick returns it before reading Vault, so force one real call:
   - `cron.job` has `pks-worker-webhooks` and `pks-worker-daily`, both active.
   - `SELECT name FROM vault.decrypted_secrets WHERE name LIKE 'pks_worker_%'` returns both names.
   - Force a call. If `storage_deletions` has rows, run `SELECT public.pks_kick_worker('storage');`. Otherwise add a test webhook in the old UI and insert a `ping` row for it as postgres, then run `SELECT public.pks_kick_worker('webhooks');`. Either returns `'queued'`.
   - A few seconds later, `SELECT status_code, content FROM net._http_response ORDER BY created DESC LIMIT 1` shows `200`. A `401` means the function secret and the Vault secret differ. Nothing is lost meanwhile: a 401 leaves rows `pending` without spending an attempt.
8. Merge. Vercel deploys the frontend.
9. **Exit checks in prod:**
   - Add a webhook pointing at a test endpoint (for example a webhook.site URL), press "Send test", and see it as Delivered in the delivery log within a few seconds.
   - Create an object and see `object.created` delivered within about a minute.
   - The failing-endpoint check is covered by Task 2's pgTAP test with the schedule stepped through, not by waiting 15 hours.
