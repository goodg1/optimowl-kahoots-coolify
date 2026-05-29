import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { PLATFORMS, PLATFORM_LIST, type Platform } from "@/lib/platforms";
import { PlatformPreview } from "@/components/platform-preview";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sparkles, Image as ImageIcon, Hash, Wand2, Loader2, Send, CalendarClock, Save, AlertTriangle, X, Tag } from "lucide-react";
import { toast } from "sonner";
import { aiAssist } from "@/server/ai.functions";
import { savePostCategorization } from "@/server/pillars.functions";
import { useServerFn } from "@tanstack/react-start";
import { PillarPicker } from "@/components/pillars/pillar-picker";
import { TagInput } from "@/components/pillars/tag-input";
import { ReviewerPicker } from "@/components/reviewer-picker";

export const Route = createFileRoute("/app/composer")({
  head: () => ({ meta: [{ title: "Composer — OptimOwl KaHoots" }] }),
  component: Composer,
});

interface SocialAccount {
  id: string;
  platform: Platform;
  display_name: string;
  api_configured: boolean;
}

function Composer() {
  const { user } = useAuth();
  const { current } = useWorkspace();
  const nav = useNavigate();
  const aiFn = useServerFn(aiAssist);
  const saveCatFn = useServerFn(savePostCategorization);

  const [base, setBase] = useState("");
  const [selected, setSelected] = useState<Platform[]>(["x", "linkedin"]);
  const [overrides, setOverrides] = useState<Partial<Record<Platform, string>>>({});
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [requireApproval, setRequireApproval] = useState(false);
  const [reviewerId, setReviewerId] = useState<string | null>(null);
  const [scheduleAt, setScheduleAt] = useState<string>(""); // datetime-local
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [busy, setBusy] = useState(false);
  const [pillarIds, setPillarIds] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState<null | "caption" | "image" | "rewrite" | "hashtags">(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!current) return;
    supabase.from("social_accounts").select("id, platform, display_name, api_configured").eq("workspace_id", current.id)
      .then(({ data }) => setAccounts((data ?? []) as SocialAccount[]));
  }, [current?.id]);

  const captionFor = (p: Platform) => overrides[p] ?? base;
  const accountFor = (p: Platform) => accounts.find((a) => a.platform === p);

  const togglePlatform = (p: Platform) =>
    setSelected((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]));

  const onPickImage = async (file: File) => {
    if (!current) return;
    if (!file.type.startsWith("image/")) { toast.error("Please pick an image."); return; }
    const path = `${current.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
    const { error } = await supabase.storage.from("post-media").upload(path, file, { contentType: file.type });
    if (error) { toast.error(error.message); return; }
    const { data } = await supabase.storage.from("post-media").createSignedUrl(path, 3600);
    setImagePath(path);
    setImageDataUrl(data?.signedUrl ?? null);
    toast.success("Image uploaded");
  };

  const uploadDataUrl = async (dataUrl: string) => {
    if (!current) return null;
    const blob = await (await fetch(dataUrl)).blob();
    const path = `${current.id}/${crypto.randomUUID()}-ai.png`;
    const { error } = await supabase.storage.from("post-media").upload(path, blob, { contentType: blob.type || "image/png" });
    if (error) { toast.error(error.message); return null; }
    const { data } = await supabase.storage.from("post-media").createSignedUrl(path, 3600);
    setImagePath(path);
    setImageDataUrl(data?.signedUrl ?? null);
    return path;
  };

  const runAi = async (mode: "caption" | "image" | "rewrite" | "hashtags", platform?: Platform) => {
    if (!current) { toast.error("No workspace selected."); return; }
    setAiBusy(mode);
    try {
      const res = await aiFn({
        data: {
          workspaceId: current.id,
          mode,
          prompt: aiPrompt || base || "Write a compelling social post",
          platform,
          baseText: base,
        },
      });
      if (!res.ok) { toast.error(res.error); return; }
      if (res.type === "image") {
        await uploadDataUrl(res.dataUrl);
        toast.success("Image generated");
      } else if (mode === "rewrite" && platform) {
        setOverrides((o) => ({ ...o, [platform]: res.text }));
        toast.success(`Rewritten for ${PLATFORMS[platform].name}`);
      } else if (mode === "hashtags") {
        setBase((b) => (b.trim() ? b + "\n\n" + res.text : res.text));
      } else {
        setBase(res.text);
      }
    } finally {
      setAiBusy(null);
    }
  };

  const save = async (intent: "draft" | "schedule" | "publish_now") => {
    if (!current || !user) return;
    if (selected.length === 0) { toast.error("Pick at least one platform."); return; }
    if (!base.trim() && selected.every((p) => !(overrides[p] ?? "").trim())) {
      toast.error("Write something first."); return;
    }
    setBusy(true);
    try {
      let scheduledAt: string | null = null;
      let status: "draft" | "scheduled" | "pending_approval" | "publishing" = "draft";

      if (intent === "schedule") {
        if (!scheduleAt) { toast.error("Pick a date & time."); setBusy(false); return; }
        scheduledAt = new Date(scheduleAt).toISOString();
        status = requireApproval ? "pending_approval" : "scheduled";
      } else if (intent === "publish_now") {
        scheduledAt = new Date().toISOString();
        status = requireApproval ? "pending_approval" : "publishing";
      }

      const { data: post, error } = await supabase.from("posts").insert({
        workspace_id: current.id,
        author_id: user.id,
        base_caption: base,
        status,
        scheduled_at: scheduledAt,
        requires_approval: requireApproval,
        reviewer_id: requireApproval ? reviewerId : null,
      }).select("id").single();
      if (error) throw error;

      const targets = selected.map((p) => {
        const acc = accountFor(p);
        const text = captionFor(p);
        const overLimit = text.length > PLATFORMS[p].charLimit;
        return {
          post_id: post!.id,
          workspace_id: current.id,
          platform: p,
          caption: overLimit ? text.slice(0, PLATFORMS[p].charLimit) : text,
          status: (!acc?.api_configured && status !== "draft" ? "needs_manual" : "pending") as "needs_manual" | "pending",
        };
      });
      const { error: tErr } = await supabase.from("post_targets").insert(targets);
      if (tErr) throw tErr;

      if (imagePath) {
        await supabase.from("post_media").insert({
          post_id: post!.id,
          workspace_id: current.id,
          storage_path: imagePath,
          mime_type: "image/png",
          position: 0,
        });
      }

      if (pillarIds.length > 0 || tags.length > 0) {
        try {
          await saveCatFn({
            data: { postId: post!.id, workspaceId: current.id, pillarIds, tags },
          });
        } catch (e: any) {
          toast.error(e.message ?? "Failed to save categorization");
        }
      }

      // Immediate publish-now (mock + real-when-configured) handled by publishing engine.
      if (intent === "publish_now" && !requireApproval) {
        await supabase.from("posts").update({ status: "published" }).eq("id", post!.id);
        // For mock targets: mark needs_manual; for configured: mark published
        await Promise.all(
          targets.map((t) =>
            supabase.from("post_targets")
              .update(t.status === "needs_manual" ? { status: "needs_manual" } : { status: "published", published_at: new Date().toISOString() })
              .eq("post_id", post!.id).eq("platform", t.platform),
          ),
        );
      }

      toast.success(intent === "draft" ? "Draft saved" : intent === "schedule" ? "Scheduled" : requireApproval ? "Submitted for approval" : "Published");
      nav({ to: intent === "draft" ? "/app/queue" : intent === "schedule" ? "/app/calendar" : "/app/queue" });
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  const allHaveAccounts = selected.every((p) => accountFor(p)?.api_configured);
  const someManual = selected.some((p) => !accountFor(p)?.api_configured);

  return (
    <div className="grid h-screen grid-rows-[auto_1fr] overflow-hidden">
      <header className="flex items-center justify-between border-b border-border bg-card px-6 py-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Composer</h1>
          <p className="text-xs text-muted-foreground">Write once, tailor per platform, schedule or publish.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => save("draft")} disabled={busy}>
            <Save className="mr-1.5 h-4 w-4" /> Save draft
          </Button>
          <div className="flex items-center gap-2">
            <Input
              type="datetime-local"
              value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)}
              className="h-9 w-[200px]"
            />
            <Button variant="outline" onClick={() => save("schedule")} disabled={busy}>
              <CalendarClock className="mr-1.5 h-4 w-4" /> Schedule
            </Button>
          </div>
          <Button onClick={() => save("publish_now")} disabled={busy || !allHaveAccounts} title={!allHaveAccounts ? "Some platforms aren't connected — use Schedule or Save draft to publish manually." : ""}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />} Publish now
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_320px]">
        {/* LEFT: editor */}
        <section className="flex min-h-0 flex-col overflow-y-auto border-r border-border p-6">
          <Label className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">Platforms</Label>
          <div className="flex flex-wrap gap-2">
            {PLATFORM_LIST.map((p) => {
              const active = selected.includes(p);
              const acc = accountFor(p);
              return (
                <button
                  key={p}
                  onClick={() => togglePlatform(p)}
                  className={`group flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
                    active ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground hover:bg-secondary"
                  }`}
                >
                  <span className="grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold text-white" style={{ background: PLATFORMS[p].colorVar }}>
                    {PLATFORMS[p].shortLabel}
                  </span>
                  {PLATFORMS[p].name}
                  {!acc?.api_configured && <span className="text-[10px] opacity-60">(manual)</span>}
                </button>
              );
            })}
          </div>

          {someManual && selected.length > 0 && (
            <div className="mt-4 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-warning" />
              <div>
                <strong>Some platforms aren't connected.</strong> Posts for those will be marked
                <em> Needs manual post</em> at the scheduled time, with copy + download options.
              </div>
            </div>
          )}

          <Label className="mt-6 mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">Base caption</Label>
          <Textarea
            value={base}
            onChange={(e) => setBase(e.target.value)}
            placeholder="What do you want to share?"
            className="min-h-[140px] resize-none text-base"
          />

          {selected.length > 0 && (
            <Tabs defaultValue={selected[0]} className="mt-6">
              <Label className="mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">Per-platform tweaks</Label>
              <TabsList className="flex w-full justify-start overflow-x-auto">
                {selected.map((p) => (
                  <TabsTrigger key={p} value={p} className="capitalize">
                    {PLATFORMS[p].name}
                  </TabsTrigger>
                ))}
              </TabsList>
              {selected.map((p) => {
                const text = captionFor(p);
                const limit = PLATFORMS[p].charLimit;
                const over = text.length > limit;
                return (
                  <TabsContent key={p} value={p} className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div className="text-muted-foreground">Override the base caption for {PLATFORMS[p].name}.</div>
                      <div className={over ? "text-destructive" : "text-muted-foreground"}>{text.length}/{limit}</div>
                    </div>
                    <Textarea
                      value={overrides[p] ?? ""}
                      placeholder={`Leave empty to use the base caption.`}
                      onChange={(e) => setOverrides((o) => ({ ...o, [p]: e.target.value }))}
                      className="min-h-[100px] resize-none"
                    />
                    <Button variant="ghost" size="sm" disabled={aiBusy !== null} onClick={() => runAi("rewrite", p)}>
                      {aiBusy === "rewrite" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Wand2 className="mr-1.5 h-3.5 w-3.5" />}
                      Rewrite for {PLATFORMS[p].name}
                    </Button>
                  </TabsContent>
                );
              })}
            </Tabs>
          )}

          <Label className="mt-6 mb-2 block text-xs font-medium uppercase tracking-wider text-muted-foreground">Media</Label>
          <div className="flex items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickImage(f); }}
            />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <ImageIcon className="mr-1.5 h-4 w-4" /> Upload image
            </Button>
            {imageDataUrl && (
              <div className="flex items-center gap-2">
                <img src={imageDataUrl} alt="" className="h-12 w-12 rounded object-cover" />
                <Button variant="ghost" size="icon" onClick={() => { setImageDataUrl(null); setImagePath(null); }}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          <Label className="mt-6 mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Tag className="h-3 w-3" /> Categorize
          </Label>
          <div className="space-y-3">
            <div>
              <div className="mb-1.5 text-xs text-muted-foreground">Pillars</div>
              <PillarPicker workspaceId={current?.id} value={pillarIds} onChange={setPillarIds} />
            </div>
            <div>
              <div className="mb-1.5 text-xs text-muted-foreground">Tags</div>
              <TagInput value={tags} onChange={setTags} />
            </div>
          </div>

          <div className="mt-6 space-y-3 rounded-md border border-border bg-card/50 p-3">
            <div className="flex items-center gap-3">
              <Switch checked={requireApproval} onCheckedChange={setRequireApproval} id="approval" />
              <Label htmlFor="approval" className="text-sm">Require approval before publishing</Label>
            </div>
            {requireApproval && (
              <div className="flex items-center justify-between gap-2 pl-10">
                <Label className="text-xs text-muted-foreground">Assign reviewer</Label>
                <ReviewerPicker
                  workspaceId={current?.id}
                  value={reviewerId}
                  onChange={setReviewerId}
                  excludeUserId={user?.id}
                />
              </div>
            )}
          </div>
        </section>

        {/* MIDDLE: previews */}
        <section className="grid min-h-0 grid-cols-1 gap-4 overflow-y-auto bg-secondary/40 p-6 xl:grid-cols-2">
          {selected.length === 0 && (
            <div className="col-span-full grid h-full place-items-center text-sm text-muted-foreground">
              Select a platform to see a preview.
            </div>
          )}
          {selected.map((p) => (
            <PlatformPreview key={p} platform={p} caption={captionFor(p)} imageUrl={imageDataUrl} />
          ))}
        </section>

        {/* RIGHT: AI panel */}
        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto border-l border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-semibold">AI assistant</h3>
          </div>
          <p className="text-xs text-muted-foreground">Generate or refine your post.</p>

          <Label htmlFor="aiprompt" className="text-xs">Topic / brief</Label>
          <Textarea
            id="aiprompt"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="e.g. Announce our new feature: live previews for every platform"
            className="min-h-[80px] resize-none text-sm"
          />

          <Button onClick={() => runAi("caption")} disabled={aiBusy !== null}>
            {aiBusy === "caption" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Wand2 className="mr-1.5 h-4 w-4" />}
            Generate caption
          </Button>
          <Button variant="outline" onClick={() => runAi("hashtags")} disabled={aiBusy !== null || !base.trim()}>
            {aiBusy === "hashtags" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Hash className="mr-1.5 h-4 w-4" />}
            Suggest hashtags
          </Button>
          <Button variant="outline" onClick={() => runAi("image")} disabled={aiBusy !== null || !aiPrompt.trim()}>
            {aiBusy === "image" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ImageIcon className="mr-1.5 h-4 w-4" />}
            Generate image
          </Button>

          <div className="mt-4 rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
            Tip: write a base caption, then click <em>Rewrite</em> on each platform tab to adapt tone and length.
          </div>
        </aside>
      </div>
    </div>
  );
}
