import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Person { id: string; display_name: string | null; navi_name: string | null; character_class: string | null; operator_level: number | null }

export default function PeopleToMeet({ onOpen }: { onOpen: (id: string) => void }) {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    (supabase as any).rpc("people_to_meet").then(({ data }: any) => setPeople(data ?? []));
  }, []);
  if (!people.length) return null;
  return (
    <div className="space-y-2 mb-4">
      <p className="text-[10px] font-mono text-muted-foreground">PEOPLE TO MEET</p>
      {people.map((p) => (
        <button key={p.id} onClick={() => onOpen(p.id)} className="w-full text-left flex items-center justify-between bg-card border border-border rounded-lg px-3 py-2 hover:border-primary/40">
          <span className="text-xs font-body truncate">{p.display_name || "Operator"}</span>
          <span className="text-[10px] font-mono text-muted-foreground shrink-0">
            {p.navi_name || "NAVI"} · LVL {p.operator_level ?? 1}{p.character_class ? ` · ${p.character_class}` : ""}
          </span>
        </button>
      ))}
    </div>
  );
}
