BEGIN;
SELECT plan(7);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');

INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000002401', tests.uid('alice'), 'Shared live'),
  ('00000000-0000-0000-0000-000000002402', tests.uid('alice'), 'Trashed one');
INSERT INTO public.share_permissions (knowledge_object_id, shared_with_user_id, role) VALUES
  ('00000000-0000-0000-0000-000000002401', tests.uid('bob'), 'editor');

SELECT is(
  (SELECT array_agg(proname ORDER BY proname) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prosrc ~ 'is_deleted'),
  ARRAY['search_knowledge_objects_with_snippets','sync_trash_columns']::name[],
  'only the sync trigger and the snippets JSON key mention is_deleted');
SELECT is((SELECT count(*)::int FROM pg_policies
  WHERE schemaname = 'public' AND (qual ~ 'is_deleted' OR with_check ~ 'is_deleted')), 0,
  'no policy reads is_deleted');

SELECT tests.act_as('bob');
SELECT ok(public.can_read_object('00000000-0000-0000-0000-000000002401'), 'bob reads live shared object');

SELECT tests.act_as('alice');
UPDATE public.knowledge_objects SET deleted_at = now()
  WHERE id IN ('00000000-0000-0000-0000-000000002401', '00000000-0000-0000-0000-000000002402');

SELECT tests.act_as('bob');
SELECT ok(NOT public.can_read_object('00000000-0000-0000-0000-000000002401'),
  'bob cannot read shared object once deleted_at is set');

SELECT tests.act_as('alice');
SELECT is(public.count_knowledge_objects(NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)::int, 0,
  'count excludes trashed objects');
SELECT is((SELECT count(*)::int FROM public.search_knowledge_objects_with_snippets()), 0,
  'snippets search excludes trashed objects');

RESET ROLE;
UPDATE public.knowledge_objects SET deleted_at = NULL
  WHERE id = '00000000-0000-0000-0000-000000002402';
SELECT tests.act_as('alice');
SELECT ok((SELECT r ? 'is_deleted' AND r ? 'deleted_at' AND (r->>'is_deleted')::boolean = false
  FROM public.search_knowledge_objects_with_snippets() r LIMIT 1),
  'snippets rows carry is_deleted and deleted_at keys');

SELECT * FROM finish();
ROLLBACK;
