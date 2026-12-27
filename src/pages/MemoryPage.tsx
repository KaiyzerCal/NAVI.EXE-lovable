import { useCallback, useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import { toast } from "@/hooks/use-toast";

const db = supabase as any;
type Item = { key: string; match: Record<string, string>; text: string; tag: string };

const SECTIONS = [
  { table: "navi_core_memory", title: "FACTS AND MEMORIES", note: "What Navi has picked up from your chats and activity. You can correct or delete any of it.", editable: true,
    select: "id, content, memory_type", order: "created_at",
    item: (r: any): Item => ({ key: r.id, match: { id: r.id }, text: r.content, tag: r.memory_type ?? "" }) },
  { table: "navi_diary", title: "NAVI'S DIARY", note: "Private entries only you can read.", editable: false,
    select: "day, content", order: "day",
    item: (r: any): Item => ({ key: r.day, match: { day: r.day }, text: r.content, tag: r.day }) },
  { table: "navi_hangout_memories", title: "FROM HANGOUTS", note: "What your Navi remembers from talking with other Navis.", editable: false,
    select: "id, content, created_at", order: "created_at",
    item: (r: any): Item => ({ key: r.id, match: { id: r.id }, text: r.content, tag: new Date(r.created_at).toLocaleDateString() }) },
];

function Section({ section, userId }: { section: (typeof SECTIONS)[number]; userId: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [editing, setEditing] = useState<{ key: string; text: string } | null>(null);
  const load = useCallback(async () => {
    const { data } = await db.from(section.table).select(section.select).eq("user_id", userId).order(section.order, { ascending: false }).limit(100);
    setItems((data ?? []).map(section.item));
  }, [section, userId]);
  useEffect(() => { load(); }, [load]);

  const change = async (item: Item, text: string | null) => {
    let query = text === null ? db.from(section.table).delete() : db.from(section.table).update({ content: text, embedding: null });
    query = query.eq("user_id", userId);
    for (const [k, v] of Object.entries(item.match)) query = query.eq(k, v);
    const { data, error } = await query.select();
    if (error || !data?.length) return toast({ title: "Couldn't change that", description: error?.message, variant: "destructive" });
    setEditing(null);
    load();
  };

  return (
    <HudCard title={section.title} className="mb-4">
      <p className="text-[10px] font-mono text-muted-foreground mb-2">{section.note}</p>
      {!items && <Loader2 size={14} className="animate-spin text-primary" />}
      {items?.length === 0 && <p className="text-xs font-body text-muted-foreground">Nothing yet.</p>}
      {items?.map((item) => (
        <div key={item.key} className="flex items-start gap-2 py-2 border-b border-border/40 last:border-0">
          {editing?.key === item.key ? (
            <div className="flex-1 space-y-2">
              <textarea value={editing.text} onChange={(e) => setEditing({ key: item.key, text: e.target.value })} maxLength={1000} rows={3}
                className="w-full rounded border border-border bg-background px-2 py-1 text-sm font-body" />
              <button disabled={!editing.text.trim()} onClick={() => change(item, editing.text.trim())} className="mr-3 text-[10px] font-mono text-primary">SAVE</button>
              <button onClick={() => setEditing(null)} className="text-[10px] font-mono text-muted-foreground">CANCEL</button>
            </div>
          ) : (
            <>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-body break-words">{item.text}</p>
                <p className="text-[10px] font-mono text-muted-foreground">{item.tag}</p>
              </div>
              {section.editable && <button onClick={() => setEditing({ key: item.key, text: item.text })} className="text-[10px] font-mono text-primary">EDIT</button>}
              <button aria-label="Delete memory" onClick={() => change(item, null)} className="text-muted-foreground hover:text-destructive"><Trash2 size={13} /></button>
            </>
          )}
        </div>
      ))}
    </HudCard>
  );
}

export default function MemoryPage() {
  const { user } = useAuth();
  return (
    <div>
      <PageHeader title="WHAT NAVI KNOWS" subtitle="// YOUR MEMORY, YOUR CONTROL" />
      <p className="text-xs font-body text-muted-foreground mb-4">
        Your Navi card, the only part friends' Navis see, is edited on the Navi Hangout page. Your quests and journal live on their own pages.
      </p>
      {user && SECTIONS.map((s) => <Section key={s.table} section={s} userId={user.id} />)}
    </div>
  );
}
