export default function Trophies({ list }: { list: [string, boolean][] }) {
  return (
    <details className="rounded-lg border border-border p-3 font-mono text-xs">
      <summary className="cursor-pointer font-bold text-amber-200">TROPHIES {list.filter(([, got]) => got).length}/{list.length}</summary>
      <ul className="mt-2 space-y-1">
        {list.map(([name, got]) => <li key={name} className={got ? "text-amber-100" : "text-muted-foreground"}>{got ? "★" : "☆"} {name}</li>)}
      </ul>
    </details>
  );
}
