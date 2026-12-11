<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- The user's own profile is attendee-shaped (`UserProfile` in client-safe `src/lib/profile.ts`): `mergeProfile` lays the typed fields over the picked list row, `formatUserProfile` gives the model the same labels attendees get, and `profileSchemaFor(onList)` relaxes job title/background only when a row is picked. Why: like-for-like comparison, and the rules stay unit-testable without AI calls.

- Attendee matching lives in `src/lib/match.server.ts` (AI calls) behind the `findMyPeople` server function; ranking rules, tiers and CSV parsing stay in client-safe `src/lib/attendees.ts` so they are unit-tested without the AI. Why: keeps the gateway key server-only and the rules testable.
- AI calls use `@lovable.dev/ai-gateway` `streamResponse` with strict `json_schema` output, split into parallel batches. Why: long lists otherwise outlast the request timeout.
- Contact columns (email, phone, address) are dropped while parsing a CSV and never sent to the server. Why: privacy.
- Shortlists are saved in `public.shortlists` with no anon/authenticated access; `match.server.ts` reads and writes them with the admin client, and a list is reachable only by its uuid at `/results/$id`. Why: the app has no accounts, so the unguessable id is the access key.
- Profile links are enriched softly in `buildProfile`: website by direct fetch, LinkedIn via the Apollo connector (`APOLLO_API_KEY`), X via the X connector (`X_API_KEY`); a missing connection or failed read becomes a notice on the results page, never an error. Why: links are optional.
- An uploaded CSV is parsed in the browser, saved to `public.attendees` by `uploadAttendees` (one `upload_id` per file), and `findMyPeople` receives only the `uploadId` and reads the people back from the table. Why: the table is the source of truth for uploads; same service-role-only access as shortlists.
- No Supabase Edge Functions: server work is `createServerFn` in `src/lib/*.functions.ts`. The user's requested `find-matches` function is `findMyPeople`. Why: the stack runs server logic in the app itself.
- An attendee profile is name, headline (`title` mirrors it), company, location, interests and four http(s)-only links; the new `public.attendees` columns are nullable and `normaliseMatch` fills the gaps when reading a saved shortlist. Why: shortlists saved before these fields existed must keep rendering.
- Only name, headline, company, location, interests and URL-free notes go to the ranking model; links are never sent, and CSV bookkeeping notes and link values are dropped while parsing. Why: links add nothing to matching and bookkeeping misleads the model.
- Interest tags for people without interests come from the batched ranking call, restricted to `INTEREST_TAGS` by `cleanTags`, and are stored only in the shortlist's matches. Why: one AI call per batch, and no tag outside the fixed list.
- Event pages go through `pageText` with off-site hrefs kept inline as `[link: …]`; an extracted link is kept only if that exact marker is in the page text, and event-page people are saved to `public.attendees` like an upload. Why: links must never be invented.
- The user picks themselves by row `position` within an `upload_id` (`selfPosition`); `loadAttendees` returns that row as `self` and leaves it out of the people ranked. `readEventPage` saves an event page as an upload first so the same picker works for links. Why: one mechanism for both list sources, no new columns.
- New shortlists store `{ me, people }` in `shortlists.matches`; older ones are a plain array, and `readSaved` reads both. Why: the "Your profile" card needed a home without a schema change.
- The user is tagged by `tagSelf` (fixed tag list) when not on the list or when they have no interests; a tagging failure never blocks matching. Why: tags are a nicety.
- Every person read from a list (up to `MAX_ATTENDEES`, excluding the user's row) must come back ranked: `assembleMatches` keeps unassessed people at score 0 with `UNASSESSED`, and `findMyPeople` fails if output count differs from input count. Why: nobody may be silently dropped.
- Ranking batches run through `mapLimit` with `PARALLEL_BATCHES` at once and one retry each; out-of-credits is never retried, and a run where nothing could be ranked is an error, not a list. Why: long lists must not hit rate limits.
- `loadAttendees` reads rows in pages with `.range()`. Why: a single request returns a capped number of rows.
- Rank numbers come from one `rankMatches` pass over the whole list and never change when the results page is searched; the CSV (`rankedCsv`) is built in the browser from the same order and guards cells against spreadsheet formulas. Why: rank on screen and in the file must agree.
