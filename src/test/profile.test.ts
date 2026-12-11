import { describe, expect, it } from "vitest";
import { blankAttendee, type Attendee } from "@/lib/attendees";
import {
  addTags,
  formatUserProfile,
  listedProfileSchema,
  mergeProfile,
  profileCard,
  profileSchema,
} from "@/lib/profile";

const profile = {
  jobTitle: "Writer",
  company: "Independent",
  background: "I write about climate technology.",
  interests: "Clean energy",
  networkingGoals: "Find editors for my next feature.",
};

const row: Attendee = {
  ...blankAttendee("Adi Singh"),
  title: "Cofounder, Reason",
  headline: "Cofounder, Reason",
  company: "Reason",
  location: "San Francisco Bay Area",
  interests: "founder/startups",
  linkedin: "https://www.linkedin.com/in/adisinghlink",
  website: "https://reason.example.com",
  notes: "speaker",
};

describe("structured matching profile", () => {
  it.each(["jobTitle", "background", "networkingGoals"] as const)(
    "requires a nonblank %s when you are not on the list",
    (field) => {
      expect(profileSchema.safeParse({ ...profile, [field]: "   " }).success).toBe(false);
      const { [field]: _omitted, ...missing } = profile;
      expect(profileSchema.safeParse(missing).success).toBe(false);
    },
  );

  it("makes job title and background optional once you picked yourself from the list", () => {
    expect(listedProfileSchema.safeParse({ networkingGoals: "Meet investors" }).success).toBe(true);
    expect(listedProfileSchema.safeParse({ jobTitle: "", background: " ", networkingGoals: "Meet investors" }).success).toBe(true);
  });

  it("still requires networking goals when you picked yourself from the list", () => {
    expect(listedProfileSchema.safeParse({ jobTitle: "Writer", background: "x", networkingGoals: "  " }).success).toBe(false);
    expect(listedProfileSchema.safeParse({ jobTitle: "Writer", background: "x" }).success).toBe(false);
  });

  it.each([
    ["jobTitle", 160], ["company", 160], ["background", 600],
    ["interests", 400], ["networkingGoals", 600],
  ] as const)("limits %s to %i characters", (field, limit) => {
    for (const schema of [profileSchema, listedProfileSchema]) {
      expect(schema.safeParse({ ...profile, [field]: "a".repeat(limit) }).success).toBe(true);
      expect(schema.safeParse({ ...profile, [field]: "a".repeat(limit + 1) }).success).toBe(false);
    }
  });
});

describe("the user's own profile", () => {
  it("uses the picked row when nothing but goals is typed", () => {
    const me = mergeProfile(row, { networkingGoals: "Meet investors" });
    expect(me).toEqual({
      ...row,
      notes: "",
      background: "",
      networkingGoals: "Meet investors",
    });
  });

  it("lets typed fields override the picked row where both exist", () => {
    const me = mergeProfile(row, profile, "https://writer.example.com");
    expect(me).toMatchObject({
      name: "Adi Singh",
      headline: "Writer",
      title: "Writer",
      company: "Independent",
      interests: "Clean energy",
      website: "https://writer.example.com",
      location: "San Francisco Bay Area",
      linkedin: "https://www.linkedin.com/in/adisinghlink",
      background: "I write about climate technology.",
    });
  });

  it("builds the profile from the typed fields alone when you are not on the list", () => {
    const me = mergeProfile(null, profile);
    expect(me).toMatchObject({ name: "", headline: "Writer", company: "Independent", location: "", linkedin: "" });
  });

  it("adds tags without repeating an interest already there", () => {
    expect(addTags("", ["AI/ML", "agents"])).toBe("AI/ML, agents");
    expect(addTags("agents, robots", ["agents", "research"])).toBe("agents, robots, research");
  });

  it("formats the profile with the same labels as attendees, without links, skipping empty fields", () => {
    expect(formatUserProfile(mergeProfile(row, profile, "https://writer.example.com"))).toBe(
      "Name: Adi Singh\nHeadline: Writer\nCompany: Independent\nLocation: San Francisco Bay Area\nInterests: Clean energy\nBackground: I write about climate technology.\nNetworking goals: Find editors for my next feature.",
    );
    expect(formatUserProfile(mergeProfile(null, { jobTitle: "Writer", background: "b", networkingGoals: "g" }))).toBe(
      "Headline: Writer\nBackground: b\nNetworking goals: g",
    );
  });

  it("keeps background and goals out of the saved profile card", () => {
    const card = profileCard(mergeProfile(row, profile));
    expect(card).not.toHaveProperty("background");
    expect(card).not.toHaveProperty("networkingGoals");
    expect(card.headline).toBe("Writer");
  });
});
