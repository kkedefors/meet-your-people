import { describe, expect, it } from "vitest";
import {
  parseAttendeeCsv,
  parseLinkedInUrl,
  parseXHandle,
  rankMatches,
  splitTopConnections,
  tierForScore,
  type Match,
} from "@/lib/attendees";

const m = (name: string, score: number): Match => ({
  name,
  title: "",
  company: "",
  notes: "",
  score,
  reason: "",
  starter: "",
});

describe("ranking", () => {
  it("orders people from best match to no need to meet", () => {
    const ranked = rankMatches([m("low", 10), m("top", 95), m("mid", 60)]);
    expect(ranked.map((x) => x.name)).toEqual(["top", "mid", "low"]);
    expect(tierForScore(95)).toBe("must");
    expect(tierForScore(10)).toBe("skip");
  });
});

describe("attendee CSV", () => {
  it("reads name, job title and company and drops contact details", () => {
    const csv =
      'First Name,Last Name,Job Title,Company,Email\nAda,Lovelace,"Engineer, Analytics","Babbage & Co",ada@example.com\n';
    expect(parseAttendeeCsv(csv)).toEqual([
      { name: "Ada Lovelace", title: "Engineer, Analytics", company: "Babbage & Co", notes: "" },
    ]);
  });
});

describe("profile links", () => {
  it("accepts an X handle or link and a LinkedIn profile link", () => {
    expect(parseXHandle("@ada_l")).toBe("ada_l");
    expect(parseXHandle("https://x.com/ada_l?s=20")).toBe("ada_l");
    expect(parseXHandle("not a handle!")).toBeNull();
    expect(parseLinkedInUrl("linkedin.com/in/ada-lovelace/")).toBe(
      "https://www.linkedin.com/in/ada-lovelace",
    );
    expect(parseLinkedInUrl("https://example.com/ada")).toBeNull();
  });
});

describe("best connections", () => {
  it("picks the five best connections and leaves the rest ranked", () => {
    const people = [30, 90, 50, 70, 10, 80, 60].map((score) => m(`p${score}`, score));
    const { top, rest } = splitTopConnections(people);
    expect(top.map((x) => x.score)).toEqual([90, 80, 70, 60, 50]);
    expect(rest.map((x) => x.score)).toEqual([30, 10]);
  });
});
