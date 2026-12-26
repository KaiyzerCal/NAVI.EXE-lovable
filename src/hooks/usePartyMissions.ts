import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { removeStaleChannel } from "@/lib/realtimeChannel";

export interface MissionCheckin { mission_id: string; user_id: string; note: string; created_at: string }
export interface PartyMission {
  id: string;
  party_id: string;
  title: string;
  xp_reward: number;
  status: "active" | "completed";
  created_at: string;
  completed_at: string | null;
  checkins: MissionCheckin[];
}

// These tables are newer than the generated database types.
const db = supabase as any;

export function usePartyMissions(partyId: string | null, onReward?: () => void) {
  const { user } = useAuth();
  const [missions, setMissions] = useState<PartyMission[]>([]);

  const load = useCallback(async () => {
    if (!partyId) { setMissions([]); return; }
    const { data, error } = await db
      .from("party_missions")
      .select("*")
      .eq("party_id", partyId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) { console.error("[usePartyMissions] load:", error); return; }
    const rows = (data ?? []) as Omit<PartyMission, "checkins">[];
    const { data: checks } = rows.length
      ? await db.from("party_mission_checkins").select("*").in("mission_id", rows.map((m) => m.id))
      : { data: [] };
    setMissions(rows.map((m) => ({ ...m, checkins: ((checks ?? []) as MissionCheckin[]).filter((c) => c.mission_id === m.id) })));
  }, [partyId]);

  useEffect(() => { load(); }, [load]);

  // A partner's check-in should show up without a refresh.
  useEffect(() => {
    if (!partyId) return;
    const name = `party-missions-${partyId}`;
    removeStaleChannel(name);
    const channel = supabase
      .channel(name)
      .on("postgres_changes", { event: "*", schema: "public", table: "party_missions" }, () => { load(); onReward?.(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "party_mission_checkins" }, () => { load(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [partyId, load, onReward]);

  const fail = (title: string, message: string) => toast({ title, description: message, variant: "destructive" });

  const addMission = useCallback(async (title: string, xp: number) => {
    if (!partyId || !user) return false;
    const { error } = await db.from("party_missions").insert({ party_id: partyId, title: title.trim(), xp_reward: xp, created_by: user.id });
    if (error) { fail("Could not add the mission", error.message); return false; }
    await load();
    return true;
  }, [partyId, user, load]);

  const checkIn = useCallback(async (missionId: string, note: string) => {
    const { data: finished, error } = await db.rpc("check_in_party_mission", { p_mission_id: missionId, p_note: note });
    if (error) { fail("Check-in failed", error.message); return false; }
    toast({ title: finished ? "Mission complete!" : "Checked in", description: finished ? "Everyone who checked in was rewarded." : "Waiting on your party." });
    await load();
    if (finished) onReward?.();
    return true;
  }, [load, onReward]);

  const finishEarly = useCallback(async (missionId: string) => {
    const { error } = await db.rpc("finish_party_mission", { p_mission_id: missionId });
    if (error) { fail("Could not finish", error.message); return; }
    toast({ title: "Mission complete!", description: "Everyone who checked in was rewarded." });
    await load();
    onReward?.();
  }, [load, onReward]);

  const removeMission = useCallback(async (missionId: string) => {
    const { error } = await db.from("party_missions").delete().eq("id", missionId);
    if (error) { fail("Could not remove", error.message); return; }
    await load();
  }, [load]);

  return { missions, addMission, checkIn, finishEarly, removeMission };
}
