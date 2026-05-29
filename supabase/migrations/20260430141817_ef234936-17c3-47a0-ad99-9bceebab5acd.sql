
-- Phase 6: Approvals & collaboration upgrades

-- 1. Reviewer assignment + scheduled status preservation when sending for approval
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS reviewer_id uuid,
  ADD COLUMN IF NOT EXISTS scheduled_at_pending timestamptz;

-- 2. Threaded comments on posts
CREATE TABLE IF NOT EXISTS public.post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  post_id uuid NOT NULL,
  author_id uuid NOT NULL,
  body text NOT NULL,
  mentioned_user_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post ON public.post_comments(post_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_comments_workspace ON public.post_comments(workspace_id);

ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comments select members" ON public.post_comments;
CREATE POLICY "comments select members" ON public.post_comments
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

DROP POLICY IF EXISTS "comments insert members" ON public.post_comments;
CREATE POLICY "comments insert members" ON public.post_comments
  FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND public.is_workspace_member(workspace_id, auth.uid()));

DROP POLICY IF EXISTS "comments delete author or admin" ON public.post_comments;
CREATE POLICY "comments delete author or admin" ON public.post_comments
  FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.has_workspace_role(workspace_id, auth.uid(), ARRAY['owner'::workspace_role,'admin'::workspace_role]));

-- 3. Allow system-emitted notifications via SECURITY DEFINER triggers (keep client locked out)
-- (notifications table already has no INSERT policy, so triggers below run as owner via SECURITY DEFINER)

-- 4. Trigger: when a post moves to pending_approval, notify reviewer (or all approvers if unassigned)
CREATE OR REPLACE FUNCTION public.notify_on_review_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipient uuid;
  preview text;
BEGIN
  IF NEW.status = 'pending_approval' AND (OLD.status IS DISTINCT FROM 'pending_approval') THEN
    preview := left(coalesce(NEW.base_caption, ''), 140);
    IF NEW.reviewer_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, workspace_id, title, body, link)
      VALUES (NEW.reviewer_id, NEW.workspace_id, 'Review requested', preview, '/app/approvals');
    ELSE
      FOR recipient IN
        SELECT user_id FROM public.workspace_members
        WHERE workspace_id = NEW.workspace_id
          AND role = ANY(ARRAY['owner'::workspace_role,'admin'::workspace_role,'approver'::workspace_role])
          AND user_id <> NEW.author_id
      LOOP
        INSERT INTO public.notifications (user_id, workspace_id, title, body, link)
        VALUES (recipient, NEW.workspace_id, 'Review requested', preview, '/app/approvals');
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posts_notify_review_request ON public.posts;
CREATE TRIGGER posts_notify_review_request
AFTER INSERT OR UPDATE OF status ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.notify_on_review_request();

-- 5. Trigger: when an approval row is inserted, notify the post author of the decision
CREATE OR REPLACE FUNCTION public.notify_on_approval_action()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  author uuid;
  caption text;
  title_text text;
BEGIN
  SELECT author_id, base_caption INTO author, caption
  FROM public.posts WHERE id = NEW.post_id;
  IF author IS NULL OR author = NEW.reviewer_id THEN
    RETURN NEW;
  END IF;
  title_text := CASE NEW.action
    WHEN 'approved' THEN 'Post approved'
    WHEN 'changes_requested' THEN 'Changes requested'
    WHEN 'rejected' THEN 'Post rejected'
    ELSE 'Approval update'
  END;
  INSERT INTO public.notifications (user_id, workspace_id, title, body, link)
  VALUES (author, NEW.workspace_id, title_text, coalesce(NEW.comment, left(coalesce(caption,''),140)), '/app/composer?id=' || NEW.post_id::text);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS approvals_notify_author ON public.approvals;
CREATE TRIGGER approvals_notify_author
AFTER INSERT ON public.approvals
FOR EACH ROW EXECUTE FUNCTION public.notify_on_approval_action();

-- 6. Trigger: when a comment is added, notify post author + mentioned users (de-duped, excluding commenter)
CREATE OR REPLACE FUNCTION public.notify_on_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  author uuid;
  recipient uuid;
  preview text;
BEGIN
  SELECT author_id INTO author FROM public.posts WHERE id = NEW.post_id;
  preview := left(NEW.body, 140);

  -- Notify post author (if not the commenter)
  IF author IS NOT NULL AND author <> NEW.author_id THEN
    INSERT INTO public.notifications (user_id, workspace_id, title, body, link)
    VALUES (author, NEW.workspace_id, 'New comment on your post', preview, '/app/composer?id=' || NEW.post_id::text);
  END IF;

  -- Notify mentioned users (excluding commenter and post author already notified)
  FOREACH recipient IN ARRAY NEW.mentioned_user_ids LOOP
    IF recipient <> NEW.author_id AND recipient IS DISTINCT FROM author THEN
      INSERT INTO public.notifications (user_id, workspace_id, title, body, link)
      VALUES (recipient, NEW.workspace_id, 'You were mentioned', preview, '/app/composer?id=' || NEW.post_id::text);
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS comments_notify ON public.post_comments;
CREATE TRIGGER comments_notify
AFTER INSERT ON public.post_comments
FOR EACH ROW EXECUTE FUNCTION public.notify_on_comment();
