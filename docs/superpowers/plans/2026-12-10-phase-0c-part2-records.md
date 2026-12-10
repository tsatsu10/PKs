# Phase 0c Part 2: Records Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the database the only author of audit rows and notifications. Add "Reminder due", a live bell, `record_export`, server-made slugs, and server-only `prompt_runs`. Old app bundles keep working throughout.

**Architecture:**
- **Writers.** SECURITY DEFINER helpers write `audit_logs` and `notifications`. AFTER triggers on objects, links, tags, domains and prompt runs call them, and so do `record_export`, `save_prompt_output_as_object` and `send_due_reminders`.
- **Old bundles.** A BEFORE INSERT trigger on `audit_logs` and `notifications` silently drops rows inserted as `authenticated` or `anon`. Old bundles get a success and no row, so nothing is duplicated. Release 2 drops the INSERT policies.
- **Client.** Stops writing records and slugs. Calls `recordExport` after a download. Subscribes the bell to Realtime.

**Tech Stack:**
- Postgres (Supabase), pgTAP, `pg_cron`, Supabase Realtime
- Deno edge function `run-prompt`
- React 19 + TanStack Query, vitest

**Spec:** `docs/superpowers/specs/2026-12-09-phase-0c-schema-reshape-design.md`: §2 audit log, §3 notifications, §4 `record_export`, §5 only "`prompt_runs` becomes server-only", §6 slugs, §7 client changes, Releases, Suggested parts (part 2), CSS budget, Testing.

## Global Constraints

- **Backward compatibility** (migration rule 1). An old bundle that is still open must keep working with no visible errors. It may still insert audit rows and notifications, send `slug`, and call `webhook-deliver`.
- **No webhook changes in this part.** `lib/webhooks.js`, `deliverWebhookEvent` and its call sites stay. `record_export` enqueues nothing. Part 3 does both.
- **Telling the browser from the server.** The discard trigger checks `current_user`, never `auth.uid()`, `auth.role()` or the JWT claims.
- **Who owns a row** (`user_id`):
  - Prompt runs and exports belong to the actor.
  - Create, Trash, restore, delete, purge, link, tag and domain events belong to the object's owner.
  - `actor_id` is the acting user: `auth.uid()`, or `prompt_runs.user_id` for runs. NULL means the system.
- **Audit payloads** are cleaned the way the old client's `sanitizePayload` did it: a JSON object only, at most 20 keys, strings cut to 500 characters, only scalar values kept. Every object-related payload carries `title` (the object's title).
- **Audit actions** used in this part: `object_create`, `object_delete`, `object_restore`, `object_delete_permanent`, `object_purged`, `link_add`, `link_remove`, `tag_add`, `tag_remove`, `domain_add`, `domain_remove`, `prompt_run`, `export_run`.
- **Notification types:**
  - `export_completed`
  - `prompt_saved`
  - `reminder_due`

  `webhook_failing` comes in part 3. `object_created` and `prompt_completed` are no longer written, but old rows still render.
- **Export formats:** `md`, `html`, `pdf`, `docx`, `json`, `txt`. Labels: `md` Markdown, `html` HTML, `pdf` PDF, `docx` DOCX, `json` JSON, `txt` TXT (as `EXPORT_FORMAT_LABELS`).
- **Limits:**
  - `record_export` takes 1 to 10,000 ids and is rate-limited by `consume_usage(uid, 'record_export', 60, 60)`.
  - Reminders look back at most `interval '7 days'`.
- **Slugs:** `pks_slugify(title) || '-' || left(id::text, 8)`. When the title slugifies to nothing, `'untitled-' || left(id::text, 8)`. On a clash, the suffix is the id's first 12 hex characters (hyphens removed).
- **Tests with migrations.** Every migration ships with pgTAP tests in `supabase/tests/database/`. Run them locally with `bash supabase/local-test/run.sh` (start the cluster first; see memory "PKS local DB tests"), and in CI with `supabase test db`. The local cluster has no `pg_cron`.
- **vitest** runs locally with `--maxWorkers=2`.
- **Deno:** `deno test --config supabase/functions/deno.json --allow-env supabase/functions`.
- **CSS.** No new styles are expected (icons and copy only). `npm run check:css` must pass with `maxBytes: 142000` unchanged.
- **Copy** follows the glossary: "Move to Trash", "Notifications".

## Review Focus

1. **Deleting an auth user** who has tagged, linked and domain-tagged objects. Expected: the delete succeeds. Cascades never raise an FK error from an audit or notification writer, because the writers skip users that no longer exist. Tests in Task 1 and Task 2.
2. **Empty trash or Delete forever on an object with tags, domains and links in both directions.** Expected: exactly one `object_delete_permanent` row, and no `*_remove` rows from the cascade. Test in Task 2.
3. **A shared editor renames the owner's object.** An old bundle also sends a stale `slug`. Expected: the rename succeeds with no 42501, and the slug is the server's. Test in Task 6.
4. **Reminder repeats.**
   - A reminder already fired, then the object is trashed and restored, or its content is edited: no second reminder.
   - Changing `remind_at` re-arms it.
   - An object inserted with a `remind_at` already in the past (Duplicate copies `remind_at`) gets no reminder.

   Test in Task 4.
5. **`record_export` with one unreadable id among readable ones.** Expected: 42501, and nothing written. Duplicate ids are counted once in `objectCount`. Test in Task 5.

