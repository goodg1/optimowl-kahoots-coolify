import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { chatComplete, getBrandVoiceContext } from "./ai-router.server";
import { getHolidaysInRange } from "./calendar/holidays";
import { planSlots, type PlannedSlot } from "./calendar/slot-planner.server";
import type { Platform } from "@/lib/platforms";

const PLATFORM_VALUES = ["x", "linkedin", "instagram", "facebook", "tiktok", "threads"] as const;

const WizardInputSchema = z.object({
  workspaceId: z.string().uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  region: z.string().max(8).default("US"),
  niche: z.string().max(120).default(""),
  languages: z.array(z.string().max(8)).max(8).default(["en"]),
  postsPerWeek: z.record(z.enum(PLATFORM_VALUES), z.number().int().min(0).max(14)),
  preferredTimes: z.record(z.enum(PLATFORM_VALUES), z.array(z.string()).max(6)).default({} as any),
  avoidWeekends: z.boolean().default(false),
  pillarMix: z.array(z.object({ id: z.string().uuid(), target_percentage: z.number().int().min(0).max(100) })).default([]),
  tone: z.enum(["informative", "balanced", "playful"]).default("balanced"),
  leanIntoEvents: z.boolean().default(true),
  includeCTAs: z.boolean().default(true),
  includeImageBriefs: z.boolean().default(true),
});

export type WizardInput = z.infer<typeof WizardInputSchema>;

// ---------------------------------------------------------------------------
// suggestNicheDates — AI-driven, cached per (niche, region, month)
// ---------------------------------------------------------------------------

