import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, Wand2, X, Plus } from "lucide-react";
import { toast } from "sonner";
import { getBrandProfile, saveBrandProfile, analyzeBrandVoice } from "@/server/brand.functions";

interface Props { workspaceId: string }

const SUGGESTED_ADJECTIVES = [
  "friendly", "professional", "playful", "witty", "bold", "warm", "authoritative",
  "casual", "data-driven", "inspiring", "irreverent", "calm", "punchy",
];

export function BrandTab({ workspaceId }: Props) {
  const getFn = useServerFn(getBrandProfile);
  const saveFn = useServerFn(saveBrandProfile);
  const analyzeFn = useServerFn(analyzeBrandVoice);

  const [niche, setNiche] = useState("");
  const [audience, setAudience] = useState("");
  const [region, setRegion] = useState("");
  const [adjectives, setAdjectives] = useState<string[]>([]);
  const [adjectiveInput, setAdjectiveInput] = useState("");
  const [thingsToAvoid, setThingsToAvoid] = useState("");
  const [brandColor, setBrandColor] = useState("");
  const [voiceSummary, setVoiceSummary] = useState("");
  const [samples, setSamples] = useState<string[]>(["", "", ""]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    setLoading(true);
    getFn({ data: { workspaceId } })
      .then((p) => {
        if (!p) return;
        setNiche(p.niche ?? "");
        setAudience(p.audience ?? "");
        setRegion(p.region ?? "");
        setAdjectives(p.voice_adjectives ?? []);
        setThingsToAvoid(p.things_to_avoid ?? "");
        setBrandColor(p.brand_color ?? "");
        setVoiceSummary(p.voice_summary ?? "");
        const sp = (p.sample_posts as Array<{ text: string }>) ?? [];
        setSamples(sp.length ? sp.map((s) => s.text) : ["", "", ""]);
      })
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, [workspaceId]);

  const addAdjective = (val: string) => {
    const v = val.trim().toLowerCase();
    if (!v || adjectives.includes(v)) return;
    setAdjectives((a) => [...a, v]);
    setAdjectiveInput("");
  };

  const removeAdjective = (v: string) => setAdjectives((a) => a.filter((x) => x !== v));

  const onAnalyze = async () => {
    const filled = samples.map((s) => s.trim()).filter(Boolean);
    if (filled.length === 0) {
      toast.error("Add at least one sample post first.");
      return;
    }
    setAnalyzing(true);
    try {
      const r = await analyzeFn({
        data: {
          workspaceId,
          samples: filled,
          niche: niche || undefined,
          audience: audience || undefined,
          adjectives: adjectives.length ? adjectives : undefined,
        },
      });
      if (!r.ok) { toast.error(r.error ?? "Analysis failed"); return; }
      setVoiceSummary(r.summary);
      toast.success("Voice analyzed — review and save when ready");
    } finally {
      setAnalyzing(false);
    }
  };

  const onSave = async () => {
    setSaving(true);
    try {
      await saveFn({
        data: {
          workspaceId,
          niche: niche || null,
          audience: audience || null,
          region: region || null,
          voice_adjectives: adjectives,
          things_to_avoid: thingsToAvoid || null,
          brand_color: brandColor || null,
          voice_summary: voiceSummary || null,
          sample_posts: samples.map((text) => ({ text })).filter((s) => s.text.trim()),
        },
      });
      toast.success("Brand profile saved");
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  }

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h2 className="text-base font-semibold">Brand profile</h2>
        <p className="text-sm text-muted-foreground">
          This context is injected into every AI prompt — caption generation, rewrites, hashtags, and the calendar generator. Better input → sharper output.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Niche / industry</Label>
          <Input placeholder="e.g. SaaS productivity, indie fitness coaching" value={niche} onChange={(e) => setNiche(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Region</Label>
          <Input placeholder="e.g. US, UK, India, Global" value={region} onChange={(e) => setRegion(e.target.value)} />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Audience</Label>
        <Textarea
          placeholder="Who are you writing for? Roles, pains, what they care about."
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label>Voice adjectives</Label>
        <div className="flex flex-wrap gap-1.5">
          {adjectives.map((a) => (
            <Badge key={a} variant="secondary" className="gap-1">
              {a}
              <button onClick={() => removeAdjective(a)} className="ml-0.5 opacity-60 hover:opacity-100"><X className="h-3 w-3" /></button>
            </Badge>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="add an adjective…"
            value={adjectiveInput}
            onChange={(e) => setAdjectiveInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addAdjective(adjectiveInput);
              }
            }}
          />
          <Button type="button" variant="outline" onClick={() => addAdjective(adjectiveInput)}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-1 pt-1">
          {SUGGESTED_ADJECTIVES.filter((s) => !adjectives.includes(s)).slice(0, 8).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addAdjective(s)}
              className="rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground transition hover:border-solid hover:text-foreground"
            >
              + {s}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Things to avoid</Label>
        <Textarea
          placeholder="e.g. no exclamation marks, never use 'game-changer' or 'unlock', no emojis, avoid politics"
          value={thingsToAvoid}
          onChange={(e) => setThingsToAvoid(e.target.value)}
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label>Brand color (optional)</Label>
        <div className="flex items-center gap-2">
          <Input type="color" className="h-9 w-14 p-1" value={brandColor || "#000000"} onChange={(e) => setBrandColor(e.target.value)} />
          <Input className="flex-1 font-mono text-xs" placeholder="#000000" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} />
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <Label>Sample posts (3 recommended)</Label>
          <p className="text-xs text-muted-foreground">Paste 3-5 of your best past posts. AI uses these to learn your voice.</p>
        </div>
        {samples.map((s, i) => (
          <div key={i} className="relative">
            <Textarea
              placeholder={`Sample post #${i + 1}`}
              value={s}
              onChange={(e) => setSamples((arr) => arr.map((v, idx) => (idx === i ? e.target.value : v)))}
              rows={3}
            />
          </div>
        ))}
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setSamples((arr) => [...arr, ""])}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Add another
          </Button>
          <Button type="button" onClick={onAnalyze} disabled={analyzing} size="sm">
            {analyzing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Wand2 className="mr-1.5 h-4 w-4" />}
            Analyze voice
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Voice summary</Label>
        <p className="text-xs text-muted-foreground">AI-generated description of your voice. Edit freely — this is what gets injected into prompts.</p>
        <Textarea
          placeholder="Will be filled in by 'Analyze voice', or write your own."
          value={voiceSummary}
          onChange={(e) => setVoiceSummary(e.target.value)}
          rows={6}
        />
      </div>

      <div className="flex justify-end">
        <Button onClick={onSave} disabled={saving}>
          {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
          Save brand profile
        </Button>
      </div>
    </div>
  );
}
