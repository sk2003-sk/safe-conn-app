# Safe Conn audit

Current audit: production deployment `dpl_FGT3n2JNKv1ZfcgMty3kMG7RfNzr` plus the current implementation branch and post-deployment Supabase data changes. Scope: application routes, account and data services, SQL policies and triggers, storage, tests, deployment setup and the tracked feature roadmap.

| Area | Evidence | Gap |
| --- | --- | --- |
| Rendering and navigation | Authenticated request rendering for feed, Explore, Reels, stories, profile, chat and notifications. Reels supports local video trim export before the existing moderated publish flow. Layout and sidebar provide shared navigation and Settings. | No production Web Vitals, accessibility audit or browser performance budget; browser-specific trim support needs hosted interaction verification. |
| Identity and social | Supabase Auth, username reservation, field grants, people directory, private accounts, follow requests/approvals, blocks and reports. Local Supabase integration covers the privacy boundaries. | Richer profile customization and production account-protection controls. |
| Stories and storage | 24-hour audience-scoped Stories, private delivery, owner history, Highlights, replies, server-moderated text/poll/manual-place/music-credit stickers, secure poll voting with aggregate results, RLS-checked media delivery, and migration of all remaining legacy Story images out of the public bucket. | Licensed audio playback; signed-in hosted Highlight/vote verification; archived video playback needs another hosted check. |
| Read state and bookmarks | Story history and watched/read progress sync through Supabase; saved posts and collections use database-backed RLS. | Hosted multi-device behavior and signed-in collection interactions remain unverified. |
| Direct chat | Participant RLS, private media, atomic thread creation, realtime updates and server-generated notifications. | Group conversations, calls and richer delivery state. |
| Moderation | Authenticated Next.js `/api/publish` rechecks post/story text and media before service-role writes. Production `anon` and `authenticated` INSERT grants and Post/Story insert policies are removed; `service_role` retains server writes. | Hosted signed-in media publish verification and a confirmed external moderation-provider health check. |
| Operations | Local build, lint, typecheck and authenticated HTTP smoke suites; production deployments and guarded-route checks. Latest run: all 29 checks passed against disposable Supabase credentials. | No tracked CI, full accessibility/performance audit, restore rehearsal, or complete observability runbook. |

Current Stories poll schema is additive. It keeps votes private to the voter and Story owner at the table level; audience-scoped RPCs expose only aggregate counts and the viewer's own choice. Continue the open roadmap in `FEATURE_MATRIX.md` and `IMPLEMENTATION_PLAN.md`.