---

## File structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261210000001_records_writers.sql` | `actor_id`, payload cleaner, audit and notification writers, discard triggers |
| `supabase/migrations/20261210000002_audit_triggers.sql` | Audit triggers on objects, links, tags, domains and prompt runs. Drops the `prompt_runs` INSERT policy |
| `supabase/migrations/20261210000003_notifications_reminders.sql` | `reminder_notified_at`, touch/reset triggers, `send_due_reminders`, `prompt_saved`, Realtime publication |
| `supabase/migrations/20261210000004_reminder_schedule.sql` | Every-minute `pg_cron` job (skipped without `pg_cron`) |
| `supabase/migrations/20261210000005_record_export.sql` | `record_export` RPC |
| `supabase/migrations/20261210000006_slugs.sql` | `pks_slugify`, slug trigger, guard change, backfill |
| `supabase/tests/database/27_records_writers.test.sql` … `32_slugs.test.sql` | One pgTAP file per migration |
| `supabase/tests/database/07_prompt_runs.test.sql` | Modify: clients can no longer insert runs |
| `supabase/local-test/supabase_shim.sql` | Modify: create the `supabase_realtime` publication |
| `supabase/functions/run-prompt/{index,lib,lib.test}.ts` | Service-role run insert with a template-ownership check |
| `frontend/src/data/database.types.ts` | Modify by hand: new columns and RPC |
| `frontend/src/data/exports.ts` (+ test) | `recordExport` |
| `frontend/src/data/notificationsRealtime.ts` (+ test) | Realtime subscription |
| `frontend/src/features/shell/useNotificationsRealtime.ts`, `AppLayout.jsx` | Mount the subscription once in the shell |
| `frontend/src/test/recordsGuard.test.ts` | Source-scan guard |
| Call sites (Task 7 list), `lib/audit.js`, `lib/notifications.js` | Remove client record writes |
| `ObjectNew.jsx`, `save/queueCore.ts`, `saveTypes.ts`, `lib/objectForm.js`, `lib/slugify.js` | Remove client slugs |
| `features/shell/NotificationRow.tsx`, `features/settings/sections/ActivitySection.tsx`, `data/auditLogs.ts`, `constants/index.js` | New renderers and labels |

---

### Task 1: Writers, `actor_id` and discard triggers

**Files:**
- Create: `supabase/migrations/20261210000001_records_writers.sql`
- Test: `supabase/tests/database/27_records_writers.test.sql`

**Interfaces:**
- Consumes: `public.pks_audit(uuid, text, uuid, jsonb)` from part 1 (`20261209000003_trash_hard_delete.sql`). Its signature is kept.
- Produces:
  - Column `audit_logs.actor_id uuid NULL`, with no default and no FK.
  - `public.pks_clean_payload(p jsonb) RETURNS jsonb`: IMMUTABLE.
  - `public.pks_audit_row(p_user_id uuid, p_actor_id uuid, p_action text, p_entity_type text, p_entity_id uuid, p_payload jsonb) RETURNS void`: SECURITY DEFINER. It cleans the payload, and inserts nothing when `p_user_id` has no `auth.users` row.
  - `public.pks_audit(p_user_id, p_action, p_entity_id, p_payload)`: redefined as `pks_audit_row(p_user_id, auth.uid(), p_action, 'knowledge_object', p_entity_id, p_payload)`.
  - `public.pks_notify(p_user_id uuid, p_type text, p_title text, p_body text, p_related_id uuid) RETURNS void`: SECURITY DEFINER. `related_type` is `'knowledge_object'` when `p_related_id` is not null. It skips missing users.
  - `public.pks_discard_client_insert() RETURNS trigger`: returns NULL when `current_user IN ('authenticated', 'anon')`, otherwise NEW. It is used by BEFORE INSERT triggers `trg_audit_logs_discard_client` and `trg_notifications_discard_client`.
  - All of these are revoked from `PUBLIC, anon, authenticated`.

- [ ] **Step 1: Write the failing test** `27_records_writers.test.sql`, in the style of `06_permanent_delete.test.sql`. Assertions:
  - `has_column('public','audit_logs','actor_id')`.
  - `pks_clean_payload`:
    - `'[1]'` gives `'{}'`.
    - a 600-character string comes back as 500.
    - 25 keys come back as 20.
    - `{"a":{"b":1},"n":1,"t":true,"z":null}` gives `{"n":1,"t":true,"z":null}`.
  - **Client inserts are dropped.** As alice: `INSERT INTO audit_logs (user_id, action, entity_type) VALUES (alice, 'x', 'knowledge_object')` lives, and leaves 0 rows with action `x`. The same holds for `INSERT INTO notifications (user_id, type, title)`.
  - **A definer writer gets through.** Inside the test, create `public.t_definer_audit()`, SECURITY DEFINER, which calls `pks_audit(auth.uid(), 'definer_ok', NULL, '{}')`, and grant it to `authenticated`. Call it as alice. Expected: 1 row with action `definer_ok` and `actor_id` = alice.
  - **`pks_notify`** called as postgres writes 1 row, with `related_type = 'knowledge_object'` when given an id and NULL otherwise.
  - **Missing user** (Review Focus 1): `pks_audit_row` and `pks_notify` with a random uuid both live, and write 0 rows.
  - As alice, `throws_ok` 42501 for `SELECT public.pks_audit_row(...)`, `pks_audit(...)` and `pks_notify(...)`.

- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: `27_records_writers` fails at `has_column`.

- [ ] **Step 3: Write the migration** with the interfaces above. `pks_audit_row` guards the insert with `WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id)`, and `pks_notify` does the same.

- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: all files pass, 01–26 included. That shows part 1's purge and Delete forever rows still land, now with `actor_id`.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261210000001_records_writers.sql supabase/tests/database/27_records_writers.test.sql
git commit -m "feat(db): server audit/notification writers, actor_id, discard client inserts"
```

### Task 2: Audit triggers, and `prompt_runs` becomes server-only

**Files:**
- Create: `supabase/migrations/20261210000002_audit_triggers.sql`
- Test: `supabase/tests/database/28_audit_triggers.test.sql`
- Modify: `supabase/tests/database/07_prompt_runs.test.sql`

**Interfaces:**
- Consumes: `pks_audit`, `pks_audit_row` (Task 1).
- Produces: these triggers. Every trigger function is SECURITY DEFINER, `SET search_path = public`, and revoked from `PUBLIC, anon, authenticated`.

  | Trigger | Fires | Writes |
  |---|---|---|
  | `trg_knowledge_objects_audit_insert` | AFTER INSERT on `knowledge_objects` | `object_create` to the owner, payload `{title, type}` |
  | `trg_knowledge_objects_audit_trash` | AFTER UPDATE on `knowledge_objects`, `WHEN ((OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL))` | `object_delete` or `object_restore` to the owner, `{title}` |
  | `trg_link_edges_audit` | AFTER INSERT OR DELETE on `link_edges` | `link_add` or `link_remove` to the owner of `from_object_id`; `entity_id = from_object_id`; payload `{title, to_object_id, to_title, relationship_type}` |
  | `trg_knowledge_object_tags_audit` | AFTER INSERT OR DELETE | `tag_add` or `tag_remove` to the owner; `{title, tag_id, name}` (`name` NULL if the tag is gone) |
  | `trg_knowledge_object_domains_audit` | AFTER INSERT OR DELETE | `domain_add` or `domain_remove`; `{title, domain_id, name}` |
  | `trg_prompt_runs_audit` | AFTER INSERT on `prompt_runs`, `WHEN (NEW.status = 'completed')` | `pks_audit_row(NEW.user_id, NEW.user_id, 'prompt_run', 'knowledge_object', NEW.knowledge_object_id, {title, prompt_template_id})` |

  - **Cascade skip.** On DELETE, a junction trigger writes nothing if the object row no longer exists. For a link, it writes nothing if either end is gone.
  - **Policy change.** Drop policy `"Users can insert own prompt_runs"` on `prompt_runs`.

- [ ] **Step 1: Write the failing test** `28_audit_triggers.test.sql`. Set up alice (owner) and bob, who is an editor on one of alice's objects through `share_permissions`, as in `03_shared_guard.test.sql`. Assertions:
  - **Create:** an INSERT as alice writes `object_create` with `user_id` = alice, `actor_id` = alice, and payload `title` and `type`.
  - **Bulk Trash and restore** (exit criterion): as alice, `UPDATE … SET deleted_at = now() WHERE id IN (3 ids)` writes 3 `object_delete` rows. The matching restore writes 3 `object_restore` rows. An old-bundle `SET is_deleted = true` on a fourth object writes 1 `object_delete`.
  - **No audit on content edits:** an UPDATE of `content` writes no row.
  - **Link add and remove** (exit criterion): 1 `link_add` and then 1 `link_remove`, each with `to_title`.
  - **Tag add and remove** (exit criterion): 1 `tag_add` and 1 `tag_remove`, with payload `name`. The same pair for domains.
  - **Editor's tag:** bob adds a tag to alice's shared object. The row has `user_id` = alice and `actor_id` = bob.
  - **Cascade skip** (Review Focus 2): one object in Trash has a tag, a domain, an outgoing link and an incoming link. `delete_object_permanently` writes 1 `object_delete_permanent`, and 0 rows of `tag_remove`, `domain_remove` or `link_remove`.
  - **Deleting a tag in Settings:** `DELETE FROM tags` for a tag on 2 objects writes 2 `tag_remove` rows.
  - **User deletion** (Review Focus 1): as postgres, `lives_ok` on `DELETE FROM auth.users WHERE id = <carol>`, where carol owns tagged, linked and domain-tagged objects.
  - **Prompt runs:**
    - As postgres, insert a `completed` run for alice: 1 `prompt_run` row, with `actor_id` = alice and payload `title`.
    - A `failed` run writes none.
    - As alice, inserting into `prompt_runs` throws 42501.

  In `07_prompt_runs.test.sql`, the last assertion becomes `throws_ok` 42501 ("clients cannot record runs; run-prompt does"). The plan count stays at 3.

- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: 28 fails on the first audit count, and 07 fails on the new `throws_ok`.

- [ ] **Step 3: Write the migration** with the triggers and the policy drop above.

- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: all files pass.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261210000002_audit_triggers.sql supabase/tests/database/28_audit_triggers.test.sql supabase/tests/database/07_prompt_runs.test.sql
git commit -m "feat(db): audit triggers for objects, links, tags, domains, prompt runs; prompt_runs server-only"
```

