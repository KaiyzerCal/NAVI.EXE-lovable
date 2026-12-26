import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Circle, Trash2 } from "lucide-react";
import { usePartyMissions, type PartyMission } from "@/hooks/usePartyMissions";
import { useAuth } from "@/contexts/AuthContext";
import { useAppData } from "@/contexts/AppDataContext";
import type { PartyMember } from "@/hooks/useParty";

const REWARDS = [
  { xp: 50, label: "Small · 50 XP" },
  { xp: 100, label: "Solid · 100 XP" },
  { xp: 200, label: "Big · 200 XP" },
];

export default function PartyMissions({ partyId, members, isLeader }: { partyId: string; members: PartyMember[]; isLeader: boolean }) {
  const { user } = useAuth();
  const { refetchProfile } = useAppData();
  const { missions, addMission, checkIn, finishEarly, removeMission } = usePartyMissions(partyId, refetchProfile);
  const [title, setTitle] = useState("");
  const [xp, setXp] = useState(100);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try { await work(); } finally { setBusy(false); }
  };

  const active = missions.filter((m) => m.status === "active");
  const done = missions.filter((m) => m.status === "completed").slice(0, 3);

  const roster = (mission: PartyMission) => (
    <ul className="space-y-1">
      {members.map((member) => {
        const check = mission.checkins.find((c) => c.user_id === member.user_id);
        return (
          <li key={member.user_id} className="flex items-start gap-1.5 text-[11px] font-mono">
            {check ? <Check size={12} className="text-neon-green mt-0.5 shrink-0" /> : <Circle size={12} className="text-muted-foreground mt-0.5 shrink-0" />}
            <span className={check ? "text-foreground" : "text-muted-foreground"}>
              {member.display_name ?? "Operator"} &amp; {member.navi_name ?? "NAVI"}
              {check?.note ? <span className="text-muted-foreground"> — “{check.note}”</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-mono text-muted-foreground">SHARED MISSIONS</p>

      {members.length < 2 && (
        <p className="text-[10px] font-mono text-muted-foreground">Invite a friend to join. A shared mission needs at least two of you.</p>
      )}
      {active.length === 0 && members.length >= 2 && (
        <p className="text-[10px] font-mono text-muted-foreground">
          {isLeader ? "No mission yet. Set one below." : "No mission yet. Your party leader sets them."}
        </p>
      )}

      {active.map((mission) => {
        const mine = mission.checkins.some((c) => c.user_id === user?.id);
        return (
          <div key={mission.id} className="border border-primary/30 rounded p-3 space-y-2 bg-primary/5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-display font-bold text-foreground">{mission.title}</p>
                <p className="text-[10px] font-mono text-accent">+{mission.xp_reward} XP, 20 CP, 5 CC each</p>
              </div>
              {isLeader && (
                <button aria-label="Remove mission" onClick={() => run(() => removeMission(mission.id))} className="text-muted-foreground hover:text-destructive">
                  <Trash2 size={12} />
                </button>
              )}
            </div>
            {roster(mission)}
            {!mine && (
              <div className="flex gap-2">
                <input
                  value={notes[mission.id] ?? ""}
                  maxLength={280}
                  onChange={(e) => setNotes((n) => ({ ...n, [mission.id]: e.target.value }))}
                  placeholder="What did you do? (optional)"
                  className="flex-1 min-w-0 bg-muted border border-border rounded px-2 py-1.5 text-xs font-body text-foreground outline-none focus:border-primary/40"
                />
                <Button size="sm" disabled={busy} onClick={() => run(() => checkIn(mission.id, notes[mission.id] ?? ""))} className="text-[10px] font-mono shrink-0">
                  I DID MY PART
                </Button>
              </div>
            )}
            {isLeader && mission.checkins.length >= 2 && mission.checkins.length < members.length && (
              <Button variant="outline" size="sm" disabled={busy} onClick={() => run(() => finishEarly(mission.id))} className="text-[10px] font-mono">
                FINISH WITH THOSE CHECKED IN
              </Button>
            )}
          </div>
        );
      })}

      {isLeader && (
        <div className="border border-border rounded p-2 space-y-2 bg-muted/10">
          <input
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New mission, e.g. Work out three times this week"
            className="w-full bg-muted border border-border rounded px-2 py-1.5 text-xs font-body text-foreground outline-none focus:border-primary/40"
          />
          <div className="flex gap-2">
            <select value={xp} onChange={(e) => setXp(Number(e.target.value))} className="bg-muted border border-border rounded px-2 py-1 text-xs font-body text-foreground">
              {REWARDS.map((r) => <option key={r.xp} value={r.xp}>{r.label}</option>)}
            </select>
            <Button size="sm" disabled={busy || !title.trim()} onClick={() => run(async () => { if (await addMission(title, xp)) setTitle(""); })} className="text-[10px] font-mono">
              ADD MISSION
            </Button>
          </div>
        </div>
      )}

      {done.length > 0 && (
        <ul className="space-y-0.5">
          {done.map((m) => (
            <li key={m.id} className="text-[10px] font-mono text-muted-foreground">
              <Check size={10} className="inline text-neon-green mr-1" />{m.title} · {m.checkins.length} took part
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
