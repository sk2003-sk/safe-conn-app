# Progress

## Phase 1

Established an audit, architecture inventory and feature matrix from the existing code. The baseline already included the deployed Settings navigation, Bookmarks, Story History, 24-hour Stories, story replies, request-rendered authenticated pages and realtime chat.

## Phase 2

- Routed existing profile, chat and story-reply entry points through atomic direct-chat creation.
- Added an idempotent database procedure and insert trigger to `db/schema.sql`. Existing chat and message rows are preserved. New requests choose the earliest existing thread for a pair, with its ID as a tie-breaker.
- Kept an exact-match compatibility lookup for deployments where the RPC has not been applied. Serialization requires the database migration.
- Moderation returns a validation error for text over 4,000 characters.
- Extended the Supabase integration and authenticated SSR suites. See [TEST_REPORT.md](TEST_REPORT.md).
- Created the audit, feature matrix, plan, progress, architecture, API, database, security, test, deployment and change records. Updated the existing README.

Phase 2 remains open. The next repository task is enforcing moderation on the write path. The hosted gate requires Supabase administrative access for staging and schema validation, plus a working media moderation credential. Review the unmerged story privacy branch against main before migrating story storage.

The tested batch was pushed to `codex/phase-2-direct-chat` at `fac37c4`. Vercel's preview build needs Supabase settings for the Preview environment. The development branch did not change production.

## Story audience and sharing

- Added per-story mutual-follower and public audiences, with owner history preserved after expiry.
- Adapted the protected storage approach from the unreleased story branch. The media route checks the session and Story RLS before streaming new media.
- Added share links with the device share sheet or clipboard fallback. Linked stories honor access policy and expiry.
- Story videos in protected storage are limited to 50 MB. Previously public assets were preserved and still require a separate migration to revoke old links.
- Publish-time moderation at the database boundary and provider moderation verification remain open.

## Production rollout

Deployed `ee71ae5` on December 1, 2026 after the hosted Supabase transaction installed the chat RPC and trigger, story audience rules and private story bucket. Vercel reported the production deployment ready, and the production alias passed unauthenticated smoke checks.

The final audience policy and playback fix shipped in `db33cae`. The hosted policy now consults visible Story rows before signing protected media for an authenticated viewer. Vercel reported the production deployment ready, and production public routes returned the expected 200, 307 and 401 responses. Provider moderation remains unverified.

## Phase 3 — private accounts and follow approvals

- Added a private-account setting to profile editing and server-rendered profile data.
- Added pending follow requests, cancel, approve and decline controls in Settings.
- Added database-enforced account audiences: posts, comments, likes and public Stories from a private account are visible only to its owner and approved followers.
- Direct client inserts cannot bypass approval for a private account; SECURITY DEFINER routines own the request and approval transition.
- Added integration coverage for request creation, bypass rejection, approval and private-post visibility.

This batch is locally build-verified but is not yet deployed: applying it changes production database permissions and requires a separately confirmed Supabase migration, then authenticated browser verification.

The production migration was approved and installed on December 1, 2026. Vercel deployment `dpl_LRgUnYro8WePq8A6wSPmpEYNfjnH` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); the live login route returned 200 and Settings correctly redirected anonymous traffic to sign-in.

## Phase 3 — blocks and reports (release preparation)

- Added owner-controlled blocks and private account reports.
- A block removes mutual follow/request rows and prevents either account from discovering, reading or engaging with the other's profile, posts and public Stories.
- Added profile actions to block/unblock or report an account, plus disposable integration coverage for relationship removal and report confidentiality.

The safety migration was installed in production on December 4, 2026 alongside synced bookmarks, then deployed in `dpl_8UsqNBYyNJ1ZDnScGiDfm3imRH5Q`.

## Phase 4 — synced bookmarks (release preparation)

- Added a private `saved_posts` data model and owner-only access policy.
- Existing browser bookmarks are retained and merged on sign-in while future changes sync across devices.

The saved-posts schema was installed in production on December 4, 2026 alongside the safety migration, then deployed in `dpl_8UsqNBYyNJ1ZDnScGiDfm3imRH5Q`.

## Phase 4 — bookmark collections

- Added private named collections, collection filtering, and moving saved posts between collections.
- Existing local bookmarks continue to load in the default Saved collection.
- Added database integration coverage for collection and saved-post privacy.

Lint, TypeScript, and the production build pass. The additive `saved_collections` migration succeeded in Supabase on December 4, 2026; Vercel deployment `dpl_CTr7b2x339LgZbx8eqDSM5a2uQ3n` is Ready, with login 200 and anonymous Saved redirecting to sign-in.

## Phase 5 — Story Highlights

- Added a Story History picker for archived Stories and saved titled Highlights.
- Profiles load Highlights through the server-rendered data path and open the included photo or video Stories in a viewer.
- RLS limits each Highlight and its archived Story rows to the owner's current profile audience; inserts and updates verify all Story IDs belong to the owner.
- The additive `story_highlights` table and policy migration succeeded in the production Supabase SQL Editor on December 4, 2026. Vercel deployment `dpl_7vNqha5N1aMHGSzGY34h664bKHXV` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); login returned 200 and anonymous Story History redirected to sign-in (307).
- Highlights can be created from Story History. Editing/removing controls are implemented below; sticker support remains open. A signed-in production interaction test is still needed.

