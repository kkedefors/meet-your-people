import { describe, expect, it } from "vitest";
import { formatProfile, profileSchema } from "@/lib/profile";

const profile = {
  jobTitle: "Writer",
  company: "Independent",
  background: "I write about climate technology.",
  interests: "Clean energy",
  networkingGoals: "Find editors for my next feature.",
};

describe("structured matching profile", () => {
  it.each(["jobTitle", "background", "networkingGoals"] as const)("requires a nonblank %s", (field) => {
    expect(profileSchema.safeParse({ ...profile, [field]: "   " }).success).toBe(false);
    const { [field]: _omitted, ...missing } = profile;
    expect(profileSchema.safeParse(missing).success).toBe(false);
  });

  it.each([
    ["jobTitle", 160], ["company", 160], ["background", 600],
    ["interests", 400], ["networkingGoals", 600],
  ] as const)("limits %s to %i characters", (field, limit) => {
    expect(profileSchema.safeParse({ ...profile, [field]: "a".repeat(limit) }).success).toBe(true);
    expect(profileSchema.safeParse({ ...profile, [field]: "a".repeat(limit + 1) }).success).toBe(false);
  });

  it("combines the five fields in labelled order", () => {
    expect(formatProfile(profileSchema.parse(profile))).toBe(
      "Job title: Writer\nCompany: Independent\nBackground: I write about climate technology.\nInterests: Clean energy\nNetworking goals: Find editors for my next feature.",
    );
  });

  it("accepts absent optional fields and skips empty optional fields", () => {
    const { company: _company, interests: _interests, ...required } = profile;
    expect(profileSchema.safeParse(required).success).toBe(true);
    expect(formatProfile(profileSchema.parse({ ...required, company: "  ", interests: "" }))).toBe(
      "Job title: Writer\nBackground: I write about climate technology.\nNetworking goals: Find editors for my next feature.",
    );
  });
});