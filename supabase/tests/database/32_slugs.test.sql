BEGIN;
SELECT plan(20);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');

SELECT is(public.pks_slugify('  Q4 Plan  '), 'q4-plan', 'trim + lower + dash');
SELECT is(public.pks_slugify('!!!'), '', 'all punctuation gives empty');
SELECT is(public.pks_slugify(''), '', 'empty gives empty');
SELECT is(public.pks_slugify('Hello,   World!'), 'hello-world', 'punctuation and runs of space');
SELECT is(public.pks_slugify('a--b'), 'a-b', 'repeated dashes collapse');
SELECT is(public.pks_slugify(' -x- '), 'x', 'edge dashes stripped');
SELECT is(public.pks_slugify('Café Notes'), 'caf-notes', 'non-ascii dropped');
SELECT is(length(public.pks_slugify(repeat('a', 130))), 120, 'capped at 120');

INSERT INTO public.knowledge_objects (id, user_id, title, slug) VALUES
  ('abcdef12-0000-0000-0000-000000000001', tests.uid('alice'), '  Q4 Plan  ', 'client-made'),
  ('abcdef34-0000-0000-0000-000000000002', tests.uid('alice'), '!!!', NULL);
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = 'abcdef12-0000-0000-0000-000000000001'),
  'q4-plan-abcdef12', 'insert: server slug replaces the client one');
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = 'abcdef34-0000-0000-0000-000000000002'),
  'untitled-abcdef34', 'untitled fallback');

SELECT tests.act_as('alice');
UPDATE public.knowledge_objects SET title = 'Renamed' WHERE id = 'abcdef12-0000-0000-0000-000000000001';
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = 'abcdef12-0000-0000-0000-000000000001'),
  'renamed-abcdef12', 'owner rename updates the slug');
UPDATE public.knowledge_objects SET slug = 'x' WHERE id = 'abcdef12-0000-0000-0000-000000000001';
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = 'abcdef12-0000-0000-0000-000000000001'),
  'renamed-abcdef12', 'sending slug alone recomputes it from the title');

-- clash: same first 8 hex, same title, same owner
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('11112222-aaaa-0000-0000-000000000001', tests.uid('alice'), 'Same'),
  ('11112222-bbbb-0000-0000-000000000002', tests.uid('alice'), 'Same');
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = '11112222-aaaa-0000-0000-000000000001'),
  'same-11112222', 'first object keeps the 8-hex slug');
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = '11112222-bbbb-0000-0000-000000000002'),
  'same-11112222bbbb', 'second object gets the 12-hex suffix');
UPDATE public.knowledge_objects SET title = 'Same' WHERE id = '11112222-aaaa-0000-0000-000000000001';
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = '11112222-aaaa-0000-0000-000000000001'),
  'same-11112222', 're-save of unchanged title does not clash with itself');

-- editor rename
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
INSERT INTO public.share_permissions (knowledge_object_id, shared_with_user_id, role) VALUES
  ('abcdef12-0000-0000-0000-000000000001', tests.uid('bob'), 'editor');
SELECT tests.act_as('bob');
SELECT lives_ok(
  $$UPDATE public.knowledge_objects SET title = 'Bob title', slug = 'stale' WHERE id = 'abcdef12-0000-0000-0000-000000000001'$$,
  'editor rename with a stale slug lives');
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = 'abcdef12-0000-0000-0000-000000000001'),
  'bob-title-abcdef12', 'editor rename updates the slug');
SELECT throws_ok(
  $$UPDATE public.knowledge_objects SET status = 'archived' WHERE id = 'abcdef12-0000-0000-0000-000000000001'$$,
  '42501', NULL, 'editor still cannot change status');

-- backfill
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
CREATE TEMP TABLE rev0 AS SELECT revision, updated_at FROM public.knowledge_objects
  WHERE id = 'abcdef34-0000-0000-0000-000000000002';
ALTER TABLE rev0 OWNER TO CURRENT_USER;
SELECT set_config('pks.backfill', 'on', true);
UPDATE public.knowledge_objects SET slug = NULL WHERE slug IS NULL OR slug = '' OR id = 'abcdef34-0000-0000-0000-000000000002';
SELECT set_config('pks.backfill', 'off', true);
SELECT is((SELECT slug FROM public.knowledge_objects WHERE id = 'abcdef34-0000-0000-0000-000000000002'),
  'untitled-abcdef34', 'backfill fills a NULL slug');
SELECT is((SELECT (o.revision, o.updated_at) = (r.revision, r.updated_at) FROM public.knowledge_objects o, rev0 r
  WHERE o.id = 'abcdef34-0000-0000-0000-000000000002'), true, 'backfill keeps revision and updated_at');

SELECT * FROM finish();
ROLLBACK;
