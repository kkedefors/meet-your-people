import { z } from "zod";

export const profileSchema = z.object({
  jobTitle: z.string().trim().min(1, "Please enter your job title.").max(160, "Keep your job title to 160 characters or fewer."),
  company: z.string().trim().max(160, "Keep your company name to 160 characters or fewer.").optional(),
  background: z.string().trim().min(1, "Please tell us about your experience and what you work on.").max(600, "Keep your background to 600 characters or fewer."),
  interests: z.string().trim().max(400, "Keep your interests to 400 characters or fewer.").optional(),
  networkingGoals: z.string().trim().min(1, "Please tell us what you want from this event.").max(600, "Keep your networking goals to 600 characters or fewer."),
});

export type Profile = z.infer<typeof profileSchema>;

/** Formats validated fields for server-side enrichment and matching. */
export function formatProfile(profile: Profile): string {
  return [
    `Job title: ${profile.jobTitle}`,
    profile.company?.trim() ? `Company: ${profile.company}` : null,
    `Background: ${profile.background}`,
    profile.interests?.trim() ? `Interests: ${profile.interests}` : null,
    `Networking goals: ${profile.networkingGoals}`,
  ].filter((line) => line !== null).join("\n");
}