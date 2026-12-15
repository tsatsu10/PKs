BEGIN;
SELECT plan(89);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');
SELECT tests.create_user('carol');

-- Inside one pgTAP transaction now() is fixed, so "waiting" is done by moving timestamps into the
-- past, and a scheduled delay shows up as exactly next_attempt_at - now().
CREATE FUNCTION pg_temp.due(p_id uuid) RETURNS void LANGUAGE sql AS $$
  UPDATE public.webhook_deliveries SET next_attempt_at = now() - interval '1 minute' WHERE id = p_id;
$$;
-- claim (everything due), then report the row's own attempt as failed with HTTP 500; returns the
-- new status, plus the delay in seconds while it waits for a retry; then makes a retry due.
CREATE FUNCTION pg_temp.fail_once(p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_att int; v_st text; v_wait numeric;
BEGIN
  PERFORM count(*) FROM public.claim_webhook_deliveries();
  SELECT attempts INTO v_att FROM public.webhook_deliveries WHERE id = p_id;
  v_st := public.finish_webhook_delivery(p_id, v_att, 500, NULL);
  IF v_st = 'pending' THEN
    SELECT round(extract(epoch FROM next_attempt_at - now())) INTO v_wait FROM public.webhook_deliveries WHERE id = p_id;
    PERFORM pg_temp.due(p_id);
    RETURN v_st || ':' || v_wait;
  END IF;
  RETURN v_st;
END;
$$;

INSERT INTO public.integrations (id, user_id, name, type, enabled, config, webhook_secret) VALUES
  ('a0000000-0000-0000-0000-00000000000a', tests.uid('alice'), 'A', 'webhook', true, '{"url":"https://a.example.com/h","events":[]}', 's3cret'),
  ('a0000000-0000-0000-0000-00000000000b', tests.uid('alice'), 'B', 'webhook', true, '{"url":"https://b.example.com/h","events":[]}', NULL),
  ('a0000000-0000-0000-0000-00000000000c', tests.uid('alice'), 'C', 'webhook', true, '{"url":"https://c.example.com/h","events":["object.created"]}', NULL),
  ('a0000000-0000-0000-0000-00000000000d', tests.uid('alice'), 'D', 'webhook', true, '{"url":"https://d.example.com/h","events":"object.created"}', NULL),
  ('a0000000-0000-0000-0000-00000000000e', tests.uid('alice'), 'E', 'webhook', false, '{"url":"https://e.example.com/h","events":[]}', NULL),
  ('a0000000-0000-0000-0000-00000000000f', tests.uid('alice'), 'R', 'webhook', true, '{"url":"https://r.example.com/h","events":[]}', NULL),
  ('a0000000-0000-0000-0000-000000000010', tests.uid('alice'), 'S', 'webhook', true, '{"url":"https://s.example.com/h","events":[]}', NULL),
  ('a0000000-0000-0000-0000-000000000011', tests.uid('alice'), 'P', 'webhook', true, '{"url":"https://p.example.com/h","events":[]}', NULL),
  ('a0000000-0000-0000-0000-000000000012', tests.uid('alice'), 'G', 'generic', true, '{"url":"https://g.example.com/h","events":[]}', NULL),
  ('b0000000-0000-0000-0000-00000000000a', tests.uid('bob'), 'BobHook', 'webhook', true, '{"url":"https://bob.example.com/h","events":[]}', NULL);
DELETE FROM public.webhook_deliveries;
DELETE FROM public.notifications;

-- ---------- claim ----------
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, payload, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000001', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', '{"n":1}', now() - interval '2 minutes'),
  ('d1000000-0000-0000-0000-000000000002', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', '{"n":2}', now() - interval '1 minute'),
  ('d1000000-0000-0000-0000-000000000003', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', '{"n":3}', now() + interval '1 hour');
CREATE TEMP TABLE claimed AS SELECT * FROM public.claim_webhook_deliveries(0);
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT count(*)::int FROM claimed), 2, 'claim returns the two due rows, not the future one');
SELECT is((SELECT array_agg(id ORDER BY id) FROM claimed),
  ARRAY['d1000000-0000-0000-0000-000000000001','d1000000-0000-0000-0000-000000000002']::uuid[], 'the due rows');
