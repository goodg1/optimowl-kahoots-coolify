import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { format, addDays, startOfWeek } from "date-fns";
import { toast } from "sonner";
import { useWorkspace } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";
import { generateCalendar, commitCalendar } from "@/server/calendar.functions";
import { aiAssist } from "@/server/ai.functions";
import { PLATFORM_LIST, PLATFORMS, type Platform } from "@/lib/platforms";
import { SUPPORTED_REGIONS } from "@/server/calendar/holidays";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Sparkles, Calendar as CalendarIcon, ArrowLeft, ArrowRight, Wand2, X } from "lucide-react";
import { ProposalCard, type ProposalItem } from "@/components/calendar/proposal-card";

export const Route = createFileRoute("/app/calendar/generate")({
  head: () => ({ meta: [{ title: "Generate Calendar — OptimOwl KaHoots" }] }),
  component: GenerateCalendarPage,
});

interface PillarLite {
  id: string;
  name: string;
  color: string;
  target_percentage: number;
}

const TONES = [
  { v: "informative", label: "Informative" },
  { v: "balanced", label: "Balanced" },
  { v: "playful", label: "Playful" },
] as const;

const TIME_PRESETS = ["07:00", "09:00", "12:00", "15:00", "18:00", "20:00"];

function GenerateCalendarPage() {
  const { current } = useWorkspace();
  const navigate = useNavigate();
  const generate = useServerFn(generateCalendar);
  const commit = useServerFn(commitCalendar);
  const aiAssistFn = useServerFn(aiAssist);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pillars, setPillars] = useState<PillarLite[]>([]);
  const [brandRegion, setBrandRegion] = useState("US");
  const [brandNiche, setBrandNiche] = useState("");

  // Wizard state
  const today = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const inOneMonth = useMemo(() => format(addDays(new Date(), 30), "yyyy-MM-dd"), []);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(inOneMonth);
  const [region, setRegion] = useState("US");
  const [niche, setNiche] = useState("");
  const [postsPerWeek, setPostsPerWeek] = useState<Record<Platform, number>>({
    x: 3, linkedin: 2, instagram: 3, facebook: 1, tiktok: 0, threads: 0,
  });
  const [preferredTimes, setPreferredTimes] = useState<Record<Platform, string[]>>({
    x: ["09:00"], linkedin: ["09:00"], instagram: ["18:00"],
    facebook: ["12:00"], tiktok: ["18:00"], threads: ["09:00"],
  });
  const [avoidWeekends, setAvoidWeekends] = useState(false);
  const [pillarMix, setPillarMix] = useState<{ id: string; target_percentage: number }[]>([]);
  const [tone, setTone] = useState<"informative" | "balanced" | "playful">("balanced");
  const [leanIntoEvents, setLeanIntoEvents] = useState(true);
  const [includeCTAs, setIncludeCTAs] = useState(true);
  const [includeImageBriefs, setIncludeImageBriefs] = useState(true);

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [proposal, setProposal] = useState<ProposalItem[]>([]);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    if (!current) return;
    (async () => {
      const [{ data: pillarsData }, { data: brand }] = await Promise.all([
        supabase
          .from("content_pillars")
          .select("id, name, color, target_percentage")
          .eq("workspace_id", current.id)
          .order("position"),
        supabase
          .from("workspace_brand_profile")
          .select("region, niche")
          .eq("workspace_id", current.id)
          .maybeSingle(),
      ]);
      const pl = (pillarsData ?? []) as PillarLite[];
      setPillars(pl);
      setPillarMix(pl.map((p) => ({ id: p.id, target_percentage: p.target_percentage })));
      if (brand?.region) {
        setBrandRegion(brand.region);
        setRegion(brand.region);
      }
      if (brand?.niche) {
        setBrandNiche(brand.niche);
        setNiche(brand.niche);
      }
    })();
  }, [current?.id]);

  const totalPostsEstimate = useMemo(() => {
    const days = Math.max(1, (new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000);
    const weeks = days / 7;
    return Math.round(PLATFORM_LIST.reduce((sum, p) => sum + (postsPerWeek[p] || 0), 0) * weeks);
  }, [startDate, endDate, postsPerWeek]);

  const pillarById = useMemo(() => {
    const m = new Map<string, PillarLite>();
    pillars.forEach((p) => m.set(p.id, p));
    return m;
  }, [pillars]);

  const handleGenerate = async () => {
    if (!current) return;
    if (totalPostsEstimate === 0) {
      toast.error("Increase posts/week on at least one platform.");
      return;
    }
    if (totalPostsEstimate > 120) {
      toast.error("That's over 120 posts. Narrow the range or lower cadence.");
      return;
    }
    setGenerating(true);
    setProgress(15);

    // Smooth progress while we wait
    const interval = setInterval(() => {
      setProgress((p) => Math.min(p + Math.random() * 8, 90));
    }, 1200);

    try {
      const r = await generate({
        data: {
          workspaceId: current.id,
          startDate, endDate, region, niche,
          languages: ["en"],
          postsPerWeek, preferredTimes,
          avoidWeekends, pillarMix,
          tone, leanIntoEvents, includeCTAs, includeImageBriefs,
        } as any,
      });
      clearInterval(interval);
      setProgress(100);

      if (!r.ok) {
        toast.error(r.error || "Generation failed.");
        setGenerating(false);
        return;
      }
      setProposal(r.proposal as ProposalItem[]);
      setGenerationId(r.generationId);
      setSelected(new Set(r.proposal.map((_, i) => i)));
      toast.success(`Generated ${r.proposal.length} posts`);
      setTimeout(() => setGenerating(false), 400);
    } catch (e: any) {
      clearInterval(interval);
      toast.error(e?.message || "Generation failed.");
      setGenerating(false);
    }
  };

  const regenerateOne = async (idx: number) => {
    if (!current) return;
    const item = proposal[idx];
    if (!item) return;
    setRegeneratingIdx(idx);
    try {
      const prompt = `Write a single ${item.platform} post${item.pillarName ? ` for the "${item.pillarName}" content pillar` : ""}${item.anchor ? ` tied to ${item.anchor.name}` : ""}. ${tone === "playful" ? "Light, conversational tone." : tone === "informative" ? "Informative, useful tone." : "Balanced tone."}${niche ? ` Niche: ${niche}.` : ""}`;
      const r = await aiAssistFn({
        data: {
          workspaceId: current.id,
          mode: "caption",
          prompt,
          platform: item.platform,
        },
      });
      if (r.ok && r.type === "text") {
        const updated = [...proposal];
        updated[idx] = { ...item, caption: r.text };
        setProposal(updated);
        toast.success("Regenerated");
      } else {
        toast.error(r.error || "Regenerate failed");
      }
    } finally {
      setRegeneratingIdx(null);
    }
  };

  const shiftSelected = (deltaDays: number) => {
    setProposal((items) =>
      items.map((it, i) => {
        if (!selected.has(i)) return it;
        const next = new Date(it.scheduledAt);
        next.setDate(next.getDate() + deltaDays);
        return { ...it, scheduledAt: next.toISOString(), date: format(next, "yyyy-MM-dd") };
      }),
    );
  };

  const deleteSelected = () => {
    setProposal((items) => items.filter((_, i) => !selected.has(i)));
    setSelected(new Set());
  };

  const handleCommit = async (asScheduled: boolean) => {
    if (!current) return;
    if (selected.size === 0) {
      toast.error("Select at least one post to save.");
      return;
    }
    setCommitting(true);
    try {
      const toCommit = proposal.filter((_, i) => selected.has(i));
      const r = await commit({
        data: {
          workspaceId: current.id,
          generationId,
          asScheduled,
          posts: toCommit.map((p) => ({
            scheduledAt: p.scheduledAt,
            platform: p.platform,
            pillarId: p.pillarId,
            caption: p.caption,
            hashtags: p.hashtags,
          })),
        } as any,
      });
      if (r.ok) {
        toast.success(`${r.count} posts ${asScheduled ? "scheduled" : "saved as drafts"}`);
        navigate({ to: asScheduled ? "/app/calendar" : "/app/queue" });
      } else {
        toast.error("Failed to save");
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to save");
    } finally {
      setCommitting(false);
    }
  };

  // Group proposal by week
  const grouped = useMemo(() => {
    const out = new Map<string, ProposalItem[]>();
    for (const p of proposal) {
      const wkStart = startOfWeek(new Date(p.scheduledAt));
      const key = format(wkStart, "yyyy-MM-dd");
      if (!out.has(key)) out.set(key, []);
      out.get(key)!.push(p);
    }
    return [...out.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [proposal]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-primary" />
          <div>
            <h1 className="text-lg font-semibold tracking-tight">AI Content Calendar</h1>
            <p className="text-xs text-muted-foreground">
              Generate a draft schedule based on your brand, pillars, and cadence.
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/app/calendar" })}>
          <X className="mr-1 h-4 w-4" /> Close
        </Button>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-0 overflow-hidden lg:grid-cols-[400px_1fr]">
        {/* WIZARD */}
        <aside className="overflow-y-auto border-r border-border p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex gap-1.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  onClick={() => setStep(n as 1 | 2 | 3)}
                  className={`h-1.5 w-8 rounded-full transition ${step >= n ? "bg-primary" : "bg-secondary"}`}
                />
              ))}
            </div>
            <span className="text-xs text-muted-foreground">Step {step} of 3</span>
          </div>

          {step === 1 && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold">Scope</h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Start</Label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">End</Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>
              <div className="flex gap-1">
                {[7, 14, 30].map((d) => (
                  <Button key={d} variant="outline" size="sm" className="flex-1 text-xs"
                    onClick={() => setEndDate(format(addDays(new Date(startDate), d), "yyyy-MM-dd"))}>
                    {d}d
                  </Button>
                ))}
              </div>

              <div>
                <Label className="text-xs">Region</Label>
                <Select value={region} onValueChange={setRegion}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_REGIONS.map((r) => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {brandRegion !== region && (
                  <p className="mt-1 text-[10px] text-muted-foreground">Brand default: {brandRegion}</p>
                )}
              </div>

              <div>
                <Label className="text-xs">Niche / industry</Label>
                <Input
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="e.g. specialty coffee, indie SaaS, fitness studios"
                />
                {brandNiche && niche !== brandNiche && (
                  <button className="mt-1 text-[10px] text-primary underline" onClick={() => setNiche(brandNiche)}>
                    Use brand niche: {brandNiche}
                  </button>
                )}
              </div>

              <Button className="w-full" onClick={() => setStep(2)}>
                Next: Cadence <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold">Cadence & mix</h2>
              <div className="space-y-3">
                {PLATFORM_LIST.map((p) => (
                  <div key={p}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: PLATFORMS[p].colorVar }} />
                        {PLATFORMS[p].name}
                      </span>
                      <span className="text-muted-foreground">{postsPerWeek[p]}/wk</span>
                    </div>
                    <Slider
                      min={0} max={7} step={1}
                      value={[postsPerWeek[p]]}
                      onValueChange={(v) => setPostsPerWeek({ ...postsPerWeek, [p]: v[0] })}
                      className="mt-1"
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2">
                <Label className="text-xs">Avoid weekends</Label>
                <Switch checked={avoidWeekends} onCheckedChange={setAvoidWeekends} />
              </div>

              {pillars.length > 0 && (
                <div>
                  <Label className="text-xs">Pillar mix (this run only)</Label>
                  <div className="mt-2 space-y-2 rounded-md border border-border bg-card p-3">
                    {pillars.map((p, i) => (
                      <div key={p.id}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                            {p.name}
                          </span>
                          <span className="text-muted-foreground">{pillarMix[i]?.target_percentage ?? 0}%</span>
                        </div>
                        <Slider
                          min={0} max={100} step={5}
                          value={[pillarMix[i]?.target_percentage ?? 0]}
                          onValueChange={(v) => {
                            const next = [...pillarMix];
                            next[i] = { id: p.id, target_percentage: v[0] };
                            setPillarMix(next);
                          }}
                          className="mt-1"
                        />
                      </div>
                    ))}
                    <p className="text-[10px] text-muted-foreground">
                      Total: {pillarMix.reduce((s, m) => s + m.target_percentage, 0)}% (auto-normalized)
                    </p>
                  </div>
                </div>
              )}

              <div>
                <Label className="text-xs">Preferred times (per platform)</Label>
                <div className="mt-2 space-y-2 rounded-md border border-border bg-card p-3">
                  {PLATFORM_LIST.filter((p) => postsPerWeek[p] > 0).map((p) => (
                    <div key={p} className="text-xs">
                      <div className="mb-1 font-medium">{PLATFORMS[p].name}</div>
                      <div className="flex flex-wrap gap-1">
                        {TIME_PRESETS.map((t) => {
                          const active = preferredTimes[p]?.includes(t);
                          return (
                            <button
                              key={t}
                              onClick={() => {
                                const cur = preferredTimes[p] ?? [];
                                const next = active ? cur.filter((x) => x !== t) : [...cur, t];
                                setPreferredTimes({ ...preferredTimes, [p]: next.length ? next : ["09:00"] });
                              }}
                              className={`rounded px-2 py-0.5 text-[10px] transition ${
                                active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:bg-secondary/80"
                              }`}
                            >
                              {t}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setStep(1)}>
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Back
                </Button>
                <Button className="flex-1" onClick={() => setStep(3)}>
                  Next: Flavor <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold">Flavor</h2>
              <div>
                <Label className="text-xs">Tone</Label>
                <div className="mt-1 flex rounded-md border border-border bg-card p-0.5">
                  {TONES.map((t) => (
                    <button
                      key={t.v}
                      onClick={() => setTone(t.v)}
                      className={`flex-1 rounded px-2 py-1 text-xs transition ${tone === t.v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2">
                  <div>
                    <Label className="text-xs">Lean into upcoming events</Label>
                    <p className="text-[10px] text-muted-foreground">Weave in regional holidays + niche dates</p>
                  </div>
                  <Switch checked={leanIntoEvents} onCheckedChange={setLeanIntoEvents} />
                </div>
                <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2">
                  <Label className="text-xs">Include CTAs</Label>
                  <Switch checked={includeCTAs} onCheckedChange={setIncludeCTAs} />
                </div>
                <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2">
                  <div>
                    <Label className="text-xs">Image suggestions</Label>
                    <p className="text-[10px] text-muted-foreground">One-line visual brief per post</p>
                  </div>
                  <Switch checked={includeImageBriefs} onCheckedChange={setIncludeImageBriefs} />
                </div>
              </div>

              <div className="rounded-md border border-border bg-card p-3 text-xs">
                <div className="mb-1 font-medium">Estimated</div>
                <div className="text-muted-foreground">
                  {totalPostsEstimate} posts · ~{Math.ceil(totalPostsEstimate / 8)} AI batches
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setStep(2)}>
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Back
                </Button>
                <Button className="flex-1" onClick={handleGenerate} disabled={generating}>
                  <Wand2 className="mr-1 h-3.5 w-3.5" />
                  {generating ? "Generating…" : "Generate"}
                </Button>
              </div>
            </section>
          )}
        </aside>

        {/* PROPOSAL */}
        <main className="relative flex flex-col overflow-hidden">
          {generating && (
            <div className="border-b border-border bg-card/50 p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium">Generating your calendar…</span>
                <span className="text-muted-foreground">{Math.round(progress)}%</span>
              </div>
              <Progress value={progress} className="h-1" />
            </div>
          )}

          {proposal.length > 0 && (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card/30 px-5 py-3 text-xs">
                <span className="font-medium">{selected.size}/{proposal.length} selected</span>
                <Button variant="ghost" size="sm" className="h-7" onClick={() => setSelected(new Set(proposal.map((_, i) => i)))}>All</Button>
                <Button variant="ghost" size="sm" className="h-7" onClick={() => setSelected(new Set())}>None</Button>
                <div className="mx-2 h-4 w-px bg-border" />
                <Button variant="outline" size="sm" className="h-7" onClick={() => shiftSelected(-1)} disabled={selected.size === 0}>−1 day</Button>
                <Button variant="outline" size="sm" className="h-7" onClick={() => shiftSelected(1)} disabled={selected.size === 0}>+1 day</Button>
                <Button variant="outline" size="sm" className="h-7" onClick={() => shiftSelected(7)} disabled={selected.size === 0}>+1 week</Button>
                <Button variant="outline" size="sm" className="h-7 text-destructive hover:text-destructive" onClick={deleteSelected} disabled={selected.size === 0}>
                  Delete
                </Button>
              </div>

              <div className="flex-1 space-y-6 overflow-y-auto p-5 pb-24">
                {grouped.map(([weekKey, items]) => (
                  <section key={weekKey}>
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <CalendarIcon className="h-3 w-3" />
                      Week of {format(new Date(weekKey), "MMM d")}
                      <span className="ml-auto font-normal text-muted-foreground/70">{items.length} posts</span>
                    </h3>
                    <div className="space-y-2">
                      {items.map((item) => {
                        const idx = proposal.indexOf(item);
                        return (
                          <ProposalCard
                            key={idx}
                            item={item}
                            pillarColor={item.pillarId ? pillarById.get(item.pillarId)?.color : undefined}
                            selected={selected.has(idx)}
                            onToggleSelect={() => {
                              const next = new Set(selected);
                              if (next.has(idx)) next.delete(idx); else next.add(idx);
                              setSelected(next);
                            }}
                            onChange={(updated) => {
                              const arr = [...proposal];
                              arr[idx] = updated;
                              setProposal(arr);
                            }}
                            onDelete={() => {
                              setProposal((items) => items.filter((_, i) => i !== idx));
                              const next = new Set(selected);
                              next.delete(idx);
                              setSelected(next);
                            }}
                            onRegenerate={() => regenerateOne(idx)}
                            regenerating={regeneratingIdx === idx}
                          />
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>

              {/* Sticky commit bar */}
              <div className="absolute bottom-0 left-0 right-0 flex items-center justify-end gap-2 border-t border-border bg-card/95 px-5 py-3 backdrop-blur">
                <Button variant="ghost" onClick={() => { setProposal([]); setSelected(new Set()); }}>
                  Discard
                </Button>
                <Button variant="outline" onClick={() => handleCommit(false)} disabled={committing || selected.size === 0}>
                  Save as drafts
                </Button>
                <Button onClick={() => handleCommit(true)} disabled={committing || selected.size === 0}>
                  Save & schedule
                </Button>
              </div>
            </>
          )}

          {!generating && proposal.length === 0 && (
            <div className="flex flex-1 items-center justify-center p-10">
              <div className="max-w-md text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                  <Sparkles className="h-6 w-6 text-primary" />
                </div>
                <h2 className="mb-1 text-base font-semibold">Set your inputs and hit Generate</h2>
                <p className="text-sm text-muted-foreground">
                  We'll plan slots across your platforms, distribute pillars to hit your targets, weave in regional holidays + niche dates, and write captions you can edit before saving.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
