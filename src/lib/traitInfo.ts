// Plain explanations for what a player card shows.
import { MBTI_CLASS_MAP } from "@/lib/classEvolution";
import { SUBCLASS_RULES } from "@/lib/subclassRules";

const LETTERS: Record<string, string> = {
  E: "gets energy from people", I: "gets energy from time alone",
  S: "focuses on facts and details", N: "focuses on ideas and patterns",
  T: "decides with logic", F: "decides with feelings and values",
  J: "likes a plan", P: "likes to stay flexible",
};

const CLASSES: Record<string, string> = {
  Technomancer: "builds with technology and systems", Guardian: "protects and supports others",
  Rogue: "moves fast and finds openings", Sage: "seeks knowledge and understanding",
  Sorcerer: "creates and imagines", Warrior: "meets challenges head on",
  Alchemist: "experiments and improves things", Healer: "cares for body and mind",
  Ranger: "explores and stays active", Assassin: "focuses sharply on one target at a time",
  Paladin: "leads by their values", Necromancer: "revives old projects and habits",
  Bard: "connects people and tells stories", Berserker: "goes all in",
};

const STATS: Record<string, string> = {
  "OPERATOR LV": "The player's own level. It rises with XP from real quests.",
  "NAVI LV": "Their Navi's level. It grows as they use Navi together.",
  "TOTAL XP": "All the experience points they've earned.",
  "STREAK": "Days in a row with at least one finished quest.",
  "QUESTS DONE": "How many quests they've finished.",
  "BOND AVG": "The average of affection, trust and loyalty between them and their Navi.",
  "PERCEPTION": "Earned by journaling and photo proofs. Higher Perception means more critical hits, which do double damage to the boss.",
  "LUCK": "Earned from long streaks and beaten bosses. Higher Luck means more loot drops of Codex when you finish a quest.",
  "MEMBER SINCE": "When they joined Navi.",
  "AFFECTION": "Grows when they show up in the app.",
  "TRUST": "Grows when they write in their journal.",
  "LOYALTY": "Grows when they finish quests.",
  "EVOLUTION PATH": "Five stages a character passes through as it levels up: Awakening, Ascending, Sovereign, Transcendent, Legendary.",
};

export function explainTrait(label: string, value?: string | number | null): string {
  if (label === "PERSONALITY") {
    const type = String(value ?? "").toUpperCase();
    const info = MBTI_CLASS_MAP[type];
    if (!info) return "A Myers-Briggs personality type, from a short quiz.";
    return `${type}, "${info.className}": ${type.split("").map((l) => LETTERS[l]).filter(Boolean).join(", ")}. From a short Myers-Briggs style quiz.`;
  }
  if (label === "CLASS") return `${value}: the play style they chose. ${CLASSES[String(value)] ? `A ${value} ${CLASSES[String(value)]}.` : ""}`.trim();
  if (label === "SUBCLASS") {
    const found = Object.values(SUBCLASS_RULES).flat().find((r) => r.subclass.toUpperCase() === String(value).toUpperCase());
    return found ? `${found.subclass}: ${found.desc}.` : "A specialty within their class. They haven't picked one yet.";
  }
  return STATS[label] ?? "";
}