### Task 3: `run-prompt` records runs with the service role

**Files:**
- Modify: `supabase/functions/run-prompt/lib.ts`, `supabase/functions/run-prompt/index.ts:327-350`
- Test: `supabase/functions/run-prompt/lib.test.ts`

**Interfaces:**
- Produces: `ownedTemplateId(templateId: string | null | undefined, isOwned: (id: string) => Promise<boolean>): Promise<string | null>` in `lib.ts`. It returns `templateId` when `isOwned` resolves true. It returns null when the id is empty, when `isOwned` resolves false, or when `isOwned` throws.

- [ ] **Step 1: Write the failing tests** in `lib.test.ts`:
  - `ownedTemplateId("t1", async () => false)` gives `null`. This is the spec's case: a template owned by someone else is recorded as NULL.
  - `ownedTemplateId("t1", async () => true)` gives `"t1"`.
  - `ownedTemplateId(null, spy)` gives `null`, and `spy` is never called.
  - `ownedTemplateId("t1", async () => { throw new Error("x"); })` gives `null`.

- [ ] **Step 2: Run them and make sure they fail.** Run `deno test --config supabase/functions/deno.json --allow-env supabase/functions/run-prompt`. Expected: FAIL, `ownedTemplateId` is not exported.

- [ ] **Step 3: Implement it, then switch the insert.**
  - In `index.ts`, `insertRun` uses `getAdminClient().from("prompt_runs")` instead of the user client.
  - `prompt_template_id` is `await ownedTemplateId(input.promptTemplateId, lookup)`, where `lookup` queries `prompt_templates` with the admin client, `.eq("id", id).eq("user_id", user.id).maybeSingle()`.
  - `user_id` stays `user.id`.
  - Keep the retry without a template (a template deleted between the check and the insert).
  - Object access is already proven by the RLS load at `index.ts:221`, which returns 404 first.

- [ ] **Step 4: Run and check.** Run `deno test --config supabase/functions/deno.json --allow-env supabase/functions`, then `deno check --config supabase/functions/deno.json supabase/functions/run-prompt/index.ts`. Expected: PASS, and no type errors.

- [ ] **Step 5: Commit.**
```bash
git add supabase/functions/run-prompt
git commit -m "feat(run-prompt): insert runs with the service role after checking template ownership"
```

### Task 4: Notifications, reminders, Realtime and the reminder schedule

**Files:**
- Create: `supabase/migrations/20261210000003_notifications_reminders.sql`, `supabase/migrations/20261210000004_reminder_schedule.sql`
- Modify: `supabase/local-test/supabase_shim.sql`
- Test: `supabase/tests/database/29_notifications_reminders.test.sql`, `supabase/tests/database/30_reminder_schedule.test.sql`

**Interfaces:**
- Consumes: `pks_notify` (Task 1).
- Produces:
  - **Column** `knowledge_objects.reminder_notified_at timestamptz NULL`, and a partial index `idx_ko_reminders_due ON knowledge_objects (remind_at) WHERE remind_at IS NOT NULL AND reminder_notified_at IS NULL AND deleted_at IS NULL`.
  - **`touch_knowledge_object()`** is redefined from `20261114000001_content_model_and_versions.sql`, with `'reminder_notified_at'` added to `ignored`.
  - **`pks_reminder_state()`**, trigger `trg_knowledge_objects_reminder`, BEFORE INSERT OR UPDATE:
    - On INSERT with `remind_at <= now()`, set `reminder_notified_at := now()`.
    - On UPDATE where `remind_at` changed, set `reminder_notified_at := NULL`.
  - **`send_due_reminders(p_limit int DEFAULT 500) RETURNS int`**: SECURITY DEFINER, executable by `service_role` only.
    - It selects the spec's 4 conditions with `FOR UPDATE SKIP LOCKED`.
    - It stamps `reminder_notified_at = now()`.
    - It writes one `pks_notify(owner, 'reminder_due', 'Reminder', <title cut to 60, plus … when longer, in “ ”>, id)` per object.
    - It returns the count.
  - **`save_prompt_output_as_object`** is redefined from `20261209000002_trash_readers.sql:707`, with one change. Only on the path that inserts a new object, it calls `pks_notify(v_uid, 'prompt_saved', 'Prompt output saved', 'Created “<title cut to 60>”', v_new)`.
  - **Realtime:** `notifications` is added to publication `supabase_realtime` when it isn't already a member, checked through `pg_publication_tables`. The shim creates `supabase_realtime` (`CREATE PUBLICATION supabase_realtime;`) when `pg_publication` lacks it.
  - **Schedule:** job `pks-send-reminders`, `'* * * * *'`, `SELECT public.send_due_reminders();`. Same skip-when-missing `DO` block as `20261209000004_trash_purge_schedule.sql`.