SELECT is((SELECT array_agg(DISTINCT attempts)::text FROM claimed), '{1}', 'attempts is 1 on the first claim');
SELECT is((SELECT array_agg(DISTINCT url || '|' || secret)::text FROM claimed), '{https://a.example.com/h|s3cret}', 'claim returns the url and secret');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE status = 'delivering' AND claimed_at IS NOT NULL), 2, 'claimed rows are delivering with claimed_at');
TRUNCATE claimed;
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT count(*)::int FROM claimed), 0, 'a second claim finds nothing (fresh claims are not stale)');

-- ---------- current settings win ----------
DELETE FROM public.webhook_deliveries;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000011', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000b', 'object.created', now() - interval '1 minute');
UPDATE public.integrations SET config = '{"url":"https://b2.example.com/new","events":[]}', webhook_secret = 'rotated'
  WHERE id = 'a0000000-0000-0000-0000-00000000000b';
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT url || '|' || secret FROM claimed), 'https://b2.example.com/new|rotated', 'claim uses the integration''s current url and secret');
TRUNCATE claimed;

-- ---------- turned off / unsubscribed / deleted while waiting ----------
DELETE FROM public.webhook_deliveries;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000021', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000b', 'object.created', now() - interval '1 minute');
UPDATE public.integrations SET enabled = false WHERE id = 'a0000000-0000-0000-0000-00000000000b';
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT count(*)::int FROM claimed), 0, 'a turned-off webhook gets nothing claimed');
SELECT is((SELECT status || '|' || last_error FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000021'),
  'cancelled|Webhook turned off', 'its row is cancelled');
UPDATE public.integrations SET enabled = true WHERE id = 'a0000000-0000-0000-0000-00000000000b';
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT count(*)::int FROM claimed), 0, 'turning it back on does not resurrect the row');
SELECT is((SELECT status FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000021'), 'cancelled', 'still cancelled');

-- a stale claim on a turned-off webhook is cancelled too, not reclaimed
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, status, attempts, claimed_at, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000022', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000e', 'object.created', 'delivering', 1, now() - interval '6 minutes', now() - interval '7 minutes');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT count(*)::int FROM claimed), 0, 'a stale claim on a disabled webhook is not reclaimed');
SELECT is((SELECT status FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000022'), 'cancelled', 'it is cancelled');

-- events changed: object.created cancelled, ping still goes out
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000031', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000c', 'object.created', now() - interval '1 minute'),
  ('d1000000-0000-0000-0000-000000000032', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000c', 'ping', now() - interval '1 minute');
UPDATE public.integrations SET config = '{"url":"https://c.example.com/h","events":["export.completed"]}' WHERE id = 'a0000000-0000-0000-0000-00000000000c';
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT array_agg(id)::text FROM claimed), '{d1000000-0000-0000-0000-000000000032}', 'only the ping is claimed after events changed');
SELECT is((SELECT status || '|' || last_error FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000031'),
  'cancelled|No longer subscribed', 'the unsubscribed event is cancelled');
TRUNCATE claimed;

-- odd events (a string) still means all events
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000033', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000d', 'export.completed', now() - interval '1 minute');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT array_agg(id)::text FROM claimed), '{d1000000-0000-0000-0000-000000000033}', 'a string events value counts as all events');
TRUNCATE claimed;

-- no usable url (config '{}', NULL, or url null): cancelled, never claimed with a NULL url
INSERT INTO public.integrations (id, user_id, name, type, enabled, config) VALUES
  ('a0000000-0000-0000-0000-000000000021', tests.uid('bob'), 'U1', 'webhook', true, '{"url":"https://u1.example.com/h"}'),
  ('a0000000-0000-0000-0000-000000000022', tests.uid('bob'), 'U2', 'webhook', true, '{"url":"https://u2.example.com/h"}'),
  ('a0000000-0000-0000-0000-000000000023', tests.uid('bob'), 'U3', 'webhook', true, '{"url":"https://u3.example.com/h"}');
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-0000000000a1', tests.uid('bob'), 'a0000000-0000-0000-0000-000000000021', 'object.created', now() - interval '1 minute'),
  ('d1000000-0000-0000-0000-0000000000a2', tests.uid('bob'), 'a0000000-0000-0000-0000-000000000022', 'object.created', now() - interval '1 minute'),
  ('d1000000-0000-0000-0000-0000000000a3', tests.uid('bob'), 'a0000000-0000-0000-0000-000000000023', 'ping', now() - interval '1 minute');
