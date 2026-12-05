import { describe, expect, it } from "vitest";
import { describeAudit } from "@/modules/organizations/audit-format";

describe("describeAudit", () => {
  it("describes role changes with readable role names", () => {
    expect(describeAudit({ action: "member.role_changed", metadata: { from: "producer", to: "assistant_director" } })).toBe(
      "changed a member's role from Producer to Assistant Director",
    );
  });

  it("describes invitations and renames", () => {
    expect(describeAudit({ action: "invitation.created", metadata: { email: "bea@example.com", role: "screenwriter" } })).toBe("invited bea@example.com as Screenwriter");
    expect(describeAudit({ action: "org.renamed", metadata: { from: "A", to: "B" } })).toBe('renamed the organization from "A" to "B"');
  });

  it("does not crash on missing metadata or an unknown role", () => {
    expect(describeAudit({ action: "member.removed", metadata: {} })).toBe("removed a member (unknown role)");
    expect(describeAudit({ action: "member.role_changed", metadata: { from: "wizard", to: undefined } })).toContain("wizard");
  });

  it("falls back to the raw action key for events it does not know", () => {
    expect(describeAudit({ action: "something.new", metadata: {} })).toBe("something.new");
  });

  it("turns an action without its own wording into a sentence, and leaves anything else alone", () => {
    expect(describeAudit({ action: "storyboard.created", metadata: {} })).toBe("created a storyboard");
    expect(describeAudit({ action: "budget.line_updated", metadata: {} })).toBe("updated a budget line");
    expect(describeAudit({ action: "weird", metadata: {} })).toBe("weird");
    expect(describeAudit({ action: "a.b_c", metadata: {} })).toBe("a.b_c");
  });
});