- [ ] **Step 1: Write the failing tests.**

  `29_notifications_reminders.test.sql` (call `send_due_reminders()` directly as postgres):
  - **Due:** `remind_at = now() - interval '1 minute'`, set by UPDATE. The call returns 1 and writes 1 `reminder_due` notification for the owner, with `related_id` = the object. A second call returns 0. That is the idempotency check.
  - **Window:** `remind_at = now() - interval '8 days'` is not sent. A future `remind_at` is not sent. A trashed object is not sent.
  - **Re-arm** (Review Focus 4): after a reminder is sent, `UPDATE … SET remind_at = now() - interval '30 seconds'` clears the stamp, and the next call sends 1.
  - **No repeat** (Review Focus 4): after a reminder is sent, a content edit, then trash, then restore, then another call sends 0.
  - **Past at insert** (Review Focus 4): an INSERT with `remind_at = now() - interval '1 hour'` is never sent.
  - **The stamp is not an edit:** `revision` and `updated_at` are unchanged after the stamp.
  - **`prompt_saved`:** `save_prompt_output_as_object` as alice writes 1 `prompt_saved` notification linked to the new object. Calling it again for the same run returns the same id and writes no second notification.
  - **Realtime:** `notifications` is in `pg_publication_tables` for `supabase_realtime`.
  - `throws_ok` 42501 for `send_due_reminders()` as alice.

  `30_reminder_schedule.test.sql`: copy `26_trash_purge_schedule.test.sql`, for job `pks-send-reminders` and `'* * * * * SELECT public.send_due_reminders();'`.

- [ ] **Step 2: Run them and make sure they fail.** Run `bash supabase/local-test/run.sh`. Expected: 29 fails (the column is missing). 30 skips locally.

- [ ] **Step 3: Write both migrations and the shim change.**

