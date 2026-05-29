import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Trash2, Send, Loader2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

interface Member {
  user_id: string;
  display_name: string | null;
  email: string | null;
}

interface Comment {
  id: string;
  body: string;
  author_id: string;
  created_at: string;
  mentioned_user_ids: string[];
  author?: { display_name: string | null; email: string | null } | null;
}

export function CommentThread({
  workspaceId,
  postId,
}: {
  workspaceId: string;
  postId: string;
}) {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [items, setItems] = useState<Comment[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const taRef = useRef<HTMLTextAreaElement>(null);

  const load = async () => {
    const { data } = await supabase
      .from("post_comments")
      .select("id, body, author_id, created_at, mentioned_user_ids, author:author_id(display_name, email)")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });
    setItems((data ?? []) as any);
  };

  useEffect(() => {
    load();
    supabase
      .from("workspace_members")
      .select("user_id, profiles:user_id(display_name, email)")
      .eq("workspace_id", workspaceId)
      .then(({ data }) => {
        setMembers(
          (data ?? []).map((r: any) => ({
            user_id: r.user_id,
            display_name: r.profiles?.display_name ?? null,
            email: r.profiles?.email ?? null,
          })),
        );
      });

    const ch = supabase
      .channel(`comments-${postId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "post_comments", filter: `post_id=eq.${postId}` },
        () => load(),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, workspaceId]);

  const memberByHandle = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      const handle = (m.display_name ?? m.email ?? "").split("@")[0].replace(/\s+/g, "").toLowerCase();
      if (handle) map.set(handle, m);
    }
    return map;
  }, [members]);

  const onChange = (v: string) => {
    setDraft(v);
    const ta = taRef.current;
    if (!ta) return;
    const caret = ta.selectionStart ?? v.length;
    const before = v.slice(0, caret);
    const m = before.match(/@([\w.-]*)$/);
    if (m) {
      setMentionQuery(m[1].toLowerCase());
      setShowMentions(true);
    } else {
      setShowMentions(false);
    }
  };

  const insertMention = (mem: Member) => {
    const handle = (mem.display_name ?? mem.email ?? "").split("@")[0].replace(/\s+/g, "");
    const ta = taRef.current;
    if (!ta) return;
    const caret = ta.selectionStart ?? draft.length;
    const before = draft.slice(0, caret).replace(/@([\w.-]*)$/, `@${handle} `);
    const after = draft.slice(caret);
    const next = before + after;
    setDraft(next);
    setShowMentions(false);
    requestAnimationFrame(() => {
      ta.focus();
      const pos = before.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const filteredMentions = useMemo(() => {
    return members
      .filter((m) => {
        const label = (m.display_name ?? m.email ?? "").toLowerCase();
        return label.includes(mentionQuery);
      })
      .slice(0, 6);
  }, [members, mentionQuery]);

  const submit = async () => {
    if (!user || !draft.trim()) return;
    setBusy(true);
    const handles = Array.from(draft.matchAll(/@([\w.-]+)/g)).map((m) => m[1].toLowerCase());
    const mentioned = Array.from(
      new Set(
        handles
          .map((h) => memberByHandle.get(h)?.user_id)
          .filter((x): x is string => Boolean(x)),
      ),
    );
    const { error } = await supabase.from("post_comments").insert({
      workspace_id: workspaceId,
      post_id: postId,
      author_id: user.id,
      body: draft.trim(),
      mentioned_user_ids: mentioned,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setDraft("");
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("post_comments").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    load();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="text-xs text-muted-foreground">No comments yet.</div>
        ) : (
          items.map((c) => {
            const name = c.author?.display_name ?? c.author?.email ?? "Member";
            const isMine = c.author_id === user?.id;
            return (
              <div key={c.id} className="rounded-md border border-border bg-card p-2.5 text-sm">
                <div className="mb-1 flex items-center justify-between">
                  <div className="flex items-baseline gap-2">
                    <span className="font-medium">{name}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}
                    </span>
                  </div>
                  {isMine && (
                    <button
                      onClick={() => remove(c.id)}
                      className="text-muted-foreground hover:text-destructive"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm">{renderWithMentions(c.body)}</p>
              </div>
            );
          })
        )}
      </div>

      <div className="relative">
        <Textarea
          ref={taRef}
          value={draft}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Add a comment… use @ to mention"
          className="min-h-[70px] resize-none text-sm"
        />
        {showMentions && filteredMentions.length > 0 && (
          <div className="absolute bottom-full left-0 z-10 mb-1 w-64 rounded-md border border-border bg-popover p-1 shadow-md">
            {filteredMentions.map((m) => (
              <button
                key={m.user_id}
                onClick={() => insertMention(m)}
                className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-secondary"
              >
                {m.display_name ?? m.email}
              </button>
            ))}
          </div>
        )}
        <div className="mt-2 flex justify-end">
          <Button size="sm" onClick={submit} disabled={busy || !draft.trim()}>
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
            Comment
          </Button>
        </div>
      </div>
    </div>
  );
}

function renderWithMentions(text: string) {
  const parts = text.split(/(@[\w.-]+)/g);
  return parts.map((p, i) =>
    p.startsWith("@") ? (
      <span key={i} className="rounded bg-primary/10 px-1 font-medium text-primary">{p}</span>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}
