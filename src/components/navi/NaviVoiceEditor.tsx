import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

const db = supabase as any;

/** The one personality a Navi uses everywhere. */
export default function NaviVoiceEditor() {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<{ voice: string; locked: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await db.from("navi_voice").select("voice, locked").eq("user_id", user.id).maybeSingle();
    setSaved(data);
    setText(data?.voice ?? "");
  }, [user]);
  useEffect(() => { load(); }, [load]);

  const save = async (value: string) => {
    setBusy(true);
    const { error } = await db.rpc("set_navi_voice", { p_voice: value });
    setBusy(false);
    if (error) return toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
    toast({ title: value ? "Saved" : "It will grow on its own again" });
    load();
  };

  return (
    <HudCard title="YOUR NAVI'S PERSONALITY" icon={<Sparkles size={14} />}>
      <div className="space-y-2">
        <p className="text-[10px] font-mono text-muted-foreground">
          Used in chat, hangouts and the diary. {saved?.locked ? "You wrote this one, so it stays as it is." : "It grows a little each week as you use the app."}
        </p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={400} rows={4} aria-label="Navi personality"
          placeholder="It appears after your next chat with your Navi, or write it yourself."
          className="w-full rounded border border-border bg-muted px-3 py-2 text-sm font-body text-foreground outline-none focus:border-primary/40" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy || !text.trim() || text.trim() === saved?.voice} onClick={() => save(text.trim())} className="text-[10px] font-mono">SAVE</Button>
          {saved?.locked && <Button variant="ghost" size="sm" disabled={busy} onClick={() => save("")} className="text-[10px] font-mono">LET IT GROW AGAIN</Button>}
        </div>
      </div>
    </HudCard>
  );
}
