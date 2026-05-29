import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Sparkles, KeyRound, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { getAISettings, saveAISettings, testAISettings } from "@/server/byok.functions";

interface Props { workspaceId: string }

const PROVIDER_OPTIONS = [
  { value: "lovable", label: "Lovable AI", desc: "Default. No key needed.", placeholder: "" },
  { value: "openai", label: "OpenAI", desc: "Direct OpenAI API.", placeholder: "sk-..." },
  { value: "anthropic", label: "Anthropic Claude", desc: "Direct Anthropic API.", placeholder: "sk-ant-..." },
  { value: "google", label: "Google AI Studio", desc: "Gemini via Google API.", placeholder: "AIza..." },
  { value: "openrouter", label: "OpenRouter", desc: "Many models via one key.", placeholder: "sk-or-..." },
  { value: "custom", label: "Custom (OpenAI-compatible)", desc: "Self-hosted or alt provider.", placeholder: "your-key" },
] as const;

const MODEL_HINTS: Record<string, string> = {
  lovable: "google/gemini-2.5-flash",
  openai: "gpt-5-mini",
  anthropic: "claude-sonnet-4-5",
  google: "gemini-2.5-flash",
  openrouter: "google/gemini-2.5-flash",
  custom: "gpt-4o-mini",
};

const FEATURE_KEYS = [
  { key: "composer", label: "Composer / caption" },
  { key: "rewrite", label: "Per-platform rewrite" },
  { key: "hashtags", label: "Hashtag suggestions" },
  { key: "calendar", label: "Calendar generator" },
  { key: "voice", label: "Brand voice analysis" },
];

export function AISettingsTab({ workspaceId }: Props) {
  const getFn = useServerFn(getAISettings);
  const saveFn = useServerFn(saveAISettings);
  const testFn = useServerFn(testAISettings);

  const [provider, setProvider] = useState<typeof PROVIDER_OPTIONS[number]["value"]>("lovable");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [defaultModel, setDefaultModel] = useState("");
  const [keyHint, setKeyHint] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [showOverrides, setShowOverrides] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [lastTestOk, setLastTestOk] = useState<boolean | null>(null);

  useEffect(() => {
    setLoading(true);
    getFn({ data: { workspaceId } })
      .then((s) => {
        setProvider((s.provider ?? "lovable") as any);
        setBaseUrl(s.base_url ?? "");
        setDefaultModel(s.default_model ?? "");
        setKeyHint(s.key_hint);
        setHasKey(s.has_key);
        setOverrides(s.feature_overrides ?? {});
        setLastTestOk(s.last_test_ok);
      })
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, [workspaceId]);

  const selectedProvider = PROVIDER_OPTIONS.find((p) => p.value === provider)!;
  const showsKeyField = provider !== "lovable";

  const onSave = async (clearKey = false) => {
    setSaving(true);
    try {
      await saveFn({
        data: {
          workspaceId,
          provider,
          apiKey: clearKey ? "" : apiKey || undefined,
          baseUrl,
          defaultModel,
          featureOverrides: overrides,
          clearKey,
        },
      });
      setApiKey("");
      toast.success(clearKey ? "API key removed" : "AI settings saved");
      const refreshed = await getFn({ data: { workspaceId } });
      setKeyHint(refreshed.key_hint);
      setHasKey(refreshed.has_key);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const onTest = async () => {
    setTesting(true);
    try {
      const r = await testFn({ data: { workspaceId } });
      setLastTestOk(r.ok);
      r.ok ? toast.success(r.message) : toast.error(r.message);
    } catch (e: any) {
      toast.error(e.message ?? "Test failed");
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-base font-semibold">AI provider</h2>
        <p className="text-sm text-muted-foreground">
          Lovable AI is the default — no setup needed. Bring your own key if you prefer a specific provider or have existing credits.
        </p>
        {provider === "lovable" ? (
          <Badge variant="secondary" className="mt-2 gap-1">
            <Sparkles className="h-3 w-3" /> Using Lovable AI
          </Badge>
        ) : hasKey ? (
          <Badge className="mt-2 gap-1">
            <KeyRound className="h-3 w-3" /> Using {selectedProvider.label}
            {keyHint && <span className="ml-1 font-mono text-[10px] opacity-70">{keyHint}</span>}
          </Badge>
        ) : (
          <Badge variant="outline" className="mt-2 gap-1">
            <AlertCircle className="h-3 w-3" /> {selectedProvider.label} — key required
          </Badge>
        )}
      </div>

      <div className="space-y-2">
        <Label>Provider</Label>
        <Select value={provider} onValueChange={(v) => setProvider(v as any)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {PROVIDER_OPTIONS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                <div className="flex flex-col items-start">
                  <span>{p.label}</span>
                  <span className="text-xs text-muted-foreground">{p.desc}</span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {showsKeyField && (
        <div className="space-y-2">
          <Label>API key {hasKey && <span className="text-xs font-normal text-muted-foreground">— current: <span className="font-mono">{keyHint}</span></span>}</Label>
          <div className="flex gap-2">
            <Input
              type="password"
              placeholder={hasKey ? "Leave blank to keep existing" : selectedProvider.placeholder}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              autoComplete="off"
            />
            {hasKey && (
              <Button variant="outline" onClick={() => onSave(true)} disabled={saving}>Remove</Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Your key is encrypted at rest and only decrypted server-side when calling the provider. It's never sent to the browser.
          </p>
        </div>
      )}

      {provider === "custom" && (
        <div className="space-y-2">
          <Label>Base URL</Label>
          <Input
            placeholder="https://your-endpoint/v1"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Must be OpenAI-compatible (<code className="rounded bg-muted px-1 text-[11px]">/chat/completions</code>).
          </p>
        </div>
      )}

      <div className="space-y-2">
        <Label>Default model {!defaultModel && <span className="text-xs font-normal text-muted-foreground">— defaults to <span className="font-mono">{MODEL_HINTS[provider]}</span></span>}</Label>
        <Input
          placeholder={MODEL_HINTS[provider]}
          value={defaultModel}
          onChange={(e) => setDefaultModel(e.target.value)}
        />
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <button
          type="button"
          className="flex w-full items-center justify-between text-sm font-medium"
          onClick={() => setShowOverrides((v) => !v)}
        >
          <span>Per-feature model overrides</span>
          <span className="text-xs text-muted-foreground">{showOverrides ? "Hide" : "Show"}</span>
        </button>
        {showOverrides && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-muted-foreground">
              Override the model for specific features (e.g. use a stronger model only for the calendar generator). Leave blank to use the default.
            </p>
            {FEATURE_KEYS.map((f) => (
              <div key={f.key} className="grid grid-cols-2 gap-2">
                <Label className="self-center text-xs">{f.label}</Label>
                <Input
                  placeholder="(use default)"
                  value={overrides[f.key] ?? ""}
                  onChange={(e) => setOverrides((o) => ({ ...o, [f.key]: e.target.value }))}
                  className="h-8 font-mono text-xs"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => onSave(false)} disabled={saving}>
          {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
          Save settings
        </Button>
        <Button variant="outline" onClick={onTest} disabled={testing}>
          {testing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
          Test connection
        </Button>
        {lastTestOk === true && <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-3 w-3" /> Last test passed</span>}
        {lastTestOk === false && <span className="flex items-center gap-1 text-xs text-destructive"><AlertCircle className="h-3 w-3" /> Last test failed</span>}
      </div>
    </div>
  );
}
