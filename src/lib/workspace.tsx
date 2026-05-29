import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  role: "owner" | "admin" | "editor" | "approver";
}

interface WorkspaceCtx {
  workspaces: Workspace[];
  current: Workspace | null;
  setCurrent: (w: Workspace) => void;
  loading: boolean;
  refresh: () => Promise<void>;
}

const Ctx = createContext<WorkspaceCtx>({
  workspaces: [],
  current: null,
  setCurrent: () => {},
  loading: true,
  refresh: async () => {},
});

const STORAGE_KEY = "current_workspace_id";

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [current, setCurrentState] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) {
      setWorkspaces([]);
      setCurrentState(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from("workspace_members")
      .select("role, workspaces(id, name, slug, owner_id)")
      .eq("user_id", user.id);
    const list: Workspace[] = (data ?? [])
      .filter((r: any) => r.workspaces)
      .map((r: any) => ({
        id: r.workspaces.id,
        name: r.workspaces.name,
        slug: r.workspaces.slug,
        owner_id: r.workspaces.owner_id,
        role: r.role,
      }));
    setWorkspaces(list);
    const stored = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    const next = list.find((w) => w.id === stored) ?? list[0] ?? null;
    setCurrentState(next);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const setCurrent = (w: Workspace) => {
    setCurrentState(w);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_KEY, w.id);
  };

  return (
    <Ctx.Provider value={{ workspaces, current, setCurrent, loading, refresh: load }}>
      {children}
    </Ctx.Provider>
  );
}

export const useWorkspace = () => useContext(Ctx);
