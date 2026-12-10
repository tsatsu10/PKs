BEGIN;
SELECT plan(19);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');

INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000002301', tests.uid('alice'), 'Trash sync A'),
  ('00000000-0000-0000-0000-000000002302', tests.uid('alice'), 'Trash sync B');
INSERT INTO public.share_permissions (knowledge_object_id, shared_with_user_id, role) VALUES
  ('00000000-0000-0000-0000-000000002302', tests.uid('bob'), 'editor');

SELECT has_column('public', 'knowledge_objects', 'deleted_at', 'deleted_at column exists');

SELECT tests.act_as('alice');

-- old client trashes / restores
UPDATE public.knowledge_objects SET is_deleted = true
  WHERE id = '00000000-0000-0000-0000-000000002301';
SELECT ok((SELECT deleted_at IS NOT NULL AND abs(extract(epoch FROM now() - deleted_at)) < 60
  FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002301'),
  'old client: is_deleted = true sets deleted_at to now');
UPDATE public.knowledge_objects SET is_deleted = false
  WHERE id = '00000000-0000-0000-0000-000000002301';
SELECT ok((SELECT deleted_at IS NULL FROM public.knowledge_objects
  WHERE id = '00000000-0000-0000-0000-000000002301'),
  'old client: is_deleted = false clears deleted_at');

-- new client trashes / restores
UPDATE public.knowledge_objects SET deleted_at = '2000-01-01'
  WHERE id = '00000000-0000-0000-0000-000000002301';
SELECT ok((SELECT is_deleted FROM public.knowledge_objects
  WHERE id = '00000000-0000-0000-0000-000000002301'),
  'new client: deleted_at set gives is_deleted = true');
SELECT ok((SELECT deleted_at <> '2000-01-01' AND abs(extract(epoch FROM now() - deleted_at)) < 60
  FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002301'),
  'new client: deleted_at is overwritten with now(), not the client value');
UPDATE public.knowledge_objects SET deleted_at = NULL
  WHERE id = '00000000-0000-0000-0000-000000002301';
SELECT ok((SELECT NOT is_deleted FROM public.knowledge_objects
  WHERE id = '00000000-0000-0000-0000-000000002301'),
  'new client: deleted_at = NULL gives is_deleted = false');

-- both columns, disagreeing: deleted_at wins
UPDATE public.knowledge_objects SET is_deleted = false, deleted_at = now()
  WHERE id = '00000000-0000-0000-0000-000000002301';
SELECT ok((SELECT is_deleted FROM public.knowledge_objects
  WHERE id = '00000000-0000-0000-0000-000000002301'),
  'disagreeing columns: deleted_at wins');
UPDATE public.knowledge_objects SET deleted_at = NULL
  WHERE id = '00000000-0000-0000-0000-000000002301';

-- client INSERTs
INSERT INTO public.knowledge_objects (id, user_id, title, is_deleted) VALUES
  ('00000000-0000-0000-0000-000000002303', tests.uid('alice'), 'Ins deleted', true);
SELECT ok((SELECT deleted_at IS NOT NULL FROM public.knowledge_objects
  WHERE id = '00000000-0000-0000-0000-000000002303'),
  'INSERT with is_deleted = true sets deleted_at');
INSERT INTO public.knowledge_objects (id, user_id, title, deleted_at) VALUES
  ('00000000-0000-0000-0000-000000002304', tests.uid('alice'), 'Ins deleted_at', now() - interval '1 day');
SELECT ok((SELECT is_deleted FROM public.knowledge_objects
  WHERE id = '00000000-0000-0000-0000-000000002304'),
  'INSERT with deleted_at sets is_deleted = true');
INSERT INTO public.knowledge_objects (id, user_id, title, deleted_at) VALUES
  ('00000000-0000-0000-0000-000000002305', tests.uid('alice'), 'Ins spoof', '2000-01-01');
SELECT ok((SELECT abs(extract(epoch FROM now() - deleted_at)) < 60
  FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002305'),
  'client INSERT with a backdated deleted_at is stored as now()');

-- shared editor cannot write deleted_at
SELECT tests.act_as('bob');
SELECT throws_ok(
  $$UPDATE public.knowledge_objects SET deleted_at = now()
    WHERE id = '00000000-0000-0000-0000-000000002302'$$,
  '42501', NULL, 'shared editor cannot set deleted_at');

-- server writes keep their time
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
UPDATE public.knowledge_objects SET deleted_at = now() - interval '40 days'
  WHERE id = '00000000-0000-0000-0000-000000002302';
SELECT ok((SELECT deleted_at = now() - interval '40 days' AND is_deleted
  FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002302'),
  'server write keeps its exact deleted_at');

-- backfill invariant
SELECT is((SELECT count(*)::int FROM public.knowledge_objects
  WHERE is_deleted <> (deleted_at IS NOT NULL)), 0,
  'is_deleted and deleted_at agree on every row');

-- indexes
SELECT has_index('public', 'knowledge_objects', 'idx_ko_user_trashed', 'trashed index exists');
SELECT ok((SELECT indexdef LIKE '%deleted_at IS NULL%' AND indexdef NOT LIKE '%is_deleted%'
  FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_knowledge_objects_last_viewed'),
  'last_viewed index uses deleted_at IS NULL');
SELECT ok((SELECT indexdef LIKE '%deleted_at IS NULL%' AND indexdef NOT LIKE '%is_deleted%'
  FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_knowledge_objects_due_at'),
  'due_at index uses deleted_at IS NULL');
SELECT ok((SELECT indexdef LIKE '%deleted_at IS NULL%' AND indexdef NOT LIKE '%is_deleted%'
  FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_knowledge_objects_status'),
  'status index uses deleted_at IS NULL');
SELECT ok((SELECT indexdef LIKE '%deleted_at IS NULL%' AND indexdef NOT LIKE '%is_deleted%'
  FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_ko_user_updated_live'),
  'updated_live index uses deleted_at IS NULL');
SELECT ok((SELECT indexdef LIKE '%deleted_at IS NULL%' AND indexdef NOT LIKE '%is_deleted%'
  FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_ko_user_pinned_updated_live'),
  'pinned_updated_live index uses deleted_at IS NULL');

SELECT * FROM finish();
ROLLBACK;
