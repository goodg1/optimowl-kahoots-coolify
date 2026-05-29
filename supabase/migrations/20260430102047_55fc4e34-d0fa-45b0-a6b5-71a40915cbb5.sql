-- Invitations table
CREATE TABLE public.workspace_invites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role public.workspace_role NOT NULL DEFAULT 'editor',
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  invited_by UUID NOT NULL,
  accepted_at TIMESTAMPTZ,
  accepted_by UUID,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '14 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_workspace_invites_ws ON public.workspace_invites(workspace_id);
CREATE INDEX idx_workspace_invites_token ON public.workspace_invites(token);

ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;

-- Owners/admins manage invites
CREATE POLICY "Admins manage invites"
  ON public.workspace_invites
  FOR ALL
  TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::workspace_role[]));

-- Allow anyone authenticated to look up an invite by token (for accept flow)
CREATE POLICY "Anyone can read invite by token"
  ON public.workspace_invites
  FOR SELECT
  TO authenticated
  USING (true);

-- Accept an invite: caller must match email or just be authenticated; adds member, marks accepted
CREATE OR REPLACE FUNCTION public.accept_workspace_invite(_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv RECORD;
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO inv FROM public.workspace_invites WHERE token = _token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite not found';
  END IF;
  IF inv.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invite already accepted';
  END IF;
  IF inv.expires_at < now() THEN
    RAISE EXCEPTION 'Invite expired';
  END IF;

  -- Add membership (idempotent)
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (inv.workspace_id, uid, inv.role)
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  UPDATE public.workspace_invites
  SET accepted_at = now(), accepted_by = uid
  WHERE id = inv.id;

  RETURN inv.workspace_id;
END;
$$;

-- Allow members to remove themselves; owners/admins to remove others
CREATE POLICY "Admins remove members"
  ON public.workspace_members
  FOR DELETE
  TO authenticated
  USING (
    public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::workspace_role[])
    OR user_id = auth.uid()
  );

-- Owners/admins update member roles
CREATE POLICY "Admins update member roles"
  ON public.workspace_members
  FOR UPDATE
  TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::workspace_role[]));