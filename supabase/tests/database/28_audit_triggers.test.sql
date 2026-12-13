BEGIN;
SELECT plan(24);

SELECT tests.create_user('alice');
SELECT tests.create_user('bob');
SELECT tests.create_user('carol');

-- objects set up as postgres (the INSERT audit rows are cleared below)
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000000001', tests.uid('alice'), 'T1'),
  ('00000000-0000-0000-0000-000000000002', tests.uid('alice'), 'T2'),
  ('00000000-0000-0000-0000-000000000003', tests.uid('alice'), 'T3'),
  ('00000000-0000-0000-0000-000000000004', tests.uid('alice'), 'Legacy'),
  ('00000000-0000-0000-0000-000000000005', tests.uid('alice'), 'Shared'),
  ('00000000-0000-0000-0000-000000000006', tests.uid('alice'), 'Doomed'),
  ('00000000-0000-0000-0000-000000000007', tests.uid('alice'), 'Other'),
  ('00000000-0000-0000-0000-000000000008', tests.uid('alice'), 'Linker'),
  ('00000000-0000-0000-0000-000000000009', tests.uid('alice'), 'Linked');
INSERT INTO public.share_permissions (knowledge_object_id, shared_with_user_id, role) VALUES
  ('00000000-0000-0000-0000-000000000005', tests.uid('bob'), 'editor');
INSERT INTO public.tags (id, user_id, name) VALUES
  ('00000000-0000-0000-0000-0000000000a1', tests.uid('alice'), 'tagA'),
  ('00000000-0000-0000-0000-0000000000a2', tests.uid('alice'), 'tagB'),
  ('00000000-0000-0000-0000-0000000000a3', tests.uid('alice'), 'tagC');
INSERT INTO public.domains (id, user_id, name) VALUES
  ('00000000-0000-0000-0000-0000000000d1', tests.uid('alice'), 'domA');
DELETE FROM public.audit_logs;

SELECT tests.act_as('alice');

-- create
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-00000000000a', tests.uid('alice'), 'Fresh');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_create'
  AND user_id = tests.uid('alice') AND actor_id = tests.uid('alice')
  AND payload = '{"title":"Fresh","type":"note"}'::jsonb), 1, 'create writes object_create with actor and payload');

-- bulk trash / restore
UPDATE public.knowledge_objects SET deleted_at = now()
WHERE id IN ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_delete'), 3, 'bulk trash writes 3 object_delete');
UPDATE public.knowledge_objects SET deleted_at = NULL
WHERE id IN ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_restore'), 3, 'bulk restore writes 3 object_restore');
UPDATE public.knowledge_objects SET is_deleted = true WHERE id = '00000000-0000-0000-0000-000000000004';
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_delete'), 4, 'old-bundle is_deleted writes 1 more object_delete');

-- content edits
SELECT is((SELECT count(*)::int FROM public.audit_logs), 8, 'audit rows so far: 1 create, 4 deletes, 3 restores');
UPDATE public.knowledge_objects SET content = 'edited', title = 'T1 renamed' WHERE id = '00000000-0000-0000-0000-000000000001';
SELECT is((SELECT count(*)::int FROM public.audit_logs), 8, 'content/title edit writes no audit row');

-- links
INSERT INTO public.link_edges (id, from_object_id, to_object_id, relationship_type) VALUES
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000009', 'references');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'link_add'
  AND entity_id = '00000000-0000-0000-0000-000000000008' AND payload->>'to_title' = 'Linked'), 1, 'link add writes link_add with to_title');
DELETE FROM public.link_edges WHERE id = '00000000-0000-0000-0000-0000000000e1';
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'link_remove'
  AND payload->>'to_title' = 'Linked'), 1, 'link remove writes link_remove with to_title');

-- tags and domains
INSERT INTO public.knowledge_object_tags VALUES ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000a1');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'tag_add' AND payload->>'name' = 'tagA'), 1, 'tag add');
DELETE FROM public.knowledge_object_tags WHERE tag_id = '00000000-0000-0000-0000-0000000000a1';
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'tag_remove' AND payload->>'name' = 'tagA'), 1, 'tag remove');
INSERT INTO public.knowledge_object_domains VALUES ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000d1');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'domain_add' AND payload->>'name' = 'domA'), 1, 'domain add');
DELETE FROM public.knowledge_object_domains WHERE domain_id = '00000000-0000-0000-0000-0000000000d1';
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'domain_remove' AND payload->>'name' = 'domA'), 1, 'domain remove');

