import { useState } from "react";
import { Flag, X } from "lucide-react";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

export type ReportType = "post" | "reply" | "message" | "profile" | "ai_reply" | "hangout" | "world";
const REASONS = ["Harassment or bullying", "Hate", "Sexual content", "Violence or self-harm", "Spam or scam", "Something else"];

/** Report a piece of content, and optionally block the person behind it. */
export default function SafetyMenu({ type, contentId, userId, excerpt, label, onBlocked }: {
  type: ReportType; contentId: string; userId?: string; excerpt?: string; label?: string; onBlocked?: () => void;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const canBlock = !!userId && userId !== user?.id;

  const report = async (reason: string) => {
    if (!user) return;
    setBusy(true);
    // The excerpt lets a reviewer see what an unsaved AI reply said.
    const { error } = await (supabase as any).from("reported_content").insert({
      reporter_id: user.id, content_type: type, content_id: contentId,
      reason: excerpt ? `${reason}: ${excerpt.slice(0, 300)}` : reason,
    });
    setBusy(false);
    if (error && error.code !== "23505") {
      toast({ title: "Report not sent", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Thanks, report sent", description: "We'll review it." });
    setOpen(false);
  };

  const block = async () => {
    if (!user || !userId) return;
    setBusy(true);
    const { error } = await (supabase as any).from("user_blocks").insert({ blocker_id: user.id, blocked_id: userId });
    setBusy(false);
    if (error && error.code !== "23505") {
      toast({ title: "Couldn't block", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Blocked", description: "You won't see each other's posts or messages. Undo this in Settings." });
    setOpen(false);
    onBlocked?.();
  };

  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label={label ?? "Report"}
        className="inline-flex items-center gap-1 p-1 text-muted-foreground/60 hover:text-destructive">
        <Flag size={11} />{label && <span className="text-[10px] font-mono">{label}</span>}
      </button>
      {open && createPortal(
        <div role="dialog" aria-label="Report" className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-3 pointer-events-auto" onClick={() => setOpen(false)}>
          <div className="w-full max-w-sm rounded-lg border border-border bg-card p-4 space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="font-display text-sm tracking-wider">REPORT</p>
              <button onClick={() => setOpen(false)} aria-label="Close" className="p-1 text-muted-foreground"><X size={14} /></button>
            </div>
            {REASONS.map((r) => (
              <button key={r} disabled={busy} onClick={() => report(r)}
                className="w-full text-left px-3 py-2 rounded border border-border text-sm font-body hover:border-primary/40 disabled:opacity-50">{r}</button>
            ))}
            {canBlock && (
              <button disabled={busy} onClick={block}
                className="w-full px-3 py-2 rounded border border-destructive/40 bg-destructive/10 text-destructive text-xs font-mono disabled:opacity-50">BLOCK THIS PERSON</button>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
