# Feature matrix

Statuses describe the current code and test evidence. Hosted acceptance is a separate release check.

| Area | Available in the existing application | Pending |
| --- | --- | --- |
| Home feed | Server-rendered following feed, suggested people, photo and video posts, likes and comments | Ranked recommendations, pagination and performance baselines |
| Explore | Server-rendered discovery grid, people search and all-user directory | Trends, advanced search, recommendation ranking |
| Reels | Video attachments | Dedicated feed, editing, audio and licensing |
| Stories | Media uploads, 24-hour viewer, owner history, read indicators, private replies, profile Highlights for archived Stories. Mutual-follow and public story audiences, private delivery and share links verified locally; Highlights schema deployed. Highlight title/Story editing and removal are implemented with owner-only RLS coverage. | Legacy asset migration, stickers and polished full-screen playback; signed-in hosted verification of Highlight interactions |
| Messaging | One-to-one chat, private attachments, SSR and realtime. Atomic thread creation verified locally. | Hosted rollout, groups, calls and richer delivery state |
| Live | No broadcast workflow | Broadcasts, guests, moderation and interactions |
| Profiles | Profiles, public/private account setting, requested/approved follows, blocking, account reporting, discovery and editing | Richer customization |
| Notifications | Like, comment, follow and message activity, unread indicators and progress sync | Hosted multi-device verification, push and granular preferences |
| Saved and Settings | Synced saved posts, private collections, story history, highlight create/edit/remove and sign-out | Collection and Highlights interactions need signed-in browser verification |
| Professional dashboard | No creator dashboard | Analytics, business accounts and monetization |
| AI | Text fallback and provider-backed safety checks | Ranking, content assistance and hosted media moderation verification |
| Security and privacy | Auth, row ownership, private chat media, guarded routes, database-enforced private-account audiences, blocking and private reports. Post and Story publishing rechecks moderation server-side; production RLS has no direct authenticated insert policies for either table. | Signed-in publish verification, legacy media migration, account protection controls |
| Administration | No admin dashboard | Reporting queues, audit logs, platform and moderation tools |
