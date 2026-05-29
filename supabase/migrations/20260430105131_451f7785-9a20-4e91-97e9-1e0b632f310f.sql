-- AI provider enum
CREATE TYPE public.ai_provider AS ENUM ('lovable', 'openai', 'anthropic', 'google', 'openrouter', 'custom');

-- Workspace AI settings (BYOK)
CREATE TABLE public.workspace_ai_settings (
  workspace_id UUID PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  provider public.ai_provider NOT NULL DEFAULT 'lovable',
  encrypted_api_key TEXT,
  key_iv TEXT,
  key_hint TEXT,
  base_url TEXT,
  default_model TEXT,
  feature_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at TIMESTAMPTZ,
  last_test_ok BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.workspace_ai_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ai settings select admin"
  ON public.workspace_ai_settings FOR SELECT TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner'::workspace_role, 'admin'::workspace_role]));

CREATE POLICY "ai settings manage admin"
  ON public.workspace_ai_settings FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner'::workspace_role, 'admin'::workspace_role]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner'::workspace_role, 'admin'::workspace_role]));

CREATE TRIGGER trg_ai_settings_updated_at
  BEFORE UPDATE ON public.workspace_ai_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Brand profile
CREATE TABLE public.workspace_brand_profile (
  workspace_id UUID PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  niche TEXT,
  audience TEXT,
  region TEXT,
  languages TEXT[] NOT NULL DEFAULT ARRAY['en']::TEXT[],
  voice_adjectives TEXT[] NOT NULL DEFAULT '{}',
  things_to_avoid TEXT,
  brand_color TEXT,
  logo_url TEXT,
  voice_summary TEXT,
  sample_posts JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.workspace_brand_profile ENABLE ROW LEVEL SECURITY;

CREATE POLICY "brand profile select members"
  ON public.workspace_brand_profile FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "brand profile manage editor+"
  ON public.workspace_brand_profile FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner'::workspace_role, 'admin'::workspace_role, 'editor'::workspace_role, 'approver'::workspace_role]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner'::workspace_role, 'admin'::workspace_role, 'editor'::workspace_role, 'approver'::workspace_role]));

CREATE TRIGGER trg_brand_profile_updated_at
  BEFORE UPDATE ON public.workspace_brand_profile
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();