BEGIN;
SELECT plan(27);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');

INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000002501', tests.uid('alice'), 'Obj A'),
  ('00000000-0000-0000-0000-000000002502', tests.uid('alice'), 'Obj B'),
  ('00000000-0000-0000-0000-000000002503', tests.uid('alice'), 'Obj C live'),
  ('00000000-0000-0000-0000-000000002504', tests.uid('alice'), 'Obj D'),
  ('00000000-0000-0000-0000-000000002505', tests.uid('alice'), 'Obj E'),
  ('00000000-0000-0000-0000-000000002511', tests.uid('bob'), 'Bob old'),
  ('00000000-0000-0000-0000-000000002512', tests.uid('bob'), 'Bob recent');

-- postgres writes deleted_at as given (Task 1), so fixtures can be backdated
UPDATE public.knowledge_objects SET deleted_at = now() - interval '30 days 1 minute'
  WHERE id = '00000000-0000-0000-0000-000000002501';
UPDATE public.knowledge_objects SET deleted_at = now() - interval '29 days 23 hours'
  WHERE id = '00000000-0000-0000-0000-000000002502';
UPDATE public.knowledge_objects SET deleted_at = now()
  WHERE id IN ('00000000-0000-0000-0000-000000002504', '00000000-0000-0000-0000-000000002505');
UPDATE public.knowledge_objects SET deleted_at = now() - interval '31 days'
  WHERE id = '00000000-0000-0000-0000-000000002511';
UPDATE public.knowledge_objects SET deleted_at = now()
  WHERE id = '00000000-0000-0000-0000-000000002512';