UPDATE public.integrations SET config = '{}' WHERE id = 'a0000000-0000-0000-0000-000000000021';
UPDATE public.integrations SET config = NULL WHERE id = 'a0000000-0000-0000-0000-000000000022';
UPDATE public.integrations SET config = '{"url":null}' WHERE id = 'a0000000-0000-0000-0000-000000000023';
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT count(*)::int FROM claimed), 0, 'config {}, NULL or url null: nothing claimed');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE id::text LIKE 'd1000000-0000-0000-0000-0000000000a%' AND status = 'cancelled' AND last_error = 'Webhook turned off'), 3, 'those rows are cancelled');
TRUNCATE claimed;

-- deleting the integration removes its rows
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000c'), 2, 'rows exist before the delete');
DELETE FROM public.integrations WHERE id = 'a0000000-0000-0000-0000-00000000000c';
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000c'), 0, 'deleting an integration removes its rows');

-- ---------- retry schedule and give-up notification ----------
DELETE FROM public.webhook_deliveries;
DELETE FROM public.notifications;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000041', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000f', 'object.created', now() - interval '1 minute');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000041'), 'pending:60', 'failure 1: back to pending, 1 minute');
SELECT is((SELECT last_error || '|' || last_status || '|' || attempts FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000041'),
  'HTTP 500|500|1', 'last_error is HTTP 500');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000041'), 'pending:300', 'failure 2: 5 minutes');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000041'), 'pending:1800', 'failure 3: 30 minutes');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000041'), 'pending:7200', 'failure 4: 2 hours');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000041'), 'pending:43200', 'failure 5: 12 hours');
SELECT is((SELECT count(*)::int FROM public.notifications), 0, 'no notification before the last attempt');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000041'), 'failed', 'failure 6: failed');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE user_id = tests.uid('alice') AND type = 'webhook_failing'
            AND related_type = 'integration' AND related_id = 'a0000000-0000-0000-0000-00000000000f'), 1, 'one webhook_failing notification');
SELECT is((SELECT title || '|' || body FROM public.notifications WHERE type = 'webhook_failing'),
  'Webhook failing|' || chr(8220) || 'R' || chr(8221) || ' could not receive object.created after 6 attempts.', 'notification text');

INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000042', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000f', 'object.created', now() - interval '1 minute');
SELECT count(pg_temp.fail_once('d1000000-0000-0000-0000-000000000042')) FROM generate_series(1, 6);
SELECT is((SELECT status FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000042'), 'failed', 'a second row also gives up');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE type = 'webhook_failing'), 1, 'still one notification within 24 hours');
UPDATE public.notifications SET created_at = now() - interval '25 hours';
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, status, attempts, next_attempt_at, claimed_at) VALUES
  ('d1000000-0000-0000-0000-000000000043', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000f', 'object.created', 'delivering', 6, now() - interval '1 minute', now());
SELECT is(public.finish_webhook_delivery('d1000000-0000-0000-0000-000000000043', 6, 500, NULL), 'failed', 'the 6th attempt fails');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE type = 'webhook_failing'), 2, 'a day later it notifies again');

