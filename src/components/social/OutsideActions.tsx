import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";

const CHANGED = "navi-outside-actions";

async function tools(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("navi-tools", { body });
  if (error || data?.error) {
    const detail = await (error as any)?.context?.json?.().catch(() => null);
    throw new Error(data?.error ?? detail?.error ?? "Couldn't reach outside apps");
  }
  return data;
}

/** Called by chat: stores the action for approval and reports it like any other result. */
export async function prepareOutsideTask(request: string) {
  try {
    await tools({ action: "plan", request, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    window.dispatchEvent(new Event(CHANGED));
    return { type: "outside_task", success: true, message: "Waiting for your approval below." };
  } catch (e: any) {
    return { type: "outside_task", success: false, message: e.message as string };
  }
}

interface Action { id: string; toolkit: string; arguments: Record<string, unknown>; summary: string }

export default function OutsideActions() {
  const { user } = useAuth();
  const [actions, setActions] = useState<Action[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await (supabase as any).from("composio_actions").select("id, toolkit, arguments, summary")
      .eq("status", "pending").gte("created_at", new Date(Date.now() - 86_400_000).toISOString())
      .order("created_at", { ascending: false }).limit(3);
    setActions(data ?? []);
  }, [user]);

  useEffect(() => {
    load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [load]);

  const act = async (id: string, action: "run" | "cancel") => {
    setBusy(id);
    setNote("");
    try {
      const out = await tools({ action, id });
      if (action === "run") setNote(out.ok ? "Done." : `It didn't go through: ${out.result}`);
    } catch (e: any) {
      setNote(e.message);
    }
    setBusy(null);
    load();
  };

  if (!actions.length && !note) return null;
  return (
    <div className="space-y-2 mb-2 max-h-64 overflow-y-auto">
      {actions.map((a) => (
        <div key={a.id} className="rounded border border-primary/30 bg-card p-3 space-y-2">
          <p className="text-[10px] font-mono text-primary">NEEDS YOUR OK // {a.toolkit.toUpperCase()}</p>
          <p className="text-xs font-body">{a.summary}</p>
          {Object.entries(a.arguments).map(([k, v]) => (
            <p key={k} className="text-[10px] font-mono text-muted-foreground whitespace-pre-wrap break-words">
              {k}: {typeof v === "string" ? v : JSON.stringify(v)}
            </p>
          ))}
          <div className="flex gap-2">
            <Button size="sm" disabled={busy !== null} onClick={() => act(a.id, "run")} className="text-[10px] font-mono">
              {busy === a.id ? "WORKING…" : "APPROVE"}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => act(a.id, "cancel")} className="text-[10px] font-mono">CANCEL</Button>
          </div>
        </div>
      ))}
      {note && <p className="text-[10px] font-mono text-muted-foreground">{note}</p>}
    </div>
  );
}
