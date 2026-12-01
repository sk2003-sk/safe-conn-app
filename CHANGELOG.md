# Changelog

## Unreleased

- Added mutual-follower and public story audiences, share links that preserve access rules, and an authenticated media route for new uploads. Existing owner archives remain accessible.

- Direct chat creation uses an authenticated, pair-scoped database transaction. Concurrent reciprocal starts converge on one conversation and existing messages remain accessible.
- The moderation endpoint rejects oversized text instead of issuing a verdict for a truncated prefix.
- Added automated coverage for concurrency, reuse of older conversations, authorization and rendering a newly created chat.
- Added the project audit, feature matrix, implementation roadmap and release records.

## Baseline

The existing `68c8ba5` release exposes Settings on desktop and mobile, including Bookmarks, Story History and sign-out.
