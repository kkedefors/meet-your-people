import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { MAX_ATTENDEES, type MatchRun } from "./attendees";
import { FriendlyError, attendeesFromEventPage, rankAttendees } from "./match.server";

const attendeeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  title: z.string().max(160),
  company: z.string().max(160),
  notes: z.string().max(300),
});

const inputSchema = z
  .object({
    about: z.string().trim().min(10).max(1500),
    total: z.number().int().min(0).max(100_000).optional(),
    source: z.string().max(200).optional(),
    attendees: z.array(attendeeSchema).min(1).max(MAX_ATTENDEES).optional(),
    eventUrl: z.string().trim().url().max(2000).optional(),
  })
  .refine((d) => Boolean(d.attendees) !== Boolean(d.eventUrl), "Provide a list or a link");

export type FindPeopleResult = { ok: true; run: MatchRun } | { ok: false; error: string };

export const findMyPeople = createServerFn({ method: "POST" })
  .inputValidator((d) => inputSchema.parse(d))
  .handler(async ({ data }): Promise<FindPeopleResult> => {
    try {
      const attendees = data.attendees ?? (await attendeesFromEventPage(data.eventUrl ?? ""));
      const matches = await rankAttendees(data.about, attendees);
      return {
        ok: true,
        run: {
          source: data.source ?? data.eventUrl ?? "Attendee list",
          total: Math.max(data.total ?? 0, attendees.length),
          analysed: matches.length,
          matches,
        },
      };
    } catch (error) {
      if (error instanceof FriendlyError) return { ok: false, error: error.message };
      console.error("findMyPeople failed", error);
      return { ok: false, error: "Something went wrong while matching. Please try again." };
    }
  });
