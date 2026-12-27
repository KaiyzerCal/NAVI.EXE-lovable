/** Finishing a quest or writing a journal entry already pays XP, so a matching "award XP" would pay twice. */
export function withoutDoubleXp<T extends { type: string; params?: any }>(actions: T[]): T[] {
  const paysItself = actions.some((a) =>
    ["complete_quest", "complete_quest_by_name", "create_journal"].includes(a.type) ||
    (a.type === "update_quest" && a.params?.completed === true));
  return paysItself ? actions.filter((a) => a.type !== "award_xp" && a.type !== "apply_xp") : actions;
}
