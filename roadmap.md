# Roadmap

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