-- ---------- delivered, errors, gone ----------
DELETE FROM public.webhook_deliveries;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000051', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', now() - interval '1 minute');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000051'), 'pending:60', 'first attempt fails');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT attempts FROM claimed), 2, 'second claim is attempt 2');
SELECT is(public.finish_webhook_delivery('d1000000-0000-0000-0000-000000000051', 2, 204, NULL), 'delivered', 'a 204 delivers');
SELECT is((SELECT last_status::text || '|' || (delivered_at IS NOT NULL)::text || '|' || (last_error IS NULL)::text FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000051'),
  '204|true|true', 'delivered_at set, last_status 204, last_error cleared');
TRUNCATE claimed;

INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000052', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', now() - interval '1 minute');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
TRUNCATE claimed;
SELECT is(public.finish_webhook_delivery('d1000000-0000-0000-0000-000000000052', 1, NULL, 'timeout'), 'pending', 'a thrown error counts as a failure');
SELECT is((SELECT last_error || '|' || (last_status IS NULL)::text FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000052'), 'timeout|true', 'last_error is the error');
SELECT pg_temp.due('d1000000-0000-0000-0000-000000000052');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
TRUNCATE claimed;
SELECT is(public.finish_webhook_delivery('d1000000-0000-0000-0000-000000000052', 2, 500, repeat('x', 600)), 'pending', 'second failure');
SELECT is((SELECT length(last_error) FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000052'), 500, 'last_error is cut to 500 characters');
SELECT is(public.finish_webhook_delivery('d1000000-0000-0000-0000-000000000052', 2, 500, NULL), 'pending', 'a report for a row that is not delivering changes nothing');
SELECT is(public.finish_webhook_delivery(gen_random_uuid(), 1, 200, NULL), NULL, 'a missing row gives NULL');

-- ---------- stale claims ----------
DELETE FROM public.webhook_deliveries;
DELETE FROM public.notifications;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, status, attempts, claimed_at, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000061', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', 'delivering', 1, now() - interval '6 minutes', now() - interval '7 minutes');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT attempts FROM claimed), 2, 'a stale claim is reclaimed as attempt 2');
SELECT is(public.finish_webhook_delivery('d1000000-0000-0000-0000-000000000061', 1, 200, NULL), 'delivering', 'a late report for attempt 1 is ignored');
SELECT is((SELECT status || '|' || attempts || '|' || (last_status IS NULL)::text FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000061'),
  'delivering|2|true', 'and changes nothing');
SELECT is(public.finish_webhook_delivery('d1000000-0000-0000-0000-000000000061', NULL, 200, NULL), 'delivering', 'a NULL attempt is ignored');
SELECT is((SELECT status || '|' || attempts FROM public.webhook_deliveries WHERE id = 'd1000000-0000-0000-0000-000000000061'),
  'delivering|2', 'and changes nothing');
TRUNCATE claimed;

-- a due ping is claimed before older due events when the limit is 1
DELETE FROM public.webhook_deliveries;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000062', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', now() - interval '10 minutes'),
  ('d1000000-0000-0000-0000-000000000063', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'ping', now() - interval '1 minute');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries(1);
SELECT is((SELECT array_agg(id)::text FROM claimed), '{d1000000-0000-0000-0000-000000000063}', 'a due ping is claimed before older events');
TRUNCATE claimed;

DELETE FROM public.webhook_deliveries;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, status, attempts, claimed_at, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000062', tests.uid('alice'), 'a0000000-0000-0000-0000-000000000010', 'object.created', 'delivering', 6, now() - interval '6 minutes', now() - interval '7 minutes'),
  ('d1000000-0000-0000-0000-000000000063', tests.uid('alice'), 'a0000000-0000-0000-0000-000000000010', 'export.completed', 'delivering', 6, now() - interval '6 minutes', now() - interval '7 minutes'),
  ('d1000000-0000-0000-0000-000000000064', tests.uid('alice'), 'a0000000-0000-0000-0000-000000000011', 'ping', 'delivering', 1, now() - interval '6 minutes', now() - interval '7 minutes');
INSERT INTO claimed SELECT * FROM public.claim_webhook_deliveries();
SELECT is((SELECT count(*)::int FROM claimed), 0, 'stale rows on their last attempt are not retried');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE status = 'failed' AND last_error = 'Worker stopped before finishing'), 3, 'they become failed');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE type = 'webhook_failing' AND related_id = 'a0000000-0000-0000-0000-000000000010'), 1, 'two stale events of one webhook write one notification');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE related_id = 'a0000000-0000-0000-0000-000000000011'), 0, 'a stale ping gives no notification');
TRUNCATE claimed;

-- ---------- ping: one attempt ----------
DELETE FROM public.webhook_deliveries;
DELETE FROM public.notifications;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, payload, next_attempt_at) VALUES
  ('d1000000-0000-0000-0000-000000000071', tests.uid('alice'), 'a0000000-0000-0000-0000-000000000011', 'ping', '{}', now() - interval '1 minute');
SELECT is(pg_temp.fail_once('d1000000-0000-0000-0000-000000000071'), 'failed', 'a ping fails after one attempt');
SELECT is((SELECT count(*)::int FROM public.notifications), 0, 'and writes no notification');

-- ---------- storage ----------
DELETE FROM public.storage_deletions;
INSERT INTO public.storage_deletions (id, path, user_id, attempts, enqueued_at) VALUES
  ('e1000000-0000-0000-0000-000000000001', tests.uid('alice') || '/f1/a.txt', tests.uid('alice'), 0, now() - interval '4 minutes'),
  ('e1000000-0000-0000-0000-000000000002', tests.uid('bob') || '/f2/b.txt', tests.uid('alice'), 0, now() - interval '3 minutes'),
  ('e1000000-0000-0000-0000-000000000003', tests.uid('alice') || '/f3/c.txt', tests.uid('alice'), 10, now() - interval '2 minutes'),
  ('e1000000-0000-0000-0000-000000000004', tests.uid('alice') || '/f4/d.txt', tests.uid('alice'), 0, now() - interval '1 minute');