## Phase 2 — server-enforced publishing moderation

- Added `/api/publish`, which validates the Supabase bearer session, repeats the text/photo/video-frame moderation check server-side, derives the author ID from the authenticated user, and writes through the server-only service-role key.
- Routed post and Story publishing through the endpoint; the client-side check remains as immediate feedback before uploading.
- Updated the schema to remove authenticated direct-insert policies for posts and Stories. Existing owner read/update/delete, media upload and engagement rules remain.
- Vercel Production already contains `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` as hidden server secrets. No secret values were read or exposed.
- Vercel deployment `dpl_GAi1RREdm3eqegQmKJdTeihmcNWh` is Ready; the production login page returned 200 and `/api/publish` rejected an invalid bearer token with 401.
- With user confirmation, the production Supabase SQL Editor dropped the direct INSERT policies for `posts` and `stories`. The same query checked `pg_policies` and returned zero INSERT policies for either table.
- The production app rendered the signed-in feed and account navigation successfully. No live test post was created, so the valid-token publish write remains unverified.
- Local lint/typecheck/build and all 24 runnable HTTP smoke tests pass. The disposable Supabase suite now passes its 11 runnable cases; valid-token hosted publishing verification remains pending.

## Phase 5 — Highlight editing and removal

- Added owner controls in Story History to rename a Highlight, change its archived Story selection, or remove it from the profile. Existing server-rendered Highlights remain audience-scoped by RLS; writes use the existing owner-only policies.
- The manager receives archived Stories from the server-rendered history query so users can edit existing selections even when a Highlight contains Stories outside the currently displayed history page.
- The isolated Supabase integration suite verifies owner updates/deletes and rejects outsider edits. All 11 database cases passed; one SMTP-dependent recovery-email case is skipped because the disposable stack has no local SMTP service.
- ESLint, production webpack build, TypeScript, and 24 runnable HTTP smoke checks passed. One signed-in SSR smoke case remains skipped without test credentials.
- No schema migration was needed. Vercel deployment `dpl_26GgruJk6rQUC6uWUnf7kZfeCVGj` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); production login returned 200 and anonymous Story History redirected to sign-in with 307. Signed-in create/edit/remove interaction verification remains open.

## Phase 5 — full-screen Highlight playback

- Replaced the profile Highlight media grid with a responsive Story-style viewer using full-screen image/video playback, progress segments, timed photo advance, video-end advance, tap navigation, and keyboard controls.
- The viewer receives only the audience-scoped Highlights already loaded by the profile's server-rendered Supabase query. No new database policy or migration was needed.
- Lint, production webpack build, TypeScript, and all 24 runnable HTTP smoke checks pass. The signed-in viewer interaction still needs hosted browser verification.
- Vercel deployment `dpl_Cqv2fSnsKWPnXSNEQ5B1NAp422Wk` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); production login returned 200 and an anonymous profile request redirected to sign-in (307).

## Phase 5 — server-rendered Reels feed

- Added `/reels`, which loads the newest 50 video posts on the server through the request-scoped Supabase client. Existing row-level profile visibility rules control which videos can appear.
- Added viewport-based muted playback that pauses videos after they leave view, a useful empty state, and Reels links in desktop and mobile navigation.
- Added the route to the anonymous redirect smoke checks and expanded the proxy matcher after the initial test exposed a missing route guard.
- Lint, production webpack build, TypeScript, and 25 runnable HTTP smoke checks pass; one authenticated SSR smoke check is skipped without configured test credentials.
- Vercel deployment `dpl_65Hm5p3zX7Y6zW9JR8QCJdwUTSN4` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); production login returned 200 and anonymous `/reels` redirected to sign-in with 307.

## Phase 5 — Reels original sound

- Added a sound toggle to Reels playback. Videos remain muted during autoplay until the viewer turns sound on; leaving the viewport still pauses playback.
- Lint, production webpack build, TypeScript, and all 26 runnable HTTP smoke checks pass. Licensed audio-library and editing workflows remain open.
- Vercel deployment `dpl_3ftnbrNtHJy4do8hS8ejNaQURAxp` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); live login returned 200 and anonymous `/reels` redirected with 307.

## Phase 6 — Explore trends and hashtag search

- Ranked up to eight hashtags by post frequency across the latest 200 posts visible to the signed-in viewer, counting each tag once per post.
- Added exact hashtag filtering to Explore search, retained the existing debounced people search, and added video thumbnails to the discovery grid.
- Pure tests cover case normalization, duplicate tags within a post, and exact matching. Lint, production webpack build, TypeScript, and 26 runnable HTTP smoke checks pass; one credential-dependent SSR check remains skipped.
- Advanced search controls and recommendation ranking remain open.
- Vercel deployment `dpl_CQLXNPXSi9tb8smyuzSaE2ftHPVt` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); live login returned 200 and anonymous `/explore` redirected to sign-in with 307.

## Phase 5 — Moderated Story text stickers

