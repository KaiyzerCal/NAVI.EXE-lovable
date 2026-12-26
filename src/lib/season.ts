// Season 2 reward track. The amounts are paid by the claim_season_reward
// database function; a test keeps the two lists identical.
export const SEASON = 2;
export const SEASON_NAME = "SHARED PROTOCOL";
export const SEASON_END = new Date("2027-04-01T04:00:00Z"); // midnight Eastern, April 1
export const SEASON_END_LABEL = "March 31, 2027";
export const XP_PER_TIER = 100;
export const TOTAL_TIERS = 30;
export const SEASON_XP_CAP = XP_PER_TIER * TOTAL_TIERS;

export type RewardKind = "xp" | "codex" | "cali";

const KINDS: RewardKind[] = ["xp","codex","xp","codex","codex","xp","codex","xp","codex","cali","xp","codex","xp","codex","codex","xp","codex","xp","codex","cali","xp","codex","xp","codex","codex","xp","codex","xp","codex","cali"];
const AMOUNTS = [50,25,50,25,100,75,25,75,50,10,100,50,100,75,200,100,75,150,100,25,150,100,200,150,300,200,200,200,300,50];
const UNIT: Record<RewardKind, string> = { xp: "XP", codex: "CP", cali: "CC" };

export const SEASON_REWARDS = KINDS.map((kind, i) => ({
  tier: i + 1,
  kind,
  amount: AMOUNTS[i],
  name: `+${AMOUNTS[i]} ${UNIT[kind]}`,
}));

/** Tier reached from XP earned this season (1-30). */
export function seasonTier(seasonXp: number): number {
  return Math.min(TOTAL_TIERS, Math.floor(Math.max(0, seasonXp) / XP_PER_TIER) + 1);
}
