import { describe, expect, it } from "vitest";
import {
  MAX_ATTENDEES,
  UNASSESSED,
  assembleMatches,
  blankAttendee,
  mapLimit,
  rankedCsv,
  cleanTags,
  normaliseMatch,
  pageText,
  parseAttendeeCsv,
  parseLinkedInUrl,
  readSaved,
  parseXHandle,
  rankMatches,
  splitTopConnections,
  tierForScore,
  type Match,
} from "@/lib/attendees";

const m = (name: string, score: number): Match => ({
  ...blankAttendee(name),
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
      {
        ...blankAttendee("Ada Lovelace"),
        title: "Engineer, Analytics",
        headline: "Engineer, Analytics",
        company: "Babbage & Co",
      },
    ]);
  });

  const PROFILE_CSV = `Name,Title / headline,Location,Interests,LinkedIn,Website,X,Instagram,Notes
Aarsh Sheth,ai engineer | manager of ai agents | gen ai | 13x hackathon winner | backend and distributed systems,"San Jose, California, United States","agents, AI/ML, infra/systems",https://www.linkedin.com/in/aarsheth,,https://x.com/NearlyExhausted,,Title from LinkedIn headline
Adi Singh,"Cofounder, Reason",San Francisco Bay Area,founder/startups,https://www.linkedin.com/in/adisinghlink,,,,Title from LinkedIn headline
`;

  it("builds a full profile from the title / headline format", () => {
    expect(parseAttendeeCsv(PROFILE_CSV)).toEqual([
      {
        name: "Aarsh Sheth",
        title:
          "ai engineer | manager of ai agents | gen ai | 13x hackathon winner | backend and distributed systems",
        headline:
          "ai engineer | manager of ai agents | gen ai | 13x hackathon winner | backend and distributed systems",
        company: "",
        location: "San Jose, California, United States",
        interests: "agents, AI/ML, infra/systems",
        linkedin: "https://www.linkedin.com/in/aarsheth",
        website: "",
        x: "https://x.com/NearlyExhausted",
        instagram: "",
        notes: "",
      },
      {
        name: "Adi Singh",
        title: "Cofounder, Reason",
        headline: "Cofounder, Reason",
        company: "",
        location: "San Francisco Bay Area",
        interests: "founder/startups",
        linkedin: "https://www.linkedin.com/in/adisinghlink",
        website: "",
        x: "",
        instagram: "",
        notes: "",
      },
    ]);
  });

  it("recognises column names whatever their case and alternative names", () => {
    const [p] = parseAttendeeCsv(
      "NAME,HEADLINE,City,Tags,Twitter,Site,INSTAGRAM\nAda,Engineer,London,design,https://twitter.com/ada,https://ada.dev,https://instagram.com/ada\n",
    );
    expect(p).toMatchObject({
      headline: "Engineer",
      title: "Engineer",
      location: "London",
      interests: "design",
      x: "https://twitter.com/ada",
      website: "https://ada.dev",
      instagram: "https://instagram.com/ada",
    });
  });

  it("accepts only http(s) links in the link columns", () => {
    const [p] = parseAttendeeCsv(
      "Name,LinkedIn,Website,X,Instagram\nAda,linkedin.com/in/ada,javascript:alert(1),@ada,ftp://insta\n",
    );
    expect(p).toMatchObject({ linkedin: "", website: "", x: "", instagram: "" });
  });

  it("keeps links and bookkeeping remarks out of the notes, but keeps real notes", () => {
    const [a, b, c] = parseAttendeeCsv(
      "Name,Notes,Portfolio,Email\nAda,Last name only an initial on Luma,https://ada.dev/work,a@b.c\nBo,Speaking on day two,,b@b.c\nCy,Title from LinkedIn headline,,\n",
    );
    expect(a?.notes).toBe("");
    expect(b?.notes).toBe("notes: Speaking on day two");
    expect(c?.notes).toBe("");
  });

  it("fits a 350-character headline", () => {
    const long = "x".repeat(350);
    expect(parseAttendeeCsv(`Name,Headline\nAda,${long}\n`)[0]?.headline).toBe(long);
  });
});

describe("interest tags", () => {
  it("keeps at most three tags and only ones from the fixed list", () => {
    expect(cleanTags(["agents", "blockchain", "AI/ML", "security", "design"])).toEqual([
      "agents",
      "AI/ML",
      "security",
    ]);
    expect(cleanTags([])).toEqual([]);
  });
});