- Added up to eight positioned text stickers per Story, each limited to 120 characters. The client previews stickers before publishing; the server validates bounds and sends sticker text through the publish moderation check before inserting it. Story viewers and archived Highlights render the saved stickers.
- Applied the additive production migration `db/migrations/20261206_story_text_stickers.sql`; verified the `stories.stickers` JSONB column, default `[]`, and non-null constraint in Supabase.
- `npm test` passed: lint, production webpack build, typecheck, and 27 runnable smoke checks (one signed-in SSR check skipped without test credentials). Supabase integration passed 12 cases, with one SMTP-dependent recovery case skipped. Coverage verifies sticker persistence for an approved viewer and default empty sticker arrays. One initial local Realtime delivery timeout passed on rerun.
- More Story sticker types (polls, location, music), legacy asset migration, and signed-in hosted UI verification were still pending at this checkpoint; later entries record those follow-up changes.
- Pushed as commit `97a4c55` to `codex/phase-2-direct-chat`. Production Vercel deployment `dpl_BUS4Pj9L8ZTMYBZENQ2YrqwUmpM8` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); `/auth/login` returned 200 and anonymous `/stories` redirected to sign-in with 307.

## Phase 5 — Story poll stickers

- Added a Story poll composer with a moderated question and two answer choices. Viewers can vote, change their answer, and see aggregate percentages; Story owners see results but cannot vote.
- Added an audience- and expiry-checked `vote_story_poll` RPC and aggregate-only `story_poll_results` RPC. Vote rows are RLS protected; browser clients cannot insert/update/delete directly. Invalid sticker or option indices are rejected.
- The production additive migration created `story_poll_votes`, its RLS policy, and the vote/result functions. Follow-up SQL hardened missing/non-poll index validation; production functions were verified as `SECURITY DEFINER`.
- Local Supabase integration passes 12 cases, including vote replacement, owner and outsider rejection, aggregate results, and direct-write denial. One SMTP-dependent recovery test is skipped. The full frontend suite passes 27 smoke checks, with one signed-in SSR test skipped without credentials.
- The first database runs raced the just-reset local Realtime container; service logs showed replication readiness after startup. The suite passed once the container was ready.
- Pushed as commit `224dbbc` to `codex/phase-2-direct-chat`. Production Vercel deployment `dpl_5GgxgQ6GRterZxfK6MJitavNos63` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); live login returned 200 and anonymous `/stories` redirected with 307.

## Phase 5 — Story place stickers

- Added a manually entered place label with a map-pin style in Story preview and playback. Place text is moderated on the server like other sticker text. The editor clearly states it does not request device location; no GPS coordinates are collected.
- No database migration was needed because place stickers use the existing validated JSONB sticker array. Integration verifies place sticker persistence for an eligible Story viewer; smoke assertions cover normalization and moderation text.
- `npm test` passes with 27 smoke assertions (one signed-in SSR skip); Supabase integration passes 12 cases (one SMTP recovery skip). Signed-in production composer shows the place label field and confirms no device location request; no Story was published during verification.
- Pushed as commit `85f52a2` to `codex/phase-2-direct-chat`. Production deployment `dpl_3hA8dDy2ioCcRjvjatEumJhd1ne1` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); login returned 200 and anonymous `/stories` redirected with 307.

## Phase 5 — Reels video trim editor

- Added a video editor to the post composer with start/end controls and a local preview. Applying a trim exports a new clip with the selected range and captured original audio on browsers that support `captureStream` and `MediaRecorder`; progress is shown and publish/attachment controls are disabled during export.
- Trimmed clips continue through the existing client and server moderation checks and `/api/publish` flow. Browsers without capture/export support retain the original clip for publishing. No schema change was required.
- `npm test` passes: lint, production webpack build, TypeScript and 28 runnable HTTP smoke checks; one signed-in SSR check is skipped without test credentials. Pure tests cover trim normalization and bounded progress.
- Licensed audio and hosted browser-specific trim verification remain open.
- Pushed as commit `1e51f63` to `codex/phase-2-direct-chat`. Production deployment `dpl_zx9sGSYZ7CJTjNN72Avrz8itg5eF` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); login returned 200 and anonymous `/reels` redirected to sign-in with 307.

## Phase 5 — Story music-credit stickers

- Added a positioned music-credit sticker with track title and artist. Both fields use the existing Story sticker moderation and JSONB persistence flow; the composer and Story viewer render the saved credit.
- The sticker displays attribution text only and does not embed or play audio. This adds no database migration and does not resolve the separate licensed-audio playback requirement.
- Frontend automated checks pass 28 smoke cases; the disposable Supabase suite passes 12 cases with one SMTP-dependent recovery case skipped. Story audience and sticker persistence assertions passed; the unrelated Realtime chat case failed once during startup and passed on rerun.
- Licensed audio playback and signed-in hosted interaction verification remain open.
- Pushed as commit `d4d781f` to `codex/phase-2-direct-chat`. Production deployment `dpl_4x55rf31qYuAyjjfJuJjJZvdkBFq` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); login returned 200 and anonymous `/stories` redirected to sign-in with 307.

