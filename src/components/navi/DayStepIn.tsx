import { useSearchParams } from "react-router-dom";
import RemindButton from "@/components/navi/RemindButton";
import HudCard from "@/components/HudCard";

/** Shown when you tap Navi's mid-afternoon nudge. */
export default function DayStepIn() {
  const [params] = useSearchParams();
  if (params.get("remind") !== "day") return null;
  const seven = new Date();
  seven.setHours(19, 0, 0, 0);
  const at = seven.getTime() > Date.now() ? seven : new Date(Date.now() + 60 * 60 * 1000);
  return (
    <HudCard title="STILL TIME TODAY">
      <div className="flex items-center gap-3">
        <p className="flex-1 text-xs font-body">Want a nudge for your habits later?</p>
        <RemindButton text="Finish today's habits" at={at} label={at === seven ? "REMIND ME AT 7 PM" : "REMIND ME IN AN HOUR"} />
      </div>
    </HudCard>
  );
}
