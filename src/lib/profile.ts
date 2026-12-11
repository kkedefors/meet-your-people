import { z } from "zod";
import { blankAttendee, type Attendee } from "./attendees";

const text = (max: number, tooLong: string) => z.string().trim().max(max, tooLong);
const jobTitle = text(160, "Keep your job title to 160 characters or fewer.");
const background = text(600, "Keep your background to 600 characters or fewer.");

/** What someone who is not on the attendee list has to type. */
export const profileSchema = z.object({
  jobTitle: jobTitle.min(1, "Please enter your job title."),
  company: text(160, "Keep your company name to 160 characters or fewer.").optional(),
  background: background.min(1, "Please tell us about your experience and what you work on."),
  interests: text(400, "Keep your interests to 400 characters or fewer.").optional(),
  networkingGoals: text(600, "Keep your networking goals to 600 characters or fewer.").min(
    1,
    "Please tell us what you want from this event.",
  ),
});

/** Someone picked from the list: their row covers job title and background, so only goals are required. */
export const listedProfileSchema = profileSchema.extend({
  jobTitle: jobTitle.optional(),
  background: background.optional(),
});

export const profileSchemaFor = (onList: boolean) => (onList ? listedProfileSchema : profileSchema);

export type TypedProfile = z.infer<typeof listedProfileSchema>;

/** The user's own profile: the same shape as an attendee, plus what only they can tell us. */
export type UserProfile = Attendee & { background: string; networkingGoals: string };

/** The picked list row is the base; anything the user typed wins over it. */
export function mergeProfile(row: Attendee | null, typed: TypedProfile, website = ""): UserProfile {
  const base = row ?? blankAttendee("");
  const headline = typed.jobTitle?.trim() || base.headline || base.title;
  return {
    ...base,
    notes: "",
    title: headline,
    headline,
    company: typed.company?.trim() || base.company,
    interests: typed.interests?.trim() || base.interests,
    website: website.trim() || base.website,
    background: typed.background?.trim() ?? "",
    networkingGoals: typed.networkingGoals.trim(),
  };
}

/** Adds tags that aren't already among the interests. */
export function addTags(interests: string, tags: readonly string[]): string {
  const have = interests.toLowerCase();
  return [interests, ...tags.filter((t) => !have.includes(t.toLowerCase()))].filter(Boolean).join(", ");
}

/** The user's profile with the same labels attendees get, so the two are compared like for like. No links. */
export function formatUserProfile(p: UserProfile): string {
  return [
    ["Name", p.name],
    ["Headline", p.headline],
    ["Company", p.company],
    ["Location", p.location],
    ["Interests", p.interests],
    ["Background", p.background],
    ["Networking goals", p.networkingGoals],
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");
}

/** What is saved and shown as "Your profile": the attendee-shaped part only. */
export function profileCard(p: UserProfile): Attendee {
  const { background: _background, networkingGoals: _goals, ...card } = p;
  return card;
}