## Phase 5 — Legacy Story media access gating

- All Story playback surfaces now use `/api/story-media/{id}`. The route first resolves the Story with the signed-in viewer's RLS context, then serves private-bucket media through a short-lived signed URL or legacy public-bucket media only from the same Supabase project and the owner's `stories`/`posts` path.
- External origins and non-image/video Story rows are rejected. Authenticated smoke coverage verifies legacy byte/range delivery, external URL rejection, private audience rejection, and server-rendered Story URLs that do not expose the source URL.
- Added `scripts/migrate-legacy-story-media.mjs` as a guarded, idempotent migration utility. It checks the expected Supabase project, verifies content hashes after copying, updates Story references, and only removes an unshared public source after checking post/story references. Local apply was exercised on disposable fixtures earlier; its current local dry run also completed successfully.
- Completed the production data migration through the signed-in Supabase dashboard: copied the two remaining public Story images to owner-specific paths in `story-media`, updated both Story rows, then removed the two public originals after confirming there were no post references. Production SQL verification returned zero legacy Story URLs, zero original storage objects, zero post references, and two private replacement objects with matching byte sizes and MIME types. This manual dashboard copy did not provide a cryptographic checksum comparison.
- The old public object URL now returns an object-not-found response. Login returns `200`, anonymous `/stories` redirects with `307`, and anonymous Story media returns `401`. Story History loaded for the signed-in account; one archived video playback check showed “Unable to play media” and remains under investigation.
- `npm test` passed with all 29 checks, including the signed-in SSR test against the disposable Supabase stack.
- Pushed as commit `a9b0030` to `codex/phase-2-direct-chat`. Production deployment `dpl_ARrUJ8rKGWQBsen5iXSEfbTtdLXd` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); login returned 200, anonymous `/stories` redirected with 307, and anonymous Story media returned 401.

## Phase 6 — Explore media filters

- Added combined Explore media filters for all posts, photos, videos, and text posts alongside topic search.
- Added pure tests for media filter results. Lint, production webpack build, TypeScript, and 26 runnable HTTP smoke checks pass. Richer facets and recommendation ranking remain open.
- Vercel deployment `dpl_EktdECrfweb3CzhqMrUxW44V1xxm` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); production login returned 200 and anonymous `/explore` redirected with 307.

## Phase 6 — Explore popularity ranking

- Added an optional Popular sort using aggregated like/comment counts and a transparent recency decay; Newest remains the default.
- The Supabase integration test verifies embedded interaction aggregates without loading liker/commenter identities. The suite passes 12 cases, with only the local SMTP recovery test skipped.
- Lint, production webpack build, TypeScript, and all 26 runnable HTTP smoke checks pass. Personalized recommendations and richer search facets remain open.
- Vercel deployment `dpl_yRRZn74YRpuH5nSsX65tRwVXnHGZ` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); live login returned 200 and anonymous `/explore` redirected with 307.

## Phase 6 — personalized For you ranking

- Added a For you sort that extracts up to five hashtag preferences from the signed-in viewer's 100 most recent likes, then ranks visible Explore posts using matching topics, engagement, and recency decay. Newest remains the default.
- The preferences query runs with the viewer's request-scoped Supabase client and only reads their own like rows; candidate content remains subject to RLS. The local database suite verifies the own-like topic source. No database migration was needed.
- Frontend checks pass 26 runnable assertions; database integration passes 12 assertions. One signed-in SSR check and one SMTP-dependent password recovery test are skipped due missing test environment credentials/service.
- Vercel deployment `dpl_HGRaHEv1D9KiY5S2Zh5JDvQapiAs` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app); live login returned 200 and anonymous `/explore` redirected with 307.

## Phase 7 — Enforce the moderated publishing boundary

- Added the idempotent SQL migration `db/migrations/20261206_lock_post_story_inserts.sql`. It removes Post and Story INSERT/ALL policies, revokes table INSERT from `PUBLIC`, `anon`, and `authenticated`, and grants it to `service_role` for the server-side `/api/publish` handler.
- Applied the migration to production after explicit user approval. SQL verification passed: client roles cannot INSERT either table, `service_role` can INSERT both, and no matching INSERT/ALL policies remain.
- `npm test` passed all 29 checks, including authenticated SSR. Supabase integration passed 12 checks; the SMTP-dependent password-recovery test was skipped. One preceding integration run hit the known Realtime startup timing failure; the immediate rerun passed.
- No application runtime logic changed. The tracked batch was pushed as commit `6d5e8c4` and deployed to Vercel production as `dpl_49zr9Ci4GhnAfY1VTxeePt6PPKqs`. Live checks returned login `200`, anonymous `/stories` `307`, and anonymous Story media `401`. Signed-in hosted publishing still needs an end-to-end browser verification.

## Phase 8 — Move legacy Story images into private storage

