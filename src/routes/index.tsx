import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Link2, Loader2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";

import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_ATTENDEES,
  MAX_UPLOAD_ROWS,
  parseAttendeeCsv,
  parseLinkedInUrl,
  parseXHandle,
} from "@/lib/attendees";
import { findMyPeople, uploadAttendees } from "@/lib/match.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Shortlist — know who to meet at your next event" },
      {
        name: "description",
        content:
          "Upload a conference attendee list or paste an event link and get a ranked shortlist of the people worth meeting, each with a conversation starter.",
      },
      { property: "og:title", content: "Shortlist — know who to meet at your next event" },
      {
        property: "og:description",
        content: "A ranked shortlist of who to meet, why, and how to open the conversation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const find = useServerFn(findMyPeople);
  const saveList = useServerFn(uploadAttendees);
  const fileInput = useRef<HTMLInputElement>(null);

  const [about, setAbout] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [x, setX] = useState("");
  const [website, setWebsite] = useState("");
  const [file, setFile] = useState<{ name: string; count: number; uploadId: string } | null>(null);
  const [eventUrl, setEventUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: find,
    onSuccess: (result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      void navigate({ to: "/results/$id", params: { id: result.id } });
    },
    onError: () => setError("Something went wrong while matching. Please try again."),
  });

  const upload = useMutation({ mutationFn: saveList });

  async function onFile(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (f.size > 5_000_000) {
      setError("That file is too large. Please upload a CSV under 5 MB.");
      return;
    }
    const attendees = parseAttendeeCsv(await f.text());
    if (attendees.length === 0) {
      setError("We couldn't find any names in that file. It needs a header row with a name column.");
      return;
    }
    if (attendees.length > MAX_UPLOAD_ROWS) {
      setError(`That list has more than ${MAX_UPLOAD_ROWS} people. Please split it into smaller files.`);
      return;
    }
    try {
      const result = await upload.mutateAsync({ data: { source: f.name.slice(0, 200), attendees } });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setFile({ name: f.name, count: result.count, uploadId: result.uploadId });
      setEventUrl("");
    } catch {
      setError("We couldn't save that attendee list. Please try again.");
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (about.trim().length < 10) {
      setError("Tell us a little about you and what you're hoping to get from the event.");
      return;
    }
    if (linkedin.trim() && !parseLinkedInUrl(linkedin)) {
      setError("That LinkedIn link doesn't look right. It should look like linkedin.com/in/your-name.");
      return;
    }
    if (x.trim() && !parseXHandle(x)) {
      setError("That X profile doesn't look right. Use your @handle or an x.com link.");
      return;
    }
    const site = website.trim() && !/^https?:\/\//i.test(website.trim()) ? `https://${website.trim()}` : website.trim();
    if (site && !/^https?:\/\/[^\s.]+\.\S+$/i.test(site)) {
      setError("That website link doesn't look right.");
      return;
    }
    const links = {
      ...(linkedin.trim() ? { linkedin: linkedin.trim() } : {}),
      ...(x.trim() ? { x: x.trim() } : {}),
      ...(site ? { website: site } : {}),
    };
    if (file) {
      mutation.mutate({ data: { about, ...links, uploadId: file.uploadId } });
    } else if (eventUrl.trim()) {
      if (!/^https?:\/\/\S+\.\S+/.test(eventUrl.trim())) {
        setError("Please paste the full event link, starting with https://");
        return;
      }
      mutation.mutate({ data: { about, ...links, eventUrl: eventUrl.trim() } });
    } else {
      setError("Upload an attendee list or paste an event link first.");
    }
  }

  const busy = mutation.isPending;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 pb-24 pt-10 sm:pt-20">
        <h1 className="font-display text-5xl leading-[1.02] tracking-tight text-balance sm:text-7xl">
          Know who to meet <em className="text-signal">before</em> you walk in.
        </h1>
        <p className="mt-6 max-w-lg text-lg text-muted-foreground">
          Give us the attendee list. We rank everyone from must-meet to no-need, and tell you why
          and how to open the conversation.
        </p>

        <form
          onSubmit={submit}
          className="mt-12 space-y-8 rounded-3xl border bg-card p-6 shadow-[0_1px_0_0_var(--border),0_24px_48px_-32px_color-mix(in_oklab,var(--foreground)_25%,transparent)] sm:p-8"
        >
          <div className="space-y-2">
            <Label htmlFor="about">About you</Label>
            <Textarea
              id="about"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              maxLength={1500}
              rows={4}
              disabled={busy}
              placeholder="I run partnerships at a climate fintech. I'm looking for seed investors, bank innovation leads, and a senior backend hire."
              className="resize-none text-base"
            />
            <div className="grid gap-2 pt-1 sm:grid-cols-3">
              <Input
                aria-label="LinkedIn profile (optional)"
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                disabled={busy}
                placeholder="LinkedIn link"
                className="h-10 rounded-lg"
              />
              <Input
                aria-label="X profile (optional)"
                value={x}
                onChange={(e) => setX(e.target.value)}
                disabled={busy}
                placeholder="X @handle"
                className="h-10 rounded-lg"
              />
              <Input
                aria-label="Personal website (optional)"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                disabled={busy}
                placeholder="Personal website"
                className="h-10 rounded-lg"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Optional — add any of these to make your matches more personal.
            </p>
          </div>

          <div className="space-y-3">
            <Label>Attendee list</Label>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              aria-label="Attendee CSV file"
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {file ? (
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-secondary px-4 py-3">
                <FileText className="size-5 text-signal" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {file.count} {file.count === 1 ? "person" : "people"} saved
                    {file.count > MAX_ATTENDEES &&
                      ` · the first ${MAX_ATTENDEES} will be ranked`}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove file"
                  disabled={busy}
                  onClick={() => setFile(null)}
                >
                  <X />
                </Button>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || upload.isPending}
                  onClick={() => fileInput.current?.click()}
                  className="h-auto w-full flex-col gap-1 rounded-xl border-dashed py-6 shadow-none"
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {upload.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
                    {upload.isPending ? "Saving your list…" : "Upload attendee CSV"}
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    Columns for name, job title and company
                  </span>
                </Button>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or
                  <span className="h-px flex-1 bg-border" />
                </div>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="url"
                    inputMode="url"
                    aria-label="Event link"
                    value={eventUrl}
                    onChange={(e) => setEventUrl(e.target.value)}
                    disabled={busy}
                    placeholder="Paste a link to the event's attendee page"
                    className="h-12 rounded-xl pl-10 text-base"
                  />
                </div>
              </>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-signal-soft px-4 py-3 text-sm text-foreground">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={busy || upload.isPending}
            className="h-14 w-full rounded-full text-base shadow-none"
          >
            {busy ? (
              <>
                <Loader2 className="animate-spin" /> Reading the room…
              </>
            ) : (
              "Find My People"
            )}
          </Button>
          {busy && (
            <p className="-mt-4 text-center text-xs text-muted-foreground">
              This can take up to a minute for long lists.
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
