BEGIN;
SELECT plan(18);

SELECT tests.create_user('alice');

INSERT INTO public.knowledge_objects (id, user_id, title) VALUES
  ('00000000-0000-0000-0000-000000002901', tests.uid('alice'), 'Due one'),
  ('00000000-0000-0000-0000-000000002902', tests.uid('alice'), 'Old one'),
  ('00000000-0000-0000-0000-000000002903', tests.uid('alice'), 'Future one'),
  ('00000000-0000-0000-0000-000000002904', tests.uid('alice'), 'Trashed one');

-- Window / skip cases first, with nothing else due
UPDATE public.knowledge_objects SET remind_at = now() - interval '8 days' WHERE id = '00000000-0000-0000-0000-000000002902';
UPDATE public.knowledge_objects SET remind_at = now() + interval '1 hour' WHERE id = '00000000-0000-0000-0000-000000002903';
UPDATE public.knowledge_objects SET remind_at = now() - interval '1 minute', deleted_at = now() WHERE id = '00000000-0000-0000-0000-000000002904';
SELECT is(public.send_due_reminders(), 0, 'older than 7 days, future and trashed are not sent');

-- Due
UPDATE public.knowledge_objects SET remind_at = now() - interval '1 minute' WHERE id = '00000000-0000-0000-0000-000000002901';
CREATE TEMP TABLE before_stamp AS
  SELECT revision, updated_at FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002901';
SELECT is(public.send_due_reminders(), 1, 'a due reminder is sent');
SELECT is((SELECT count(*)::int FROM public.notifications
  WHERE type = 'reminder_due' AND user_id = tests.uid('alice')
    AND related_id = '00000000-0000-0000-0000-000000002901'), 1, 'one reminder_due notification, linked to the object');
SELECT is((SELECT body FROM public.notifications WHERE type = 'reminder_due' AND related_id = '00000000-0000-0000-0000-000000002901'), E'\u201cDue one\u201d', 'body quotes the title');
SELECT is(public.send_due_reminders(), 0, 'a second call sends nothing (idempotent)');
SELECT is((SELECT (ko.revision, ko.updated_at) = (b.revision, b.updated_at) FROM public.knowledge_objects ko, before_stamp b
  WHERE ko.id = '00000000-0000-0000-0000-000000002901'), true, 'stamping is not an edit');

-- Re-arm
UPDATE public.knowledge_objects SET remind_at = now() - interval '30 seconds' WHERE id = '00000000-0000-0000-0000-000000002901';
SELECT is(public.send_due_reminders(), 1, 're-armed reminder is sent again');

-- No repeat after content edit, trash, restore
UPDATE public.knowledge_objects SET content = 'edited' WHERE id = '00000000-0000-0000-0000-000000002901';
UPDATE public.knowledge_objects SET deleted_at = now() WHERE id = '00000000-0000-0000-0000-000000002901';
UPDATE public.knowledge_objects SET deleted_at = NULL WHERE id = '00000000-0000-0000-0000-000000002901';
SELECT is(public.send_due_reminders(), 0, 'edit, trash and restore do not re-send');

-- Past at insert
INSERT INTO public.knowledge_objects (id, user_id, title, remind_at)
VALUES ('00000000-0000-0000-0000-000000002905', tests.uid('alice'), 'Past at insert', now() - interval '1 hour');
SELECT is(public.send_due_reminders(), 0, 'a reminder already past at insert is never sent');
SELECT isnt((SELECT reminder_notified_at FROM public.knowledge_objects WHERE id = '00000000-0000-0000-0000-000000002905'),
  NULL, 'past-at-insert is stamped');

-- Long titles are cut
UPDATE public.knowledge_objects SET title = repeat('x', 80), remind_at = now() - interval '1 minute'
  WHERE id = '00000000-0000-0000-0000-000000002903';
SELECT is(public.send_due_reminders(), 1, 'long-title reminder sent');
SELECT is((SELECT body FROM public.notifications WHERE related_id = '00000000-0000-0000-0000-000000002903'),
  E'\u201c' || repeat('x', 60) || E'\u2026\u201d', 'title cut to 60 with an ellipsis');

-- prompt_saved
INSERT INTO public.prompt_runs (id, user_id, knowledge_object_id, status, output, provider, model)
VALUES ('00000000-0000-0000-0000-0000000029e1', tests.uid('alice'),
        '00000000-0000-0000-0000-000000002901', 'completed', 'Answer', 'anthropic', 'claude-sonnet-5');
SELECT tests.act_as('alice');
SELECT set_config('tests.new_obj',
  public.save_prompt_output_as_object('00000000-0000-0000-0000-0000000029e1', 'Summary', 'Body')::text, true);
SELECT is((SELECT count(*)::int FROM public.notifications
  WHERE type = 'prompt_saved' AND related_id = current_setting('tests.new_obj')::uuid), 1,
  'saving a prompt output writes one prompt_saved notification');
SELECT is((SELECT body FROM public.notifications WHERE type = 'prompt_saved'), E'Created \u201cSummary\u201d', 'prompt_saved body');
SELECT is(public.save_prompt_output_as_object('00000000-0000-0000-0000-0000000029e1', 'Summary', 'Body')::text,
  current_setting('tests.new_obj'), 'second call returns the same object');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE type = 'prompt_saved'), 1, 'no second notification');

SELECT throws_ok($$SELECT public.send_due_reminders()$$, '42501', NULL, 'alice cannot call send_due_reminders');

RESET ROLE; SELECT set_config('request.jwt.claims', '', true);
SELECT ok(EXISTS (SELECT 1 FROM pg_publication_tables
  WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'),
  'notifications is on the supabase_realtime publication');

SELECT * FROM finish();
ROLLBACK;
