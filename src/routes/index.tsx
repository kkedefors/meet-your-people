import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Link2, Loader2, Search, Upload, X } from "lucide-react";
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
} from "@/lib/attendees";
import { findMyPeople, readEventPage, uploadAttendees, type ListPerson } from "@/lib/match.functions";
import { profileSchemaFor } from "@/lib/profile";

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
  const readEvent = useServerFn(readEventPage);
  const fileInput = useRef<HTMLInputElement>(null);

  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [background, setBackground] = useState("");
  const [interests, setInterests] = useState("");
  const [networkingGoals, setNetworkingGoals] = useState("");
  const [website, setWebsite] = useState("");
  const [file, setFile] = useState<{
    name: string;
    count: number;
    uploadId: string;
    people: ListPerson[];
  } | null>(null);
  /** The user's own row in the loaded list, or null when they are not on it. */
  const [self, setSelf] = useState<number | null>(null);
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
  const eventRead = useMutation({ mutationFn: readEvent });

  async function onReadEvent() {
    setError(null);
    const url = eventUrl.trim();
    if (!/^https?:\/\/\S+\.\S+/.test(url)) {
      setError("Please paste the full event link, starting with https://");
      return;
    }
    try {
      const result = await eventRead.mutateAsync({ data: { eventUrl: url } });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSelf(null);
      setFile({ name: url, count: result.count, uploadId: result.uploadId, people: result.people });
    } catch {
      setError("We couldn't read that event page. Please try again.");
    }
  }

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
      setSelf(null);
      setFile({
        name: f.name,
        count: result.count,
        uploadId: result.uploadId,
        people: attendees.map((a) => ({ name: a.name, headline: a.headline })),
      });
      setEventUrl("");
    } catch {
      setError("We couldn't save that attendee list. Please try again.");
    }
  }

  const onList = file !== null && self !== null;
  const optional = <span className="font-normal text-muted-foreground">(optional)</span>;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const profile = profileSchemaFor(onList).safeParse({
      jobTitle,
      company,
      background,
      interests,
      networkingGoals,
    });
    if (!profile.success) {
      setError(profile.error.issues[0]?.message ?? "Please check your profile details.");
      return;
    }
    const site = website.trim() && !/^https?:\/\//i.test(website.trim()) ? `https://${website.trim()}` : website.trim();
    if (site && !/^https?:\/\/[^\s.]+\.\S+$/i.test(site)) {
      setError("That website link doesn't look right.");
      return;
    }
    const links = {
      ...(site ? { website: site } : {}),
    };
    if (file) {
      mutation.mutate({
        data: {
          ...profile.data,
          ...links,
          uploadId: file.uploadId,
          ...(self !== null ? { selfPosition: self } : {}),
        },
      });
    } else if (eventUrl.trim()) {
      if (!/^https?:\/\/\S+\.\S+/.test(eventUrl.trim())) {
        setError("Please paste the full event link, starting with https://");
        return;
      }
      mutation.mutate({ data: { ...profile.data, ...links, eventUrl: eventUrl.trim() } });
    } else {
      setError("Upload an attendee list or paste an event link first.");
    }
  }

  const busy = mutation.isPending;
  const loading = upload.isPending || eventRead.isPending;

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
          noValidate
          className="mt-12 space-y-8 rounded-3xl border bg-card p-6 shadow-[0_1px_0_0_var(--border),0_24px_48px_-32px_color-mix(in_oklab,var(--foreground)_25%,transparent)] sm:p-8"
        >
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="job-title">Job title {onList && optional}</Label>
                <Input id="job-title" required={!onList} maxLength={160} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} disabled={busy} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company">Company <span className="font-normal text-muted-foreground">(optional)</span></Label>
                <Input id="company" maxLength={160} value={company} onChange={(e) => setCompany(e.target.value)} disabled={busy} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="background">Background {onList && optional}</Label>
              <Textarea id="background" required={!onList} maxLength={600} rows={3} value={background} onChange={(e) => setBackground(e.target.value)} disabled={busy} placeholder="Your experience and what you work on" className="resize-none text-base" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="interests">Interests <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Textarea id="interests" maxLength={400} rows={3} value={interests} onChange={(e) => setInterests(e.target.value)} disabled={busy} placeholder="Topics you care about or want to learn about" className="resize-none text-base" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="networking-goals">Networking goals</Label>
              <Textarea id="networking-goals" required maxLength={600} rows={3} value={networkingGoals} onChange={(e) => setNetworkingGoals(e.target.value)} disabled={busy} placeholder="What you want from this event, e.g. find editors, hire, meet investors" className="resize-none text-base" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="website">Personal website <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id="website" aria-label="Personal website (optional)" value={website} onChange={(e) => setWebsite(e.target.value)} disabled={busy} placeholder="Personal website" className="h-10 rounded-lg" />
            </div>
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
                  onClick={() => {
                    setFile(null);
                    setSelf(null);
                  }}
                >
                  <X />
                </Button>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || loading}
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
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <div className="relative min-w-0">
                    <Link2 className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="url"
                      inputMode="url"
                      aria-label="Event link"
                      value={eventUrl}
                      onChange={(e) => setEventUrl(e.target.value)}
                      disabled={busy || loading}
                      placeholder="Paste a link to the event's attendee page"
                      className="h-12 rounded-xl pl-10 text-base"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || loading || !eventUrl.trim()}
                    onClick={() => void onReadEvent()}
                    className="h-12 rounded-xl px-5 shadow-none"
                  >
                    {eventRead.isPending ? <Loader2 className="animate-spin" /> : null}
                    {eventRead.isPending ? "Reading…" : "Read list"}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Read the list first if you'd like to pick yourself from it.
                </p>
              </>
            )}
          </div>

          {file && <SelfPicker people={file.people} value={self} onChange={setSelf} disabled={busy} />}

          {error && (
            <p role="alert" className="rounded-xl bg-signal-soft px-4 py-3 text-sm text-foreground">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={busy || loading}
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

/** Optional step once a list is loaded: find yourself on it, or say you're not there. */
function SelfPicker({
  people,
  value,
  onChange,
  disabled,
}: {
  people: ListPerson[];
  value: number | null;
  onChange: (position: number | null) => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [notListed, setNotListed] = useState(false);
  const picked = value !== null ? people[value] : undefined;
  const q = query.trim().toLowerCase();
  const hits = q
    ? people.flatMap((p, position) => (p.name.toLowerCase().includes(q) ? [{ ...p, position }] : []))
    : [];
  const shown = hits.slice(0, 6);

  return (
    <div className="space-y-3">
      <Label htmlFor="self-search">
        Are you on this list? <span className="font-normal text-muted-foreground">(optional)</span>
      </Label>
      {picked ? (
        <div
          data-testid="self-picked"
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-secondary px-4 py-3"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">You're {picked.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {picked.headline || "No headline on the list"} · we'll start from this profile
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => {
              onChange(null);
              setNotListed(true);
              setQuery("");
            }}
          >
            I'm not on the list
          </Button>
        </div>
      ) : notListed ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-4 py-3">
          <p className="min-w-0 text-sm text-muted-foreground">
            Not on the list — we'll use what you typed above.
          </p>
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => setNotListed(false)}>
            Search again
          </Button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="self-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={disabled}
              autoComplete="off"
              placeholder="Search for your name"
              className="h-11 rounded-xl pl-10 text-base"
            />
          </div>
          {q && (
            <ul className="overflow-hidden rounded-xl border" aria-label="People on the list">
              {shown.map((p) => (
                <li key={p.position} className="border-b last:border-b-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(p.position)}
                    className="block w-full px-4 py-2.5 text-left transition-colors hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-hidden"
                  >
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    {p.headline && (
                      <span className="block truncate text-xs text-muted-foreground">{p.headline}</span>
                    )}
                  </button>
                </li>
              ))}
              {shown.length === 0 && (
                <li className="px-4 py-2.5 text-sm text-muted-foreground">No one by that name on the list.</li>
              )}
              {hits.length > shown.length && (
                <li className="px-4 py-2 text-xs text-muted-foreground">
                  {hits.length - shown.length} more — keep typing to narrow it down.
                </li>
              )}
            </ul>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => setNotListed(true)}
            className="-ml-3"
          >
            I'm not on the list
          </Button>
        </>
      )}
    </div>
  );
}
