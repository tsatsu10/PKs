BEGIN;
SELECT plan(40);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');

-- ---------- pks_webhook_url_key: the table shared with the Deno test ----------
SELECT is(public.pks_webhook_url_key(i), k, 'url key: ' || i)
FROM (VALUES
  ('https://Hooks.Example.com/x/', 'https://hooks.example.com/x'),
  ('https://hooks.example.com/x?b=2&a=1', 'https://hooks.example.com/x?a=1&b=2'),
  ('https://hooks.example.com/x?b=1&a=2&b=0', 'https://hooks.example.com/x?a=2&b=1&b=0'),
  ('https://hooks.example.com/x#frag', 'https://hooks.example.com/x'),
  ('https://hooks.example.com', 'https://hooks.example.com/'),
  ('https://hooks.example.com:443/x', 'https://hooks.example.com/x'),
  ('https://hooks.example.com:8443/x', 'https://hooks.example.com:8443/x'),
  ('https://hooks.example.com/x?B=1&a=2', 'https://hooks.example.com/x?B=1&a=2'),
  ('not a url', 'not a url')
) AS t(i, k);

-- ---------- fixtures (as postgres) ----------
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000000001', tests.uid('alice'), 'Alpha'),
  ('00000000-0000-0000-0000-000000000002', tests.uid('alice'), 'Beta');
INSERT INTO public.knowledge_objects (user_id, title)
  SELECT tests.uid('alice'), 'Bulk ' || g FROM generate_series(1, 499) g;

INSERT INTO public.integrations (id, user_id, name, type, enabled, config, created_at) VALUES
  ('a0000000-0000-0000-0000-00000000000a', tests.uid('alice'), 'A', 'webhook', true,  '{"url":"https://a.example.com/h","events":[]}', now() - interval '10 days'),
  ('a0000000-0000-0000-0000-00000000000b', tests.uid('alice'), 'B', 'webhook', true,  '{"url":"https://b.example.com/h","events":["export.completed"]}', now() - interval '9 days'),
  ('a0000000-0000-0000-0000-00000000000c', tests.uid('alice'), 'C', 'webhook', false, '{"url":"https://c.example.com/h","events":[]}', now() - interval '8 days'),
  ('a0000000-0000-0000-0000-00000000000d', tests.uid('alice'), 'D', 'generic', true,  '{"url":"https://d.example.com/h","events":[]}', now() - interval '7 days'),
  ('a0000000-0000-0000-0000-00000000000e', tests.uid('alice'), 'E', 'webhook', true,  '{"events":[]}', now() - interval '6 days');
DELETE FROM public.webhook_deliveries;

-- ---------- matching ----------
SELECT tests.act_as('alice');
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES ('00000000-0000-0000-0000-0000000000f1', tests.uid('alice'), 'Fresh');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries), 1, 'object insert queues exactly one row');
SELECT is((SELECT integration_id FROM public.webhook_deliveries), 'a0000000-0000-0000-0000-00000000000a'::uuid, 'only webhook A matches (B filtered, C off, D generic, E no url)');
SELECT is((SELECT event || ' ' || status FROM public.webhook_deliveries), 'object.created pending', 'event and status');
SELECT is((SELECT payload FROM public.webhook_deliveries),
  jsonb_build_object('objectId', '00000000-0000-0000-0000-0000000000f1', 'title', 'Fresh', 'type', 'note'), 'object.created payload');

-- ---------- odd config never blocks and counts as all events ----------
DELETE FROM public.webhook_deliveries;
INSERT INTO public.integrations (id, user_id, name, type, enabled, config, created_at) VALUES
  ('a0000000-0000-0000-0000-000000000011', tests.uid('alice'), 'H', 'webhook', true, '{"url":"https://h.example.com/h","events":"object.created"}', now() - interval '5 days'),
  ('a0000000-0000-0000-0000-000000000012', tests.uid('alice'), 'I', 'webhook', true, '{"url":"https://i.example.com/h","events":null}', now() - interval '4 days'),
  ('a0000000-0000-0000-0000-000000000013', tests.uid('alice'), 'J', 'webhook', true, NULL, now() - interval '3 days');
SELECT tests.act_as('alice');
SELECT lives_ok($$INSERT INTO public.knowledge_objects (user_id, title) VALUES (tests.uid('alice'), 'Odd')$$, 'object insert survives odd config');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT array_agg(integration_id ORDER BY integration_id) FROM public.webhook_deliveries),
  ARRAY['a0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000011','a0000000-0000-0000-0000-000000000012']::uuid[]
  , 'rows for A, H and I (string and null events mean all events; NULL config never matches)');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-000000000013'), 0, 'no row for J');

