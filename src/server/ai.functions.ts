import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chatComplete, generateImage, getBrandVoiceContext, type AIFeature } from "./ai-router.server";

const GenSchema = z.object({
  workspaceId: z.string().uuid(),
  mode: z.enum(["caption", "rewrite", "hashtags", "image"]),
  prompt: z.string().min(1).max(4000),
  platform: z.string().max(40).optional(),
  baseText: z.string().max(8000).optional(),
});

export const aiAssist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => GenSchema.parse(data))
  .handler(async ({ data }) => {
    if (data.mode === "image") {
      const r = await generateImage(data.prompt);
      if (!r.ok) return { ok: false as const, error: r.error ?? "Image generation failed." };
      return { ok: true as const, type: "image" as const, dataUrl: r.dataUrl! };
    }

    const brandCtx = await getBrandVoiceContext(data.workspaceId);

    let system = "You are a sharp social media copywriter. Write concise, punchy posts. No quotes around the output. No preamble.";
    let user = data.prompt;
    let feature: AIFeature = "composer";

    if (data.mode === "rewrite") {
      feature = "rewrite";
      system += ` Rewrite the post for ${data.platform ?? "the chosen platform"}, matching its tone and ideal length.`;
      user = `Original post:\n${data.baseText ?? ""}\n\nRewrite for ${data.platform}.`;
    } else if (data.mode === "hashtags") {
      feature = "hashtags";
      system = "Return 5-8 relevant, non-spammy hashtags as a single space-separated line. No commentary.";
      user = `Topic / post:\n${data.baseText ?? data.prompt}`;
    } else if (data.mode === "caption") {
      user = `Topic / brief: ${data.prompt}\n\nWrite a single engaging social post.`;
    }

    const r = await chatComplete({
      workspaceId: data.workspaceId,
      feature,
      messages: [
        { role: "system", content: system + brandCtx },
        { role: "user", content: user },
      ],
    });

    if (!r.ok) return { ok: false as const, error: r.error ?? "AI request failed." };
    return { ok: true as const, type: "text" as const, text: r.text ?? "", source: r.source, model: r.model };
  });
