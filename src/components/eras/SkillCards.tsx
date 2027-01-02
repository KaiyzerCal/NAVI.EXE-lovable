import { CARD_TEXT, Card, cardsFrom } from "@/lib/deck";
import { useAppData } from "@/contexts/AppDataContext";

const TINT: Record<Card["kind"], string> = { strike: "era-flame", mend: "era-growth", ward: "era-flow" };

/** Your real skills, as cards. Each can be played once a fight. */
export default function SkillCards({ used, onPlay }: { used: string[]; onPlay: (c: Card) => void }) {
  const { skills } = useAppData();
  const cards = cardsFrom(skills);
  if (!cards.length) return <p className="text-xs text-muted-foreground">Add skills in the Skills tab and they become battle cards here.</p>;
  return (
    <div className="grid grid-cols-3 gap-2" aria-label="Skill cards">
      {cards.map((c) => (
        <button key={c.name} type="button" disabled={used.includes(c.name)} onClick={() => onPlay(c)}
          className={`era-card ${TINT[c.kind]} min-h-[5rem] rounded-lg border-4 border-double border-amber-200 p-1 text-center text-cyan-50 disabled:opacity-40`}>
          <b className="block truncate text-sm">{c.name}</b>
          <span className="block text-xs">Lv{c.level}</span>
          <span className="block text-xs text-muted-foreground">{used.includes(c.name) ? "Used" : CARD_TEXT[c.kind]}</span>
        </button>
      ))}
    </div>
  );
}