SELECT is((SELECT bucket || '|' || path || '|' || user_id::text FROM public.list_storage_deletions(1)),
  'pks-files|' || tests.uid('alice') || '/f1/a.txt|' || tests.uid('alice'), 'limit, columns and oldest first');
SELECT is((SELECT array_agg(id ORDER BY id)::text FROM public.list_storage_deletions()),
  '{e1000000-0000-0000-0000-000000000001,e1000000-0000-0000-0000-000000000004}', 'list returns the owner-folder rows under 10 attempts');
SELECT is((SELECT attempts || '|' || last_error FROM public.storage_deletions WHERE id = 'e1000000-0000-0000-0000-000000000002'),
  '10|Path outside the owner folder', 'a foreign path is parked');
SELECT public.finish_storage_deletion('e1000000-0000-0000-0000-000000000001', NULL);
SELECT is((SELECT count(*)::int FROM public.storage_deletions WHERE id = 'e1000000-0000-0000-0000-000000000001'), 0, 'finish without error deletes the row');
SELECT public.finish_storage_deletion('e1000000-0000-0000-0000-000000000004', 'boom');
SELECT is((SELECT attempts || '|' || last_error FROM public.storage_deletions WHERE id = 'e1000000-0000-0000-0000-000000000004'), '1|boom', 'finish with an error counts an attempt');

-- ---------- retention ----------
DELETE FROM public.webhook_deliveries;
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, status, delivered_at, created_at) VALUES
  ('d1000000-0000-0000-0000-000000000081', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', 'delivered', now() - interval '31 days', now() - interval '31 days'),
  ('d1000000-0000-0000-0000-000000000082', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', 'delivered', now() - interval '29 days', now() - interval '29 days');
INSERT INTO public.webhook_deliveries (id, user_id, integration_id, event, status, created_at) VALUES
  ('d1000000-0000-0000-0000-000000000083', tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', 'failed', now() - interval '31 days');
SELECT is(public.prune_webhook_deliveries(), 1, 'prune deletes one row');
SELECT is((SELECT array_agg(id ORDER BY id)::text FROM public.webhook_deliveries),
  '{d1000000-0000-0000-0000-000000000082,d1000000-0000-0000-0000-000000000083}', 'recent delivered and old failed rows stay');

-- ---------- kick ----------
DELETE FROM public.webhook_deliveries;
DELETE FROM public.storage_deletions;
SELECT is(public.pks_kick_worker('webhooks'), 'idle', 'webhooks: idle when nothing is due');
SELECT is(public.pks_kick_worker('storage'), 'idle', 'storage: idle when nothing is queued');
INSERT INTO public.webhook_deliveries (user_id, integration_id, event, next_attempt_at)
  VALUES (tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', now() + interval '1 hour');
SELECT is(public.pks_kick_worker('webhooks'), 'idle', 'a row that is not due yet is idle');
INSERT INTO public.webhook_deliveries (user_id, integration_id, event, next_attempt_at)
  VALUES (tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', now() - interval '1 minute');
SELECT ok(public.pks_kick_worker('webhooks') IN ('unavailable', 'unconfigured'), 'webhooks: due row, no pg_net or no Vault secrets');
DELETE FROM public.webhook_deliveries;
INSERT INTO public.webhook_deliveries (user_id, integration_id, event, status, attempts, claimed_at)
  VALUES (tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created', 'delivering', 1, now() - interval '6 minutes');
SELECT ok(public.pks_kick_worker('webhooks') IN ('unavailable', 'unconfigured'), 'webhooks: a stale claim counts as work');
INSERT INTO public.storage_deletions (path, user_id) VALUES (tests.uid('alice') || '/x.txt', tests.uid('alice'));
SELECT ok(public.pks_kick_worker('storage') IN ('unavailable', 'unconfigured'), 'storage: queued row, no pg_net or no Vault secrets');
SELECT throws_ok($$SELECT public.pks_kick_worker('x')$$, '22023', NULL, 'unknown task');

-- ---------- send_test_webhook ----------
DELETE FROM public.webhook_deliveries;
SELECT tests.act_as('alice');
CREATE TEMP TABLE test_id AS SELECT public.send_test_webhook('a0000000-0000-0000-0000-00000000000a') AS id;
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT event || '|' || (payload->>'integrationId') || '|' || status FROM public.webhook_deliveries WHERE id = (SELECT id FROM test_id)),
  'ping|a0000000-0000-0000-0000-00000000000a|pending', 'send test queues a ping');
SELECT is((SELECT payload->>'message' FROM public.webhook_deliveries WHERE id = (SELECT id FROM test_id)), 'This is a test event from PKS.', 'ping message');
SELECT tests.act_as('alice');
SELECT throws_ok($$SELECT public.send_test_webhook('a0000000-0000-0000-0000-00000000000e')$$, '22023', 'Turn this webhook on to send a test.', 'disabled webhook');
SELECT throws_ok($$SELECT public.send_test_webhook('b0000000-0000-0000-0000-00000000000a')$$, '42501', 'Webhook not found', 'someone else''s webhook');
SELECT throws_ok($$SELECT public.send_test_webhook('a0000000-0000-0000-0000-000000000012')$$, '42501', 'Webhook not found', 'not a webhook integration');
SELECT throws_ok($$SELECT public.send_test_webhook(gen_random_uuid())$$, '42501', 'Webhook not found', 'unknown id');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries), 1, 'failed attempts queued nothing');
SELECT throws_ok($$SELECT public.send_test_webhook('a0000000-0000-0000-0000-00000000000a')$$, '42501', NULL, 'no signed-in user');

INSERT INTO public.integrations (id, user_id, name, type, enabled, config) VALUES
  ('c0000000-0000-0000-0000-00000000000a', tests.uid('carol'), 'Carol', 'webhook', true, '{"url":"https://carol.example.com/h","events":[]}');
SELECT tests.act_as('carol');
DO $$ BEGIN
  FOR i IN 1..10 LOOP PERFORM public.send_test_webhook('c0000000-0000-0000-0000-00000000000a'); END LOOP;
END $$;
SELECT throws_ok($$SELECT public.send_test_webhook('c0000000-0000-0000-0000-00000000000a')$$, 'P0001', 'Too many tests. Try again in a minute.', 'the 11th test in a minute is refused');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE integration_id = 'c0000000-0000-0000-0000-00000000000a'), 10, 'ten tests went through');

