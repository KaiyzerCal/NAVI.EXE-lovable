import { GroupChat, TeamGoals } from "@/components/social/GroupChat";
import RaidCard from "@/components/standout/RaidCard";
import { toast } from "@/hooks/use-toast";
import { InvitePeople, MyInvites } from "@/components/social/GroupInvites";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import { useParty } from "@/hooks/useParty";
import PartyMissions from "@/components/PartyMissions";
import FriendsList from "@/components/FriendsList";
import DuoStreaks from "@/components/social/DuoStreaks";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Loader2, Users, Crown, LogOut, Trash2, Swords, Plus } from "lucide-react";
import OperatorProfileSheet from "@/components/OperatorProfileSheet";

export default function PartyPage() {
  const { party, members, openParties, loading, myRole, createParty, joinParty, leaveParty, disbandParty, kickMember } = useParty();
  const { user } = useAuth();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [maxMembers, setMaxMembers] = useState(4);
  const [actionLoading, setActionLoading] = useState(false);
  const [profileSheetUserId, setProfileSheetUserId] = useState<string | null>(null);
  const [profileSheetMemberId, setProfileSheetMemberId] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setActionLoading(true);
    await createParty({ name, max_members: maxMembers });
    setActionLoading(false);
    setShowCreate(false);
    setName("");
    setMaxMembers(4);
  };

  const handleJoin = async (id: string) => {
    if (party) {
      toast({ title: "Leave your current party first", description: "You can be in one party at a time." });
      return;
    }
    setActionLoading(true);
    await joinParty(id);
    setActionLoading(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="animate-spin text-primary" size={24} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="PARTY & FRIENDS" subtitle="// YOUR PEOPLE AND THEIR NAVIS" />

      <div className="space-y-4 mb-6 empty:hidden"><RaidCard /></div>

      <MyInvites kind="party" onJoin={handleJoin} />

      {/* MY PARTY */}
      <HudCard title="MY PARTY" icon={<Users size={14} />} glow className="mb-6">
        {!party ? (
          <div className="space-y-3">
            <p className="text-[10px] font-mono text-muted-foreground">No active party. Form or join one.</p>
            {!showCreate ? (
              <Button variant="outline" size="sm" onClick={() => setShowCreate(true)} className="text-[10px] font-mono">
                <Plus size={10} className="mr-1" /> CREATE PARTY
              </Button>
            ) : (
              <div className="space-y-2">
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Party name..."
                  className="w-full bg-muted border border-border rounded px-3 py-1.5 text-xs font-body text-foreground outline-none focus:border-primary/40" />
                <div className="flex items-center gap-2">
                  <label className="text-[10px] font-mono text-muted-foreground">MAX MEMBERS</label>
                  <select value={maxMembers} onChange={(e) => setMaxMembers(parseInt(e.target.value))}
                    className="bg-muted border border-border rounded px-2 py-1 text-xs font-body text-foreground outline-none">
                    {[2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleCreate} disabled={actionLoading || !name.trim()} className="text-[10px] font-mono">
                    {actionLoading ? <Loader2 className="animate-spin" size={12} /> : "FORM PARTY"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)} className="text-[10px] font-mono">CANCEL</Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-foreground">{party.name}</h3>
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                party.status === "open" ? "bg-neon-green/10 text-neon-green" : "bg-primary/10 text-primary"
              }`}>{party.status.toUpperCase()}</span>
            </div>

            {/* Members */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-mono text-muted-foreground">MEMBERS ({members.length}/{party.max_members})</p>
              {members.map(m => (
                <div key={m.id} className="flex items-center justify-between bg-muted/30 border border-border rounded px-3 py-2 hover:border-primary/30 transition-colors">
                  <button
                    onClick={() => { if (m.user_id !== user?.id) { setProfileSheetUserId(m.user_id); setProfileSheetMemberId(m.id); } }}
                    className="flex items-center gap-2 flex-1 min-w-0 text-left active:opacity-70 transition-opacity"
                  >
                    <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                      <span className="text-[10px] font-display font-bold text-primary">
                        {(m.display_name ?? "?")[0].toUpperCase()}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      {m.role === "leader" && <Crown size={10} className="text-accent shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-xs font-body truncate">{m.display_name || "Unknown"}</p>
                        <p className="text-[10px] font-mono text-muted-foreground">{m.navi_name} · LV{m.operator_level}</p>
                      </div>
                    </div>
                  </button>
                  {myRole === "leader" && m.role !== "leader" && (
                    <button onClick={() => kickMember(m.id)} className="text-muted-foreground hover:text-destructive transition-colors ml-2 shrink-0">
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <InvitePeople kind="party" groupId={party.id} isOwner={party.created_by === user?.id} memberIds={members.map(m => m.user_id)} />

            <PartyMissions partyId={party.id} members={members} isLeader={party.created_by === user?.id} />

            {/* Actions */}
            <div className="flex flex-wrap gap-2 pt-1">
              {myRole === "leader" && (
                <>
                  <Button variant="destructive" size="sm" onClick={async () => { setActionLoading(true); await disbandParty(); setActionLoading(false); }}
                    disabled={actionLoading} className="text-[10px] font-mono">
                    <Trash2 size={10} className="mr-1" /> DISBAND
                  </Button>
                </>
              )}
              {myRole !== "leader" && (
                <Button variant="outline" size="sm" onClick={async () => { setActionLoading(true); await leaveParty(); setActionLoading(false); }}
                  disabled={actionLoading} className="text-[10px] font-mono">
                  <LogOut size={10} className="mr-1" /> LEAVE
                </Button>
              )}
            </div>
          </div>
        )}
      </HudCard>

      {party && (
        <div className="space-y-4 mb-6">
          <GroupChat key={party.id} kind="party" groupId={party.id} />
          <TeamGoals key={`goals-${party.id}`} kind="party" groupId={party.id} />
        </div>
      )}

      {/* OPEN PARTIES */}
      {!party && (
        <HudCard title="OPEN PARTIES" icon={<Swords size={14} />} glow>
          {openParties.length === 0 ? (
            <p className="text-[10px] font-mono text-muted-foreground">No open parties available. Create one above.</p>
          ) : (
            <div className="space-y-2">
              {openParties.map(p => (
                <div key={p.id} className="flex items-center justify-between bg-muted/30 border border-border rounded px-3 py-2">
                  <div>
                    <p className="text-xs font-body font-semibold">{p.name}</p>
                    <p className="text-[10px] font-mono text-muted-foreground">
                      <Users size={9} className="inline mr-0.5" />{p.member_count}/{p.max_members} · Leader: {p.leader_name}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handleJoin(p.id)} disabled={actionLoading} className="text-[10px] font-mono">
                    JOIN
                  </Button>
                </div>
              ))}
            </div>
          )}
        </HudCard>
      )}

      <div className={party ? "" : "mt-6"}>
        <DuoStreaks />
        <FriendsList />
      </div>

      {/* Operator profile sheet — opens when tapping a party member */}
      {profileSheetUserId && (
        <OperatorProfileSheet
          operatorId={profileSheetUserId}
          isOpen
          onClose={() => { setProfileSheetUserId(null); setProfileSheetMemberId(null); }}
          isPartyLeader={myRole === "leader"}
          onRemoveFromParty={
            myRole === "leader" && profileSheetMemberId
              ? () => kickMember(profileSheetMemberId)
              : undefined
          }
        />
      )}
    </div>
  );
}
