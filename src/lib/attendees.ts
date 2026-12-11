// Client-safe attendee types, CSV parsing and ranking rules.

export type Attendee = {
  name: string;
  /** Same text as the headline (kept for older saved lists). */
  title: string;
  company: string;
  notes: string;
  headline: string;
  location: string;
  /** Comma-separated interests, from the file or tagged by the AI. */
  interests: string;
  linkedin: string;
  website: string;
  x: string;
  instagram: string;
};

export const HEADLINE_MAX = 400;
export const NOTES_MAX = 600;
export const LINK_MAX = 500;

/** The only tags the AI may assign to a person with no interests listed. */
export const INTEREST_TAGS = [
  "AI/ML",
  "founder/startups",
  "student",
  "infra/systems",
  "agents",
  "research",
  "fintech/crypto",
  "design",
  "devrel/community",
  "VC/investing",
  "physical AI/robotics",
  "security",
] as const;

export function blankAttendee(name: string): Attendee {
  return {
    name,
    title: "",
    company: "",
    notes: "",
    headline: "",
    location: "",
    interests: "",
    linkedin: "",
    website: "",
    x: "",
    instagram: "",
  };
}

/** Keeps a value only when it is an http(s) link; anything else becomes "". */
export function safeLink(input: string): string {
  const v = input.trim();
  if (v.length > LINK_MAX || !/^https?:\/\//i.test(v) || /\s/.test(v)) return "";
  try {
    new URL(v);
    return v;
  } catch {
    return "";
  }
}

/** Keeps at most three tags, and only ones from the fixed list. */
export function cleanTags(tags: readonly string[]): string[] {
  const allowed = new Map<string, string>(INTEREST_TAGS.map((t) => [t.toLowerCase(), t]));
  const out: string[] = [];
  for (const t of tags) {
    const hit = allowed.get(t.trim().toLowerCase());
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.slice(0, 3);
}

export function splitInterests(interests: string): string[] {
  return interests
    .split(/[,;]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function stripUrls(text: string): string {
  return text.replace(/https?:\/\/\S+/gi, " ").replace(/\s+/g, " ").trim();
}

export type Tier = "must" | "worth" | "maybe" | "skip";

export type Match = Attendee & {
  score: number;
  reason: string;
  starter: string;
};

const record = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

/** Reads a saved person, filling in fields that older saved lists don't have. */
export function normaliseAttendee(raw: unknown): Attendee {
  const r = record(raw);
  const s = (k: string) => {
    const v = r[k];
    return typeof v === "string" ? v : "";
  };
  return {
    name: s("name"),
    title: s("title") || s("headline"),
    company: s("company"),
    notes: s("notes"),
    headline: s("headline") || s("title"),
    location: s("location"),
    interests: s("interests"),
    linkedin: safeLink(s("linkedin")),
    website: safeLink(s("website")),
    x: safeLink(s("x")),
    instagram: safeLink(s("instagram")),
  };
}

export function normaliseMatch(raw: unknown): Match {
  const r = record(raw);
  const score = r["score"];
  const s = (k: string) => {
    const v = r[k];
    return typeof v === "string" ? v : "";
  };
  return {
    ...normaliseAttendee(raw),
    score: typeof score === "number" ? score : 0,
    reason: s("reason"),
    starter: s("starter"),
  };
}

/** A saved shortlist is either the older plain list of matches, or { me, people }. */
export function readSaved(json: unknown): { me: Attendee | null; matches: Match[] } {
  if (Array.isArray(json)) return { me: null, matches: json.map(normaliseMatch) };
  const r = record(json);
  const people = r["people"];
  return {
    me: r["me"] && typeof r["me"] === "object" ? normaliseAttendee(r["me"]) : null,
    matches: Array.isArray(people) ? people.map(normaliseMatch) : [],
  };
}

export type MatchRun = {
  source: string;
  total: number;
  analysed: number;
  matches: Match[];
  /** The user's own profile, shown above the ranking. Missing on older saved lists. */
  me: Attendee | null;
  /** Short notes for the reader, e.g. a profile link that couldn't be read. */
  notices: string[];
};

export type ProfileLinks = { linkedin?: string; x?: string; website?: string };

/** Accepts "@handle", "handle" or an x.com / twitter.com link. Returns the bare handle or null. */
export function parseXHandle(input: string): string | null {
  const m = input
    .trim()
    .match(/^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})(?:[/?#].*)?$/i);
  const handle = m?.[1] ?? input.trim().replace(/^@/, "");
  return /^[A-Za-z0-9_]{1,15}$/.test(handle) ? handle : null;
}

/** Returns a normalised linkedin.com/in/... link, or null when it isn't a profile link. */
export function parseLinkedInUrl(input: string): string | null {
  const m = input
    .trim()
    .match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]{2,100})/i);
  return m?.[1] ? `https://www.linkedin.com/in/${m[1]}` : null;
}

/** Most people ranked from one list. Everyone up to this number is ranked and shown. */
export const MAX_ATTENDEES = 1000;
/** Most people read from one event page (a single page read can't reliably list more). */
export const EVENT_PAGE_MAX = 150;
export const UNASSESSED = "We couldn't assess this person.";
/** Most people saved from one uploaded file. */
export const MAX_UPLOAD_ROWS = 5000;

export const TIERS: { id: Tier; label: string; blurb: string }[] = [
  { id: "must", label: "Must meet", blurb: "Make time for these people first." },
  { id: "worth", label: "Worth meeting", blurb: "A good conversation if your paths cross." },
  { id: "maybe", label: "If time allows", blurb: "Some overlap, but not a priority." },
  { id: "skip", label: "No need to meet", blurb: "Little in common for what you're after." },
];

export function tierForScore(score: number): Tier {
  if (score >= 80) return "must";
  if (score >= 60) return "worth";
  if (score >= 35) return "maybe";
  return "skip";
}

/** Best match first; ties keep the original list order. */
export function rankMatches(matches: Match[]): Match[] {
  return matches
    .map((m, i) => ({ m, i }))
    .sort((a, b) => b.m.score - a.m.score || a.i - b.i)
    .map((x) => x.m);
}

export type Assessment = { id: number; score: number; reason: string; starter: string; tags: string[] };

/**
 * Turns the AI's assessments into the ranked list. Every person given comes back exactly once:
 * someone with no assessment is kept at the bottom (score 0) rather than dropped.
 */
export function assembleMatches(attendees: Attendee[], assessments: Assessment[]): Match[] {
  const byId = new Map(assessments.map((r) => [r.id, r]));
  const matches = rankMatches(
    attendees.map((a, id) => {
      const r = byId.get(id);
      return {
        ...a,
        // AI tags are only used when the person came with no interests of their own.
        interests: a.interests || cleanTags(r?.tags ?? []).join(", "),
        score: r ? Math.max(0, Math.min(100, Math.round(r.score))) : 0,
        reason: r?.reason.trim() || UNASSESSED,
        starter: r?.starter ?? "",
      };
    }),
  );
  if (matches.length !== attendees.length)
    throw new Error(`Ranked ${matches.length} people but the list has ${attendees.length}`);
  return matches;
}

/** Runs `fn` over every item with at most `limit` running at once; results keep the items' order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T, i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}

const CSV_COLUMNS = [
  "Rank",
  "Score",
  "Tier",
  "Name",
  "Headline",
  "Company",
  "Location",
  "Interests",
  "Why",
  "Conversation starter",
  "LinkedIn",
  "Website",
  "X",
  "Instagram",
];

function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value);
  // A leading =, +, - or @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** The whole ranked list as a CSV: one row per person, best match first, rank 1 to N. */
export function rankedCsv(matches: Match[]): string {
  const rows = rankMatches(matches).map((m, i) => [
    i + 1,
    m.score,
    TIERS.find((t) => t.id === tierForScore(m.score))?.label ?? "",
    m.name,
    m.headline || m.title,
    m.company,
    m.location,
    m.interests,
    m.reason,
    m.starter,
    m.linkedin,
    m.website,
    m.x,
    m.instagram,
  ]);
  return [CSV_COLUMNS, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const TOP_CONNECTIONS = 5;

/** The five best connections come first; everyone else follows in ranked order. */
export function splitTopConnections(matches: Match[]): { top: Match[]; rest: Match[] } {
  const ranked = rankMatches(matches);
  return { top: ranked.slice(0, TOP_CONNECTIONS), rest: ranked.slice(TOP_CONNECTIONS) };
}

function splitCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : (firstLine.match(/\t/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
        ? "\t"
        : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const PRIVATE_COLUMN = /e-?mail|phone|mobile|tel|address|zip|postal|ticket|order|id$|^id/i;
/** Housekeeping remarks about where a value came from, e.g. "Title from LinkedIn headline". */
const BOOKKEEPING =
  /^(title|headline|company|location|name|interests?|links?)\b.*\b(from|via|per|on)\b|\b(first|last) name only\b|\bonly an initial\b/i;

/** Reads an attendee CSV. Contact details (email, phone, address) are never kept. */
export function parseAttendeeCsv(text: string): Attendee[] {
  const rows = splitCsv(text.replace(/^\uFEFF/, ""));
  const header = rows[0];
  if (!header || rows.length < 2) return [];
  const cols = header.map((h) => h.trim().toLowerCase());
  const find = (re: RegExp) => cols.findIndex((c) => re.test(c));

  const first = find(/^(first|given)[ _-]?name$|^first$/);
  const last = find(/^(last|family|sur)[ _-]?name$|^last$|^surname$/);
  const full = cols.findIndex(
    (c, i) => i !== first && i !== last && /^(full[ _-]?)?name$|attendee|^contact$/.test(c),
  );
  const title = find(/title|position|role|designation|job/);
  const headline = find(/headline/);
  const company = find(/company|organi[sz]ation|employer|firm|affiliation|^org$/);
  const location = find(/location|^city$/);
  const interests = find(/interest|^tags?$/);
  const linkedin = find(/linkedin/);
  const instagram = find(/instagram|^ig$/);
  const x = find(/^(x|twitter)([ _-]*(handle|url|link|profile))?$/);
  const website = find(/^(personal[ _-]?)?(website|site|url|web|homepage)([ _-]*(url|link))?$/);
  const used = new Set([
    first,
    last,
    full,
    title,
    headline,
    company,
    location,
    interests,
    linkedin,
    instagram,
    x,
    website,
  ]);

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");

  const out: Attendee[] = [];
  for (const r of rows.slice(1)) {
    const name = (full >= 0 ? get(r, full) : `${get(r, first)} ${get(r, last)}`).trim();
    if (!name) continue;
    const notes = cols
      .map((c, i) => {
        if (used.has(i) || PRIVATE_COLUMN.test(c)) return "";
        // Links and housekeeping remarks never go into the notes.
        const value = stripUrls(get(r, i))
          .split(/\s*;\s*/)
          .filter((part) => part && !BOOKKEEPING.test(part))
          .join("; ");
        return value ? `${c}: ${value}` : "";
      })
      .filter(Boolean)
      .join("; ")
      .slice(0, NOTES_MAX);
    const head = (get(r, headline) || get(r, title)).slice(0, HEADLINE_MAX);
    out.push({
      name: name.slice(0, 120),
      title: (get(r, title) || head).slice(0, HEADLINE_MAX),
      company: get(r, company).slice(0, 160),
      notes,
      headline: head,
      location: get(r, location).slice(0, 160),
      interests: get(r, interests).slice(0, 300),
      linkedin: safeLink(get(r, linkedin)),
      website: safeLink(get(r, website)),
      x: safeLink(get(r, x)),
      instagram: safeLink(get(r, instagram)),
    });
  }
  return out;
}

/**
 * Turns a web page into plain text. With `linksExceptHost`, links to other sites are kept
 * inline as "[link: https://…]" so a profile link stays next to the person it belongs to.
 */
export function pageText(html: string, linksExceptHost?: string): string {
  let h = html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ");
  if (linksExceptHost !== undefined) {
    const own = linksExceptHost.toLowerCase().replace(/^www\./, "");
    h = h.replace(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi, (_m, href: string) => {
      const link = safeLink(href.replace(/&amp;/g, "&"));
      if (!link) return " ";
      const host = new URL(link).hostname.toLowerCase().replace(/^www\./, "");
      return host === own ? " " : ` [link: ${link}] `;
    });
  }
  return h
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