- Migrated the two remaining public Story images into the private `story-media` bucket, preserving owner-scoped paths. Updated both production Story rows and removed their public objects only after confirming no Post rows referenced either object.
- Production SQL checks: legacy Story rows `0`, legacy public objects `0`, Post references to old objects `0`, migrated Story references `2`, private replacement objects `2`. Original and replacement object sizes and MIME types matched. The dashboard workflow did not expose an independent cryptographic checksum check.
- Production verified the old raw object URL is no longer accessible (object-not-found response). Anonymous Story API access remains `401`; login remains `200`; anonymous `/stories` redirects `307`.
- Story History loaded for the signed-in account, but a direct check of one archived video showed “Unable to play media.” The migrated rows were images; that video issue is a separate hosted verification gap.
- Pushed as commit `7b7d239` and deployed to Vercel production as `dpl_FGT3n2JNKv1ZfcgMty3kMG7RfNzr`. Final live checks returned login `200`, anonymous `/stories` `307`, anonymous Story media `401`, and the deleted public source `400`.

## Phase 7 — named group chats

- Added group conversations with a title and 2–31 selected members, plus the creator. The create RPC validates membership limits, duplicates, self-adds, missing profiles and block relationships.
- Removed direct client chat insertion. Direct and group conversations are created through SECURITY DEFINER RPCs; participant RLS protects chat and message reads. A database constraint enforces valid direct/group shapes and group-title length.
- Added the chat rail group-creation flow, selected-member controls, group titles/member counts, and sender names/avatars for incoming group messages.
- Applied the additive migration to production. SQL verification passed: `chat_type` and `title` columns exist, the group-create RPC exists, and the authenticated role cannot insert directly into `chats`.
- `npm test` passed: ESLint, optimized webpack build, TypeScript, and 28 HTTP smoke tests; one signed-in SSR test was skipped because test credentials were not configured. The first run hit localhost bind restrictions, then passed with local-network access.
- `npm run test:integration` could not start because the disposable Supabase stack was stopped; Docker is unavailable in this environment. No integration result is claimed for this batch.
- Pushed implementation commit `907fe19` and sign-in-copy fix `12665c1` to `codex/phase-2-direct-chat`. Production deployment `dpl_WAtgmtfikvd2WMuR6oaoy7j5VxcX` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app); live login returned 200, anonymous chat returned 307, and the rendered login page shows the group-chat copy. Local `/auth/login` returned 200 at `http://localhost:3000`.
- Calls, delivery acknowledgements and signed-in hosted messaging interaction remain pending.

## Phase 7 — persistent read receipts

- Added the private `chat_read_states` table and `mark_chat_read` SECURITY DEFINER RPC. Each member can advance their own read-through marker only while they belong to the chat; supplied timestamps are capped at the latest incoming message.
- Receipt rows are readable only to chat participants. Authenticated clients cannot insert or update them directly; Supabase Realtime publishes changes to other members.
- The chat view syncs read progress on visible/focused conversation updates and displays who saw the latest message. Read markers persist across devices.
- Production migration succeeded. SQL checks confirmed the table and RPC exist, participants have SELECT, direct INSERT is denied, and the table is in `supabase_realtime`.
- `npm test` passed: lint, production build, typecheck and 28 HTTP smoke cases; one authenticated SSR case was skipped without credentials. Database integration assertions were added for member-only receipts and direct-write denial but could not run because Docker/local Supabase was unavailable.
- Commit `e7b9dff` was pushed to `codex/phase-2-direct-chat`; Vercel production deployment `dpl_BY5ZmnwXvFQNtHjBnVfMW1XRtmTB` is Ready. Live login returned 200, anonymous `/chat` redirected with 307, and local `/auth/login` returned 200.

## Phase 7 — Sent, Delivered and Seen status

- Extended each private chat read-state row with `last_delivered_at`; reading a conversation also advances delivery progress. Added `mark_chat_delivered`, which verifies membership and clamps delivery progress to the latest incoming message.
- The UI advances delivery status when incoming messages load. It shows Sent when there is no recipient receipt, Delivered after another member has loaded it, and Seen after they open the conversation. Group chats show how many recipients have received or read the latest outgoing message.
- Production migration succeeded. SQL checks confirmed `last_read_at` is nullable, `last_delivered_at` and `mark_chat_delivered` exist, authenticated users can call the RPC, and direct receipt inserts remain denied.
- `npm test` passed: lint, production build, typecheck and 28 HTTP smoke cases; one authenticated SSR case skipped without test credentials. The added integration assertions cover forward-timestamp clamping, read/delivery state, member privacy and direct-write denial; local Supabase integration could not run because Docker is unavailable.
- Commit `b295880` was pushed to `codex/phase-2-direct-chat`; Vercel deployment `dpl_YXaw1HnXa1GcTCtWMgDRnsz9SoMy` is Ready. Live login returned 200, anonymous `/chat` redirected with 307, and local `/auth/login` returned 200.
- Production call features remain open: reliable audio/video calling needs a TURN/SFU deployment and account configuration; none is connected to this project yet.

## Phase 8 — Notes

