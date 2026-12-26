import { useState } from "react";
import { Volume2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import NaviAvatar from "@/components/navi/NaviAvatar";
import { toast } from "@/hooks/use-toast";
import { useElevenLabsTts } from "@/hooks/useElevenLabsTts";
import { NAVI_VOICES } from "@/lib/navi";
import { voiceFor, type WorldNavi } from "@/lib/navi";

const COLORS = ["#22d3ee", "#a78bfa", "#f472b6", "#f87171", "#fbbf24", "#4ade80", "#60a5fa", "#e2e8f0"];

export default function NaviStyleEditor({ me, onSaved }: { me: WorldNavi; onSaved: () => void }) {
  const [color, setColor] = useState(me.color);
  const [shape, setShape] = useState(me.shape);
  const [voice, setVoice] = useState(voiceFor(me.user_id, me.voice_id));
  const [saving, setSaving] = useState(false);
  const { speak } = useElevenLabsTts();

  const save = async () => {
    setSaving(true);
    const { error } = await (supabase as any)
      .from("navi_style")
      .upsert({ user_id: me.user_id, color, shape, voice_id: voice, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    setSaving(false);
    if (error) return toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
    toast({ title: "Saved" });
    onSaved();
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        {[0, 1, 2, 3, 4, 5].map((s) => (
          <button key={s} onClick={() => setShape(s)} aria-label={`Look ${s + 1}`} aria-pressed={s === shape}
            className={`rounded border p-1 ${s === shape ? "border-primary" : "border-border"}`}>
            <NaviAvatar color={color} shape={s} size={34} />
          </button>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap">
        {COLORS.map((c) => (
          <button key={c} onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={c === color}
            className={`w-7 h-7 rounded-full border-2 ${c === color ? "border-foreground" : "border-transparent"}`} style={{ background: c }} />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <select value={voice} onChange={(e) => setVoice(e.target.value)} aria-label="Voice"
          className="flex-1 min-w-0 bg-muted border border-border rounded px-2 py-1.5 text-xs font-body text-foreground">
          {NAVI_VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <Button variant="outline" size="sm" onClick={() => speak(`Hey, it's ${me.navi_name}. Ready for a mission?`, { voiceId: voice })}
          aria-label="Hear it"><Volume2 size={12} /></Button>
        <Button size="sm" onClick={save} disabled={saving} className="text-[10px] font-mono">SAVE</Button>
      </div>
    </div>
  );
}
