import { describe, expect, it } from "vitest";
import { DESIGN_FIELDS, oasisMessages, oasisOutput, type OasisContext } from "../../supabase/functions/_shared/oasisPrompt";

const full = Object.fromEntries(DESIGN_FIELDS.map((f) => [f, `the ${f}`]));
const base: OasisContext = { job: "turn", navi_name: "Mavis", personality: "You are calm.", partner_name: "Cronus", designs: [], messages: [], can_accept: false, rejected: null };

describe("what the Oasis AI is told", () => {
  it("uses only the listed Oasis fields, even if more arrives", () => {
    const extra = { ...base, user_id: "PRIVATE-ID", journal: "PRIVATE-JOURNAL", operator: "PRIVATE-NAME" } as OasisContext;
    const sent = JSON.stringify(oasisMessages(extra));
    expect(sent).not.toContain("PRIVATE");
    expect(sent).toContain("You are calm.");
    expect(sent).toContain("Cronus");
  });
});

describe("what a Navi's answer may save", () => {
  it("takes a complete design and drops anything else", () => {
    expect(oasisOutput({ ...base, job: "design" }, { design: { ...full, secret: "x" } })).toEqual({ design: full });
    expect(oasisOutput({ ...base, job: "design" }, { design: { look: "tall" } })).toBeNull();
  });
  it("cannot accept when nothing is on offer", () => {
    expect(oasisOutput(base, { text: "yes", decision: "accept" })).toBeNull();
    expect(oasisOutput({ ...base, can_accept: true }, { text: "yes", decision: "accept", design: full })).toEqual({ text: "yes", decision: "accept" });
  });
  it("needs a full Beacon with an offer", () => {
    expect(oasisOutput(base, { text: "how about this", decision: "counter", design: full })?.decision).toBe("propose");
    expect(oasisOutput(base, { text: "how about this", decision: "propose" })).toBeNull();
    expect(oasisOutput(base, { decision: "propose", design: full })).toBeNull();
  });
});

import { oasisOutput as out } from "../../supabase/functions/_shared/oasisPrompt";

describe("Accept this offer", () => {
  it("saves only an acceptance when the owner asked to accept", () => {
    const c: any = { job: "turn", can_accept: true, accept_only: true, messages: [{}] };
    expect(out(c, { text: "Yes.", decision: "accept" })).toEqual({ text: "Yes.", decision: "accept" });
    expect(out(c, { text: "No, try this.", decision: "counter", design: {} })).toBeNull();
  });
});