- Added one active Note per member, capped at 60 characters with 24-hour expiry. The feed server-renders mutual-follower Notes and the realtime client refreshes changes and expirations.
- Added a Notes composer for create, edit, and remove. Publishing uses `/api/publish`, authenticates the member, runs text moderation, and writes with the server-only service role.
- Added RLS requiring mutual follows and no block, and denied authenticated direct insert/update. Owners can remove their own Note; only the owner and eligible mutual followers can read active Notes.
- Added `db/migrations/20261206_notes.sql` and mirrored its objects in `db/schema.sql`.
- `npm test` passed: lint, optimized webpack build, TypeScript, and 28 smoke cases; one credential-dependent signed-in SSR case was skipped. The Supabase integration suite could not start because this environment has no disposable local Supabase test key.
- Applied `20261206_notes.sql` to production. SQL verification confirmed the Notes table and RLS, denied client INSERT/UPDATE, owner DELETE permission, server-role INSERT/UPDATE, Realtime publication, and the mutual-follow policy/function.
- Pushed implementation commit `3d991dd` to `codex/phase-2-direct-chat` and deployed production as `dpl_F3W2voEqLtMUt1ufPvmtgTrGMQ1L` (`READY`) at [sma-app-3.vercel.app](https://sma-app-3.vercel.app). A signed-in production feed rendered the Notes section and opened the composer; no Note was published during verification.
- Production calling still requires a TURN/SFU provider and credentials; Live streaming remains unimplemented.

## Phase 8 — moderated broadcast channels

- Added a server-rendered `/channels` page and navigation entry. Members can create channels, join or leave visible channels, and read recent updates with Realtime refresh.
- Channel owners can publish text updates only through authenticated `/api/publish`; the endpoint applies moderation and confirms channel ownership before writing with the service role. Database grants deny client table writes; RLS restricts update reads to members and respects profile visibility.
- Added `db/migrations/20261206_broadcast_channels.sql` and mirrored its schema in `db/schema.sql`. Applied the migration to production. SQL checks confirmed all three tables and Realtime publication, denied authenticated INSERT/UPDATE/DELETE for messages, service-role INSERT and authenticated channel-create RPC access.
- `npm test` passed lint, production build, typecheck and 30 smoke cases; one signed-in SSR test was skipped without credentials. The database integration suite could not run because disposable local Supabase keys are unavailable.
- Pushed `0559d7d` to `codex/phase-2-direct-chat` and deployed as `dpl_2mcHzFd7gP7yjTEHVCZ5uD1JiW8X` (`READY`) at [sma-app-3.vercel.app](https://sma-app-3.vercel.app). The signed-in production `/channels` page and create form rendered; no production channel or message was created.
- Calls remain dependent on a provisioned TURN/SFU service and credentials. Live video, licensed audio, richer AI ranking, creator/admin workflows, and comprehensive accessibility/performance/restore audits remain on the roadmap.

## Phase 9 — authenticator-based account protection

- Added Settings support for Supabase Auth TOTP factors: QR/manual-key enrollment, code verification before activation, pending enrollment recovery, verified factor status, and confirmed removal.
- No database migration is required. Codes and setup secrets are kept in component memory only; the setup view does not persist them to the application database.
- `npm test` passed ESLint, optimized production build, TypeScript and 30 HTTP smoke checks; one credential-dependent signed-in SSR case was skipped. The hosted factor flow was not exercised to avoid enrolling or changing the signed-in production account.
- Pushed `b2e34cf` to `codex/phase-2-direct-chat`; production deployment `dpl_8s3BatpzK3anpKcsafrrSmtd5EyN` is READY at [sma-app-3.vercel.app](https://sma-app-3.vercel.app). Signed-in Settings rendered the authenticator setup control; no factor was enrolled or removed.
- Remaining Phase 9 work includes recovery/account protection review and broader moderation/admin workflows.

## Phase 10 — Creator insights

- Added `/dashboard/professional` with totals for posts, likes and comments received, followers and following. Ranks up to six of the account's 20 latest posts and links to each post.
- Added Creator insights and Broadcast channels links in Settings so both features are reachable on mobile.
- All 32 smoke tests passed against disposable Supabase, including signed-in rendering, real engagement counts, ranked posts, account isolation, and anonymous redirects. The database integration suite now runs against the same isolated stack.
- Pushed `1339c6e` to `codex/phase-2-direct-chat` and deployed it as `dpl_Am2W2kSac5H4ZUriWzqVQEQG7irF`. The signed-in production dashboard displayed account counts and the expected empty state for recent posts. The mobile Settings link opened the dashboard.

## Phase 8 follow-up — Notes in Messages

- Moved Notes above the conversation list in Messages. Removed its query, UI and realtime subscription from Home.
- The Messages list and conversation sidebar use the existing note permissions, composer and storage.
- Signed-in HTTP coverage checks the new placement, Home exclusion and note audience rules.
- Pushed `24a7261` and deployed it as `dpl_9KH4CSrWpdLXbKVhdsXKLCoztdCf`. The signed-in production browser confirmed Notes is absent from Home, appears above search in Messages and opens the composer.

## Phase 9 follow-up — two-step sign-in enforcement

- Added an authenticator challenge to sign-in and password recovery, a safe return route, and server checks for protected pages and app APIs. Enrollment uses the SDK's QR image and lets members retry a settings load.
- Added restrictive policies for 21 app tables and the app's Storage buckets. Added verification checks to privileged database functions while preserving their deployed bodies, including existing production differences. Fixed circular Story and Highlight write checks with an ownership-only function.
- Verified with disposable Supabase. All 35 HTTP smoke and 16 database integration tests passed, including real authenticator enrollment and verification, private Story media, Highlight ownership, Realtime delivery and a password recovery email request.
- Confirmed the hosted TOTP provider is enabled and ran the database migration inside a rollback-only production transaction before release.
- Pushed `b124266` and deployed it as `dpl_EB5PGADFBtJq32gPBPGR4NxxRW92`. Applied `20261207_require_enrolled_mfa.sql` after the application deployment was ready. The live database confirmed 22 restrictive policies and 21 guarded functions. The signed-in production Settings page loaded the authenticator setup control. Existing production accounts were not enrolled or changed during this check.

## Phase 7 follow-up — private group attachments

- Replaced the direct-only Storage checks with the conversation membership rule used by messages. Members can read eligible chat attachments, and writes require the member's own conversation path.
- Added a restrictive message insert policy that verifies the file exists in private Storage and belongs to the sender and the conversation. Existing messages retain their read rules. The composer now checks the private upload size limit when a file is selected.
- The attachment integration test reproduced the previous upload failure. It passes after the migration, including member downloads, signed URL authorization, denial for outsiders and rejection of cross-chat or nonexistent references. All 35 smoke tests and 17 integration tests passed.
- The production preflight found no existing group attachments or nested legacy paths. A rollback-only run confirmed the new policies compile and the bucket and MFA protections remain in place.
- Pushed `9b7f48b` and deployed it as `dpl_FMV3LQMSo87PxhzBgrCtFK2iNLjp`. Applied `20261207_private_group_attachments.sql` and verified the four Storage membership policies, message reference guard, private bucket and MFA policy in production. Signed-in Messages and the group creation controls loaded. Attachment transfer was exercised with disposable accounts.

## Phase 7 follow-up — replies to individual messages

- Added a Reply action to direct and group messages, a removable quote in the composer, and a persisted quote above the sent reply. If the original is loaded, selecting the quote scrolls to it and moves focus to it.
- Added a same-conversation foreign key and a quote lookup that uses the current viewer's row policies. Deleting an original message clears the reference and leaves the reply text in the conversation. Group chat titles now render in the initial server response.
- All 36 smoke tests and 18 database integration tests passed. Verified a full group reply send, quote navigation and persistence after reload in the browser with disposable accounts.
- Pushed `da724cc` and deployed it as `dpl_EyBj7yWUhZD51hbHLrXoP2sskhw5`. Applied the additive reply migration and verified the nullable reply field, same-chat foreign key, viewer-visible quote lookup and authenticated-only permission in production. The hosted browser check was unavailable due to an automatic review usage limit.

## Phase 7 follow-up — conversation and message search

- Added a separate filter for existing conversations by group title, participant name or username. The person finder remains available for starting a conversation.
- Added whole-history message text search inside each direct and group chat. Matches show sender and time and expand to the full text. Results load 20 at a time using a stable cursor and the existing member-scoped database policies. This release uses the existing schema.
- All 36 smoke tests and 19 database integration tests passed. The search integration verifies matches beyond 500 newer messages, case and punctuation handling, stable pagination with tied timestamps and new messages, and denial for nonmembers.
- Pushed `76e5c46` and deployed it as `dpl_4P6ypasxYGyG45R4LoBQXLC36nam`. Vercel reported Ready and confirmed the production alias. The production browser review remained unavailable during this release.

## Phase 7 follow-up — message editing

- Added an inline editor and an Edited label to direct and group conversations. The editor changes message text and preserves its send time, attachment and reply context.
- The server verifies sign-in and two-step authentication and moderates the new text. A service-only database function checks the author, membership and previous edit timestamp. Database inserts clear any client-supplied edit timestamp.
- All 36 smoke tests and 20 database integration tests passed. Production preflight confirmed existing message row security and denied client updates. The additive migration compiled in a rollback-only production transaction.
- Pushed `244f155`, applied `20261207_message_edits.sql`, and deployed `dpl_H2ezW5LwjbvRVF1W9LdjRLzR35EW`. The committed production schema confirmed the nullable edit timestamp, insert guard and service-only edit function. Vercel reported Ready and assigned the production alias.
- A disposable browser session verified the inline editor, updated rail preview, Edited label, persistence after reload, matches in message search and the conversation filter's empty state. Automatic review denied access to the existing signed-in production browser session.

## Phase 7 follow-up — message forwarding

- Added a searchable destination picker and a Forwarded label for text and current private chat attachments. The copy carries the sender who forwarded it and omits the source conversation's sender, quote and Story references.
- The server checks membership, two-step sign-in, blocks and text moderation. Private file copies stay hidden until the destination message exists. The same request ID produces one message, and an unused copy from a concurrent retry is removed.
- All 37 HTTP smoke and 21 Supabase integration tests passed. Production preflight confirmed the existing member-scoped media rules and private bucket. The forwarding migration compiled and rolled back in a production dry run.
- Pushed `babc93c`, applied `20261207_message_forwarding.sql`, and deployed `dpl_DETs6NASMtA7EwfQ58o3suekTHMU`. The production catalog confirmed the server-only function and all four restrictive Storage rules. Vercel reported Ready and assigned the stable production URL.
- In the disposable browser, the sender filtered destinations by name, forwarded a photo with text, and loaded the photo and Forwarded label in the destination. Signed-in production browser verification remains unavailable under the existing automatic review restriction.

## Phase 7 follow-up — Unsend

- Added an author-only Unsend action and confirmation. The chat displays a marker after the operation, removes the original text and attachment, clears stale drafts, and updates search and quotes.
- Existing private paths become inaccessible when their final message reference is removed. The server then removes the object using the Storage API. The retained path supports retries if Storage does not confirm the removal. Independent forwarded copies remain available.
- All 37 HTTP smoke tests and 22 database integration tests passed. The production migration passed a rollback-only dry run.
- Pushed `0c03b01`, applied `20261210_message_unsend.sql`, and deployed `dpl_B7Ngcuj9Ae7Ex8Cw2XGHY1i5Fb6v`. The production catalog confirmed the Unsend column, server-only function, private attachment ledger and restrictive Storage rule. Vercel reported Ready and assigned the production URL.
- The disposable browser test confirmed that Unsend immediately cleared the active search result and removed an existing quote's excerpt. The reply and unsent marker remained visible after reload. The signed-in production browser check remains pending under the existing approval restriction.

## Phase 7 follow-up — group management

- Added Group details with group renaming, member addition and removal, admin role changes, and a confirmed Leave group action. Group creation still starts with three people. Groups keep working below that size when people leave, and a remaining member becomes admin if the last admin leaves.
- Membership changes are serialized in a database function that enforces two-step verification and blocks. Removed members receive a private Realtime signal so the open chat can clear as soon as access changes. The add-member picker states that new members can read the existing history.
- All 37 HTTP smoke tests and 23 database integration tests passed. Production preflight found zero groups to backfill and confirmed direct participant updates are denied. The migration passed a rollback-only production dry run.
- Pushed `2607155`, applied `20261210_group_management.sql`, and deployed `dpl_4tbxvKE2VCfjbfsw2cDRzTjM1PbL`. Production confirmed the admin column, authenticated-only management RPC, denied direct membership writes, and the Realtime publication. Vercel reported Ready and assigned the production URL.
- The disposable browser verified renaming, adding, promoting and removing a member, and leaving the group. The promoted member could still manage the renamed two-person group. The signed-in production browser check remains pending under the existing approval restriction.

## Phase 7 follow-up — private group photos

- Added admin controls to add, replace and remove a group photo. Members see it in Group details, the conversation list and the chat header. The server normalizes uploads to a small WebP thumbnail.
- Photo requests check current group membership and two-step sign-in. Replacement and removal update the current thumbnail and its version in one transaction, and old URLs stop resolving.
- All 38 HTTP smoke tests and 24 database integration tests passed. The production migration passed a rollback-only dry run.
- Pushed `d570ae1`, applied `20261211_group_photos.sql`, and deployed `dpl_J6E6DEBkLqvTpo2b6XkVY5M8ZnCw`. Production confirmed row-level protection and server-only writes. Vercel reported Ready and assigned the production URL.
- The disposable browser confirmed upload, image rendering in the dialog, rail and header, and removal after reload. The signed-in production browser check remains pending under the existing approval restriction.

## Phase 7 follow-up — notification preferences

- Added account-level Settings controls for likes, comments, follows and new message alerts. The database suppresses future alerts for disabled types while preserving previously delivered alerts and normal chat unread state.
- All 38 HTTP smoke tests and 25 database integration tests passed. Tests cover preference persistence, private access, two-step sign-in and delivery to other group participants. The production migration passed a rollback-only dry run.
- Pushed `9619ec0`, applied `20261211_notification_preferences.sql`, and deployed `dpl_5U6v4feVgkQD5Q3ZJDWRfLRc2Tk2`. The production catalog confirmed row-level security, the active alert filter, and anonymous access denial. Vercel reported Ready.
- The disposable browser verified that turning message alerts off persists through reload, and that the control can turn them back on. The signed-in production browser check remains pending under the existing approval restriction.

## Phase 7 follow-up — browser push

- Added per-browser opt-in, generic activity alerts and notification click-through. Subscription changes require sign-in and enrolled two-step verification. Push delivery follows the account's existing alert preferences.
- The production migration is installed. Rollback-only fixtures verified subscription ownership, muted alerts, exclusive job claims and retry queuing. Lint, production build, type checking and 36 smoke checks passed. Four signed-in smoke checks and the local integration suite await a working disposable database.
- Corrected the production Supabase service-role secret in Vercel. The worker and Supabase callback both returned HTTP 204, and the one-minute retry job completed successfully. Enabled production browser enrollment.
- Subscribed Chrome on a physical Mac. Supabase queued a test alert with the app tab closed and the worker drained the job. A second test with Safe Conn in the background produced a Chrome `Notification displayed` event for the production origin. Mobile delivery remains unverified.
