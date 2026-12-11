// Client-safe attendee types, CSV parsing and ranking rules.

export type Attendee = {
  name: string;
  title: string;
  company: string;
  notes: string;
};

export type Tier = "must" | "worth" | "maybe" | "skip";

export type Match = Attendee & {
  score: number;
  reason: string;
  starter: string;
};

export type MatchRun = {
  source: string;
  total: number;
  analysed: number;
  matches: Match[];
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

export const MAX_ATTENDEES = 150;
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
  const company = find(/company|organi[sz]ation|employer|firm|affiliation|^org$/);
  const used = new Set([first, last, full, title, company]);

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");

  const out: Attendee[] = [];
  for (const r of rows.slice(1)) {
    const name = (full >= 0 ? get(r, full) : `${get(r, first)} ${get(r, last)}`).trim();
    if (!name) continue;
    const notes = cols
      .map((c, i) => (used.has(i) || PRIVATE_COLUMN.test(c) || !get(r, i) ? "" : `${c}: ${get(r, i)}`))
      .filter(Boolean)
      .join("; ")
      .slice(0, 300);
    out.push({
      name: name.slice(0, 120),
      title: get(r, title).slice(0, 160),
      company: get(r, company).slice(0, 160),
      notes,
    });
  }
  return out;
}
