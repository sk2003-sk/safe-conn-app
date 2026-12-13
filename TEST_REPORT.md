# Test report

## Build and authenticated SSR

All 25 smoke checks passed. `npm test` ran ESLint, a production webpack build, TypeScript checks and the HTTP smoke suite. The authenticated run uses the disposable Supabase URL and publishable key for both the build and the `SMA_TEST_SUPABASE_*` variables. It verifies route HTML, session redirects, private cache headers, Settings, Story History, a chat created through the new RPC and its notification. It also checks that the moderation endpoint rejects text longer than 4,000 characters.

## Local database integration

Local command: `node --env-file=/path/to/local-supabase.env --test tests/supabase.test.mjs`. The suite requires a disposable loopback database, the schema in [db/schema.sql](db/schema.sql), and email confirmations disabled. It covers auth, profile privacy, posting, follows, engagement, photo/video storage, reciprocal chat creation, legacy thread reuse, realtime messages, notifications and private media permissions.

The first run immediately following the local schema reload timed out waiting for a Realtime insert event. A subsequent run passed all 5 tests. The new concurrency test passed in both runs.

## Hosted verification pending

Production migration, authenticated browser verification and live image/video moderation are pending. A local successful build does not verify the hosted schema or production credentials.

Vercel's Git-triggered preview compiled and type-checked, then failed during page data collection because the Preview environment did not provide the Supabase URL and publishable key. A hosted preview needs those values for the intended staging project.

## Story privacy and sharing update

After applying the story schema to disposable Supabase, all 6 database integration tests and all 25 HTTP smoke tests passed. Cases cover one-way versus mutual follows, access after unfollow, expired owner history, audience-authorized short-lived storage URLs, authenticated byte-range video playback, and share links across login. Lint, the production build and TypeScript passed.

The native device share sheet and live moderation provider were outside the automated checks. Hosted preview and production checks remain pending.

## Production rollout verification

The hosted SQL Editor confirmed the installed chat RPC, private story bucket and the expected three story policies. Anonymous calls to create a chat returned 401 and anonymous selects returned zero stories. Vercel reported revision `ee71ae5` ready. The live login and manifest returned 200, Stories redirected anonymous visitors to sign-in and direct anonymous requests for protected story media returned 401.

The final hosted policy update replaced the owner-only storage rule with `story media read audience`, which evaluates the visible Story rows under the requesting user's RLS context. Revision `db33cae` deployed successfully. Public production smoke checks returned 307 for Stories, 401 for protected media and 200 for login. The signed-in media path is covered by the local HTTP suite. Provider moderation remains unverified.

## Private-account approval update

Lint, TypeScript and the production webpack build passed for the private-account batch. The integration suite now covers requested follows, rejection of a direct follow bypass, approval and owner/follower versus outsider post visibility. A disposable local Supabase stack is unavailable in this environment (`supabase` CLI is not installed), so that new integration case still needs execution after the schema is applied to a disposable project.

The HTTP smoke command could not start its loopback test server because the required sandbox escalation review was unavailable due to a Codex usage-limit error. This is an environment-verification blocker, not an application failure. Production rollout is intentionally held until the new RLS policies are explicitly approved and applied.

The production SQL migration subsequently completed successfully in Supabase. Vercel built and deployed `dpl_LRgUnYro8WePq8A6wSPmpEYNfjnH` successfully; direct production checks returned 200 for `/auth/login` and 307 from anonymous `/settings` to `/auth/login`.

## Blocking and reporting release preparation

Lint, TypeScript and the production webpack build passed. The disposable-database suite also covers a block removing a follow relationship, hiding the account and post from the blocker, and limiting report visibility to its reporter. The hosted migration succeeded; disposable database integration remains unrun in this environment.

## Synced bookmarks release preparation

Lint, TypeScript and the production webpack build passed after adding synced saved posts. The privacy policy limits these rows to their owner. The hosted migration succeeded, the production build is Ready, and anonymous saved/settings routes redirect to sign-in. Cross-device signed-in interaction still needs authenticated browser verification.

## Combined safety and bookmarks production rollout

