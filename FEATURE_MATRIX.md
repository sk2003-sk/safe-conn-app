# Feature matrix

Statuses describe the current code and test evidence. Hosted acceptance is a separate release check.

| Area | Available in the existing application | Pending |
| --- | --- | --- |
| Home feed | Server-rendered following feed, suggested people, photo and video posts, likes and comments | Ranked recommendations, pagination and performance baselines |
| Explore | Server-rendered discovery grid, people search and all-user directory, visible-post hashtag trends, exact topic filtering, photo/video/text filters, engagement ranking, and a For you sort that learns hashtag interests from the viewer's own recent likes | Richer search facets and AI recommendation ranking |
| Reels | Dedicated server-rendered video feed, visibility-scoped queries, viewport-triggered muted playback with an original-sound toggle, in-composer start/end trim export with original audio, and existing post engagement controls | Licensed audio library and browser-specific hosted trim verification |
| Stories | Moderation-checked photo/video uploads, up to eight text, poll, manually entered place, and music-credit stickers per Story, audience-scoped poll voting and aggregate results, 24-hour viewer, owner history, read indicators, private replies, full-screen Highlight playback, and profile Highlights for archived Stories. All remaining legacy Story image objects have been copied to `story-media`, Story references updated, and public originals removed; production checks found zero remaining legacy Story rows or objects. Local tests cover audience, range playback, URL validation, and source-URL protection. | Licensed music playback; signed-in hosted verification of Highlight interactions and poll voting; one archived video displayed an unable-to-play error during the latest hosted check |
| Notes | Feed notes with a 60-character limit, server moderation, mutual-follower visibility, block-aware RLS, realtime refresh, owner edit/remove, and 24-hour expiration | Signed-in hosted interaction verification |
| Messaging | One-to-one and named group chats (3–32 members), secure RPC-only creation, participant-scoped reads/messages, private attachments, SSR and realtime. Group names and sender identities render in the conversation UI. Persistent per-member delivery/read receipts sync across devices and show Sent, Delivered, or Seen status. | Hosted signed-in messaging verification and calls |
| Broadcast channels | Server-rendered channel directory; members can create, join and leave channels; only owners can publish moderated text updates through `/api/publish`; membership-scoped reads and realtime updates. Production RLS and grants deny direct client writes. | Signed-in create/join/publish interaction verification; calls and Live streaming |
| Live | Broadcast-channel updates are available | Live video broadcasts, guests, moderation and interactions |
| Profiles | Profiles, public/private account setting, requested/approved follows, blocking, account reporting, discovery and editing | Richer customization |
| Notifications | Like, comment, follow and message activity, unread indicators and progress sync | Hosted multi-device verification, push and granular preferences |
| Saved and Settings | Synced saved posts, private collections, story history, highlight create/edit/remove and sign-out | Collection and Highlights interactions need signed-in browser verification |
| Professional dashboard | No creator dashboard | Analytics, business accounts and monetization |
| AI | Text fallback and provider-backed safety checks | Ranking, content assistance and hosted media moderation verification |
| Security and privacy | Auth, row ownership, private chat and Story media, guarded routes, database-enforced private-account audiences, blocking and private reports. Post and Story publishing rechecks moderation server-side; production denies `anon` and `authenticated` table-level inserts and has no Post/Story insert policies, leaving writes to the server `service_role`. | Signed-in publish verification, account protection controls |
| Administration | No admin dashboard | Reporting queues, audit logs, platform and moderation tools |
