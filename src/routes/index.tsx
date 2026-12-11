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
  RESULTS_STORAGE_KEY,
  parseAttendeeCsv,
  type Attendee,
} from "@/lib/attendees";
import { findMyPeople } from "@/lib/match.functions";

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
  const fileInput = useRef<HTMLInputElement>(null);

  const [about, setAbout] = useState("");
  const [file, setFile] = useState<{ name: string; attendees: Attendee[] } | null>(null);
  const [eventUrl, setEventUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: find,
    onSuccess: (result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      sessionStorage.setItem(RESULTS_STORAGE_KEY, JSON.stringify(result.run));
      void navigate({ to: "/results" });
    },
    onError: () => setError("Something went wrong while matching. Please try again."),
  });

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
    setFile({ name: f.name, attendees });
    setEventUrl("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (about.trim().length < 10) {
      setError("Tell us a little about you and what you're hoping to get from the event.");
      return;
    }
    if (file) {
      mutation.mutate({
        data: {
          about,
          source: file.name,
          total: file.attendees.length,
          attendees: file.attendees.slice(0, MAX_ATTENDEES),
        },
      });
    } else if (eventUrl.trim()) {
      if (!/^https?:\/\/\S+\.\S+/.test(eventUrl.trim())) {
        setError("Please paste the full event link, starting with https://");
        return;
      }
      mutation.mutate({ data: { about, eventUrl: eventUrl.trim() } });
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
                    {file.attendees.length} {file.attendees.length === 1 ? "person" : "people"} found
                    {file.attendees.length > MAX_ATTENDEES &&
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
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                  className="h-auto w-full flex-col gap-1 rounded-xl border-dashed py-6 shadow-none"
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Upload /> Upload attendee CSV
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
            disabled={busy}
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
