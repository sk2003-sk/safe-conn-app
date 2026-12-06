# Implementation plan

| Phase | Work and exit criteria | Status |
| --- | --- | --- |
| 1 | Inventory the code and schema, document architecture and establish the verified feature matrix. | Baseline completed |
| 2 | Fix reproducible regressions, enforce existing security rules at data boundaries, verify migration compatibility, run local regression suites and verify fixes in a hosted environment. | In progress — server-side moderation publisher deployed; production direct `anon`/`authenticated` Post and Story inserts are revoked and server-role writes preserved. Signed-in publishing verification remains pending. |
| 3 | Complete account, profile and relationship flows. | In progress — private accounts, approvals, blocking and reporting rolled out; richer customization remains. |
| 4 | Complete feed, posts, engagement and saved content. | In progress — synced bookmarks and private collections implemented; hosted collection schema rollout remains. |
| 5 | Complete Stories, highlights, Reels and media workflows. | In progress — Highlights, audience-aware archive reads, full-screen playback, owner edit/removal, moderation-checked text/poll/place/music-credit stickers, audience-scoped poll voting, Reels trim editing, RLS-checked delivery, and migration of the remaining legacy Story images into private storage are complete; licensed music playback, one failed archived-video playback check, and hosted trim verification remain. |
| 6 | Complete Explore, search, trends and recommendations. | In progress — server-rendered hashtag trends, exact topic/media filters, popularity ranking, and a privacy-scoped For you ranking are implemented; richer facets and AI ranking remain. |
| 7 | Complete messaging and notifications. | Pending |
| 8 | Build Notes, broadcast channels, calls and Live. | Pending |
| 9 | Complete privacy, safety and moderation workflows. | Pending |
| 10 | Build creator, business, analytics and administrative workflows. | Pending |
| 11 | Add recommendation and content assistance features. | Pending |
| 12 | Verify responsive UX, transitions and accessibility. | Pending |
| 13 | Expand automated security, accessibility, performance and browser coverage. | Pending |
| 14 | Verify production release, rollback, backups and monitoring. | Pending |

Phase 2 starts with atomic direct-chat creation. Its local acceptance checks are simultaneous reciprocal creation, reuse of existing threads, participant authorization and message delivery, including the authenticated rendered route. Story audience and authenticated storage have local integration coverage. Post and Story publishing now authenticates users, repeats moderation on the server, and writes with the Vercel server-only Supabase service role. The production migration removed authenticated direct-insert policies on December 6, 2026. Hosted acceptance still requires signed-in verification of moderated media publishing alongside media, chat, notification and story flows.

Phase 5 Highlights acceptance: users can select archived Stories from Story History, group them under a unique title, edit a title and its Story selection, remove a Highlight, and view Highlights from a profile; only the profile audience can read a Highlight and its expired Story rows. Owner update/delete and outsider rejection have local integration coverage. Story text, poll, manually entered place, and music-credit stickers are server-moderated and persisted. Poll vote writes use a security-definer RPC that validates Story audience, expiry, sticker/option indices, and disallows owner voting; result reads return only aggregate counts and the viewer's own vote. The Reels composer exports a selected video range with captured original audio where browser support exists, using the existing moderation and publish path. Legacy Story images have been copied to the private bucket, their Story references updated, and public originals removed; SQL confirms no legacy Story references, source objects, or post references remain. Source and replacement metadata sizes and MIME types matched; a production cryptographic checksum comparison was not available. Licensed audio playback, archived-video playback verification, and hosted trim interaction verification remain open.
