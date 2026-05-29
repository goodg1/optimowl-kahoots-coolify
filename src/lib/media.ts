import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";

/**
 * Download all media for a post as a ZIP file in the browser.
 * Returns the blob; caller is responsible for triggering the download.
 */
export async function downloadPostMediaZip(postId: string, postLabel?: string) {
  const { data: media, error } = await supabase
    .from("post_media")
    .select("storage_path, mime_type, position")
    .eq("post_id", postId)
    .order("position", { ascending: true });
  if (error) throw error;
  if (!media || media.length === 0) {
    throw new Error("No media on this post.");
  }

  const zip = new JSZip();
  let i = 1;
  for (const m of media) {
    const { data: signed } = await supabase.storage
      .from("post-media")
      .createSignedUrl(m.storage_path, 60 * 5);
    if (!signed?.signedUrl) continue;
    const res = await fetch(signed.signedUrl);
    const blob = await res.blob();
    const ext = (m.mime_type ?? "image/png").split("/")[1] ?? "bin";
    zip.file(`media-${String(i).padStart(2, "0")}.${ext}`, blob);
    i++;
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(postLabel ?? "post").replace(/[^\w-]+/g, "_").slice(0, 40)}-media.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
