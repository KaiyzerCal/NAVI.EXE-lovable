// The picture gateway, shared by the Oasis and personal worlds.
import { picturePrompt } from "./oasisPicture.ts";

/** Draws the picture. Returns null if it couldn't. */
export async function paint(design: Record<string, string>): Promise<Uint8Array | null> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return null;
  const content = picturePrompt(design);
  for (const model of ["google/gemini-2.5-flash-image", "google/gemini-2.5-flash-image-preview"]) {
    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: [{ role: "user", content }], modalities: ["image", "text"] }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) { console.error(`[navi-art] picture ${model} answered ${res.status}`); continue; }
      const url: string = (await res.json()).choices?.[0]?.message?.images?.[0]?.image_url?.url ?? "";
      const b64 = url.startsWith("data:") ? url.split(",")[1] : "";
      if (b64) return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    } catch (e) {
      console.error("[navi-art] picture:", e instanceof Error ? e.message : e);
    }
  }
  return null;
}
