import { useEffect, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAppData } from "@/contexts/AppDataContext";
import HudCard from "@/components/HudCard";
import { toast } from "@/hooks/use-toast";
import { canUse, POWERS, type Idea, type Power } from "@/lib/powers";

export default function Powers({ level }: { level: number }) {
  const { profile, createQuest } = useAppData();
  const [admin, setAdmin] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const { user } = useAuth();
  useEffect(() => {
    if (user) (supabase as any).rpc("is_admin", { _user_id: user.id }).then(({ data }: any) => setAdmin(data === true));
  }, [user]);
  const elite = (profile as any).subscription_tier === "elite";

  const run = async (p: Power) => {
    setBusy(true); setText(""); setIdeas([]);
    const { data, error } = await supabase.functions.invoke("navi-powers", {
      body: { power: p.id, input, today: new Date().toLocaleDateString("en-CA") },
    });
    setBusy(false);
    if (error) {
      const detail = await (error as any).context?.json?.().catch(() => null);
      toast({ title: "Couldn't do that", description: detail?.error ?? "Try again in a minute.", variant: "destructive" });
      return;
    }
    setText(data?.text ?? ""); setIdeas(data?.quests ?? []);
  };

  const pick = (p: Power) => {
    setOpen(open === p.id ? null : p.id);
    setInput(""); setText(""); setIdeas([]);
    if (open !== p.id && !p.input) run(p);
  };

  const add = async (idea: Idea) => {
    const made = await createQuest({ name: idea.name, description: idea.description, type: "Side", total: 1, xp_reward: 50 });
    if (made) setIdeas((list) => list.filter((i) => i !== idea));
  };

  const copy = () => navigator.clipboard.writeText(text).then(() => toast({ title: "Copied" }));

  return (
    <HudCard title="POWERS" glow>
      {POWERS.map((p) => {
        const usable = canUse(p, level, elite, admin);
        return (
          <div key={p.id} className="py-2 border-b border-border last:border-0">
            <div className="flex items-center gap-2">
              <div className={`flex-1 ${usable ? "" : "opacity-50"}`}>
                <p className="text-sm font-body">{p.name}</p>
                <p className="text-[10px] font-mono text-muted-foreground">{p.text}</p>
              </div>
              {usable ? (
                <button onClick={() => pick(p)} disabled={busy} aria-expanded={open === p.id} className="px-3 py-1.5 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-40">USE</button>
              ) : (
                <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground"><Lock size={11} /> LV {p.level}</span>
              )}
            </div>
            {open === p.id && (
              <div className="mt-2 space-y-2">
                {p.input && (
                  <form onSubmit={(e) => { e.preventDefault(); run(p); }} className="flex gap-2">
                    <input aria-label={p.input} placeholder={p.input} value={input} onChange={(e) => setInput(e.target.value)} maxLength={600} className="flex-1 min-w-0 bg-muted border border-border rounded px-2 py-2 text-sm font-body outline-none" />
                    <button type="submit" disabled={busy || input.trim().length < 3} className="px-3 rounded border border-primary/30 text-primary text-[10px] font-mono disabled:opacity-40">GO</button>
                  </form>
                )}
                {busy && <Loader2 size={16} className="animate-spin text-primary" />}
                {text && (
                  <div className="rounded border border-border bg-muted/30 p-3">
                    <p className="text-xs font-body whitespace-pre-wrap break-words">{text}</p>
                    <button onClick={copy} className="mt-2 text-[10px] font-mono text-primary underline">Copy</button>
                  </div>
                )}
                {ideas.map((i) => (
                  <div key={i.name} className="flex items-start gap-2 rounded border border-border bg-muted/30 p-2">
                    <div className="flex-1">
                      <p className="text-sm font-body">{i.name}</p>
                      <p className="text-[10px] font-mono text-muted-foreground">{i.description}</p>
                    </div>
                    <button onClick={() => add(i)} className="text-[10px] font-mono text-primary underline">Add quest</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </HudCard>
  );
}
