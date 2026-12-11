-- Phase 0c part 2, task 6: the database makes every knowledge_objects.slug.
-- Clients no longer choose slugs; anyone who can edit a title gets the slug that follows it.

-- Mirrors frontend/src/lib/slugify.js step for step.
CREATE OR REPLACE FUNCTION public.pks_slugify(p_title text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT left(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(lower(btrim(coalesce(p_title, ''))), '[^a-z0-9\s-]', '', 'g'),
          '\s+', '-', 'g'),
        '-+', '-', 'g'),
      '^-|-$', '', 'g'),
    120);
$$;

-- SECURITY DEFINER so the clash check sees every row of the owner (trashed rows are in the
-- unique index too, and an editor cannot read the owner's other rows through RLS).
CREATE OR REPLACE FUNCTION public.set_object_slug()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base text := COALESCE(NULLIF(public.pks_slugify(NEW.title), ''), 'untitled');
  v_hex text := replace(NEW.id::text, '-', '');
  v_slug text := v_base || '-' || left(v_hex, 8);
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.knowledge_objects o
    WHERE o.user_id = NEW.user_id AND o.slug = v_slug AND o.id <> NEW.id
  ) THEN
    v_slug := v_base || '-' || left(v_hex, 12);
  END IF;
  NEW.slug := v_slug;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_object_slug() FROM PUBLIC, anon, authenticated;

-- Sorts after trg_knowledge_objects_guard (the guard sees the client's raw values) and
-- before sync_content / updated_at / version.
DROP TRIGGER IF EXISTS trg_knowledge_objects_slug ON public.knowledge_objects;
CREATE TRIGGER trg_knowledge_objects_slug
  BEFORE INSERT OR UPDATE OF title, slug ON public.knowledge_objects
  FOR EACH ROW EXECUTE FUNCTION public.set_object_slug();

-- Guard: editors may now write slug (the slug trigger recomputes it from the title anyway),
-- so the "keep the owner's slug" branch goes.
CREATE OR REPLACE FUNCTION public.guard_knowledge_object_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  -- Keep in sync with the editor UI.
  editor_writable text[] := ARRAY['title', 'slug', 'content', 'summary', 'source', 'key_points',
                                  'content_json', 'content_text', 'updated_at', 'revision',
                                  'current_version', 'fts'];
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  -- Only the version trigger (fires after this one) and snapshot_knowledge_object move it.
  IF current_setting('pks.snapshot', true) IS DISTINCT FROM 'on' THEN
    NEW.current_version := OLD.current_version;
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Changing the owner of an object is not allowed' USING ERRCODE = '42501';
  END IF;
  IF OLD.user_id <> auth.uid()
     AND (to_jsonb(NEW) - editor_writable) IS DISTINCT FROM (to_jsonb(OLD) - editor_writable) THEN
    RAISE EXCEPTION 'Only the owner can change this field'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- Backfill: every row with a missing slug gets one. Not a user edit: revision/updated_at stay.
SELECT set_config('pks.backfill', 'on', true);
UPDATE public.knowledge_objects SET slug = NULL WHERE slug IS NULL OR slug = '';
SELECT set_config('pks.backfill', 'off', true);

REVOKE EXECUTE ON FUNCTION public.pks_slugify(text) FROM PUBLIC, anon, authenticated;