The Supabase SQL editor returned “Success. No rows returned” after the transaction created `user_blocks`, `reports`, and `saved_posts`, replaced account/profile and content visibility policies, installed the block cleanup trigger, and added the block table to Realtime. Vercel deployment `dpl_8UsqNBYyNJ1ZDnScGiDfm3imRH5Q` is Ready. Production `/auth/login` returned 200; anonymous `/saved` and `/settings` returned 307 to `/auth/login`.

## Bookmark collections update

Lint, TypeScript, and the production webpack build pass. Added disposable-database coverage for collection creation, saved-post assignment, and owner-only reads. The local Supabase CLI is not installed, so this integration case needs execution against the next disposable database run. The hosted migration succeeded; deployment `dpl_CTr7b2x339LgZbx8eqDSM5a2uQ3n` is Ready. Production login returned 200 and anonymous Saved redirected to sign-in. Signed-in collection interactions still need live browser verification.

## Story Highlights update

ESLint, TypeScript, the production webpack build, and all 24 runnable HTTP smoke tests pass (one authenticated SSR smoke test is skipped when test credentials are absent). The new Supabase integration case covers archived Story visibility through Highlights for public and private profiles. It could not run because disposable Supabase publishable/anon key and service credentials are not configured in this environment. The production SQL Editor confirmed the additive Highlights table, grants, RLS policies, and audience-aware Story read policy completed successfully. Vercel deployment `dpl_7vNqha5N1aMHGSzGY34h664bKHXV` is Ready; production login returned 200 and anonymous Story History redirected to sign-in with 307. Signed-in creation and viewing still need authenticated browser verification.

## Server publishing moderation update

ESLint, TypeScript, the production webpack build, and all 24 runnable HTTP smoke tests pass. Smoke coverage verifies unauthenticated publish requests return 401. The Supabase integration suite now seeds fixture content with a service-role client and checks that authenticated direct post and Story inserts fail with RLS code `42501`; it could not run because the local Docker daemon is not running and local Supabase test keys are not configured. Production has the server-only service role and OpenAI credentials configured. Deployment `dpl_GAi1RREdm3eqegQmKJdTeihmcNWh` is Ready; live login returned 200, the publish endpoint returned 401 for an invalid bearer token, and the signed-in feed rendered. The production SQL Editor confirmed the `posts` and `stories` INSERT policy rows are absent. The valid-token publish write remains unverified; no test content was posted to the live audience.

## Highlight editing and integration regression update

ESLint, the production webpack build, TypeScript, and all 24 runnable HTTP smoke tests passed. One authenticated SSR smoke check is skipped when credentials are not configured. The database integration suite runs sequentially against an isolated local Supabase project: 11 passed, 0 failed, and one password-recovery email check was skipped because a local SMTP capture service is unavailable. Coverage includes server-enforced publishing RLS, account approval and blocking, bookmarks, Story visibility/Highlights, owner-only Highlight updates/deletes, realtime chat and private media. A signed-in hosted UI interaction check remains pending.

