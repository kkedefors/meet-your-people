import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Check, Copy, Download, Globe, Instagram, Linkedin, MapPin, Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  TIERS,
  TOP_CONNECTIONS,
  UNASSESSED,
  rankMatches,
  rankedCsv,
  splitInterests,
  tierForScore,
  type Attendee,
  type Match,
  type MatchRun,
} from "@/lib/attendees";
import { shortlistQuery } from "@/lib/match.functions";
import { cn } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/results/$id")({
  loader: async ({ context, params }) => {
    if (!UUID.test(params.id)) throw notFound();
    const run = await context.queryClient.ensureQueryData(shortlistQuery(params.id));
    if (!run) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Your shortlist — Shortlist" },
      { name: "description", content: "Your ranked list of people to meet at the event." },
      { property: "og:title", content: "Your shortlist — Shortlist" },
      { property: "og:description", content: "Your ranked list of people to meet at the event." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Results,
  notFoundComponent: () => (
    <Shell>
      <Empty title="No shortlist here." text="This list doesn't exist. Start a new one to see who you should meet." />
    </Shell>
  ),
  errorComponent: () => (
    <Shell>
      <Empty title="This list didn't load." text="Something went wrong on our end. Please try again in a moment." />
    </Shell>
  ),
});

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 pb-24 pt-8 sm:pt-14">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> New list
        </Link>
        {children}
      </main>
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="mt-16">
      <h1 className="font-display text-5xl tracking-tight">{title}</h1>
      <p className="mt-4 text-muted-foreground">{text}</p>
      <Button asChild className="mt-8 h-12 rounded-full px-8 shadow-none">
        <Link to="/">Find My People</Link>
      </Button>
    </div>
  );
}

function Results() {
  const { id } = Route.useParams();
  const { data: run } = useSuspenseQuery(shortlistQuery(id));
  return <Shell>{run && <RunView run={run} />}</Shell>;
}

