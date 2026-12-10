BEGIN;
SELECT plan(18);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');
SELECT tests.create_user('carol');

INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000000001', tests.uid('alice'), 'Alpha'),
  ('00000000-0000-0000-0000-000000000002', tests.uid('alice'), 'Beta'),
  ('00000000-0000-0000-0000-000000000003', tests.uid('alice'), 'Shared one'),
  ('00000000-0000-0000-0000-000000000004', tests.uid('bob'), 'Bob private'),
  ('00000000-0000-0000-0000-000000000005', tests.uid('carol'), 'Carol note'),
  ('00000000-0000-0000-0000-000000000006', tests.uid('alice'), repeat('L', 60));
INSERT INTO public.share_permissions (knowledge_object_id, shared_with_user_id, role) VALUES
  ('00000000-0000-0000-0000-000000000003', tests.uid('bob'), 'viewer');
DELETE FROM public.audit_logs;
DELETE FROM public.notifications;

SELECT tests.act_as('alice');

-- one object, md
SELECT lives_ok($$SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000001']::uuid[], 'md')$$, 'single export runs');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'export_run' AND entity_type = 'knowledge_object'
  AND entity_id = '00000000-0000-0000-0000-000000000001' AND (payload->>'objectCount')::int = 1
  AND payload->>'format' = 'md' AND payload->>'title' = 'Alpha'), 1, 'one export_run audit row for the object');
SELECT is((SELECT body FROM public.notifications WHERE type = 'export_completed' AND title = 'Export completed'),
  chr(8220) || 'Alpha' || chr(8221) || ' as Markdown', 'single notification body');
SELECT is((SELECT related_id FROM public.notifications WHERE type = 'export_completed' AND title = 'Export completed'),
  '00000000-0000-0000-0000-000000000001'::uuid, 'notification links the object');

-- long title cut to 50 plus ellipsis
SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000006']::uuid[], 'html');
SELECT is((SELECT body FROM public.notifications WHERE body LIKE '%as HTML'),
  chr(8220) || repeat('L', 50) || chr(8230) || chr(8221) || ' as HTML', 'long title is cut to 50 with ellipsis');

-- bundle [a, b, a]
SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001']::uuid[], 'txt');
SELECT is((SELECT (payload->>'objectCount')::int FROM public.audit_logs WHERE action = 'export_run' AND entity_type = 'export_job'),
  2, 'bundle counts distinct ids');
SELECT is((SELECT entity_id FROM public.audit_logs WHERE entity_type = 'export_job'), NULL, 'bundle audit has no entity id');
SELECT is((SELECT body FROM public.notifications WHERE title = 'Bundle export completed'),
  '2 objects exported as TXT', 'bundle notification body');

-- pdf: audit only
SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000002']::uuid[], 'pdf');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'export_run' AND payload->>'format' = 'pdf'), 1, 'pdf writes an audit row');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE body LIKE '%PDF%'), 0, 'pdf writes no notification');

-- bad inputs
SELECT throws_ok($$SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000001']::uuid[], 'zip')$$, '22023', NULL, 'unknown format');
SELECT throws_ok($$SELECT public.record_export('{}'::uuid[], 'md')$$, '22023', NULL, 'empty id list');
SELECT throws_ok($$SELECT public.record_export((SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 10001)), 'md')$$,
  '22023', NULL, 'more than 10,000 ids');

-- unreadable id writes nothing
CREATE TEMP TABLE before_counts AS SELECT
  (SELECT count(*) FROM public.audit_logs) AS a, (SELECT count(*) FROM public.notifications) AS n;
GRANT SELECT ON before_counts TO authenticated;
SELECT throws_ok($$SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004']::uuid[], 'md')$$,
  '42501', NULL, 'unreadable id is refused');
SELECT is((SELECT count(*) FROM public.audit_logs), (SELECT a FROM before_counts), 'refused call wrote no audit rows');
SELECT is((SELECT count(*) FROM public.notifications), (SELECT n FROM before_counts), 'refused call wrote no notifications');

-- shared viewer: row goes to bob
SELECT tests.act_as('bob');
SELECT public.record_export(ARRAY['00000000-0000-0000-0000-000000000003']::uuid[], 'json');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'export_run' AND user_id = tests.uid('bob')
  AND entity_id = '00000000-0000-0000-0000-000000000003'), 1, 'shared export is audited for the viewer');

-- rate limit (fresh user). The counter bucket uses now(), which is fixed for the whole test
-- transaction, so a minute boundary cannot split the loop.
SELECT tests.act_as('carol');
CREATE TEMP TABLE rl_result (ok int);
GRANT ALL ON rl_result TO authenticated;
DO $$
DECLARE n int := 0;
BEGIN
  FOR i IN 1..61 LOOP
    BEGIN
      PERFORM public.record_export(ARRAY['00000000-0000-0000-0000-000000000005']::uuid[], 'md');
      n := n + 1;
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      EXIT;
    END;
  END LOOP;
  INSERT INTO rl_result VALUES (n);
END $$;
SELECT is((SELECT ok FROM rl_result), 60, 'the 61st export in a minute is rate limited');

SELECT * FROM finish();
ROLLBACK;
