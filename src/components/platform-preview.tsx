import { PLATFORMS, type Platform } from "@/lib/platforms";
import { useWorkspace } from "@/lib/workspace";
import { Heart, MessageCircle, Repeat2, Share, Bookmark } from "lucide-react";

interface Props {
  platform: Platform;
  caption: string;
  imageUrl?: string | null;
  authorName?: string;
}

export function PlatformPreview({ platform, caption, imageUrl, authorName }: Props) {
  const { current } = useWorkspace();
  const author = authorName ?? current?.name ?? "Your brand";
  const handle = "@" + (current?.slug ?? "yourbrand").split("-")[0];

  if (platform === "x") {
    return (
      <Card platform={platform}>
        <Header avatar={letter(author)} name={author} subtitle={handle + " · now"} platform={platform} />
        <div className="mt-2 whitespace-pre-wrap text-[15px] leading-snug text-foreground">{caption || <em className="text-muted-foreground">Your post will appear here…</em>}</div>
        {imageUrl && <img src={imageUrl} alt="" className="mt-3 max-h-96 w-full rounded-xl border border-border object-cover" />}
        <ActionsRow icons={[<MessageCircle key="m" className="h-4 w-4" />, <Repeat2 key="r" className="h-4 w-4" />, <Heart key="h" className="h-4 w-4" />, <Share key="s" className="h-4 w-4" />]} />
      </Card>
    );
  }

  if (platform === "linkedin") {
    return (
      <Card platform={platform}>
        <Header avatar={letter(author)} name={author} subtitle="Brand · Promoted" platform={platform} />
        <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{caption || <em className="text-muted-foreground">Your post will appear here…</em>}</div>
        {imageUrl && <img src={imageUrl} alt="" className="mt-3 w-full rounded-md border border-border object-cover" />}
        <ActionsRow labels={["Like", "Comment", "Repost", "Send"]} />
      </Card>
    );
  }

  if (platform === "instagram") {
    return (
      <Card platform={platform}>
        <Header avatar={letter(author)} name={author.toLowerCase().replace(/\s+/g, "")} subtitle="" platform={platform} />
        <div className="-mx-5 mt-3 aspect-square w-[calc(100%+2.5rem)] overflow-hidden bg-muted">
          {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center text-xs text-muted-foreground">Add an image</div>}
        </div>
        <div className="mt-3 flex gap-3 text-foreground"><Heart className="h-5 w-5" /><MessageCircle className="h-5 w-5" /><Share className="h-5 w-5" /><Bookmark className="ml-auto h-5 w-5" /></div>
        <div className="mt-2 whitespace-pre-wrap text-sm">
          <span className="font-semibold">{author.toLowerCase().replace(/\s+/g, "")} </span>
          {caption || <em className="text-muted-foreground">Your caption will appear here…</em>}
        </div>
      </Card>
    );
  }

  if (platform === "facebook") {
    return (
      <Card platform={platform}>
        <Header avatar={letter(author)} name={author} subtitle="Just now · 🌎" platform={platform} />
        <div className="mt-2 whitespace-pre-wrap text-sm">{caption || <em className="text-muted-foreground">Your post will appear here…</em>}</div>
        {imageUrl && <img src={imageUrl} alt="" className="mt-3 w-full rounded-md object-cover" />}
        <ActionsRow labels={["Like", "Comment", "Share"]} />
      </Card>
    );
  }

  if (platform === "tiktok") {
    return (
      <Card platform={platform}>
        <div className="aspect-[9/16] w-full overflow-hidden rounded-lg bg-black/90">
          {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover opacity-90" /> : <div className="grid h-full w-full place-items-center text-xs text-white/70">Add a video or image</div>}
        </div>
        <div className="mt-3 text-sm font-medium">{author}</div>
        <div className="whitespace-pre-wrap text-sm">{caption || <em className="text-muted-foreground">Your caption will appear here…</em>}</div>
      </Card>
    );
  }

  // threads
  return (
    <Card platform={platform}>
      <Header avatar={letter(author)} name={author.toLowerCase().replace(/\s+/g, "")} subtitle="now" platform={platform} />
      <div className="mt-2 whitespace-pre-wrap text-[15px]">{caption || <em className="text-muted-foreground">Your post will appear here…</em>}</div>
      {imageUrl && <img src={imageUrl} alt="" className="mt-3 w-full rounded-xl border border-border object-cover" />}
      <ActionsRow icons={[<Heart key="h" className="h-4 w-4" />, <MessageCircle key="m" className="h-4 w-4" />, <Repeat2 key="r" className="h-4 w-4" />, <Share key="s" className="h-4 w-4" />]} />
    </Card>
  );
}

function Card({ children, platform }: { children: React.ReactNode; platform: Platform }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-elegant">
      <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wider" style={{ color: PLATFORMS[platform].colorVar }}>
        <span className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-white" style={{ background: PLATFORMS[platform].colorVar }}>
          {PLATFORMS[platform].shortLabel}
        </span>
        {PLATFORMS[platform].name} preview
      </div>
      {children}
    </div>
  );
}

function Header({ avatar, name, subtitle, platform }: { avatar: string; name: string; subtitle: string; platform: Platform }) {
  return (
    <div className="flex items-center gap-2">
      <div className="grid h-9 w-9 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: PLATFORMS[platform].colorVar }}>
        {avatar}
      </div>
      <div className="leading-tight">
        <div className="text-sm font-semibold">{name}</div>
        {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
      </div>
    </div>
  );
}

function ActionsRow({ icons, labels }: { icons?: React.ReactNode[]; labels?: string[] }) {
  return (
    <div className="mt-3 flex items-center gap-6 border-t border-border pt-3 text-xs text-muted-foreground">
      {icons?.map((i, k) => <div key={k}>{i}</div>)}
      {labels?.map((l) => <div key={l}>{l}</div>)}
    </div>
  );
}

function letter(s: string) { return s.trim().charAt(0).toUpperCase() || "S"; }