The production deployment `dpl_26GgruJk6rQUC6uWUnf7kZfeCVGj` is Ready on [sma-app-3.vercel.app](https://sma-app-3.vercel.app). Vercel-protected live smoke checks returned 200 for `/auth/login` and 307 for anonymous `/settings/story-history`.

## Full-screen Highlight playback update

ESLint, production webpack build, TypeScript and 24 runnable HTTP smoke checks passed after replacing the profile Highlight grid with a Story-style player. The player supports timed photos, video end advance, progress segments, tap navigation and keyboard controls. The existing local database suite remains green from the preceding batch; this UI-only update adds no schema changes. One authenticated SSR smoke case remains skipped without credentials.

Vercel production deployment `dpl_Cqv2fSnsKWPnXSNEQ5B1NAp422Wk` is Ready. Live login returned 200; an anonymous profile request correctly redirected to sign-in with 307.

## Reels feed update

The new server-rendered `/reels` page loads up to 50 video posts with the user's session-bound RLS and existing interaction controls. Muted videos play when at least 65% visible and pause when scrolled away. Lint, production webpack build, TypeScript and 25 runnable HTTP smoke checks passed, including a regression assertion that anonymous Reels requests redirect to sign-in. One signed-in SSR smoke check remains skipped without credentials.

Vercel deployment `dpl_65Hm5p3zX7Y6zW9JR8QCJdwUTSN4` is Ready. Live login returned 200; anonymous `/reels` returned the expected 307 sign-in redirect.

## Reels original-sound update

Added a user-controlled sound toggle for original audio in Reels; autoplay remains muted by default. ESLint, production webpack build, TypeScript and 26 runnable smoke tests pass, with one credential-dependent SSR test skipped.

Vercel deployment `dpl_3ftnbrNtHJy4do8hS8ejNaQURAxp` is Ready. Live login returned 200 and anonymous `/reels` returned the expected 307 sign-in redirect.

## Explore trends update

The Explore page now derives popular hashtags from the latest 200 server-fetched posts visible under the viewer's Supabase RLS, supports exact topic filtering, and previews video tiles. Pure helper tests cover duplicate counting, case normalization and exact matching. Lint, webpack build, TypeScript and 26 runnable HTTP smoke checks pass; one authenticated SSR smoke check is skipped without credentials. Advanced search and ranking recommendations remain out of scope for this batch.

Vercel deployment `dpl_CQLXNPXSi9tb8smyuzSaE2ftHPVt` is Ready. Live login returned 200; anonymous `/explore` returned the expected 307 sign-in redirect.

## Explore media filters update

Added client-side filters for all media, photos, videos, and text posts that combine with exact hashtag search. Pure helper assertions cover each filter. ESLint, webpack build, TypeScript and 26 runnable smoke tests pass; one credential-dependent SSR smoke test remains skipped.

Vercel production deployment `dpl_EktdECrfweb3CzhqMrUxW44V1xxm` is Ready. Live login returned 200 and anonymous `/explore` returned the expected 307 sign-in redirect.

## Explore popularity ranking update

Added a Popular sort that combines aggregate likes/comments and recency decay, with newest-first retained as the default. A disposable Supabase integration assertion verifies the embedded aggregate shape and values. The database suite passes 11 cases with one local SMTP-dependent skip; the frontend suite passes 26 runnable checks with one credential-dependent SSR skip.

The For you sort uses hashtag preferences derived from the viewer's latest 100 likes, with topic affinity, engagement and recency decay. A disposable Supabase integration case verifies the current user's own likes provide the topic source. The database suite now passes 12 cases with one SMTP-dependent skip; the frontend suite passes 26 runnable checks with one authenticated SSR skip.

Vercel deployment `dpl_HGRaHEv1D9KiY5S2Zh5JDvQapiAs` is Ready. Live login returned 200; anonymous `/explore` returned the expected 307 sign-in redirect.

## Moderated Story text stickers

ESLint, production webpack build, TypeScript, and 27 runnable smoke checks passed; one signed-in SSR smoke check was skipped without credentials. The disposable local Supabase suite passed 12 cases with one SMTP-dependent password-recovery test skipped. Integration coverage verifies that text sticker metadata persists for an eligible Story viewer and defaults to an empty array. A local Realtime assertion initially timed out once and passed on rerun.

The production Supabase migration was applied and verified: `stories.stickers` is JSONB, non-null, and defaults to `[]`. This is an additive metadata change; existing Story rows are retained. Deployment `dpl_BUS4Pj9L8ZTMYBZENQ2YrqwUmpM8` is Ready; production login returned 200 and anonymous `/stories` correctly redirected to sign-in with 307.

## Story poll stickers

ESLint, production webpack build, TypeScript, and all 27 runnable smoke checks pass; the signed-in SSR check is skipped without credentials. Local Supabase integration passes 12 cases with one SMTP-dependent password-recovery skip. Added assertions verify poll vote creation and replacement, owner vote rejection, audience isolation, invalid sticker-index rejection, aggregate counts and direct-table write denial.

Production schema and RPC deployment is verified in Supabase: the vote table exists and both RPC functions are installed as `SECURITY DEFINER`. The RPC validates a visible, unexpired Story and a real poll sticker before accepting a vote; results return counts and the caller's own choice. Deployment `dpl_5GgxgQ6GRterZxfK6MJitavNos63` is Ready; production login returned 200 and anonymous `/stories` correctly redirected with 307.

## Manually entered Story place stickers

ESLint, production webpack build, TypeScript, and 27 runnable HTTP smoke checks pass; one authenticated SSR check is skipped without credentials. Local Supabase integration passes 12 cases with one SMTP-dependent recovery test skipped. A new place label is normalized, included in server moderation, persisted in the existing sticker JSONB payload, and rendered as a map-pin badge. The signed-in production composer exposes the place field and privacy note; no Story was published during verification. Deployment `dpl_3hA8dDy2ioCcRjvjatEumJhd1ne1` is Ready; login returned 200 and anonymous `/stories` returned the expected 307 redirect.

Vercel deployment `dpl_yRRZn74YRpuH5nSsX65tRwVXnHGZ` is Ready. Live login returned 200 and anonymous `/explore` returned the expected 307 sign-in redirect.

## Reels video trim editor

Added start/end selection and local video trim export to the post composer. When browser `captureStream` and `MediaRecorder` are available, the resulting clip includes the selected video segment and original audio; otherwise the unmodified source remains publishable. The edited file follows the existing moderation and `/api/publish` checks. No database migration was needed.

`npm test` passed: ESLint, optimized webpack build, TypeScript, and 28 HTTP smoke checks; the credential-dependent signed-in SSR check was skipped. New pure assertions cover trim bounds and export progress. Browser-specific capture/export and signed-in hosted interaction have not yet been verified.

Production deployment `dpl_zx9sGSYZ7CJTjNN72Avrz8itg5eF` is Ready. Live `/auth/login` returned 200; anonymous `/reels` returned the expected 307 sign-in redirect.

## Story music-credit sticker

Added a moderated Story music-credit sticker with track title and artist, persisted in the existing JSONB sticker list and rendered in Story playback. The sticker is attribution text only; it does not play or embed audio. No schema change was required.

`npm test` passed with 28 HTTP smoke checks and one credential-dependent signed-in SSR skip. The local Supabase suite passed 12 cases with one SMTP-dependent skip; its Realtime chat assertion timed out once while the local service started, then passed on rerun. Licensed audio playback and production signed-in verification remain untested.

Production deployment `dpl_4x55rf31qYuAyjjfJuJjJZvdkBFq` is Ready. Live `/auth/login` returned 200; anonymous `/stories` returned the expected 307 sign-in redirect.

## Legacy Story media access gating

Story media references now resolve through `/api/story-media/{id}`. The route checks the Story under the viewer's session/RLS policies, supports private-bucket signed delivery and validates legacy public-bucket URLs against this Supabase project's origin plus the owner's Story/Post path. It rejects external origins and non-image/video rows. A guarded migration script is available at `scripts/migrate-legacy-story-media.mjs`; local dry-run and fixture application passed. Production migration is complete: two remaining images were copied into private storage, their Story references updated, and public sources removed. SQL confirms zero legacy Story URLs, zero original objects, zero Post references, and two private replacement objects; source and target byte sizes/MIME types match. The dashboard workflow did not provide independent cryptographic checksum comparison.

`npm test` passed with lint, optimized build, TypeScript, and all 29 HTTP checks, including authenticated SSR against the disposable Supabase project. Coverage verifies legacy byte delivery through the route, no raw source URL in Story HTML, and rejection of invalid origins/types.

Production deployment `dpl_ARrUJ8rKGWQBsen5iXSEfbTtdLXd` is Ready. Live login returned 200, anonymous `/stories` redirected with 307, and anonymous access to `/api/story-media/{id}` returned 401.

## Production Post and Story insert enforcement

Added and applied `db/migrations/20261206_lock_post_story_inserts.sql`. Production verification returned true for all three assertions: `anon` and `authenticated` cannot insert posts or Stories, `service_role` retains both insert privileges, and no INSERT/ALL policies remain on either table. `/api/publish` continues to perform the validated server-side writes.

`npm test` passed all 29 checks, including signed-in SSR against the disposable local Supabase stack. `npm run test:integration` passed 12 checks; the local SMTP-dependent password-recovery case was skipped. The first integration attempt hit a Realtime startup timeout; rerunning passed. Live checks after the migration returned login `200`, anonymous `/stories` `307`, anonymous Story media `401`, and object-not-found for the old public source URL. Story History loaded while signed in; a direct archived-video check returned “Unable to play media” and remains open.

Commit `6d5e8c4` was pushed to `codex/phase-2-direct-chat` and deployed to Vercel production as `dpl_49zr9Ci4GhnAfY1VTxeePt6PPKqs`. Live HTTP checks returned `/auth/login` `200`, anonymous `/stories` `307`, and anonymous `/api/story-media/{id}` `401`.

## Production legacy Story media migration

Copied the two remaining legacy Story images into private `story-media` paths and updated their Story rows. After verifying there were no Post references, removed both public source objects. Production SQL checks returned zero legacy Story URLs, zero old storage objects, zero Post references, and two private replacement objects. Original and replacement MIME types and byte sizes match; the dashboard copy workflow did not expose an independent cryptographic checksum comparison. The former public URL now returns an object-not-found response. Commit `7b7d239` was deployed to production as `dpl_FGT3n2JNKv1ZfcgMty3kMG7RfNzr`. Final live checks returned login `200`, anonymous `/stories` `307`, anonymous Story media `401`, and the old public URL `400`.

The signed-in Story History page loaded. A direct playback check for one archived video displayed “Unable to play media”; that hosted video issue remains open and is separate from the two migrated image records.

## Named group chats

`npm test` passed: ESLint, production webpack build, TypeScript and 28 HTTP smoke cases passed; one signed-in SSR case was skipped because local test credentials were not configured. `npm run test:integration` could not start: the configured disposable Supabase stack was stopped and Docker was unavailable. Group-specific integration cases are present for RPC validation, participant privacy, message visibility and notification delivery, but remain unexecuted in this environment.

Production SQL verification returned `true` for both group schema columns, the `create_group_chat` RPC, and denial of direct authenticated chat inserts. No live group was created in production. Browser interaction with a signed-in group chat remains unverified.

Production deployment `dpl_WAtgmtfikvd2WMuR6oaoy7j5VxcX` is Ready. Live `/auth/login` returned 200, anonymous `/chat` redirected with 307, and the updated group-chat sign-in message was present in the response.

## Persistent chat read receipts

`npm test` passed: lint, production webpack build, TypeScript and 28 HTTP smoke cases passed; one signed-in SSR case was skipped without test credentials. The Supabase integration suite could not run because the local stack and Docker were unavailable. New database assertions cover advancing a member's receipt, visibility to other participants, outsider rejection and direct-write denial.

Production SQL checks all passed: `chat_read_states` and `mark_chat_read` exist; authenticated participants can read receipt rows but cannot insert directly; and Realtime publication is enabled. The RPC clamps the read timestamp to the latest incoming message. No production messages were created for verification.

Commit `e7b9dff` was pushed to `codex/phase-2-direct-chat` and deployed as `dpl_BY5ZmnwXvFQNtHjBnVfMW1XRtmTB`. Live login returned 200 and anonymous `/chat` redirected with 307. The local app returned 200 at `/auth/login`.

## Sent, Delivered and Seen status

`npm test` passed: lint, production webpack build, TypeScript and 28 HTTP smoke cases passed; one signed-in SSR case was skipped because test credentials were unavailable. The new database integration assertions validate recipient delivery/read tracking, future timestamp clamping, outsider denial and direct-write denial. They could not execute because Docker and the disposable Supabase stack were unavailable.

Production migration verification confirmed `last_read_at` is nullable, `last_delivered_at` exists, authenticated members can execute `mark_chat_delivered`, and authenticated users cannot insert receipt rows directly. No production messages or read markers were created for the verification.

Commit `b295880` was pushed and deployed as `dpl_YXaw1HnXa1GcTCtWMgDRnsz9SoMy`. Live `/auth/login` returned 200 and anonymous `/chat` redirected with 307; local `/auth/login` returned 200.

Reliable audio/video calls remain unimplemented pending a provisioned TURN/SFU service and its project configuration.

## Notes implementation

Added a 24-hour, 60-character Notes feature to the server-rendered feed. The client publishes only through the authenticated `/api/publish` route; the endpoint moderates and writes with the server-only Supabase service role. The Notes table allows active reads by the owner and mutual followers, excludes both directions of blocks, and denies client insert/update. Integration coverage checks mutual-follow visibility, outsider/block/expiry behavior, and direct-write denial. Smoke coverage checks anonymous Note publication rejection and text bounds. `npm test` passed lint, optimized build, typecheck and 29 smoke cases; one signed-in SSR check was skipped without disposable credentials. The database integration suite could not start because local Supabase credentials are unavailable. Production SQL confirmed the table, RLS, policy function, service-role write grants and Realtime publication. Production deployment `dpl_F3W2voEqLtMUt1ufPvmtgTrGMQ1L` is Ready. A signed-in production feed rendered Notes and its composer opened and closed; no Note was published during verification.

## Broadcast channels release

`npm test` passed ESLint, the optimized production build, TypeScript and 30 HTTP smoke tests; one credential-dependent signed-in SSR test was skipped. The Supabase integration suite could not run because disposable local Supabase credentials are unavailable. Production SQL confirmed the channel, membership and message tables, Realtime publication, authenticated write denial, service-role publishing privilege and authenticated channel-create RPC. The signed-in production `/channels` route rendered its directory and create form; no production channel or update was created. Commit `0559d7d` is on `codex/phase-2-direct-chat`; deployment `dpl_2mcHzFd7gP7yjTEHVCZ5uD1JiW8X` is Ready at [sma-app-3.vercel.app](https://sma-app-3.vercel.app).

## Authenticator security settings

`npm test` passed ESLint, the optimized production build, TypeScript and 30 HTTP smoke tests; one credential-dependent signed-in SSR case was skipped. Settings now enrolls TOTP factors, verifies the authenticator code before activation, supports pending setup recovery and removes verified factors after confirmation. The hosted account was not enrolled or changed during implementation. Commit `b2e34cf` is pushed to `codex/phase-2-direct-chat`; deployment `dpl_8s3BatpzK3anpKcsafrrSmtd5EyN` is Ready. The signed-in production Settings route rendered the authenticator setup control.

## Creator insights

ESLint, optimized build, TypeScript and all 32 HTTP smoke tests passed against disposable local Supabase. The authenticated test verifies the dashboard's exact fixture totals, post ranking, account isolation, private cache headers and links from Settings. Anonymous requests receive a sign-in redirect.

The disposable database suite passed 15 tests, including Notes visibility, broadcast membership, and private chat Realtime delivery. The first run timed out waiting for the local Realtime worker to deliver a chat event. The retry passed. The password recovery email test was skipped because SMTP is unavailable on this stack.

Production deployment `dpl_Am2W2kSac5H4ZUriWzqVQEQG7irF` is Ready. The signed-in browser confirmed that Settings links to both Creator insights and Broadcast channels. The live dashboard rendered the account totals and an empty state for recent posts. Ranked post rendering was verified with the local fixture.

## Notes in Messages

Lint, optimized build and TypeScript passed. All 32 HTTP smoke tests passed with disposable local Supabase. The signed-in test confirms Home does not render or serialize Notes, both Messages routes render the viewer's note, and neither Messages route includes a note outside the viewer's audience. All 15 runnable database tests passed. The SMTP-dependent password recovery test was skipped.

Production deployment `dpl_9KH4CSrWpdLXbKVhdsXKLCoztdCf` is Ready. The signed-in browser verified that Home still showed Stories, that Notes appeared above search in Messages, and that the composer opened and closed.

## Two-step sign-in enforcement

All 35 HTTP smoke tests and 16 database integration tests passed on disposable Supabase with TOTP and a local mail capture service enabled. The new test enrolls an Auth factor, signs in again with the password, verifies denial for protected pages, app APIs, private Storage, tables and privileged RPCs, then verifies access after the code is accepted. Removing the factor restores standard sign-in. Highlight tests also verify a member cannot add another member's Story to their own Highlight.

The Realtime integration now waits for the server's Postgres Changes readiness signal before sending its fixture, replacing a timing-dependent delay. The expired Note fixture now uses a single clock reading. Production preflight found differences in ten function bodies, so the migration adds a guard to each deployed body without substituting the repository version. A rollback-only dry run returned 22 restrictive policies and 21 guarded functions, including the new Highlight ownership helper.

Production deployment `dpl_EB5PGADFBtJq32gPBPGR4NxxRW92` is Ready. A separate catalog query after the committed production migration confirmed the same policies and function guards, authenticated-only access to the session check, and the new Highlight ownership policy. Signed-in Settings rendered and loaded the setup control. The full factor enrollment and verification flow was exercised on the disposable stack.

## Private group attachments

All 35 HTTP smoke tests and 17 integration tests passed with disposable Supabase. The new integration test first reproduced a group member's upload failure under the direct-only policy. With the migration, both recipients can download and sign a URL for the attachment. Outsiders cannot upload, download or sign a URL. The test also rejects changes by another member and new messages that reference another conversation, someone else's path, or a missing file. Direct chat and MFA coverage passed.

The production dry run returned four membership policies and the expected message guard. It also confirmed the bucket remains private and the existing MFA Storage policy remains installed.

Production deployment `dpl_FMV3LQMSo87PxhzBgrCtFK2iNLjp` is Ready. A separate catalog query after committing the migration confirmed all four membership policies, the message insert guard, the MFA guard and bucket privacy. The signed-in Messages page and group creation controls loaded. Production had no groups at preflight, so upload and download were tested on the disposable stack.

## Quoted message replies

All 36 HTTP smoke tests and 18 integration tests passed on disposable Supabase. Smoke checks verify the signed-in response renders a quoted reply. Database checks cover direct and group quotes, denial for outsiders, rejection of cross-chat references and self-references, and keeping a reply after its original is deleted.

The local browser test selected Reply in a signed-in group, confirmed focus moved into the composer, sent the reply, followed the quote to the original and verified the quote and reply after reload.

Production deployment `dpl_EyBj7yWUhZD51hbHLrXoP2sskhw5` is Ready. Catalog verification after migration confirmed the reply field, same-conversation reference, RLS-aware lookup and authenticated-only execution. The live browser check could not run because automatic approval review reached a usage limit.

## Conversation and message search

Lint, the production build and type checking passed. All 36 HTTP smoke tests and 19 Supabase integration tests passed with disposable Supabase. The signed-in SSR test checks the conversation filter and message search controls and still verifies Notes appear in Messages and are absent from Home. The database test calls the same query as the app and checks that only the selected conversation matches, nonmembers receive no results, and old matches remain reachable beyond the 500 most recent messages. Pagination preserves microsecond timestamps and keeps tied results stable when a newer match arrives between pages.

Vercel reported production deployment `dpl_4P6ypasxYGyG45R4LoBQXLC36nam` as Ready and confirmed the stable production URL. No schema rollout was required. Signed-in search interaction on the hosted site remains pending while automatic browser approval is unavailable.

## Message editing

Lint, build and type checking passed with 36 HTTP smoke tests and 20 Supabase integration tests. The authenticated HTTP checks exercise a successful edit, moderation rejection, denial for another sender and rejection of one of two concurrent updates using the same version. They also verify two-step enforcement and the server-rendered Edited label. Database checks cover direct-write denial, protection against spoofed edit timestamps, same-chat authorization, preserved legacy Story context and quoted reply metadata. The production preflight and rollback-only migration check passed.

The local signed-in browser saved an edit, showed the new text in the conversation and rail, found it by searching the updated text, and showed the edit after reload. The conversation filter showed its empty state for a nonmatching term.

Production deployment `dpl_H2ezW5LwjbvRVF1W9LdjRLzR35EW` is Ready. The committed Supabase schema exposes the edit function only to the service role and prevents clients from setting edited timestamps on new messages. Automatic approval review denied observation of the existing signed-in production tab. The edit and search interactions were exercised on the disposable stack.

## Message forwarding

Lint, build and type checking passed. All 37 HTTP smoke tests and 21 Supabase integration tests passed. The signed-in route tests forward text and an attachment, verify the copy's bytes and MIME type, and check duplicate submissions, access to both conversations, blocks, moderation and two-step sign-in. Database checks confirm that a copied file remains hidden before the message commits, source-only members cannot open the destination copy, destination-only members cannot open the source file, and clients cannot forge the forwarding label or write to the reserved file path. A rollback-only production dry run passed.

The disposable browser test used the searchable picker to forward a photo and its text to a different chat. The new message showed the Forwarded label and the image loaded. Production deployment `dpl_DETs6NASMtA7EwfQ58o3suekTHMU` is Ready. The committed production schema confirmed the private bucket, all four restrictive attachment policies, and service-only forwarding. Hosted signed-in interaction verification remains open under the existing browser approval restriction.

## Unsend

Lint, build, type checking, 37 HTTP smoke tests and 22 database integration tests passed. HTTP checks cover two-step sign-in, author-only removal, concurrent retries, redaction of quote and search results, denied forwarding after unsend, and rejection of a previously issued URL after successful Storage deletion. The recipient can still open an independently forwarded copy. Integration checks verify a redacted Realtime update and protection for a shared attachment until its final message reference is removed. An intermittent smoke failure did not reproduce in four focused reruns. The final full run passed after handling the case where a concurrent request already removed the object.

The production migration ran in a rollback-only transaction. Its preflight confirmed the existing path validation, private bucket and forwarding read policy.

The disposable browser verified sender-only controls, the confirmation dialog, removal from an active search result, and hidden quote contents after reload. The production catalog verified the applied migration and access controls. Vercel deployment `dpl_B7Ngcuj9Ae7Ex8Cw2XGHY1i5Fb6v` is Ready. Signed-in interaction on the hosted site remains pending under the existing browser approval restriction.

## Group management

Lint, build, type checking, 37 HTTP smoke tests and 23 database integration tests passed. Tests cover creator admin assignment, blocked invite denial, admin-only operations, denial of direct membership and role writes, member-only history and media, private Realtime removal, and admin succession as a group shrinks to one member and then becomes empty. The two-step smoke test verifies an unverified session cannot manage a group. The production preflight found zero legacy groups, and the migration passed a rollback-only transaction.

The disposable browser exercised rename, add, promote, remove and leave in the Group details interface. After the creator left, the promoted admin retained access and management controls in the renamed group. The production catalog verified the committed group-admin column, RPC permissions, direct membership write restrictions and Realtime publication. Vercel deployment `dpl_4tbxvKE2VCfjbfsw2cDRzTjM1PbL` is Ready. Hosted signed-in interaction remains pending under the existing browser approval restriction.

## Private group photos

Lint, build, type checking, 38 HTTP smoke tests and 24 database integration tests passed. Tests cover admin-only uploads and removal, size and format checks, WebP delivery, a server-rendered avatar, member and nonmember access, two-step verification, version replacement, and immediate denial after membership ends. The production migration passed a rollback-only transaction.

The disposable browser uploaded a PNG and confirmed that all three group avatars loaded. The photo stayed absent after removal and reload. The production catalog confirmed that row-level security is enabled, the server can run the update function, and authenticated clients have neither direct update permission nor permission to execute the function. Vercel deployment `dpl_J6E6DEBkLqvTpo2b6XkVY5M8ZnCw` is Ready. Hosted signed-in interaction remains pending under the existing browser approval restriction.

## Notification preferences

Lint, build, type checking, 38 HTTP smoke tests and 25 database integration tests passed. The SSR check renders persisted preferences, and the database tests exercise all four muted alert types, re-enabling alerts, preserved history and chat messages, continued delivery to other group members, and denied cross-account reads and writes. The authenticator smoke test confirms that an unverified session cannot change preferences. The production migration passed a rollback-only transaction.

The disposable browser verified disable, reload persistence and re-enable. The production catalog confirmed row-level security, the active alert filter and denied anonymous reads and direct calls to the filter. Vercel deployment `dpl_5U6v4feVgkQD5Q3ZJDWRfLRc2Tk2` is Ready. Signed-in interaction on the hosted site remains pending under the existing approval restriction.

## Browser push alerts

ESLint, the production webpack build, TypeScript and 36 HTTP smoke tests passed. The new smoke checks verify generic notification text, the local notification click target, anonymous enrollment rejection and malformed delivery rejection. Four signed-in smoke cases and the local Supabase integration suite could not run because the disposable database did not accept a PostgreSQL connection.

The production migration passed a rollback-only dry run. After applying it, catalog checks confirmed that the subscription rows and job claim RPC are private. A second rollback-only test verified subscription ownership, notification enqueue, one active claim per job, retry queuing and mute handling with synthetic rows. The full signed-in device flow remains unverified.

The production service worker returned HTTP 200, and anonymous enrollment was rejected with HTTP 401. The first no-op delivery probe returned HTTP 503 because Supabase rejected the hosted credential with HTTP 401. After correcting the Vercel production secret, the same probe returned HTTP 204. The Supabase `pg_net` callback also returned HTTP 204 without timing out, and the one-minute retry schedule reported a successful run.

Chrome on a physical Mac granted permission and saved the browser subscription from Settings. With the Safe Conn tab closed, a test notification entered and drained the production queue. In a second test with Safe Conn in the background, Chrome's Notifications recorder captured `Notification displayed` for `https://sma-app-3.vercel.app/`. Mobile browsers and multiple-device delivery remain unverified.
