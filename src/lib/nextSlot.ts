/** The next good time to try again: this evening if it's early, otherwise tomorrow morning. */
export function nextSlot(now: Date): { at: Date; label: string } {
  const at = new Date(now);
  if (now.getHours() < 16) {
    at.setHours(18, 0, 0, 0);
    return { at, label: "TONIGHT 6 PM" };
  }
  at.setDate(at.getDate() + 1);
  at.setHours(9, 0, 0, 0);
  return { at, label: "TOMORROW 9 AM" };
}
