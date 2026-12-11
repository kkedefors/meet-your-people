import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  HEADLINE_MAX,
  LINK_MAX,
  MAX_ATTENDEES,
  MAX_UPLOAD_ROWS,
  NOTES_MAX,
  parseLinkedInUrl,   parseXHandle,
  type ProfileLinks,
} from "./attendees";
import { addTags, formatUserProfile, listedProfileSchema, mergeProfile, profileCard } from "./profile";
import {
  FriendlyError,
  attendeesFromEventPage,
  buildProfile,
  loadAttendees,
  loadRun,
  rankAttendees,
  saveAttendees,
  saveRun,
  tagSelf,
} from "./match.server";

/** Empty, or an http(s) link. */
const profileLink = z
  .string()
  .max(LINK_MAX)
  .regex(/^(https?:\/\/\S+)?$/i);

const attendeeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  title: z.string().max(HEADLINE_MAX),
  company: z.string().max(160),
  notes: z.string().max(NOTES_MAX),
  headline: z.string().max(HEADLINE_MAX),
  location: z.string().max(160),
  interests: z.string().max(300),
  linkedin: profileLink,
  website: profileLink,
  x: profileLink,
  instagram: profileLink,
});

const inputSchema = listedProfileSchema
  .extend({
    /** The user's own row in the uploaded list, when they picked themselves from it. */
    selfPosition: z.number().int().min(0).max(MAX_UPLOAD_ROWS).optional(),
    linkedin: z.string().trim().max(300).optional(),
    x: z.string().trim().max(200).optional(),
    website: z.string().trim().url().max(500).optional(),
    uploadId: z.string().uuid().optional(),
    eventUrl: z.string().trim().url().max(2000).optional(),
  })
  .refine((d) => Boolean(d.uploadId) !== Boolean(d.eventUrl), "Provide a list or a link")
  .refine((d) => d.selfPosition === undefined || Boolean(d.uploadId), "Pick yourself from a saved list")
  // Someone who isn't on the list has no row to stand in for their job title and background.
  .refine(
    (d) => d.selfPosition !== undefined || (Boolean(d.jobTitle) && Boolean(d.background)),
    "Please enter your job title and background.",
  );

export type UploadResult = { ok: true; uploadId: string; count: number } | { ok: false; error: string };

// Public by design (no accounts): the saved rows are only readable by the server, by upload id.
export const uploadAttendees = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        source: z.string().trim().max(200),
        attendees: z.array(attendeeSchema).min(1).max(MAX_UPLOAD_ROWS),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<UploadResult> => {
    try {
      const uploadId = await saveAttendees(data.source, data.attendees);
      return { ok: true, uploadId, count: data.attendees.length };
    } catch (error) {
      if (error instanceof FriendlyError) return { ok: false, error: error.message };
      console.error("uploadAttendees failed", error);
      return { ok: false, error: "We couldn't save that attendee list. Please try again." };
    }
  });

export type ListPerson = { name: string; headline: string };
export type ReadEventResult =
  | { ok: true; uploadId: string; count: number; people: ListPerson[] }
  | { ok: false; error: string };

// Reads an event page ahead of matching, so the user can pick themselves from the people found.
export const readEventPage = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ eventUrl: z.string().trim().url().max(2000) }).parse(d))
  .handler(async ({ data }): Promise<ReadEventResult> => {
    try {
      const attendees = await attendeesFromEventPage(data.eventUrl);
      const uploadId = await saveAttendees(data.eventUrl.slice(0, 200), attendees);
      return {
        ok: true,
        uploadId,
        count: attendees.length,
        people: attendees.map((a) => ({ name: a.name, headline: a.headline })),
      };
    } catch (error) {
      if (error instanceof FriendlyError) return { ok: false, error: error.message };
      console.error("readEventPage failed", error);
      return { ok: false, error: "We couldn't read that event page. Please try again." };
    }
  });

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

      const list = data.uploadId
        ? await loadAttendees(data.uploadId, data.selfPosition)
        : await attendeesFromEventPage(data.eventUrl ?? "").then(async (attendees) => {
            const source = data.eventUrl ?? "Event page";
            // People found on an event page are saved like an uploaded file.
            await saveAttendees(source.slice(0, 200), attendees);
            return { attendees, total: attendees.length, source, self: null };
          });

      // The user's profile: their own row (if picked) with what they typed on top.
      const merged = mergeProfile(list.self, data, data.website ?? "");
      if (merged.website) links.website = merged.website;
      const [tags, { extras, notices }] = await Promise.all([
        !list.self || !merged.interests ? tagSelf(merged) : [],
        buildProfile(links),
      ]);
      const me = { ...merged, interests: addTags(merged.interests, tags) };

      const expected = Math.min(list.attendees.length, MAX_ATTENDEES);
      const { matches, unassessed } = await rankAttendees(
        [formatUserProfile(me), ...extras].join("\n\n"),
        list.attendees,
      );
      // Everyone on the list (apart from the user) must be in the result.
      if (matches.length !== expected) {
        console.error(`Ranked ${matches.length} people, expected ${expected}`);
        throw new FriendlyError("We couldn't rank everyone on the list. Please try again.");
      }
      if (unassessed > 0)
        notices.push(
          `We couldn't assess ${unassessed} ${unassessed === 1 ? "person" : "people"}. They are at the bottom of the list.`,
        );
      const id = await saveRun({
        source: list.source,
        total: list.total,
        analysed: matches.length,
        matches,
        me: profileCard(me),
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
