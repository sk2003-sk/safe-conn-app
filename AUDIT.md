# Safe Conn audit

Baseline: `main` at `68c8ba5`. Scope: tracked application routes, account and data services, SQL policies and triggers, storage, existing tests, deployment setup and the unmerged story privacy branch. The previously named tracking files were absent from this checkout and its available Git history.

| Area | Evidence | Gap |
| --- | --- | --- |
| Rendering and navigation | Authenticated request rendering for feed, Explore, stories, profile, chat and notifications. Layout and sidebar provide shared navigation and Settings. | No production Web Vitals, accessibility audit or browser performance budget. |
| Identity and social | Supabase Auth, username reservation, profile field grants, follow graph, people directory. | Account visibility, requested follows, block and report controls need integrated coverage. |
| Stories and storage | One ring per author, a 24-hour timeline, own-story history and private chat replies. New uploads have an authenticated private media route on the development branch. | Hosted rollout and legacy-media migration remain pending. Public URLs previously copied remain readable independently of story expiry. |
| Read state and bookmarks | Settings exposes story history and saved posts. The app synchronizes activity progress through Supabase Auth metadata and uses browser storage for bookmarks. | Production multi-device behavior remains unverified. Bookmarks have no database-backed collection model. |
| Direct chat | Participant RLS, private media, realtime updates and server-generated notifications. | Existing production duplicates need an inventory. Atomic creation has local coverage in this batch. |
| Moderation | Authenticated Next.js API, text fallback, provider-backed image checks. Publishing checks originate in the client. | Ownership policies permit direct writes independent of the application moderation result. This batch rejects text over 4,000 characters. Online media moderation needs a working provider credential. |
| Operations | Local smoke, authenticated SSR and Supabase integration suites. Git remote and Vercel production application exist. | No tracked CI, authenticated hosted schema validation, restore rehearsal or observability runbook. |

`codex/story-privacy-and-settings` at `8f4f293` contains unreleased changes. Review it against current main and test its schema against staged data before using it for the story/privacy rollout.
