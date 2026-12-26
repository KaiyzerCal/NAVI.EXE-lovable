import { describe, expect, it, beforeEach } from "vitest";
import { greeting } from "@/lib/greeting";
import { captureInvite, pendingInvite, clearInvite, inviteLink } from "@/lib/invite";

const ID = "00000000-0000-4000-8000-00000000000a";

describe("greeting", () => {
  const base = { hour: 9, name: "Cal", streak: 0, open: 0, doneToday: 0 };
  it("invites a first mission", () => expect(greeting(base)).toContain("Good morning, Cal. Pick one thing"));
  it("warns about the streak in the evening", () => expect(greeting({ ...base, hour: 20, streak: 4, open: 2 })).toContain("4-day streak"));
  it("celebrates a cleared day", () => expect(greeting({ ...base, doneToday: 3 })).toContain("3 done today"));
});

describe("invite", () => {
  beforeEach(() => localStorage.clear());
  it("round-trips a link", () => {
    captureInvite(new URL(inviteLink(ID)).search);
    expect(pendingInvite()).toBe(ID);
    clearInvite();
    expect(pendingInvite()).toBeNull();
  });
  it("ignores junk", () => {
    captureInvite("?invite=<script>");
    expect(pendingInvite()).toBeNull();
    expect(pendingInvite({ invited_by: "nope" })).toBeNull();
  });
});
