import { useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

/** Reached from the emailed reset link, which signs the person in first. */
export default function ResetPasswordPage() {
  const { user, loading, endRecovery } = useAuth();
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const leave = () => {
    endRecovery();
    window.location.replace("/");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      toast({ title: "Password not changed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Password changed" });
    leave();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md bg-card border border-border rounded p-6 space-y-4">
        <h1 className="font-display text-lg text-foreground tracking-wider">NEW PASSWORD</h1>
        {loading ? (
          <Loader2 className="animate-spin text-primary" size={20} />
        ) : !user ? (
          <p className="text-sm font-body text-muted-foreground">
            This link has expired or was already used. <button onClick={leave} className="text-primary underline">Back to sign in</button> to request another.
          </p>
        ) : (
          <form onSubmit={save} className="space-y-3">
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
              aria-label="New password" placeholder="At least 6 characters" autoComplete="new-password"
              className="w-full bg-muted/50 border border-border rounded px-3 py-2 text-sm font-body text-foreground outline-none focus:border-primary/50" />
            <button type="submit" disabled={saving} className="w-full py-2.5 rounded bg-primary/10 border border-primary/30 text-primary font-display text-sm tracking-wider disabled:opacity-50">
              {saving ? "SAVING..." : "SAVE PASSWORD"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
