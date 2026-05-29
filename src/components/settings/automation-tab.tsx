import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { upsertWorkspaceSettings } from "@/server/evergreen.functions";

export function AutomationTab({ workspaceId }: { workspaceId: string }) {
  const [autofill, setAutofill] = useState(false);
  const [minPerWeek, setMinPerWeek] = useState(3);
  const [hour, setHour] = useState(9);
  const [tz, setTz] = useState("UTC");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("workspace_settings")
        .select("evergreen_autofill, evergreen_min_per_week, preferred_post_hour, timezone")
        .eq("workspace_id", workspaceId)
        .maybeSingle();
      if (data) {
        setAutofill(!!data.evergreen_autofill);
        setMinPerWeek(data.evergreen_min_per_week ?? 3);
        setHour(data.preferred_post_hour ?? 9);
        setTz(data.timezone ?? "UTC");
      }
    })();
  }, [workspaceId]);

  const save = async () => {
    setBusy(true);
    const r = await upsertWorkspaceSettings({
      data: {
        workspaceId,
        evergreenAutofill: autofill,
        evergreenMinPerWeek: minPerWeek,
        preferredPostHour: hour,
        timezone: tz,
      },
    });
    setBusy(false);
    if (!r.ok) toast.error(r.error);
    else toast.success("Saved");
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h2 className="mb-1 text-sm font-semibold">Evergreen autofill</h2>
        <p className="text-xs text-muted-foreground">
          When a week looks sparse, auto-schedule eligible evergreen posts (respecting their cooldown) to keep your calendar healthy.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <Switch checked={autofill} onCheckedChange={setAutofill} />
          <span className="text-sm">Enable evergreen autofill</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Minimum posts per platform per week</Label>
          <Input
            type="number"
            min={0}
            max={21}
            value={minPerWeek}
            onChange={(e) => setMinPerWeek(Math.max(0, Math.min(21, parseInt(e.target.value || "3", 10))))}
          />
        </div>
        <div>
          <Label className="text-xs">Preferred posting hour (UTC)</Label>
          <Input
            type="number"
            min={0}
            max={23}
            value={hour}
            onChange={(e) => setHour(Math.max(0, Math.min(23, parseInt(e.target.value || "9", 10))))}
          />
        </div>
      </div>

      <div>
        <Label className="text-xs">Timezone</Label>
        <Input value={tz} onChange={(e) => setTz(e.target.value)} placeholder="UTC" />
        <p className="mt-1 text-xs text-muted-foreground">
          Stored for reference; v1 schedules posts in UTC.
        </p>
      </div>

      <Button onClick={save} disabled={busy}>Save</Button>
    </div>
  );
}
