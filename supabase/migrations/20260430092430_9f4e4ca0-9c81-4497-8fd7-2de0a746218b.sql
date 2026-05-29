
-- ============== ENUMS ==============
CREATE TYPE public.workspace_role AS ENUM ('owner','admin','editor','approver');
CREATE TYPE public.platform AS ENUM ('x','linkedin','instagram','facebook','tiktok','threads');
CREATE TYPE public.post_status AS ENUM ('draft','pending_approval','scheduled','publishing','published','failed','needs_manual');
CREATE TYPE public.target_status AS ENUM ('pending','publishing','published','failed','needs_manual','posted_manually');
CREATE TYPE public.approval_action AS ENUM ('approved','changes_requested','rejected');

-- ============== PROFILES ==============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles select all authed" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles update self" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());
CREATE POLICY "profiles insert self" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

-- ============== WORKSPACES ==============
CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

-- ============== WORKSPACE MEMBERS ==============
CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.workspace_role NOT NULL DEFAULT 'editor',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(workspace_id, user_id)
);
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_members_user ON public.workspace_members(user_id);
CREATE INDEX idx_members_workspace ON public.workspace_members(workspace_id);

-- ============== SECURITY DEFINER HELPERS ==============
CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace UUID, _user UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.workspace_members WHERE workspace_id = _workspace AND user_id = _user);
$$;

CREATE OR REPLACE FUNCTION public.has_workspace_role(_workspace UUID, _user UUID, _roles public.workspace_role[])
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = _workspace AND user_id = _user AND role = ANY(_roles)
  );
$$;

-- workspaces policies (now that helpers exist)
CREATE POLICY "workspaces select members" ON public.workspaces FOR SELECT TO authenticated
  USING (public.is_workspace_member(id, auth.uid()));
CREATE POLICY "workspaces insert any authed" ON public.workspaces FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());
CREATE POLICY "workspaces update owner/admin" ON public.workspaces FOR UPDATE TO authenticated
  USING (public.has_workspace_role(id, auth.uid(), ARRAY['owner','admin']::public.workspace_role[]));
CREATE POLICY "workspaces delete owner" ON public.workspaces FOR DELETE TO authenticated
  USING (public.has_workspace_role(id, auth.uid(), ARRAY['owner']::public.workspace_role[]));

-- workspace_members policies
CREATE POLICY "members select same workspace" ON public.workspace_members FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "members insert owner/admin or self-bootstrap" ON public.workspace_members FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::public.workspace_role[])
  );
CREATE POLICY "members update owner/admin" ON public.workspace_members FOR UPDATE TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::public.workspace_role[]));
CREATE POLICY "members delete owner/admin or self" ON public.workspace_members FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::public.workspace_role[])
  );

-- ============== SOCIAL ACCOUNTS ==============
CREATE TABLE public.social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  platform public.platform NOT NULL,
  display_name TEXT NOT NULL,
  handle TEXT,
  avatar_url TEXT,
  api_configured BOOLEAN NOT NULL DEFAULT false,
  connected_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_accounts_workspace ON public.social_accounts(workspace_id);

CREATE POLICY "accounts select members" ON public.social_accounts FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "accounts manage owner/admin" ON public.social_accounts FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::public.workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::public.workspace_role[]));

-- ============== POSTS ==============
CREATE TABLE public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  base_caption TEXT NOT NULL DEFAULT '',
  status public.post_status NOT NULL DEFAULT 'draft',
  scheduled_at TIMESTAMPTZ,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_posts_workspace_status ON public.posts(workspace_id, status);
CREATE INDEX idx_posts_scheduled ON public.posts(scheduled_at) WHERE status = 'scheduled';

CREATE POLICY "posts select members" ON public.posts FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "posts insert editor+" ON public.posts FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::public.workspace_role[])
  );
CREATE POLICY "posts update author or admin" ON public.posts FOR UPDATE TO authenticated
  USING (
    author_id = auth.uid()
    OR public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','approver']::public.workspace_role[])
  );
CREATE POLICY "posts delete author or admin" ON public.posts FOR DELETE TO authenticated
  USING (
    author_id = auth.uid()
    OR public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::public.workspace_role[])
  );

-- ============== POST TARGETS ==============
CREATE TABLE public.post_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  platform public.platform NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  status public.target_status NOT NULL DEFAULT 'pending',
  remote_url TEXT,
  error_message TEXT,
  attempts INT NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(post_id, platform)
);
ALTER TABLE public.post_targets ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_targets_workspace ON public.post_targets(workspace_id);

CREATE POLICY "targets select members" ON public.post_targets FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "targets manage editor+" ON public.post_targets FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::public.workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::public.workspace_role[]));

-- ============== POST MEDIA ==============
CREATE TABLE public.post_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  alt_text TEXT,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_media_post ON public.post_media(post_id);

CREATE POLICY "media select members" ON public.post_media FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "media manage editor+" ON public.post_media FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::public.workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::public.workspace_role[]));

-- ============== APPROVALS ==============
CREATE TABLE public.approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action public.approval_action NOT NULL,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approvals select members" ON public.approvals FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "approvals insert approver+" ON public.approvals FOR INSERT TO authenticated
  WITH CHECK (
    reviewer_id = auth.uid()
    AND public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','approver']::public.workspace_role[])
  );

-- ============== NOTIFICATIONS ==============
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_notifications_user ON public.notifications(user_id, read_at);

CREATE POLICY "notif select self" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "notif update self" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- ============== TRIGGERS ==============
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_posts_updated BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- New user: create profile + personal workspace + owner membership
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ws_id UUID;
  base_slug TEXT;
  final_slug TEXT;
  display TEXT;
BEGIN
  display := COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1));
  INSERT INTO public.profiles (id, display_name, email)
  VALUES (NEW.id, display, NEW.email);

  base_slug := regexp_replace(lower(coalesce(display,'team')), '[^a-z0-9]+','-','g');
  base_slug := trim(both '-' from base_slug);
  IF base_slug = '' THEN base_slug := 'team'; END IF;
  final_slug := base_slug || '-' || substr(NEW.id::text, 1, 6);

  INSERT INTO public.workspaces (name, slug, owner_id)
  VALUES (display || '''s workspace', final_slug, NEW.id)
  RETURNING id INTO ws_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (ws_id, NEW.id, 'owner');

  -- Pre-create disabled (mock) social accounts for all platforms
  INSERT INTO public.social_accounts (workspace_id, platform, display_name, handle, api_configured, connected_by)
  VALUES
    (ws_id, 'x',         'X / Twitter',  '@yourhandle', false, NEW.id),
    (ws_id, 'linkedin',  'LinkedIn',     'Your Name',   false, NEW.id),
    (ws_id, 'instagram', 'Instagram',    '@yourhandle', false, NEW.id),
    (ws_id, 'facebook',  'Facebook',     'Your Page',   false, NEW.id),
    (ws_id, 'tiktok',    'TikTok',       '@yourhandle', false, NEW.id),
    (ws_id, 'threads',   'Threads',      '@yourhandle', false, NEW.id);

  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============== STORAGE BUCKET ==============
INSERT INTO storage.buckets (id, name, public) VALUES ('post-media','post-media', true)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "post-media public read" ON storage.objects FOR SELECT
  USING (bucket_id = 'post-media');
CREATE POLICY "post-media authed upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'post-media');
CREATE POLICY "post-media authed update own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'post-media' AND owner = auth.uid());
CREATE POLICY "post-media authed delete own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'post-media' AND owner = auth.uid());
