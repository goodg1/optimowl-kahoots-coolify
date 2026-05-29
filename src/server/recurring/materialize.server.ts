import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { chatComplete, getBrandVoiceContext } from "../ai-router.server";
import { parseRRule, expandRule } from "./rrule";

export async function materializeWorkspace(workspaceId: string, daysAhead = 14): Promise<number> {
  const { data: templates } = await supabaseAdmin
    .from("recurring_templates")
    .select("id, workspace_id, name, pillar_id, platforms, rrule, prompt, tone, include_cta, include_image_brief, created_by")
    .eq("workspace_id", workspaceId)
    .eq("status", "active");

  if (!templates?.length) return 0;

  const now = new Date();
  const horizon = new Date(now.getTime() + daysAhead * 86400000);

  const brandCtx = await getBrandVoiceContext(workspaceId);

  let created = 0;

  for (const tpl of templates) {
    let rule;
    try { rule = parseRRule(tpl.rrule); } catch { continue; }

    const dates = expandRule(rule, now, horizon, 30);
    if (!dates.length) continue;

    const { data: existing } = await supabaseAdmin
      .from("posts")
      .select("scheduled_at")
      .eq("source_template_id", tpl.id)
      .gte("scheduled_at", now.toISOString())
      .lte("scheduled_at", horizon.toISOString());

    const existingTimes = new Set(
      (existing ?? []).map((e) => (e.scheduled_at ? new Date(e.scheduled_at).getTime() : 0)),
    );

    for (const iso of dates) {
      const t = new Date(iso).getTime();
      if (existingTimes.has(t)) continue;

      const caption = await generateTemplateCaption(workspaceId, tpl, iso, brandCtx);

      const { data: post, error: postErr } = await supabaseAdmin
        .from("posts")
        .insert({
          workspace_id: tpl.workspace_id,
          author_id: tpl.created_by,
          base_caption: caption,
          status: "draft",
          scheduled_at: null,
          source_template_id: tpl.id,
        })
        .select("id")
        .single();

      if (postErr || !post) continue;
      created++;

      for (const platform of tpl.platforms ?? []) {
        await supabaseAdmin.from("post_targets").insert({
          post_id: post.id,
          workspace_id: tpl.workspace_id,
          platform,
          caption,
        });
      }
      if (tpl.pillar_id) {
        await supabaseAdmin.from("post_pillars").insert({
          post_id: post.id,
          workspace_id: tpl.workspace_id,
          pillar_id: tpl.pillar_id,
        });
      }
    }

    await supabaseAdmin
      .from("recurring_templates")
      .update({ last_materialized_at: new Date().toISOString() })
      .eq("id", tpl.id);
  }

  return created;
}

async function generateTemplateCaption(
  workspaceId: string,
  tpl: any,
  isoDate: string,
  brandCtx: string,
): Promise<string> {
  const dateStr = new Date(isoDate).toISOString().slice(0, 10);
  const system = `You are a sharp social media copywriter. Write one concise post matching the brief and brand voice. No quotes, no preamble.${brandCtx}`;
  const user = `Brief: ${tpl.prompt}
Date: ${dateStr}
Platforms: ${(tpl.platforms ?? []).join(", ")}
${tpl.tone ? `Tone: ${tpl.tone}` : ""}
${tpl.include_cta ? "Include a clear CTA." : ""}
${tpl.include_image_brief ? "End with a one-line image brief on a new line prefixed with 'Image: '." : ""}

Write the post now.`;

  const r = await chatComplete({
    workspaceId,
    feature: "calendar",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.7,
  });

  return r.ok && r.text ? r.text.trim().slice(0, 4000) : tpl.prompt;
}
