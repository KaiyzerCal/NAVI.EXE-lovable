import { supabase } from "@/integrations/supabase/client";
import { VOICE_CATALOG } from "@/lib/voiceCatalog";

// Only voices that work without extra setup.
export const NAVI_VOICES = VOICE_CATALOG.filter((v) => v.provider === "browser" || v.provider === "elevenlabs");
const FREE_VOICES = NAVI_VOICES.filter((v) => v.provider === "browser");

export interface WorldNavi {
  user_id: string;
  navi_name: string;
  operator: string | null;
  level: number;
  streak: number;
  quests_today: number;
  quests_recent: number;
  sparring: boolean;
  color: string;
  shape: number;
  voice_id: string | null;
  talks: number;
  joke: string;
}
export interface NaviEvent { user_id: string; body: string; created_at: string }
export interface Spar {
  id: string;
  challenger: string;
  opponent: string;
  status: "pending" | "active" | "done";
  hours: number;
  ends_at: string | null;
  challenger_score: number;
  opponent_score: number;
  winner: string | null;
}
export interface NaviWorld { navis: WorldNavi[]; events: NaviEvent[]; spars: Spar[] }

export type Place = "ARENA" | "DOJO" | "PLAZA" | "LIBRARY" | "HOME";
export interface Mood { label: string; face: "happy" | "fired" | "calm" | "sleepy"; place: Place; doing: string }

/** Mood follows what the operator has really been doing. */
export function moodOf(n: Pick<WorldNavi, "sparring" | "quests_today" | "quests_recent" | "streak">): Mood {
  if (n.sparring) return { label: "FIRED UP", face: "fired", place: "ARENA", doing: "in a sparring match" };
  if (n.quests_today >= 3) return { label: "PUMPED", face: "happy", place: "DOJO", doing: "training hard" };
  if (n.quests_today >= 1) return { label: "PROUD", face: "happy", place: "PLAZA", doing: "showing off today's progress" };
  if (n.streak >= 7) return { label: "FOCUSED", face: "calm", place: "LIBRARY", doing: "studying up" };
  if (n.quests_recent === 0) return { label: "RESTING", face: "sleepy", place: "HOME", doing: "waiting for the next mission" };
  return { label: "CHILL", face: "calm", place: "PLAZA", doing: "hanging around" };
}

export const bondName = (talks: number) =>
  talks >= 20 ? "PARTNERS" : talks >= 8 ? "CLOSE FRIENDS" : talks >= 3 ? "ALLIES" : talks >= 1 ? "NEW ACQUAINTANCES" : "NOT MET YET";

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** The chosen voice, or a steady one of its own. */
export const voiceFor = (userId: string, chosen?: string | null) =>
  chosen || FREE_VOICES[hash(userId) % FREE_VOICES.length].id;

/** Asks the Navis to talk now if something has happened. Quietly does nothing otherwise. */
export async function wakeNavis(): Promise<number> {
  try {
    const { data } = await supabase.functions.invoke("navi-agent-runner", { body: { direct_action: "wake_navis" } });
    return data?.talked ?? 0;
  } catch {
    return 0;
  }
}