-- ---------- client access ----------
SELECT tests.act_as('alice');
SELECT throws_ok($$SELECT * FROM public.claim_webhook_deliveries()$$, '42501', NULL, 'client cannot claim');
SELECT throws_ok($$SELECT public.finish_webhook_delivery(gen_random_uuid(), 1, 200, NULL)$$, '42501', NULL, 'client cannot finish');
SELECT throws_ok($$SELECT * FROM public.list_storage_deletions()$$, '42501', NULL, 'client cannot list storage deletions');
SELECT throws_ok($$SELECT public.finish_storage_deletion(gen_random_uuid(), NULL)$$, '42501', NULL, 'client cannot finish a storage deletion');
SELECT throws_ok($$SELECT public.prune_webhook_deliveries()$$, '42501', NULL, 'client cannot prune');
SELECT throws_ok($$SELECT public.pks_kick_worker('webhooks')$$, '42501', NULL, 'client cannot kick the worker');
SELECT throws_ok($$SELECT public.pks_notify_webhook_failing(gen_random_uuid(), 'x')$$, '42501', NULL, 'client cannot write the notification');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT ok(has_function_privilege('service_role', 'public.claim_webhook_deliveries(int)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.finish_webhook_delivery(uuid,int,int,text)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.list_storage_deletions(int)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.finish_storage_deletion(uuid,text)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.prune_webhook_deliveries()', 'EXECUTE'), 'the worker (service_role) can call its RPCs');
SELECT ok(NOT has_function_privilege('service_role', 'public.pks_kick_worker(text)', 'EXECUTE')
      AND NOT has_function_privilege('service_role', 'public.pks_notify_webhook_failing(uuid,text)', 'EXECUTE')
      AND has_function_privilege('authenticated', 'public.send_test_webhook(uuid)', 'EXECUTE')
      AND NOT has_function_privilege('anon', 'public.send_test_webhook(uuid)', 'EXECUTE'), 'kick and notify are internal; send_test_webhook is for signed-in users');

SELECT * FROM finish();
ROLLBACK;