-- ---------- prompt runs, with odd config still around ----------
DELETE FROM public.webhook_deliveries;
SELECT lives_ok($$INSERT INTO public.prompt_runs (user_id, knowledge_object_id, status) VALUES (tests.uid('alice'), '00000000-0000-0000-0000-000000000001', 'completed')$$, 'completed run insert survives odd config');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE event = 'prompt_run.completed' AND integration_id = 'a0000000-0000-0000-0000-00000000000a'), 1, 'completed run queues prompt_run.completed for A');
SELECT is((SELECT payload->>'objectTitle' FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), 'Alpha', 'payload carries objectTitle');
SELECT is((SELECT payload->>'objectId' FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), '00000000-0000-0000-0000-000000000001', 'payload carries objectId');
SELECT ok((SELECT payload ? 'promptTemplateId' FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), 'payload has promptTemplateId key');
DELETE FROM public.webhook_deliveries;
INSERT INTO public.prompt_runs (user_id, knowledge_object_id, status) VALUES (tests.uid('alice'), '00000000-0000-0000-0000-000000000001', 'failed');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries), 0, 'failed run queues nothing');

-- ---------- export ----------
SELECT tests.act_as('alice');
SELECT lives_ok($$SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000001']::uuid[], 'md')$$, 'record_export survives odd config');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
DELETE FROM public.integrations WHERE id IN ('a0000000-0000-0000-0000-000000000011','a0000000-0000-0000-0000-000000000012','a0000000-0000-0000-0000-000000000013');
DELETE FROM public.webhook_deliveries;
SELECT tests.act_as('alice');
SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000001']::uuid[], 'md');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT array_agg(integration_id ORDER BY integration_id) FROM public.webhook_deliveries WHERE event = 'export.completed'),
  ARRAY['a0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-00000000000b']::uuid[], 'single export queues for A and B');
SELECT is((SELECT payload FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000b'),
  jsonb_build_object('objectId', '00000000-0000-0000-0000-000000000001', 'title', 'Alpha', 'format', 'md'), 'single export payload');

DELETE FROM public.webhook_deliveries;
SELECT tests.act_as('alice');
SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000002']::uuid[], 'pdf');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries), 0, 'pdf queues nothing');

SELECT tests.act_as('alice');
SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002']::uuid[], 'json');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT (payload->>'count')::int FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), 2, 'bundle count');
SELECT is((SELECT jsonb_array_length(payload->'objectIds') FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), 2, 'bundle objectIds');
SELECT is((SELECT payload->>'format' FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), 'json', 'bundle format');

DELETE FROM public.webhook_deliveries;
SELECT tests.act_as('alice');
SELECT public.record_export((SELECT array_agg(id) FROM (SELECT id FROM public.knowledge_objects WHERE user_id = tests.uid('alice') LIMIT 501) s), 'txt');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT (payload->>'count')::int FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), 501, '501-object bundle count');
SELECT ok((SELECT NOT payload ? 'objectIds' FROM public.webhook_deliveries WHERE integration_id = 'a0000000-0000-0000-0000-00000000000a'), '501-object bundle has no objectIds');

-- ---------- dedupe by url key ----------
DELETE FROM public.webhook_deliveries;
INSERT INTO public.integrations (id, user_id, name, type, enabled, config, created_at) VALUES
  ('a0000000-0000-0000-0000-0000000000f0', tests.uid('alice'), 'F', 'webhook', true, '{"url":"https://Hooks.example.com/x/","events":[]}', now() - interval '2 days'),
  ('a0000000-0000-0000-0000-0000000000f1', tests.uid('alice'), 'G', 'webhook', true, '{"url":"https://hooks.example.com/x","events":[]}', now() - interval '1 day');
SELECT is(public.enqueue_webhook_event(tests.uid('alice'), 'object.created', '{}'), 2, 'enqueue returns 2: A plus one of F/G');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE integration_id IN ('a0000000-0000-0000-0000-0000000000f0','a0000000-0000-0000-0000-0000000000f1')), 1, 'F and G share one row');
SELECT is((SELECT integration_id FROM public.webhook_deliveries WHERE integration_id IN ('a0000000-0000-0000-0000-0000000000f0','a0000000-0000-0000-0000-0000000000f1')),
  'a0000000-0000-0000-0000-0000000000f0'::uuid, 'the oldest integration wins');

-- ---------- other users never reach alice's webhooks ----------
DELETE FROM public.webhook_deliveries;
SELECT tests.act_as('bob');
INSERT INTO public.knowledge_objects (user_id, title) VALUES (tests.uid('bob'), 'Bob note');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries), 0, 'bob''s object queues nothing for alice''s webhooks');

-- ---------- client access ----------
INSERT INTO public.webhook_deliveries (user_id, integration_id, event) VALUES (tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'object.created');
SELECT tests.act_as('alice');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries WHERE user_id <> tests.uid('alice')), 0, 'alice sees none of the others'' rows');
SELECT cmp_ok((SELECT count(*)::int FROM public.webhook_deliveries), '>=', 1, 'alice sees her own rows');
SELECT throws_ok($$INSERT INTO public.webhook_deliveries (user_id, integration_id, event) VALUES (tests.uid('alice'), 'a0000000-0000-0000-0000-00000000000a', 'x')$$, '42501', NULL, 'client insert refused');
SELECT throws_ok($$SELECT public.enqueue_webhook_event(tests.uid('alice'), 'object.created', '{}')$$, '42501', NULL, 'client cannot call enqueue');
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT tests.act_as('bob');
SELECT is((SELECT count(*)::int FROM public.webhook_deliveries), 0, 'bob sees none of alice''s rows');

SELECT * FROM finish();
ROLLBACK;