const NicheDatesSchema = z.object({
  workspaceId: z.string().uuid(),
  niche: z.string().min(1).max(120),
  region: z.string().max(8),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const suggestNicheDates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => NicheDatesSchema.parse(data))
  .handler(async ({ data }) => {
    const months = monthsInRange(data.startDate, data.endDate);
    const out: { date: string; name: string; why: string }[] = [];

    for (const monthKey of months) {
      const cached = await supabaseAdmin
        .from("niche_date_cache")
        .select("dates")
        .eq("niche", data.niche.toLowerCase())
        .eq("region", data.region.toUpperCase())
        .eq("month_key", monthKey)
        .maybeSingle();

      if (cached.data?.dates && Array.isArray(cached.data.dates)) {
        out.push(...(cached.data.dates as any[]));
        continue;
      }

      const r = await chatComplete({
        workspaceId: data.workspaceId,
        feature: "calendar",
        messages: [
          {
            role: "system",
            content:
              "You list awareness days, observances, and culturally relevant dates that a brand in a given niche would naturally post about. Return JSON only, no commentary.",
          },
          {
            role: "user",
            content: `Niche: ${data.niche}\nRegion: ${data.region}\nMonth: ${monthKey}\n\nReturn 3-6 niche-relevant dates as a JSON array: [{"date":"YYYY-MM-DD","name":"...","why":"one short reason a brand in this niche would post about it"}]. Skip generic public holidays. Only include dates within ${monthKey}.`,
          },
        ],
        temperature: 0.4,
      });

      let parsed: any[] = [];
      if (r.ok && r.text) {
        try {
          const m = r.text.match(/\[[\s\S]*\]/);
          if (m) parsed = JSON.parse(m[0]);
        } catch {
          // ignore parse errors
        }
      }

      const cleaned = parsed
        .filter((d) => d?.date && d?.name && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
        .map((d) => ({ date: d.date, name: String(d.name).slice(0, 80), why: String(d.why ?? "").slice(0, 200) }))
        .slice(0, 8);

      await supabaseAdmin
        .from("niche_date_cache")
        .upsert({
          niche: data.niche.toLowerCase(),
          region: data.region.toUpperCase(),
          month_key: monthKey,
          dates: cleaned,
        });

      out.push(...cleaned);
    }

    // Filter to the actual range
    const filtered = out.filter((d) => d.date >= data.startDate && d.date <= data.endDate);
    return { ok: true as const, dates: filtered };
  });

function monthsInRange(start: string, end: string): string[] {
  const s = new Date(start + "T00:00:00");
  const e = new Date(end + "T00:00:00");
  const out: string[] = [];
  const cur = new Date(s.getFullYear(), s.getMonth(), 1);
  while (cur <= e) {
    out.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}`);
    cur.setMonth(cur.getMonth() + 1);
  }
  return out;
}

// ---------------------------------------------------------------------------
// generateCalendar — main pipeline (non-streaming v1)
// ---------------------------------------------------------------------------

export interface ProposedPost {
  index: number;
  scheduledAt: string;
  date: string;
  platform: Platform;
  pillarId: string | null;
  pillarName: string | null;
  caption: string;
  hashtags: string[];
  imageBrief?: string;
  cta?: string;
  anchor?: { name: string; source: "holiday" | "niche" };
}

export const generateCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => WizardInputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // 1. Resolve pillars + brand context + anchors in parallel
    const [pillarsRes, brandCtx, nicheRes] = await Promise.all([
      supabase
        .from("content_pillars")
        .select("id, name, target_percentage")
        .eq("workspace_id", data.workspaceId)
        .order("position"),
      getBrandVoiceContext(data.workspaceId),
      data.leanIntoEvents && data.niche.trim()
        ? fetchNicheDatesInternal(data)
        : Promise.resolve([] as { date: string; name: string; why: string }[]),
    ]);

    const dbPillars = pillarsRes.data ?? [];
    const pillarsForPlanner = data.pillarMix.length
      ? data.pillarMix
          .map((m) => {
            const p = dbPillars.find((x) => x.id === m.id);
            return p ? { id: p.id, name: p.name, target_percentage: m.target_percentage } : null;
          })
          .filter(Boolean) as { id: string; name: string; target_percentage: number }[]
      : dbPillars.map((p) => ({ id: p.id, name: p.name, target_percentage: p.target_percentage }));

    const startD = new Date(data.startDate + "T00:00:00");
    const endD = new Date(data.endDate + "T23:59:59");
    const holidays = data.leanIntoEvents
      ? getHolidaysInRange(data.region, startD, endD).map((h) => ({
          date: h.date,
          name: h.name,
          source: "holiday" as const,
        }))
      : [];
    const niche = nicheRes.map((n) => ({ date: n.date, name: n.name, source: "niche" as const }));
    const anchors = [...holidays, ...niche];

    // 2. Plan slots
    const slots = planSlots({
      startDate: data.startDate,
      endDate: data.endDate,
      postsPerWeek: data.postsPerWeek as Record<Platform, number>,
      preferredTimes: data.preferredTimes as Record<Platform, string[]>,
      avoidWeekends: data.avoidWeekends,
      pillars: pillarsForPlanner,
      anchors,
    });

    if (slots.length === 0) {
      return { ok: false as const, error: "No slots could be planned. Increase posts/week or widen the date range." };
    }

    // 3. Generate captions in batches of 8
    const proposed: ProposedPost[] = [];
    const batchSize = 8;
    for (let i = 0; i < slots.length; i += batchSize) {
      const batch = slots.slice(i, i + batchSize);
      const generated = await generateBatchCaptions(data, batch, brandCtx);
      for (let j = 0; j < batch.length; j++) {
        const slot = batch[j];
        const gen = generated[j];
        proposed.push({
          index: slot.index,
          scheduledAt: slot.scheduledAt,
          date: slot.date,
          platform: slot.platform,
          pillarId: slot.pillarId,
          pillarName: slot.pillarName,
          caption: gen?.caption || "",
          hashtags: gen?.hashtags ?? [],
          imageBrief: data.includeImageBriefs ? gen?.imageBrief : undefined,
          cta: data.includeCTAs ? gen?.cta : undefined,
          anchor: slot.anchor,
        });
      }
    }

    // 4. Persist generation record
    const { data: genRow, error: genErr } = await supabase
      .from("calendar_generations")
      .insert({
        workspace_id: data.workspaceId,
        created_by: userId,
        input: data as any,
        proposal: proposed as any,
        status: "draft",
      })
      .select("id")
      .single();

    if (genErr) {
      console.error("[calendar] failed to save generation", genErr);
    }

    return {
      ok: true as const,
      generationId: genRow?.id ?? null,
      proposal: proposed,
      anchors,
    };
  });

async function fetchNicheDatesInternal(input: WizardInput) {
  const months = monthsInRange(input.startDate, input.endDate);
  const out: { date: string; name: string; why: string }[] = [];
  for (const monthKey of months) {
    const cached = await supabaseAdmin
      .from("niche_date_cache")
      .select("dates")
      .eq("niche", input.niche.toLowerCase())
      .eq("region", input.region.toUpperCase())
      .eq("month_key", monthKey)
      .maybeSingle();

    if (cached.data?.dates && Array.isArray(cached.data.dates)) {
      out.push(...(cached.data.dates as any[]));
      continue;
    }

    const r = await chatComplete({
      workspaceId: input.workspaceId,
      feature: "calendar",
      messages: [
        { role: "system", content: "Return JSON only — no commentary, no markdown fences." },
        {
          role: "user",
          content: `For a brand in the niche "${input.niche}" in region ${input.region}, list 3-6 awareness days, observances, or culturally relevant dates in ${monthKey} (excluding generic public holidays). Return as JSON array: [{"date":"YYYY-MM-DD","name":"...","why":"..."}]`,
        },
      ],
      temperature: 0.4,
    });

    let parsed: any[] = [];
    if (r.ok && r.text) {
      try {
        const m = r.text.match(/\[[\s\S]*\]/);
        if (m) parsed = JSON.parse(m[0]);
      } catch { /* ignore */ }
    }
    const cleaned = parsed
      .filter((d) => d?.date && d?.name && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
      .map((d) => ({ date: d.date, name: String(d.name).slice(0, 80), why: String(d.why ?? "").slice(0, 200) }))
      .slice(0, 8);

    await supabaseAdmin
      .from("niche_date_cache")
      .upsert({
        niche: input.niche.toLowerCase(),
        region: input.region.toUpperCase(),
        month_key: monthKey,
        dates: cleaned,
      });

    out.push(...cleaned);
  }
  return out.filter((d) => d.date >= input.startDate && d.date <= input.endDate);
}

interface GenCaption {
  caption: string;
  hashtags: string[];
  imageBrief?: string;
  cta?: string;
}

async function generateBatchCaptions(
  input: WizardInput,
  batch: PlannedSlot[],
  brandCtx: string,
): Promise<GenCaption[]> {
  const slotsDescription = batch
    .map((s, i) => {
      const anchor = s.anchor ? ` | anchor: ${s.anchor.name} (${s.anchor.source})` : "";
      const pillar = s.pillarName ? ` | pillar: ${s.pillarName}` : "";
      return `${i + 1}. ${s.date} ${s.platform}${pillar}${anchor}`;
    })
    .join("\n");

  const toneLine = {
    informative: "Lean informative — useful, clear, no fluff.",
    balanced: "Balance informative and conversational.",
    playful: "Lean playful — light, conversational, fun.",
  }[input.tone];

  const langLine = input.languages?.length ? `Write in: ${input.languages.join(", ")}.` : "";

  const system = `You are a sharp social media copywriter writing a content calendar.
${toneLine} ${langLine}
Match each platform's native tone and length. Keep captions tight. ${input.includeCTAs ? "Include a clear CTA per post." : "No CTAs needed."} ${input.includeImageBriefs ? "Include a one-line image brief per post (visual concept only, no text-on-image)." : "Skip image briefs."}
Respect the assigned pillar — captions must clearly belong to that theme.
If an anchor date is given, the post should naturally tie to it.${brandCtx}`;

  const user = `Write captions for these ${batch.length} slots:\n${slotsDescription}\n\nReturn ONLY a JSON object with this exact shape, no markdown fences:
{"posts":[{"slotIndex":1,"caption":"...","hashtags":["#tag1","#tag2"]${input.includeImageBriefs ? ',"imageBrief":"..."' : ""}${input.includeCTAs ? ',"cta":"..."' : ""}}, ...]}`;

  const r = await chatComplete({
    workspaceId: input.workspaceId,
    feature: "calendar",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.7,
  });

  if (!r.ok || !r.text) {
    return batch.map(() => ({ caption: "", hashtags: [] }));
  }

  let parsed: any = null;
  try {
    const m = r.text.match(/\{[\s\S]*\}/);
    if (m) parsed = JSON.parse(m[0]);
  } catch { /* ignore */ }

  const posts = Array.isArray(parsed?.posts) ? parsed.posts : [];
  return batch.map((_, i) => {
    const p = posts.find((x: any) => x?.slotIndex === i + 1) ?? posts[i];
    if (!p) return { caption: "", hashtags: [] };
    return {
      caption: String(p.caption ?? "").slice(0, 4000),
      hashtags: Array.isArray(p.hashtags)
        ? p.hashtags.map((h: any) => String(h)).filter(Boolean).slice(0, 12)
        : [],
      imageBrief: p.imageBrief ? String(p.imageBrief).slice(0, 300) : undefined,
      cta: p.cta ? String(p.cta).slice(0, 200) : undefined,
    };
  });
}

// ---------------------------------------------------------------------------
// commitCalendar — turn the proposal into draft/scheduled posts
// ---------------------------------------------------------------------------

const CommitSchema = z.object({
  workspaceId: z.string().uuid(),
  generationId: z.string().uuid().nullable().optional(),
  asScheduled: z.boolean().default(false),
  posts: z.array(
    z.object({
      scheduledAt: z.string(),
      platform: z.enum(PLATFORM_VALUES),
      pillarId: z.string().uuid().nullable().optional(),
      caption: z.string().max(8000),
      hashtags: z.array(z.string()).max(20).default([]),
    }),
  ).min(1).max(120),
});

export const commitCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => CommitSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const createdIds: string[] = [];

    for (const p of data.posts) {
      const fullCaption = p.hashtags.length
        ? `${p.caption}\n\n${p.hashtags.join(" ")}`
        : p.caption;

      const { data: post, error: postErr } = await supabase
        .from("posts")
        .insert({
          workspace_id: data.workspaceId,
          author_id: userId,
          base_caption: fullCaption,
          status: data.asScheduled ? "scheduled" : "draft",
          scheduled_at: data.asScheduled ? p.scheduledAt : null,
        })
        .select("id")
        .single();

      if (postErr || !post) {
        console.error("[commitCalendar] failed insert", postErr);
        continue;
      }
      createdIds.push(post.id);

      await supabase.from("post_targets").insert({
        post_id: post.id,
        workspace_id: data.workspaceId,
        platform: p.platform,
        caption: fullCaption,
      });

      if (p.pillarId) {
        await supabase.from("post_pillars").insert({
          post_id: post.id,
          workspace_id: data.workspaceId,
          pillar_id: p.pillarId,
        });
      }
    }

    if (data.generationId) {
      await supabase
        .from("calendar_generations")
        .update({
          committed_post_ids: createdIds,
          status: "committed",
        })
        .eq("id", data.generationId);
    }

    return { ok: true as const, count: createdIds.length };
  });
