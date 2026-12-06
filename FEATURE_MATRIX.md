# Feature matrix

Statuses describe the current code and test evidence. Hosted acceptance is a separate release check.

| Area | Available in the existing application | Pending |
| --- | --- | --- |
| Home feed | Server-rendered following feed, suggested people, photo and video posts, likes and comments | Ranked recommendations, pagination and performance baselines |
| Explore | Server-rendered discovery grid, people search and all-user directory, visible-post hashtag trends, exact topic filtering, photo/video/text filters, engagement ranking, and a For you sort that learns hashtag interests from the viewer's own recent likes | Richer search facets and AI recommendation ranking |
| Reels | Dedicated server-rendered video feed, visibility-scoped queries, viewport-triggered muted playback with an original-sound toggle, in-composer start/end trim export with original audio, and existing post engagement controls | Licensed audio library and browser-specific hosted trim verification |
| Stories | Moderation-checked photo/video uploads, up to eight text, poll, manually entered place, and music-credit stickers per Story, audience-scoped poll voting and aggregate results, 24-hour viewer, owner history, read indicators, private replies, full-screen Highlight playback, and profile Highlights for archived Stories. Older public-bucket Story URLs are now served through a session/RLS-checked route; local tests cover allowed audience, range playback, URL validation, and HTML not exposing source URLs. | Copy old public-bucket assets into private storage and revoke public originals; licensed music playback; signed-in hosted verification of Highlight interactions and poll voting |
| Messaging | One-to-one chat, private attachments, SSR and realtime. Atomic thread creation verified locally. | Hosted rollout, groups, calls and richer delivery state |
| Live | No broadcast workflow | Broadcasts, guests, moderation and interactions |
| Profiles | Profiles, public/private account setting, requested/approved follows, blocking, account reporting, discovery and editing | Richer customization |
| Notifications | Like, comment, follow and message activity, unread indicators and progress sync | Hosted multi-device verification, push and granular preferences |
| Saved and Settings | Synced saved posts, private collections, story history, highlight create/edit/remove and sign-out | Collection and Highlights interactions need signed-in browser verification |
| Professional dashboard | No creator dashboard | Analytics, business accounts and monetization |
| AI | Text fallback and provider-backed safety checks | Ranking, content assistance and hosted media moderation verification |
| Security and privacy | Auth, row ownership, private chat media, guarded routes, database-enforced private-account audiences, blocking and private reports. Post and Story publishing rechecks moderation server-side; production denies `anon` and `authenticated` table-level inserts and has no Post/Story insert policies, leaving writes to the server `service_role`. | Signed-in publish verification, legacy media migration, account protection controls |
| Administration | No admin dashboard | Reporting queues, audit logs, platform and moderation tools |
