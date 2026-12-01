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
