import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useWorkspace } from "@/lib/workspace";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Network, PenSquare, Rocket, Loader2, Check, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { saveBrandProfile } from "@/server/brand.functions";
import { upsertPillar, suggestPillars } from "@/server/pillars.functions";
import { getOnboardingState, completeOnboarding, skipOnboarding } from "@/server/onboarding.functions";

type Step = 0 | 1 | 2 | 3;

interface PillarDraft {
  name: string;
  description: string;
  color: string;
  target_percentage: number;
}

const DEFAULT_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

export function OnboardingGate() {
  const { current, loading: wsLoading } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>(0);
  const [checking, setChecking] = useState(true);
  const [role, setRole] = useState<string>("editor");

  // form state
  const [niche, setNiche] = useState("");
  const [audience, setAudience] = useState("");
  const [adjectives, setAdjectives] = useState<string[]>([]);
  const [adjInput, setAdjInput] = useState("");
  const [pillars, setPillars] = useState<PillarDraft[]>([]);
  const [tz, setTz] = useState<string>(typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC");
  const [hour, setHour] = useState<number>(9);
  const [busy, setBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  useEffect(() => {
    if (wsLoading || !current) return;
    let cancelled = false;
    setChecking(true);
    getOnboardingState({ data: { workspaceId: current.id } })
      .then((state) => {
        if (cancelled) return;
        setRole(state.role);
        const onlyAdmin = state.role === "owner" || state.role === "admin";
        // Show if not onboarded AND user can complete it
        if (!state.onboardedAt && onlyAdmin) {
          setOpen(true);
          setStep(0);
        } else {
          setOpen(false);
        }
      })
      .catch(() => {
        // Silent — don't block the app
      })
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
  }, [current?.id, wsLoading]);

  const canSeed = useMemo(
    () => pillars.length === 0 || pillars.every((p) => p.name.trim().length > 0),
    [pillars],
  );

  const handleAddAdjective = () => {
    const v = adjInput.trim().toLowerCase();
    if (!v) return;
    if (adjectives.includes(v)) {
      setAdjInput("");
      return;
    }
    if (adjectives.length >= 8) return;
    setAdjectives([...adjectives, v]);
    setAdjInput("");
  };

  const handleSuggestPillars = async () => {
    if (!current) return;
    setSuggesting(true);
    try {
      // Save brand bits first so the AI can use them
      if (niche || audience || adjectives.length) {
        await saveBrandProfile({
          data: {
            workspaceId: current.id,
            niche: niche || null,
            audience: audience || null,
            voice_adjectives: adjectives,
          },
        });
      }
      const r = await suggestPillars({ data: { workspaceId: current.id } });
      if (r.ok) {
        setPillars(
          r.suggestions.slice(0, 5).map((s, i) => ({
            name: s.name,
            description: s.description,
            color: s.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length],
            target_percentage: s.target_percentage,
          })),
        );
        toast.success("Pillars suggested");
      } else {
        toast.error(r.error ?? "Could not suggest pillars");
      }
    } catch (e: any) {
      toast.error(e.message ?? "Suggestion failed");
    } finally {
      setSuggesting(false);
    }
  };

  const addEmptyPillar = () => {
    if (pillars.length >= 6) return;
    setPillars([
      ...pillars,
      { name: "", description: "", color: DEFAULT_COLORS[pillars.length % DEFAULT_COLORS.length], target_percentage: 20 },
    ]);
  };

  const handleSavePillars = async () => {
    if (!current) return;
    const valid = pillars.filter((p) => p.name.trim().length > 0);
    if (valid.length === 0) return;
    for (let i = 0; i < valid.length; i++) {
      const p = valid[i];
      await upsertPillar({
        data: {
          workspaceId: current.id,
          name: p.name.trim(),
          description: p.description?.trim() || null,
          color: p.color,
          target_percentage: p.target_percentage,
          position: i,
        },
      });
    }
  };

  const handleSaveBrand = async () => {
    if (!current) return;
    if (!niche && !audience && adjectives.length === 0) return;
    await saveBrandProfile({
      data: {
        workspaceId: current.id,
        niche: niche || null,
        audience: audience || null,
        voice_adjectives: adjectives,
      },
    });
  };

  const finish = async (path?: "/app/composer" | "/app/calendar") => {
    if (!current) return;
    setBusy(true);
    try {
      if (step >= 1) await handleSaveBrand();
      if (step >= 2) await handleSavePillars();
      await completeOnboarding({
        data: { workspaceId: current.id, timezone: tz, preferredHour: hour },
      });
      setOpen(false);
      toast.success("You're all set");
      // Navigation handled by parent route as needed
      if (path && typeof window !== "undefined") {
        window.location.assign(path);
      }
    } catch (e: any) {
      toast.error(e.message ?? "Could not finish setup");
    } finally {
      setBusy(false);
    }
  };

  const handleSkip = async () => {
    if (!current) return;
    setBusy(true);
    try {
      await skipOnboarding({ data: { workspaceId: current.id } });
      setOpen(false);
    } catch {
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  if (checking || !open) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleSkip()}>
      <DialogContent className="max-w-2xl gap-0 overflow-hidden p-0">
        <button
          onClick={handleSkip}
          className="absolute right-3 top-3 z-10 rounded-md p-1 text-muted-foreground hover:bg-secondary"
          aria-label="Skip"
        >
          <X className="h-4 w-4" />
        </button>

        <Stepper step={step} />

        <div className="px-7 pb-2 pt-6">
          {step === 0 && <StepWelcome onNext={() => setStep(1)} tz={tz} setTz={setTz} hour={hour} setHour={setHour} />}
          {step === 1 && (
            <StepBrand
              niche={niche}
              setNiche={setNiche}
              audience={audience}
              setAudience={setAudience}
              adjectives={adjectives}
              setAdjectives={setAdjectives}
              adjInput={adjInput}
              setAdjInput={setAdjInput}
              onAddAdj={handleAddAdjective}
            />
          )}
          {step === 2 && (
            <StepPillars
              pillars={pillars}
              setPillars={setPillars}
              suggesting={suggesting}
              onSuggest={handleSuggestPillars}
              onAdd={addEmptyPillar}
            />
          )}
          {step === 3 && <StepFinish />}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border bg-card/50 px-6 py-4">
          <Button variant="ghost" size="sm" onClick={handleSkip} disabled={busy}>
            Skip setup
          </Button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="outline" size="sm" onClick={() => setStep((s) => (s - 1) as Step)} disabled={busy}>
                Back
              </Button>
            )}
            {step < 3 && (
              <Button size="sm" onClick={() => setStep((s) => (s + 1) as Step)} disabled={busy || (step === 2 && !canSeed)}>
                Continue <ChevronRight className="h-4 w-4" />
              </Button>
            )}
            {step === 3 && (
              <>
                <Button variant="outline" size="sm" onClick={() => finish("/app/calendar")} disabled={busy}>
                  Plan a month
                </Button>
                <Button size="sm" onClick={() => finish("/app/composer")} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenSquare className="h-4 w-4" />}
                  Write first post
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Stepper({ step }: { step: Step }) {
  const steps = ["Welcome", "Brand", "Pillars", "Ship"];
  return (
    <div className="flex items-center gap-1.5 border-b border-border bg-card/50 px-6 py-3">
      {steps.map((label, i) => (
        <div key={label} className="flex flex-1 items-center gap-2">
          <div
            className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold ${
              i < step
                ? "bg-primary text-primary-foreground"
                : i === step
                ? "bg-foreground text-background"
                : "bg-secondary text-muted-foreground"
            }`}
          >
            {i < step ? <Check className="h-3 w-3" /> : i + 1}
          </div>
          <span className={`text-xs ${i === step ? "font-medium text-foreground" : "text-muted-foreground"}`}>{label}</span>
          {i < steps.length - 1 && <div className="ml-1 h-px flex-1 bg-border" />}
        </div>
      ))}
    </div>
  );
}

function StepWelcome({
  onNext,
  tz,
  setTz,
  hour,
  setHour,
}: {
  onNext: () => void;
  tz: string;
  setTz: (v: string) => void;
  hour: number;
  setHour: (v: number) => void;
}) {
  return (
    <div className="py-2">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Welcome to OptimOwl KaHoots</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A two-minute setup so the composer, calendar, and AI know your voice. You can edit any of this later.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="tz" className="text-xs uppercase tracking-wide text-muted-foreground">Timezone</Label>
          <Input id="tz" value={tz} onChange={(e) => setTz(e.target.value)} className="mt-1" />
          <p className="mt-1 text-xs text-muted-foreground">Used for scheduling and calendars.</p>
        </div>
        <div>
          <Label htmlFor="hour" className="text-xs uppercase tracking-wide text-muted-foreground">Default post hour</Label>
          <Input
            id="hour"
            type="number"
            min={0}
            max={23}
            value={hour}
            onChange={(e) => setHour(Math.max(0, Math.min(23, Number(e.target.value) || 9)))}
            className="mt-1"
          />
          <p className="mt-1 text-xs text-muted-foreground">When auto-scheduling lands posts.</p>
        </div>
      </div>
    </div>
  );
}

function StepBrand({
  niche,
  setNiche,
  audience,
  setAudience,
  adjectives,
  setAdjectives,
  adjInput,
  setAdjInput,
  onAddAdj,
}: {
  niche: string;
  setNiche: (v: string) => void;
  audience: string;
  setAudience: (v: string) => void;
  adjectives: string[];
  setAdjectives: (v: string[]) => void;
  adjInput: string;
  setAdjInput: (v: string) => void;
  onAddAdj: () => void;
}) {
  return (
    <div className="py-2">
      <h2 className="text-xl font-semibold tracking-tight">Tell us your brand</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The AI will use this to write captions in your voice. Keep it short and honest.
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <Label htmlFor="niche" className="text-xs uppercase tracking-wide text-muted-foreground">What you do</Label>
          <Input
            id="niche"
            placeholder="e.g. Indie SaaS for small marketing teams"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="audience" className="text-xs uppercase tracking-wide text-muted-foreground">Who it's for</Label>
          <Textarea
            id="audience"
            placeholder="e.g. Marketing managers at 5–50 person startups in the EU"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            className="mt-1 min-h-[72px]"
          />
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">Voice adjectives</Label>
          <div className="mt-1 flex gap-2">
            <Input
              placeholder="e.g. witty"
              value={adjInput}
              onChange={(e) => setAdjInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onAddAdj();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={onAddAdj}>Add</Button>
          </div>
          {adjectives.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {adjectives.map((a) => (
                <Badge key={a} variant="secondary" className="gap-1">
                  {a}
                  <button onClick={() => setAdjectives(adjectives.filter((x) => x !== a))} className="hover:opacity-70">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StepPillars({
  pillars,
  setPillars,
  suggesting,
  onSuggest,
  onAdd,
}: {
  pillars: PillarDraft[];
  setPillars: (v: PillarDraft[]) => void;
  suggesting: boolean;
  onSuggest: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="py-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Set your pillars</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pillars are the recurring themes you post about. Aim for 3–5.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={onSuggest} disabled={suggesting}>
          {suggesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Suggest with AI
        </Button>
      </div>

      <div className="mt-5 max-h-[260px] space-y-2 overflow-y-auto pr-1">
        {pillars.length === 0 && (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No pillars yet. Click "Suggest with AI" or add one manually.
          </div>
        )}
        {pillars.map((p, i) => (
          <div key={i} className="flex items-center gap-2 rounded-lg border border-border bg-card p-2">
            <input
              type="color"
              value={p.color}
              onChange={(e) => {
                const next = [...pillars];
                next[i] = { ...p, color: e.target.value };
                setPillars(next);
              }}
              className="h-8 w-8 cursor-pointer rounded border border-border bg-transparent"
              aria-label="Color"
            />
            <Input
              value={p.name}
              onChange={(e) => {
                const next = [...pillars];
                next[i] = { ...p, name: e.target.value };
                setPillars(next);
              }}
              placeholder="Pillar name"
              className="flex-1"
            />
            <Input
              type="number"
              min={0}
              max={100}
              value={p.target_percentage}
              onChange={(e) => {
                const next = [...pillars];
                next[i] = { ...p, target_percentage: Math.max(0, Math.min(100, Number(e.target.value) || 0)) };
                setPillars(next);
              }}
              className="w-20"
            />
            <span className="text-xs text-muted-foreground">%</span>
            <button
              onClick={() => setPillars(pillars.filter((_, idx) => idx !== i))}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary"
              aria-label="Remove"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onAdd} disabled={pillars.length >= 6}>
          + Add pillar
        </Button>
        <span className="text-xs text-muted-foreground">
          {pillars.reduce((sum, p) => sum + (p.target_percentage || 0), 0)}% targeted
        </span>
      </div>
    </div>
  );
}

function StepFinish() {
  return (
    <div className="py-4">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <Rocket className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">You're set</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Two ways to start: write your first post now, or have the AI plan a whole month for you.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <PenSquare className="h-5 w-5 text-foreground" />
          <div className="mt-2 font-medium">Write a post</div>
          <p className="mt-1 text-xs text-muted-foreground">Open the composer and tailor per platform.</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <Network className="h-5 w-5 text-foreground" />
          <div className="mt-2 font-medium">Plan a month</div>
          <p className="mt-1 text-xs text-muted-foreground">Generate proposals across pillars, then commit.</p>
        </div>
      </div>
    </div>
  );
}
