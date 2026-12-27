import { ReactNode, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

/** Asked once, before anything is sent to an AI provider. */
export default function AiConsentGate({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const [state, setState] = useState<"checking" | "needed" | "ok">("checking");

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("ai_consent_at" as any).eq("id", user.id).single()
      // If the check itself fails, don't lock people out of their own account.
      .then(({ data, error }) => setState(!error && !(data as any)?.ai_consent_at ? "needed" : "ok"));
  }, [user?.id]);

  const agree = async () => {
    const { error } = await supabase.from("profiles").update({ ai_consent_at: new Date().toISOString() } as any).eq("id", user!.id);
    if (error) return toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
    setState("ok");
  };

  if (state === "checking") return null;
  if (state === "ok") return <>{children}</>;
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 space-y-4">
        <h1 className="font-display text-lg tracking-wider">BEFORE NAVI WAKES UP</h1>
        <p className="text-sm font-body text-muted-foreground">
          Your Navi is an AI. To reply, plan missions and remember things, NAVI.EXE sends your chat messages, quests,
          journal entries, memories, uploaded files and anything you log about habits, health or money to AI providers: Lovable AI Gateway, OpenAI, Google, Groq and
          Anthropic. Navi can be wrong, so don't rely on it for medical, legal or money decisions.
        </p>
        <p className="text-sm font-body text-muted-foreground">
          If you use voice, replies are read by ElevenLabs or, when it isn't available, by your device or browser's own
          voice. Your device or browser also turns your speech into text. It may send the words or audio to its maker
          (such as Google, Apple or Microsoft) to do this.
        </p>
        <p className="text-sm font-body text-muted-foreground">
          Community rules: no harassment, hate, sexual content, threats or spam. If you feel someone is violating these
          rules, please report and/or block them.
        </p>
        <p className="text-xs font-mono text-muted-foreground">
          <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">Privacy Policy</a>{" · "}
          <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline">Terms</a>
        </p>
        <p className="text-xs font-body text-muted-foreground">
          Tapping I agree accepts the Terms and Privacy Policy and allows this AI processing.
        </p>
        <button onClick={agree} className="w-full py-3 rounded border border-primary/40 bg-primary/10 text-primary font-display text-sm tracking-wider">
          I AGREE
        </button>
        <button onClick={signOut} className="w-full py-1 text-[11px] font-mono text-muted-foreground">Not now (sign out)</button>
      </div>
    </div>
  );
}
