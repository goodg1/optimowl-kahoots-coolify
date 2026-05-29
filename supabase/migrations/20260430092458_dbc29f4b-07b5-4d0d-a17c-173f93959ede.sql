
-- handle_updated_at had no search_path
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- Restrict EXECUTE on SECURITY DEFINER helpers to authenticated users only.
REVOKE ALL ON FUNCTION public.is_workspace_member(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_workspace_role(UUID, UUID, public.workspace_role[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_workspace_role(UUID, UUID, public.workspace_role[]) TO authenticated;
-- handle_new_user is fired by an auth trigger; no role needs direct execute.

-- Restrict storage listing: only allow SELECT on objects where the caller is a member of the workspace
-- (path convention: workspaceId/...). Keep public read for direct URLs by switching policy to authenticated only.
DROP POLICY IF EXISTS "post-media public read" ON storage.objects;
CREATE POLICY "post-media members read" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'post-media'
    AND (
      auth.uid() IS NOT NULL
      AND public.is_workspace_member(
        NULLIF(split_part(name, '/', 1), '')::uuid,
        auth.uid()
      )
    )
  );

-- Make bucket private so the public anon role can't list/read arbitrary files.
UPDATE storage.buckets SET public = false WHERE id = 'post-media';