function downloadCsv(run: MatchRun) {
  // The byte-order mark makes spreadsheet apps read accented names correctly.
  const blob = new Blob(["\uFEFF", rankedCsv(run.matches)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ranked-list.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function RunView({ run }: { run: MatchRun }) {
  const [query, setQuery] = useState("");
  // One continuous ranking: rank 1 is the most important person, N the least.
  const ranked = useMemo(
    () => rankMatches(run.matches).map((person, i) => ({ person, rank: i + 1 })),
    [run.matches],
  );
  const q = query.trim().toLowerCase();
  const shown = q
    ? ranked.filter(({ person }) => `${person.name} ${person.company} ${person.headline}`.toLowerCase().includes(q))
    : ranked;
  const top = shown.filter((r) => r.rank <= TOP_CONNECTIONS);
  const rest = shown.filter((r) => r.rank > TOP_CONNECTIONS);
  const n = ranked.length;
  return (
    <>
      <h1 className="mt-6 font-display text-5xl leading-[1.05] tracking-tight sm:text-6xl">
        Your people, <em className="text-signal">ranked.</em>
      </h1>
      <p className="mt-4 text-sm text-muted-foreground">
        <span className="font-medium text-foreground" data-testid="ranked-count">
          {run.total > n
            ? `Ranked ${n} of ${run.total} people`
            : `Ranked all ${n} ${n === 1 ? "person" : "people"}`}
        </span>{" "}
        from <span className="break-all">{run.source}</span>, most important first
        {run.total > n && ` · ${run.total - n} more were not ranked`}
      </p>
      {run.notices.map((n) => (
        <p key={n} className="mt-4 rounded-xl bg-secondary px-4 py-3 text-sm text-muted-foreground">
          {n}
        </p>
      ))}

      {run.me && (
        <section
          className="mt-10 rounded-2xl border bg-card px-5 py-4"
          aria-labelledby="your-profile"
          data-testid="your-profile"
        >
          <h2 id="your-profile" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Your profile
          </h2>
          {run.me.name && <p className="mt-2 font-display text-2xl leading-tight tracking-tight">{run.me.name}</p>}
          <ProfileDetails person={run.me} />
        </section>
      )}

      <div className="mt-10 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search by name or company"
            placeholder="Search by name or company"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 rounded-full pl-10 text-base"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full px-5 shadow-none"
          onClick={() => downloadCsv(run)}
        >
          <Download /> Download ranked list (CSV)
        </Button>
      </div>
      {q && (
        <p className="mt-3 text-sm text-muted-foreground" role="status">
          {shown.length === 0
            ? "No one by that name or company on this list."
            : `${shown.length} of ${n} ${n === 1 ? "person" : "people"} shown · ranks are unchanged`}
        </p>
      )}

      {top.length > 0 && (
        <section className="mt-10" aria-labelledby="top-connections">
          <div className="flex items-baseline justify-between gap-4 border-b border-foreground pb-3">
            <h2 id="top-connections" className="text-sm font-semibold uppercase tracking-widest text-signal">
              Your five best connections
            </h2>
            <p className="hidden text-sm text-muted-foreground sm:block">Start here.</p>
          </div>
          <ol>
            {top.map(({ person, rank }) => (
              <PersonRow key={rank} person={person} rank={rank} muted={false} showTier />
            ))}
          </ol>
        </section>
      )}

      {rest.length > 0 && <p className="mt-16 font-display text-3xl tracking-tight">Everyone else</p>}

      {TIERS.map((tier) => {
        const people = rest.filter((r) => tierForScore(r.person.score) === tier.id);
        if (people.length === 0) return null;
        return (
          <section key={tier.id} className="mt-8" aria-labelledby={`tier-${tier.id}`}>
            <div className="flex items-baseline justify-between gap-4 border-b pb-3">
              <h2 id={`tier-${tier.id}`} className="text-sm font-semibold uppercase tracking-widest">
                {tier.label}
                <span className="ml-2 font-normal text-muted-foreground">{people.length}</span>
              </h2>
              <p className="hidden text-sm text-muted-foreground sm:block">{tier.blurb}</p>
            </div>
            <ol>
              {people.map(({ person, rank }) => (
                <PersonRow key={rank} person={person} rank={rank} muted={tier.id === "skip"} showTier={false} />
              ))}
            </ol>
          </section>
        );
      })}
    </>
  );
}

/** Headline, location, links and interest badges: the same block for an attendee and for "Your profile". */
function ProfileDetails({ person }: { person: Attendee }) {
  // Older saved lists only have a job title; newer ones have a fuller headline.
  const headline = person.headline || person.title;
  const tags = splitInterests(person.interests ?? "");
  const links = [
    { label: "LinkedIn", href: person.linkedin, icon: <Linkedin /> },
    { label: "Website", href: person.website, icon: <Globe /> },
    { label: "X", href: person.x, icon: <XLogo /> },
    { label: "Instagram", href: person.instagram, icon: <Instagram /> },
  ].filter((l) => typeof l.href === "string" && /^https?:\/\//i.test(l.href));

  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground" data-testid="headline">
        {headline || person.company ? (
          <>
            {headline}
            {headline && person.company && <span className="mx-1.5">·</span>}
            {person.company && <span className="text-foreground">{person.company}</span>}
          </>
        ) : (
          "Role not listed"
        )}
      </p>

      {(person.location || links.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {person.location && (
            <span className="inline-flex min-w-0 items-center gap-1" data-testid="location">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {person.location}
            </span>
          )}
          {links.length > 0 && (
            <span className="-ml-1.5 inline-flex items-center">
              {links.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${person.name || "You"} on ${l.label}`}
                  title={l.label}
                  className="inline-flex size-8 items-center justify-center rounded-full transition-colors hover:bg-secondary hover:text-foreground [&_svg]:size-4"
                >
                  {l.icon}
                </a>
              ))}
            </span>
          )}
        </div>
      )}

      {tags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={`Interests of ${person.name || "you"}`}>
          {tags.map((t) => (
            <li
              key={t}
              data-testid="tag"
              className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground"
            >
              {t}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function PersonRow({
  person,
  rank,
  muted,
  showTier,
}: {
  person: Match;
  rank: number;
  muted: boolean;
  showTier: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const assessed = person.reason !== UNASSESSED;
  const tier = TIERS.find((t) => t.id === tierForScore(person.score));

  return (
    <li
      data-testid="person"
      data-rank={rank}
      className={cn(
        "grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 border-b py-7 sm:grid-cols-[4.5rem_minmax(0,1fr)]",
        muted && "opacity-70",
      )}
    >
      <span
        data-testid="rank"
        className="pt-2 font-display text-xl leading-none text-muted-foreground tabular-nums sm:text-2xl"
      >
        #{rank}
      </span>
      <div className="min-w-0">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <h3 className="font-display text-3xl leading-tight tracking-tight">{person.name}</h3>
          <p className="shrink-0 pt-1.5 text-right text-xs text-muted-foreground">
            <span
              data-testid="score"
              className="block font-display text-2xl leading-none text-foreground tabular-nums"
              aria-label={assessed ? `Score ${person.score} out of 100` : "Not assessed"}
            >
              {assessed ? person.score : "–"}
            </span>
            {showTier && tier && assessed ? tier.label : "score"}
          </p>
        </div>
        <ProfileDetails person={person} />

        <p className="mt-4 text-[0.95rem] leading-relaxed">
          <span className="mr-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Why
          </span>
          {person.reason}
        </p>

        {person.starter && (
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-xl bg-signal-soft py-3 pl-4 pr-2">
            <p className="text-[0.95rem] leading-relaxed">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-widest text-signal">
                Open with
              </span>
              “{person.starter}”
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Copy conversation starter for ${person.name}`}
              onClick={() => {
                void navigator.clipboard.writeText(person.starter).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? <Check /> : <Copy />}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

function XLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
