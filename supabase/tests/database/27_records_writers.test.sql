BEGIN;
SELECT plan(19);

SELECT tests.create_user('alice');

SELECT has_column('public', 'audit_logs', 'actor_id', 'audit_logs.actor_id exists');

SELECT is(public.pks_clean_payload('[1]'::jsonb), '{}'::jsonb, 'array payload becomes {}');
SELECT is(length(public.pks_clean_payload(jsonb_build_object('s', repeat('x', 600)))->>'s'), 500,
  'long strings are cut to 500');
SELECT is((SELECT count(*)::int FROM jsonb_object_keys(public.pks_clean_payload(
  (SELECT jsonb_object_agg('k' || i, i) FROM generate_series(1, 25) i)))), 20,
  'at most 20 keys');
SELECT is(public.pks_clean_payload('{"a":{"b":1},"n":1,"t":true,"z":null}'::jsonb),
  '{"n":1,"t":true,"z":null}'::jsonb, 'only scalars are kept');

-- definer wrapper used to prove definer writers get through the discard trigger
CREATE FUNCTION public.t_definer_audit() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.pks_audit(auth.uid(), 'definer_ok', NULL, '{}'::jsonb) $$;
GRANT EXECUTE ON FUNCTION public.t_definer_audit() TO authenticated;

SELECT tests.act_as('alice');

SELECT lives_ok(format($$INSERT INTO public.audit_logs (user_id, action, entity_type) VALUES (%L, 'x', 'knowledge_object')$$, tests.uid('alice')),
  'client audit insert does not error');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'x'), 0, 'client audit insert is discarded');
SELECT lives_ok(format($$INSERT INTO public.notifications (user_id, type, title) VALUES (%L, 'x', 't')$$, tests.uid('alice')),
  'client notification insert does not error');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE type = 'x'), 0, 'client notification insert is discarded');

SELECT lives_ok($$SELECT public.t_definer_audit()$$, 'definer wrapper runs as alice');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE action = 'definer_ok' AND actor_id = tests.uid('alice')), 1,
  'definer writer gets through with actor_id = alice');

SELECT throws_ok(format($$SELECT public.pks_audit_row(%L, NULL, 'a', 'knowledge_object', NULL, '{}')$$, tests.uid('alice')),
  '42501', NULL, 'pks_audit_row not callable by authenticated');
SELECT throws_ok(format($$SELECT public.pks_audit(%L, 'a', NULL, '{}')$$, tests.uid('alice')),
  '42501', NULL, 'pks_audit not callable by authenticated');
SELECT throws_ok(format($$SELECT public.pks_notify(%L, 'a', 't', NULL, NULL)$$, tests.uid('alice')),
  '42501', NULL, 'pks_notify not callable by authenticated');

RESET ROLE;
SELECT public.pks_notify(tests.uid('alice'), 'prompt_saved', 'With id', NULL, '00000000-0000-0000-0000-000000000009');
SELECT public.pks_notify(tests.uid('alice'), 'prompt_saved', 'No id', NULL, NULL);
SELECT is((SELECT related_type FROM public.notifications WHERE title = 'With id'), 'knowledge_object',
  'pks_notify sets related_type when id given');
SELECT is((SELECT related_type FROM public.notifications WHERE title = 'No id'), NULL,
  'pks_notify leaves related_type NULL without id');

SELECT lives_ok($$
  SELECT public.pks_audit_row('00000000-0000-0000-0000-00000000dead', NULL, 'a', 'knowledge_object', NULL, '{}');
  SELECT public.pks_notify('00000000-0000-0000-0000-00000000dead', 'a', 't', NULL, NULL);
$$, 'writers skip missing users without error');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE user_id = '00000000-0000-0000-0000-00000000dead'), 0,
  'no audit row for a missing user');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE user_id = '00000000-0000-0000-0000-00000000dead'), 0,
  'no notification for a missing user');

SELECT * FROM finish();
ROLLBACK;
