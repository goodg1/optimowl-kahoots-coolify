-- Phase 4: Recurring templates + Evergreen library

-- 1. Add source_template_id to posts to track materialization
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS source_template_id UUID;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS source_evergreen_id UUID;

-- 2. Workspace settings additions for evergreen autofill
CREATE TABLE IF NOT EXISTS public.workspace_settings (
  workspace_id UUID PRIMARY KEY,
  evergreen_autofill BOOLEAN NOT NULL DEFAULT false,
  evergreen_min_per_week INTEGER NOT NULL DEFAULT 3,
  preferred_post_hour INTEGER NOT NULL DEFAULT 9,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.workspace_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wsettings select members" ON public.workspace_settings
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "wsettings manage admin" ON public.workspace_settings
  FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin']::workspace_role[]));

-- 3. Recurring templates
CREATE TABLE public.recurring_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  created_by UUID NOT NULL,
  name TEXT NOT NULL,
  pillar_id UUID,
  platforms platform[] NOT NULL,
  rrule TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  prompt TEXT NOT NULL,
  tone TEXT,
  include_cta BOOLEAN NOT NULL DEFAULT false,
  include_image_brief BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active',
  last_materialized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.recurring_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rt select members" ON public.recurring_templates
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "rt manage editor+" ON public.recurring_templates
  FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]));

CREATE TRIGGER recurring_templates_updated_at
  BEFORE UPDATE ON public.recurring_templates
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Evergreen items
CREATE TABLE public.evergreen_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  source_post_id UUID,
  pillar_id UUID,
  caption TEXT NOT NULL,
  hashtags TEXT,
  image_brief TEXT,
  platforms platform[] NOT NULL,
  cooldown_days INTEGER NOT NULL DEFAULT 60,
  last_used_at TIMESTAMPTZ,
  use_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.evergreen_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ev select members" ON public.evergreen_items
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "ev manage editor+" ON public.evergreen_items
  FOR ALL TO authenticated
  USING (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner','admin','editor','approver']::workspace_role[]));

CREATE TRIGGER evergreen_items_updated_at
  BEFORE UPDATE ON public.evergreen_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX idx_recurring_workspace_status ON public.recurring_templates(workspace_id, status);
CREATE INDEX idx_evergreen_workspace_status ON public.evergreen_items(workspace_id, status);
CREATE INDEX idx_posts_source_template ON public.posts(source_template_id) WHERE source_template_id IS NOT NULL;