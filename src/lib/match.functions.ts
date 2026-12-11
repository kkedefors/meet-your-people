import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { MAX_ATTENDEES, parseLinkedInUrl, parseXHandle, type ProfileLinks } from "./attendees";
import {
  FriendlyError,
  attendeesFromEventPage,
  buildProfile,
  loadRun,
  rankAttendees,
  saveRun,
} from "./match.server";

const attendeeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  title: z.string().max(160),
  company: z.string().max(160),
  notes: z.string().max(300),
});

const inputSchema = z
  .object({
    about: z.string().trim().min(10).max(1500),
    linkedin: z.string().trim().max(300).optional(),
    x: z.string().trim().max(200).optional(),
    website: z.string().trim().url().max(500).optional(),
    total: z.number().int().min(0).max(100_000).optional(),
    source: z.string().max(200).optional(),
    attendees: z.array(attendeeSchema).min(1).max(MAX_ATTENDEES).optional(),
    eventUrl: z.string().trim().url().max(2000).optional(),
  })
  .refine((d) => Boolean(d.attendees) !== Boolean(d.eventUrl), "Provide a list or a link");

export type FindPeopleResult = { ok: true; id: string } | { ok: false; error: string };

// Public by design: the app has no accounts. A saved shortlist is only reachable by its unguessable id.
export const findMyPeople = createServerFn({ method: "POST" })
  .inputValidator((d) => inputSchema.parse(d))
  .handler(async ({ data }): Promise<FindPeopleResult> => {
    try {
      const links: ProfileLinks = {};
      const linkedin = data.linkedin ? parseLinkedInUrl(data.linkedin) : null;
      const x = data.x ? parseXHandle(data.x) : null;
      if (linkedin) links.linkedin = linkedin;
      if (x) links.x = x;
      if (data.website) links.website = data.website;

      const [attendees, { profile, notices }] = await Promise.all([
        data.attendees ?? attendeesFromEventPage(data.eventUrl ?? ""),
        buildProfile(data.about, links),
      ]);
      const matches = await rankAttendees(profile, attendees);
      const id = await saveRun({
        source: data.source ?? data.eventUrl ?? "Attendee list",
        total: Math.max(data.total ?? 0, attendees.length),
        analysed: matches.length,
        matches,
        notices,
      });
      return { ok: true, id };
    } catch (error) {
      if (error instanceof FriendlyError) return { ok: false, error: error.message };
      console.error("findMyPeople failed", error);
      return { ok: false, error: "Something went wrong while matching. Please try again." };
    }
  });

export const getShortlist = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => loadRun(data.id));

export const shortlistQuery = (id: string) =>
  queryOptions({
    queryKey: ["shortlist", id],
    queryFn: () => getShortlist({ data: { id } }),
    staleTime: Infinity,
  });