describe("saved shortlists", () => {
  it("still reads a match saved before profiles had headline, location, interests and links", () => {
    const old = { name: "Ada", title: "Engineer", company: "Babbage", notes: "", score: 82, reason: "r", starter: "s" };
    expect(normaliseMatch(old)).toEqual({
      ...blankAttendee("Ada"),
      title: "Engineer",
      headline: "Engineer",
      company: "Babbage",
      score: 82,
      reason: "r",
      starter: "s",
    });
  });
});

describe("ranking everyone", () => {
  it("ranks up to 1000 people from one list", () => {
    expect(MAX_ATTENDEES).toBe(1000);
  });

  it("returns every person exactly once, with unassessed people kept at the bottom", () => {
    const people = Array.from({ length: 222 }, (_, i) => blankAttendee(`P${i}`));
    // The batch holding people 25-49 failed; everyone else got a score of at least 1.
    const assessments = people
      .map((_, id) => ({ id, score: 1 + (id % 90), reason: "ok", starter: "hi", tags: [] }))
      .filter((r) => r.id < 25 || r.id >= 50);
    const matches = assembleMatches(people, assessments);
    expect(matches).toHaveLength(222);
    expect(new Set(matches.map((m) => m.name)).size).toBe(222);
    const bottom = matches.slice(-25);
    expect(bottom.map((m) => m.name)).toEqual(people.slice(25, 50).map((p) => p.name));
    expect(bottom.every((m) => m.score === 0 && m.reason === UNASSESSED)).toBe(true);
  });

  it("breaks ties by original list order", () => {
    const people = ["a", "b", "c"].map((n) => blankAttendee(n));
    const matches = assembleMatches(
      people,
      [70, 90, 70].map((score, id) => ({ id, score, reason: "r", starter: "", tags: [] })),
    );
    expect(matches.map((m) => m.name)).toEqual(["b", "a", "c"]);
  });

  it("never runs more than the allowed number of batches at once, and keeps their order", async () => {
    let running = 0;
    let peak = 0;
    const out = await mapLimit(
      Array.from({ length: 40 }, (_, i) => i),
      6,
      async (i) => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 1));
        running--;
        return i * 2;
      },
    );
    expect(peak).toBe(6);
    expect(out).toEqual(Array.from({ length: 40 }, (_, i) => i * 2));
  });
});

describe("ranked list download", () => {
  it("has one row per person with rank 1 to N and the agreed columns", () => {
    const low: Match = { ...m("Low, Jr", 10), reason: 'Said "no"', company: "=cmd()" };
    const top: Match = {
      ...m("Top", 95),
      headline: "Founder",
      location: "Oslo",
      interests: "agents, AI/ML",
      starter: "Hi",
      linkedin: "https://www.linkedin.com/in/top",
    };
    expect(rankedCsv([low, top])).toBe(
      [
        "Rank,Score,Tier,Name,Headline,Company,Location,Interests,Why,Conversation starter,LinkedIn,Website,X,Instagram",
        'Top,Founder,,Oslo,"agents, AI/ML",,Hi,https://www.linkedin.com/in/top,,,'.replace(/^/, "1,95,Must meet,"),
        `2,10,No need to meet,"Low, Jr",,'=cmd(),,,"Said ""no""",,,,,`,
        "",
      ].join("\r\n"),
    );
  });
});

describe("saved shortlist shapes", () => {
  it("reads an older plain list with no user profile, and a newer one with it", () => {
    const person = { name: "Ada", title: "Engineer", score: 70, reason: "r", starter: "s" };
    expect(readSaved([person])).toMatchObject({ me: null, matches: [{ name: "Ada", headline: "Engineer" }] });
    const saved = readSaved({ me: { name: "Me", headline: "Founder", interests: "agents" }, people: [person] });
    expect(saved.me).toEqual({ ...blankAttendee("Me"), title: "Founder", headline: "Founder", interests: "agents" });
    expect(saved.matches).toHaveLength(1);
  });
});

describe("event page text", () => {
  it("keeps links to other sites next to the name and drops the page's own links", () => {
    const html =
      '<nav><a href="https://lu.ma/home">Home</a></nav><div>Ada Lovelace <a class="s" href="https://www.linkedin.com/in/ada?a=1&amp;b=2">in</a> <a href="/user/ada">profile</a><script>var x=1</script></div>';
    expect(pageText(html, "lu.ma")).toBe(
      "Home Ada Lovelace [link: https://www.linkedin.com/in/ada?a=1&b=2] in profile",
    );
    expect(pageText(html)).toBe("Home Ada Lovelace in profile");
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
