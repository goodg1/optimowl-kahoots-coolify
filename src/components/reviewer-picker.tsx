import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

interface Member {
  user_id: string;
  role: string;
  display_name: string | null;
  email: string | null;
}

const REVIEWER_ROLES = new Set(["owner", "admin", "approver"]);

export function ReviewerPicker({
  workspaceId,
  value,
  onChange,
  excludeUserId,
}: {
  workspaceId: string | undefined;
  value: string | null;
  onChange: (v: string | null) => void;
  excludeUserId?: string;
}) {
  const [members, setMembers] = useState<Member[]>([]);

  useEffect(() => {
    if (!workspaceId) return;
    supabase
      .from("workspace_members")
      .select("user_id, role, profiles:user_id(display_name, email)")
      .eq("workspace_id", workspaceId)
      .then(({ data }) => {
        const rows = (data ?? []).map((r: any) => ({
          user_id: r.user_id,
          role: r.role,
          display_name: r.profiles?.display_name ?? null,
          email: r.profiles?.email ?? null,
        })) as Member[];
        setMembers(
          rows.filter(
            (m) =>
              REVIEWER_ROLES.has(m.role) &&
              (!excludeUserId || m.user_id !== excludeUserId),
          ),
        );
      });
  }, [workspaceId, excludeUserId]);

  return (
    <Select
      value={value ?? "any"}
      onValueChange={(v) => onChange(v === "any" ? null : v)}
    >
      <SelectTrigger className="h-8 w-[200px] text-xs">
        <SelectValue placeholder="Any approver" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="any">Any approver / admin</SelectItem>
        {members.map((m) => (
          <SelectItem key={m.user_id} value={m.user_id}>
            {m.display_name ?? m.email ?? "Member"}{" "}
            <span className="text-muted-foreground">({m.role})</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
