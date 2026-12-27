import { Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { Capacitor } from "@capacitor/core";

export default function EliteLock({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-2 text-[11px] font-mono text-muted-foreground">
      <Lock size={12} className="mt-0.5 shrink-0 text-secondary" />
      <span>
        {children} Elite ability.{" "}
        {!Capacitor.isNativePlatform() && <Link to="/upgrade" className="text-secondary hover:underline">See plans</Link>}
      </span>
    </p>
  );
}