- [ ] **Step 4: Run them and make sure they pass.** Run `bash supabase/local-test/run.sh`. Expected: all files pass. 11 still passes with the redefined save function.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261210000003_notifications_reminders.sql supabase/migrations/20261210000004_reminder_schedule.sql supabase/local-test/supabase_shim.sql supabase/tests/database/29_notifications_reminders.test.sql supabase/tests/database/30_reminder_schedule.test.sql
git commit -m "feat(db): reminder_due notifications every minute, prompt_saved, notifications on Realtime"
```

### Task 5: `record_export` RPC

**Files:**
- Create: `supabase/migrations/20261210000005_record_export.sql`
- Test: `supabase/tests/database/31_record_export.test.sql`

**Interfaces:**
- Consumes: `pks_audit_row`, `pks_notify` (Task 1); `consume_usage`, `can_read_object`.
- Produces: `public.record_export(p_object_ids uuid[], p_format text) RETURNS void`. SECURITY DEFINER, granted to `authenticated`.
  - **Errors, checked in this order:**
    1. No `auth.uid()`: 42501.
    2. Format not in the list: 22023.
    3. Distinct id count not between 1 and 10,000: 22023.
    4. Any id not owned by or readable to the caller (one set query using `can_read_object`): 42501.
    5. `consume_usage(uid, 'record_export', 60, 60)` comes back `limited`: P0001, "Too many exports. Try again in a minute."
  - **Audit**, one row per call, written to the caller:
    - One object: `pks_audit_row(uid, uid, 'export_run', 'knowledge_object', id, {format, objectCount: 1, title})`.
    - A bundle: `entity_type 'export_job'`, `entity_id NULL`, `{format, objectCount: n}`.
  - **Notification**, except for `pdf`:
    - One object: `'Export completed'`, body `“<title cut to 50, plus …>” as <Label>`, linked to the object.
    - A bundle: `'Bundle export completed'`, body `<n> objects exported as <Label>`, with no link.

- [ ] **Step 1: Write the failing test** `31_record_export.test.sql`. Assertions:
  - **One object** (alice's, `md`): 1 `export_run` with `entity_id` and `objectCount` 1, and 1 `export_completed` notification whose body ends `as Markdown`.
  - **Bundle** of `[a, b, a]` (Review Focus 5): `objectCount` 2, `entity_type 'export_job'`, body `2 objects exported as TXT`.
  - **`pdf`:** 1 audit row and 0 notifications.
  - **Shared object:** bob (a viewer) exports alice's shared object. The row goes to bob.
  - **Bad inputs:**
    - format `'zip'`: 22023.
    - `'{}'`: 22023.
    - 10,001 ids from `array_agg(gen_random_uuid())`: 22023.
  - **Unreadable id** (Review Focus 5): alice exports `[hers, bob's private]`. Expected: 42501, and 0 audit rows and 0 notifications written by the call.
  - **Rate limit:** use a fresh user (carol) with no earlier calls. The 61st call in a loop raises P0001. Run it inside a `DO` block that counts the successes, and assert 60.

- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: 31 fails, because the function doesn't exist.

- [ ] **Step 3: Write the migration.**

- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: all files pass.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261210000005_record_export.sql supabase/tests/database/31_record_export.test.sql
git commit -m "feat(db): record_export RPC writes export audit row and notification"
```

### Task 6: Server-made slugs

**Files:**
- Create: `supabase/migrations/20261210000006_slugs.sql`
- Test: `supabase/tests/database/32_slugs.test.sql`

**Interfaces:**
- Produces:
  - **`public.pks_slugify(p_title text) RETURNS text`**, IMMUTABLE. It mirrors `frontend/src/lib/slugify.js` in this order:
    1. trim
    2. `lower`
    3. strip `[^a-z0-9\s-]`
    4. `\s+` becomes `-`
    5. collapse repeated `-`
    6. strip one `-` from each end
    7. `left(…, 120)`
  - **`public.set_object_slug()`**, SECURITY DEFINER (so the clash check sees every row of the owner), revoked from clients. It is used by `trg_knowledge_objects_slug`, BEFORE INSERT OR UPDATE OF title, slug. The name sorts after `trg_knowledge_objects_guard`, so the guard sees the client's raw values.
  - **`guard_knowledge_object_update()`** is redefined from `20261115000002_version_ordering_and_attribution.sql`, with two changes:
    - `'slug'` is added to `editor_writable`.
    - The `NEW.slug := OLD.slug` branch for non-owners is removed.
  - **Backfill:** `set_config('pks.backfill', 'on', true)`, then `UPDATE knowledge_objects SET slug = NULL WHERE slug IS NULL OR slug = ''`, then `set_config('pks.backfill', 'off', true)`. The touch trigger keeps `revision` and `updated_at` in backfill mode.

- [ ] **Step 1: Write the failing test** `32_slugs.test.sql`. Assertions:
  - **`pks_slugify` cases:**

    | Input | Output |
    |---|---|
    | `'  Q4 Plan  '` | `'q4-plan'` |
    | `'!!!'` | `''` |
    | `''` | `''` |
    | `'Hello,   World!'` | `'hello-world'` |
    | `'a--b'` | `'a-b'` |
    | `' -x- '` | `'x'` |
    | `'Café Notes'` | `'caf-notes'` |
    | `repeat('a', 130)` | 120 characters |

  - **Insert:** id `abcdef12-…`, title `'  Q4 Plan  '`, sent slug `'client-made'`. The slug is `'q4-plan-abcdef12'`.
  - **Untitled:** title `'!!!'` gives `'untitled-<8>'`.
  - **Rename** as alice gives the new slug. Sending `slug = 'x'` alone gives the slug recomputed from the title.
  - **Editor rename** (Review Focus 3): as bob, an editor, `UPDATE … SET title = 'Bob title', slug = 'stale'` lives, and the slug is `'bob-title-<8>'`. Bob changing `status` still throws 42501.
  - **Clash:** two objects of alice's whose ids share the first 8 hex characters and have the same title. The second gets the 12-hex suffix.
  - **Backfill:** run the migration's backfill statement again in the test after setting a row's slug to NULL. The row gets a slug, and its `revision` is unchanged.

- [ ] **Step 2: Run it and make sure it fails.** Run `bash supabase/local-test/run.sh`. Expected: 32 fails, because `pks_slugify` doesn't exist.

- [ ] **Step 3: Write the migration.**

- [ ] **Step 4: Run it and make sure it passes.** Run `bash supabase/local-test/run.sh`. Expected: all files pass. In 03, any assertion that the owner's slug is kept for editors is rewritten to the new rule.

- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261210000006_slugs.sql supabase/tests/database/32_slugs.test.sql supabase/tests/database/03_shared_guard.test.sql
git commit -m "feat(db): slug trigger makes every slug; slugs follow renames by anyone"
```

### Task 7: Client stops writing records, adds `recordExport` and the guard test

**Files:**
- Modify: `frontend/src/data/database.types.ts`, `frontend/src/data/exports.ts`
- Modify: `features/capture/QuickCaptureForm.tsx`, `pages/ObjectNew.jsx`, `features/object/hooks/useObjectActions.ts`, `features/object/hooks/useObjectExport.ts`, `features/object/hooks/useRunPrompt.ts`, `features/objects/hooks/useDashboardBulkActions.js`, `constants/index.js`
- Delete: `frontend/src/lib/audit.js`, `frontend/src/lib/notifications.js`
- Test: `frontend/src/data/exports.test.ts` (create or extend), `frontend/src/test/recordsGuard.test.ts`, plus the tests that mock the deleted modules: `QuickCaptureDialog.test.tsx`, `AiPanel.test.tsx`, `useObjectActions.test.tsx`, `ObjectPageMobile.test.tsx`, `ObjectPage.test.tsx`, `useDashboardBulkActions.test.jsx`, `ObjectNew.test.jsx`, `QuickCapture.test.jsx`

**Interfaces:**
- Consumes: `record_export` (Task 5).
- Produces: `recordExport(ids: string[], format: ExportFormat): Promise<void>` in `data/exports.ts`. It calls `db.rpc('record_export', { p_object_ids: ids, p_format: format })`. On an error it calls `reportError(error)` and resolves. It never throws.
- **Types:** in `database.types.ts`, add `audit_logs.actor_id`, `knowledge_objects.reminder_notified_at` and the `record_export` function entry. CI's database job warns if they drift. If so, commit its `database-types` artifact.

- [ ] **Step 1: Write the failing tests.**
  - **`exports.test.ts`:**
    - `recordExport(['a'], 'md')` calls rpc `record_export` with `{ p_object_ids: ['a'], p_format: 'md' }`.
    - An rpc error resolves and calls `reportError`.
  - **`recordsGuard.test.ts`**, walking `frontend/src` as `reviewGuards.test.ts` does, with test files excluded. No file matches:
    - `/\.from\(\s*['"]notifications['"]\s*\)\s*\.(insert|upsert)\(/`
    - `/\.from\(\s*['"]audit_logs['"]\s*\)[^;]*\.(insert|update|upsert|delete)\(/`

    The test also checks that each pattern matches a known-bad sample string, so it can't pass vacuously.
  - **Call-site tests:**
    - `useObjectExport` calls `recordExport([id], fmt)` after a download, `pdf` included.
    - Bulk export calls `recordExport(<ids of the objects exported>, exportFormat)`.
    - Neither calls the removed modules.

- [ ] **Step 2: Run them and make sure they fail.** Run `cd frontend && npx vitest run --maxWorkers=2 src/data/exports.test.ts src/test/recordsGuard.test.ts`. Expected: `recordExport` is missing, and the guard fails on `lib/audit.js` and `lib/notifications.js`.

- [ ] **Step 3: Implement it.**
  - Add `recordExport`.
  - Remove every `logAudit` and `createNotification` call and import at the six call sites. Each `deliverWebhookEvent` call stays.
  - In `useObjectExport`, call `void recordExport([object.id], fmt)` after a successful download.
  - In the bulk export, call `void recordExport(objs.map((o) => o.id), exportFormat)`.
  - Delete `lib/audit.js` and `lib/notifications.js`.
  - Drop `AUDIT_ACTIONS` and `AUDIT_ENTITY_TYPES` from `constants/index.js` if nothing imports them any more.
  - Update the listed tests' mocks.

- [ ] **Step 4: Run and check.** Run `cd frontend && npm run lint && npm run typecheck && npx vitest run --maxWorkers=2`. Expected: all pass.

- [ ] **Step 5: Commit.**
```bash
git add -A frontend/src
git commit -m "feat(client): server writes audit rows and notifications; recordExport after downloads; guard test"
```

### Task 8: Client stops making slugs

**Files:**
- Modify: `frontend/src/pages/ObjectNew.jsx`, `frontend/src/features/object/save/queueCore.ts:117`, `frontend/src/features/object/save/saveTypes.ts:55`
- Delete: `frontend/src/lib/slugify.js`, `frontend/src/lib/objectForm.js`, `frontend/src/lib/objectForm.test.js` (`slugForTitle` is its only export)
- Test: `saveQueue.test.ts`, `saveQueue.failures.test.ts:185`, `ObjectPage.test.tsx:277`, `ObjectNew.test.jsx:102`

**Interfaces:**
- Produces: `Patch` in `saveTypes.ts` loses `slug`.

- [ ] **Step 1: Change the tests first.**
  - `saveQueue.test.ts` "an owner title change sends a slug" becomes "a title change sends no slug". The patch has `title` and no `slug` key.
  - `ObjectPage.test.tsx:277` expects `{ title: 'New' }`.
  - `ObjectNew.test.jsx:102` expects `sent.slug` to be `undefined`.
  - In `saveQueue.failures.test.ts:185`, the fixture's slug becomes a literal `'a-<8>'` string.

- [ ] **Step 2: Run them and make sure they fail.** Run `cd frontend && npx vitest run --maxWorkers=2 src/features/object src/pages/ObjectNew.test.jsx`. Expected: the 3 changed assertions fail.

- [ ] **Step 3: Implement it.**
  - Remove `slug` from the `ObjectNew` row and its `slugify` import.
  - Remove the `slugForTitle` line in `queueCore.ts`.
  - Delete the three files.

- [ ] **Step 4: Run and check.** Run `cd frontend && npm run typecheck && npx vitest run --maxWorkers=2`. Expected: all pass, and `grep -rn "slugify\|slugForTitle" frontend/src` finds nothing.

- [ ] **Step 5: Commit.**
```bash
git add -A frontend/src
git commit -m "refactor(client): stop computing slugs; the database makes them"
```

### Task 9: Live bell through Realtime

**Files:**
- Create: `frontend/src/data/notificationsRealtime.ts` (+ `.test.ts`), `frontend/src/features/shell/useNotificationsRealtime.ts` (+ `.test.tsx`)
- Modify: `frontend/src/features/shell/AppLayout.jsx`

**Interfaces:**
- Consumes: `invalidateNotifications(client)` from `data/notifications.ts`.
- Produces:
  - `subscribeToNotifications(userId: string, onInsert: () => void): () => void` in `data/notificationsRealtime.ts`.
    - It opens `db.channel(\`notifications:${userId}\`)` with `.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: \`user_id=eq.${userId}\` }, onInsert).subscribe()`.
    - It returns a cleanup that calls `db.removeChannel(channel)`.
    - A subscribe status of `CHANNEL_ERROR` or `TIMED_OUT` is ignored. TanStack's refetch on focus stays the fallback.
  - `useNotificationsRealtime(userId: string | null): void`. It subscribes when `userId` is set and invalidates notifications on each insert. It unsubscribes when `userId` changes or becomes null (sign-out) and on unmount.
  - `AppLayout` calls `useNotificationsRealtime(user?.id ?? null)` once, on desktop and mobile alike.

- [ ] **Step 1: Write the failing tests** with a mocked `db.channel` that records `on`, `subscribe` and `removeChannel`.
  - `subscribeToNotifications('u1', cb)` registers the INSERT filter `user_id=eq.u1`. Firing the handler calls `cb`. The cleanup calls `removeChannel`.
  - A subscribe callback with `'CHANNEL_ERROR'` doesn't throw.
  - **Hook:**
    - An insert event calls `invalidateQueries` with `qk.notifications.all`.
    - Rerendering with `null` removes the channel.
    - Rerendering with `'u2'` removes the old channel and opens `notifications:u2`.

- [ ] **Step 2: Run them and make sure they fail.** Run `cd frontend && npx vitest run --maxWorkers=2 src/data/notificationsRealtime.test.ts src/features/shell/useNotificationsRealtime.test.tsx`. Expected: modules not found.

- [ ] **Step 3: Implement both modules and mount the hook in `AppLayout`.**

- [ ] **Step 4: Run and check.** Run `cd frontend && npx vitest run --maxWorkers=2 && npm run typecheck`. Expected: all pass. `AppShell.test.jsx` still passes; extend its `db` mock with `channel` and `removeChannel` if it needs them.

- [ ] **Step 5: Commit.**
```bash
git add frontend/src/data/notificationsRealtime.ts frontend/src/data/notificationsRealtime.test.ts frontend/src/features/shell/useNotificationsRealtime.ts frontend/src/features/shell/useNotificationsRealtime.test.tsx frontend/src/features/shell/AppLayout.jsx
git commit -m "feat(client): notification bell updates live through Realtime"
```

### Task 10: Renderers for the new notifications and Activity rows

**Files:**
- Modify: `frontend/src/features/shell/NotificationRow.tsx`, `frontend/src/features/settings/sections/ActivitySection.tsx`, `frontend/src/data/auditLogs.ts`, `frontend/src/constants/index.js`
- Test: `frontend/src/features/shell/NotificationCenter.test.tsx`, `frontend/src/features/settings/sections/ActivitySection.test.tsx`

**Interfaces:**
- Consumes: `audit_logs.actor_id` (Task 1, typed in Task 7).
- Produces:
  - `AuditRow` gains `actor_id: string | null`, and `useAuditLogs` selects it.
  - `AUDIT_ACTION_LIST` gains `object_restore`, `link_add`, `link_remove`, `tag_add`, `tag_remove`, `domain_add`, `domain_remove`.

**Notification icons** (lucide). The old types keep theirs.

| Type | Icon |
|---|---|
| `export_completed` | `Download` |
| `prompt_saved` | `Sparkles` |
| `reminder_due` | `AlarmClock` |
| `object_created` (old rows) | `FilePlus` |
| `prompt_completed` (old rows) | `Sparkles` |

Every type links to `related_id`, as rows do today.

**Activity labels and sentences.** `what` is the quoted object title. "a tag" or "a domain" is used when `name` is missing.

| action | Filter label | Sentence |
|---|---|---|
| `object_restore` | Restored from Trash | `restored ${what} from Trash` |
| `link_add` | Links added | `linked ${what} to “${to_title}”` (“another object” when missing) |
| `link_remove` | Links removed | `removed a link from ${what}` |
| `tag_add` | Tags added | `tagged ${what} “${name}”` |
| `tag_remove` | Tags removed | `removed tag “${name}” from ${what}` |
| `domain_add` | Domains added | `added ${what} to domain “${name}”` |
| `domain_remove` | Domains removed | `removed ${what} from domain “${name}”` |

- **Subject:**
  - `object_purged` has none, as today.
  - When `actor_id` is set and isn't the signed-in user, the subject is **A collaborator**.
  - Otherwise it is **You** (old rows have a NULL `actor_id`).

- [ ] **Step 1: Write the failing tests.**
  - **NotificationCenter:**
    - A `reminder_due` row renders its title and links to `/objects/<related_id>`.
    - A bundle `export_completed` row with no `related_id` renders without a link.
  - **ActivitySection:**
    - A `tag_add` row with `{title: 'Alpha', name: 'work'}` reads "You tagged “Alpha” “work”".
    - A `link_add` row by another `actor_id` starts "A collaborator".
    - The action filter offers "Restored from Trash".

- [ ] **Step 2: Run them and make sure they fail.** Run `cd frontend && npx vitest run --maxWorkers=2 src/features/shell/NotificationCenter.test.tsx src/features/settings/sections/ActivitySection.test.tsx`. Expected: the new cases fail.

- [ ] **Step 3: Implement it.** Add the icons, labels, sentences, subject rule and `actor_id` select.

- [ ] **Step 4: Run and check.** Run `cd frontend && npm run lint && npm run typecheck && npx vitest run --maxWorkers=2 && npm run build && npm run check:css`. Expected: all pass, and the CSS stays at or under 142,000 bytes.

- [ ] **Step 5: Commit.**
```bash
git add frontend/src
git commit -m "feat(client): render reminder, export and prompt notifications; Activity labels and actor"
```

---

## Rollout (owner, after the branch review)

This part has an edge function that must go out **before** the migrations. Migration 2 drops the client INSERT policy on `prompt_runs`, so `run-prompt` has to already insert with the service role.

1. CI green on the PR, the `database` job included. Commit the `database-types` artifact if the job warns of drift.
2. Back up prod with the PowerShell `pg_dump` recipe (memory: Phase 0a1 rollout).
3. `supabase functions deploy run-prompt`.
4. Push migrations `20261210000001`–`20261210000006`.
5. Check:
   - `cron.job` has `pks-send-reminders` and it is active.
   - `pg_publication_tables` lists `notifications` under `supabase_realtime`.
   - `SELECT count(*) FROM knowledge_objects WHERE slug IS NULL OR slug = ''` returns 0.
6. Merge. Vercel deploys the frontend.
7. **Exit check in prod:** set a reminder 2 minutes ahead. It reaches the bell without a reload.