INSERT INTO public.files (id, user_id, filename, storage_key) VALUES
  ('00000000-0000-0000-0000-0000000025f1', tests.uid('alice'), 'a/b.pdf', NULL),
  ('00000000-0000-0000-0000-0000000025f2', tests.uid('alice'), 'shared.pdf', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f2/shared.pdf'),
  ('00000000-0000-0000-0000-0000000025f3', tests.uid('alice'), 'd.pdf', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f3/d.pdf'),
  ('00000000-0000-0000-0000-0000000025f4', tests.uid('alice'), 'both.pdf', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f4/both.pdf'),
  ('00000000-0000-0000-0000-0000000025f5', tests.uid('alice'), 'e.pdf', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f5/e.pdf'),
  ('00000000-0000-0000-0000-0000000025f6', tests.uid('bob'), 'bob.pdf', tests.uid('bob')::text || '/00000000-0000-0000-0000-0000000025f6/bob.pdf');
INSERT INTO public.knowledge_object_files VALUES
  ('00000000-0000-0000-0000-000000002501', '00000000-0000-0000-0000-0000000025f1'),
  ('00000000-0000-0000-0000-000000002501', '00000000-0000-0000-0000-0000000025f2'),
  ('00000000-0000-0000-0000-000000002503', '00000000-0000-0000-0000-0000000025f2'),
  ('00000000-0000-0000-0000-000000002504', '00000000-0000-0000-0000-0000000025f3'),
  ('00000000-0000-0000-0000-000000002502', '00000000-0000-0000-0000-0000000025f4'),
  ('00000000-0000-0000-0000-000000002504', '00000000-0000-0000-0000-0000000025f4'),
  ('00000000-0000-0000-0000-000000002505', '00000000-0000-0000-0000-0000000025f5'),
  ('00000000-0000-0000-0000-000000002511', '00000000-0000-0000-0000-0000000025f6');

-- pks_storage_path
SELECT is(public.pks_storage_path(tests.uid('alice'), '00000000-0000-0000-0000-0000000025f1', 'a/b.pdf', NULL),
  tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f1/a_b.pdf', 'fallback path sanitises slashes');
SELECT ok(public.pks_storage_path(tests.uid('alice'), '00000000-0000-0000-0000-0000000025f1', '', NULL) LIKE '%/file',
  'empty filename falls back to "file"');
SELECT is(public.pks_storage_path(tests.uid('alice'), '00000000-0000-0000-0000-0000000025f1', 'x.pdf', tests.uid('alice')::text || '/' || '00000000-0000-0000-0000-0000000025f1' || '/x.pdf'),
  tests.uid('alice')::text || '/' || '00000000-0000-0000-0000-0000000025f1' || '/x.pdf', 'key under the owner prefix is used as is');
SELECT is(public.pks_storage_path(tests.uid('alice'), '00000000-0000-0000-0000-0000000025f1', 'x.pdf', tests.uid('bob')::text || '/victim/x.pdf'),
  tests.uid('alice')::text || '/' || '00000000-0000-0000-0000-0000000025f1' || '/x.pdf', 'key under another uid falls back to the owner path');
SELECT is(public.pks_storage_path(tests.uid('alice'), '00000000-0000-0000-0000-0000000025f1', 'x.pdf', tests.uid('alice')::text || '/../' || tests.uid('bob')::text || '/v/x.pdf'),
  tests.uid('alice')::text || '/' || '00000000-0000-0000-0000-0000000025f1' || '/x.pdf', 'key with a .. segment falls back');

-- helper skips live objects
SELECT is(public.pks_hard_delete_objects(ARRAY['00000000-0000-0000-0000-000000002503']::uuid[], 'x'), '[]'::jsonb,
  'helper returns [] for a live object');
SELECT is((SELECT count(*)::int FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002503'), 1,
  'helper does not delete a live object');

-- purge (as postgres)
SELECT is(public.purge_trash(), 2, 'purge removes A and bob''s old object');
SELECT is((SELECT count(*)::int FROM public.knowledge_objects WHERE id IN (
  '00000000-0000-0000-0000-000000002502', '00000000-0000-0000-0000-000000002503',
  '00000000-0000-0000-0000-000000002504', '00000000-0000-0000-0000-000000002512')), 4,
  'B (29d 23h), C (live), D and bob''s recent object are kept');
SELECT is((SELECT count(*)::int FROM public.knowledge_objects WHERE id IN (
  '00000000-0000-0000-0000-000000002501', '00000000-0000-0000-0000-000000002511')), 0,
  'A (30d 1m) and bob''s 31d object are gone');
SELECT is((SELECT array_agg(path) FROM public.storage_deletions WHERE path LIKE tests.uid('alice')::text || '/%'),
  ARRAY[tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f1/a_b.pdf']::text[],
  'purge queued exactly f1''s fallback path for alice');
SELECT is((SELECT count(*)::int FROM public.files WHERE id = '00000000-0000-0000-0000-0000000025f2'), 1,
  'f2 (still on C) kept');
SELECT is((SELECT count(*)::int FROM public.storage_deletions WHERE path = tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f2/shared.pdf'), 0,
  'f2 not queued');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_purged'
    AND entity_type = 'knowledge_object' AND entity_id = '00000000-0000-0000-0000-000000002501'
    AND user_id = tests.uid('alice') AND payload->>'title' = 'Obj A'), 1, 'audit row for A');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_purged'
    AND entity_id = '00000000-0000-0000-0000-000000002511' AND user_id = tests.uid('bob')), 1,
  'audit row for bob''s object');

-- empty trash as alice
SELECT tests.act_as('alice');
SELECT is(public.empty_trash(),
  jsonb_build_object('deleted', 3, 'files', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-0000000025f3', 'filename', 'd.pdf', 'storage_key', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f3/d.pdf'),
    jsonb_build_object('id', '00000000-0000-0000-0000-0000000025f4', 'filename', 'both.pdf', 'storage_key', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f4/both.pdf'),
    jsonb_build_object('id', '00000000-0000-0000-0000-0000000025f5', 'filename', 'e.pdf', 'storage_key', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f5/e.pdf'))),
  'empty_trash deletes B, D, E; a file on two emptied objects is an orphan');
SELECT is((SELECT count(*)::int FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002503'), 1,
  'live C survives');
SELECT is(public.empty_trash(), '{"deleted": 0, "files": []}'::jsonb, 'empty_trash again is a no-op');

-- delete forever
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002512'), 1,
  'bob''s object untouched');
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000002506', tests.uid('alice'), 'Obj F');
UPDATE public.knowledge_objects SET deleted_at = now() WHERE id = '00000000-0000-0000-0000-000000002506';
INSERT INTO public.files (id, user_id, filename, storage_key) VALUES
  ('00000000-0000-0000-0000-0000000025f7', tests.uid('alice'), 'f.pdf', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f7/f.pdf');
INSERT INTO public.knowledge_object_files VALUES
  ('00000000-0000-0000-0000-000000002506', '00000000-0000-0000-0000-0000000025f7');
SELECT tests.act_as('alice');
SELECT public.delete_object_permanently('00000000-0000-0000-0000-000000002506');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_delete_permanent'
    AND entity_id = '00000000-0000-0000-0000-000000002506' AND payload->>'title' = 'Obj F'), 1,
  'delete forever writes object_delete_permanent audit row');
SELECT is((SELECT count(*)::int FROM public.storage_deletions WHERE path = tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f7/f.pdf' AND user_id = tests.uid('alice')), 1, 'delete forever queues orphan with its owner');
SELECT is((SELECT count(*)::int FROM public.storage_deletions WHERE path IN (tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f3/d.pdf', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f4/both.pdf', tests.uid('alice')::text || '/00000000-0000-0000-0000-0000000025f5/e.pdf')), 3,
  'empty_trash queued its orphans');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_delete_permanent'), 4,
  'empty_trash wrote one audit row per object (3) plus delete forever (1)');

-- permissions
SELECT tests.act_as('alice');
SELECT throws_ok($$SELECT public.purge_trash()$$, '42501', NULL, 'authenticated cannot purge');
SELECT throws_ok($$SELECT count(*) FROM public.storage_deletions$$, '42501', NULL,
  'authenticated cannot read storage_deletions');
SELECT throws_ok($$SELECT public.pks_hard_delete_objects(ARRAY[]::uuid[], 'x')$$, '42501', NULL,
  'authenticated cannot call the helper');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.storage_deletions WHERE bucket = 'pks-files'), 6,
  'default bucket is pks-files');

SELECT * FROM finish();
ROLLBACK;
