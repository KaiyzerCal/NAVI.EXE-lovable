import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/** Attachments live in a private bucket — resolve a short-lived signed URL. */
function useSignedAttachmentUrl(raw: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const marker = "/message-attachments/";
    const path = raw.includes(marker) ? raw.slice(raw.indexOf(marker) + marker.length) : raw;
    supabase.storage
      .from("message-attachments")
      .createSignedUrl(decodeURIComponent(path), 3600)
      .then(({ data }) => { if (active) setUrl(data?.signedUrl ?? null); });
    return () => { active = false; };
  }, [raw]);
  return url;
}

export default function AttachmentView({ url: rawUrl, type, name }: { url: string; type: string | null; name: string | null }) {
  const url = useSignedAttachmentUrl(rawUrl);
  const isImage = type?.startsWith("image/");
  const isVideo = type?.startsWith("video/");

  if (!url) {
    return <div className="mt-1 text-[10px] font-mono text-muted-foreground">Loading attachment…</div>;
  }
  if (isImage) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block mt-1">
        <img src={url} alt={name ?? "attachment"} className="max-w-[220px] max-h-[220px] rounded-xl object-cover border border-white/10 hover:opacity-90 transition-opacity" />
      </a>
    );
  }
  if (isVideo) {
    return <video src={url} controls className="max-w-[260px] rounded-xl mt-1 border border-white/10" />;
  }
  return (
    <a
      href={url}
      download={name ?? "file"}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 mt-1 px-3 py-2 rounded-lg border border-white/20 bg-white/5 hover:bg-white/10 transition-colors max-w-[220px]"
    >
      <FileText size={14} className="shrink-0 text-primary" />
      <span className="text-xs font-mono truncate">{name ?? "Download file"}</span>
      <Download size={12} className="shrink-0 ml-auto" />
    </a>
  );
}
