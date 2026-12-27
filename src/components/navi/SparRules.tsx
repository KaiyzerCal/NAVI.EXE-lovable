/** The rules both sides agree to by accepting a spar. */
export default function SparRules() {
  return (
    <details className="text-[10px] font-mono text-muted-foreground">
      <summary className="cursor-pointer text-primary">RULES OF ENGAGEMENT</summary>
      <ol className="list-decimal pl-4 pt-1 space-y-0.5">
        <li>Each side gets three quests from what they already have going on, easy, medium and hard for them. Read them before you accept.</li>
        <li>The challenger picks 1 to 24 hours, counted from accepting. Only your three score: 100, 150 and 200 points.</li>
        <li>Tick only what you really did. It runs on your honor.</li>
        <li>Most points wins. On a tie, whoever got there first. Nothing done is a draw.</li>
        <li>One battle chip each. It counts only if you finish a quest.</li>
        <li>Stay safe. Decline or skip anything that isn't right for you.</li>
      </ol>
    </details>
  );
}
