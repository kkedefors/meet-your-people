# Roadmap

- [x] Everyone on the list is ranked (up to 1,000), at most 6 batches at once, one retry per failed batch; nobody is dropped
- [x] Results: one continuous ranking with #rank and score on every person, "Ranked all N people", search, and "Download ranked list (CSV)"
- [ ] Try a list close to 1,000 people (checked with 222; a very long list may take several minutes)

- [x] "Are you on this list?" step: search the loaded list for your name, or say you're not on it
- [x] Your own profile is built like an attendee's (picked row + typed fields + website text), tagged when needed, compared field by field, and left out of the ranking
- [x] "Your profile" card at the top of the results page
- [ ] Try "Read list" on a real public event page (both paths were checked with a CSV only)

- [x] Full attendee profiles: headline, company, location, interests and LinkedIn / website / X / Instagram links are read from a CSV or event page, saved, used for matching and shown on each person card
- [x] People with no interests get 1–3 tags from the fixed list, saved with the shortlist
- [ ] Try an event-page link against a real public attendee page with profile links (only CSV uploads were checked end to end)

- [x] Replace About you with five validated profile fields; prioritize networking goals, hide LinkedIn/X, and retain website
- [x] Verify structured-profile matching and existing saved results without schema changes or deployment

- [x] Upload page, AI matching, ranked results page
- [x] Set up Lovable Cloud
- [x] Save each shortlist so the results page survives a reload and has its own link
- [x] Optional profile links added; LinkedIn/X now hidden from the form, personal website retained
- [x] Attendees table: uploading a CSV saves the people there and matching reads from it
- [x] Matching step (asked for as a find-matches Edge Function; built as the app's server-side step): pick out the five best connections; check for a Codex model
- [ ] Reading LinkedIn and X profiles — the user declined Apollo; waits on them choosing a way to read those profiles
- [x] Check the full flow in the running app
