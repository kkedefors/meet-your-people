import { describe, expect, it } from "vitest";
import { parseAttendeeCsv, rankMatches, tierForScore, type Match } from "@/lib/attendees";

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
