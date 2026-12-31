import { describe, expect, it } from "vitest";
import { runLine } from "@/lib/netRun";

const run = { program: "Snooze Worm", hp: 3, damage: 0, cleared: false, cleared_week: 0 };

describe("daily net run", () => {
  it("briefs in the morning and reacts at night", () => {
    expect(runLine(run, "Mavis", 8)).toContain("slipped in");
    expect(runLine(run, "Mavis", 21)).toContain("still loose");
    expect(runLine({ ...run, damage: 2 }, "Mavis", 21)).toContain("1 more hit before");
    expect(runLine({ ...run, damage: 3, cleared: true }, "Mavis", 21)).toContain("Deleted");
  });
});
