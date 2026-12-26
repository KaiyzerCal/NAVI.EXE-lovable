/** Navi's opening line, built from what the operator has actually done. */
export function greeting(s: { hour: number; name?: string | null; streak: number; open: number; doneToday: number }): string {
  const hello = s.hour < 5 ? "Still up" : s.hour < 12 ? "Good morning" : s.hour < 18 ? "Good afternoon" : "Good evening";
  const who = s.name ? `, ${s.name}` : "";
  const lead = `${hello}${who}.`;
  if (s.doneToday > 0 && s.open === 0) return `${lead} ${s.doneToday} done today. That's how you level up.`;
  if (s.doneToday > 0) return `${lead} ${s.doneToday} down, ${s.open} to go.`;
  if (s.open > 0 && s.streak > 0 && s.hour >= 18) return `${lead} Finish one mission and your ${s.streak}-day streak lives.`;
  if (s.open > 0) return `${lead} ${s.open} mission${s.open === 1 ? "" : "s"} waiting. Which one first?`;
  if (s.streak > 0) return `${lead} Day ${s.streak + 1} of your streak is open. What's the mission?`;
  return `${lead} Pick one thing you want done today and we'll make it a mission.`;
}