-- editor's tag on the owner's object
-- RLS currently lets only owners write junction rows, so simulate an editor's
-- write as the table owner with bob's claims (auth.uid() = bob).
SELECT tests.act_as('bob');
RESET ROLE;
INSERT INTO public.knowledge_object_tags VALUES ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a2');
SELECT tests.act_as('alice');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'tag_add'
  AND user_id = tests.uid('alice') AND actor_id = tests.uid('bob') AND payload->>'name' = 'tagB'), 1,
  'editor tag: row belongs to owner, actor is the editor');

-- editor links the owner's shared object to the editor's own private object:
-- the owner's audit row must not carry the editor's private title
RESET ROLE;
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-00000000000b', tests.uid('bob'), 'Bob private secret');
SELECT tests.act_as('bob');
SELECT lives_ok($$INSERT INTO public.link_edges (id, from_object_id, to_object_id, relationship_type) VALUES
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b', 'references')$$,
  'editor can link from the shared object to their own object');
SELECT tests.act_as('alice');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'link_add' AND user_id = tests.uid('alice')
  AND entity_id = '00000000-0000-0000-0000-000000000005'
  AND payload->>'to_object_id' = '00000000-0000-0000-0000-00000000000b' AND payload->>'to_title' IS NULL), 1,
  'link_add to an editor-private object hides the title from the owner');

-- cascade skip on permanent delete
INSERT INTO public.knowledge_object_tags VALUES ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000a3');
INSERT INTO public.knowledge_object_domains VALUES ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000d1');
INSERT INTO public.link_edges (from_object_id, to_object_id) VALUES
  ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000007'),
  ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000006');
UPDATE public.knowledge_objects SET deleted_at = now() WHERE id = '00000000-0000-0000-0000-000000000006';
CREATE TEMP TABLE before_counts AS
  SELECT count(*)::int AS n FROM public.audit_logs WHERE action IN ('tag_remove','domain_remove','link_remove');
GRANT SELECT ON before_counts TO authenticated;
SELECT lives_ok($$SELECT public.delete_object_permanently('00000000-0000-0000-0000-000000000006')$$, 'delete forever runs');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'object_delete_permanent'), 1, 'one object_delete_permanent');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action IN ('tag_remove','domain_remove','link_remove')),
  (SELECT n FROM before_counts), 'cascade writes no *_remove rows');

-- deleting a tag in Settings
INSERT INTO public.knowledge_object_tags VALUES
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3'),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a3');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'tag_add' AND payload->>'name' = 'tagC'), 3, 'tagC added three times');
DELETE FROM public.tags WHERE id = '00000000-0000-0000-0000-0000000000a3';
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'tag_remove' AND payload ? 'name'
  AND payload->>'name' IS NULL AND payload->>'tag_id' = '00000000-0000-0000-0000-0000000000a3'), 2,
  'deleting a tag writes one tag_remove per object (name null)');

-- user deletion cascades
RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-0000000000c1', tests.uid('carol'), 'C1'),
  ('00000000-0000-0000-0000-0000000000c2', tests.uid('carol'), 'C2');
INSERT INTO public.tags (id, user_id, name) VALUES ('00000000-0000-0000-0000-0000000000c3', tests.uid('carol'), 'ct');
INSERT INTO public.domains (id, user_id, name) VALUES ('00000000-0000-0000-0000-0000000000c4', tests.uid('carol'), 'cd');
INSERT INTO public.knowledge_object_tags VALUES ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c3');
INSERT INTO public.knowledge_object_domains VALUES ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c4');
INSERT INTO public.link_edges (from_object_id, to_object_id) VALUES
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');
SELECT lives_ok(format($$DELETE FROM auth.users WHERE id = %L$$, tests.uid('carol')), 'deleting a user with tagged/linked objects succeeds');

-- prompt runs
INSERT INTO public.prompt_templates (id, user_id, name, prompt_text)
VALUES ('00000000-0000-0000-0000-0000000000b1', tests.uid('alice'), 'T', 'Summarize');
INSERT INTO public.prompt_runs (user_id, prompt_template_id, knowledge_object_id, status) VALUES
  (tests.uid('alice'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000007', 'completed'),
  (tests.uid('alice'), NULL, '00000000-0000-0000-0000-000000000007', 'failed');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'prompt_run'
  AND actor_id = tests.uid('alice') AND payload->>'title' = 'Other'), 1, 'completed run writes 1 prompt_run');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'prompt_run'), 1, 'failed run writes none');
SELECT tests.act_as('alice');
SELECT throws_ok(format($$INSERT INTO public.prompt_runs (user_id, knowledge_object_id, status)
  VALUES (%L, '00000000-0000-0000-0000-000000000007', 'completed')$$, tests.uid('alice')),
  '42501', NULL, 'clients cannot insert prompt_runs');

SELECT * FROM finish();
ROLLBACK;
