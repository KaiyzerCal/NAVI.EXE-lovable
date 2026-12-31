export interface NetRun { program: string; hp: number; damage: number; cleared: boolean; cleared_week: number }

/** What the Navi says about today's fight: a morning briefing, then an evening reaction. */
export function runLine(run: NetRun, navi: string, hour: number): string {
  const left = run.hp - run.damage;
  if (run.cleared) return `${navi}: Deleted. That was your real work hitting it. 1 build material is yours.`;
  if (hour >= 18) {
    return run.damage > 0
      ? `${navi}: It's hurt. ${left} more hit${left === 1 ? "" : "s"} before midnight and it's gone.`
      : `${navi}: It's still loose. One small quest tonight counts.`;
  }
  return run.damage > 0
    ? `${navi}: Good hit. ${left} to go.`
    : `${navi}: A rogue program slipped in. Each quest you finish hits it; main quests hit twice.`;
}
