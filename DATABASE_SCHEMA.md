# Database schema

| Tables | Purpose |
| --- | --- |
| `profiles`, `follows` | Auth-linked identity and follower graph |
| `posts`, `post_likes`, `post_comments` | Posts and engagement |
| `stories` | Active content and owner history. The RLS read window for other users is 24 hours. |
| `chats`, `messages` | Two-participant conversations and message history |
| `notifications` | Recipient-readable database-generated events |

[db/schema.sql](db/schema.sql) is the repeatable schema source. The direct-chat change adds an authenticated RPC and a before-insert trigger. Both acquire a transaction lock keyed by the sorted participant pair. Under the application's default PostgREST transaction isolation this serializes competing creation requests. The existing GIN index supports participant lookup. The change preserves historical duplicates and their messages.

Story visibility is stored in `stories.visibility` and defaults to `private`. Active private rows require reciprocal follows for viewers, while active public rows are accessible to signed-in members. The owner can read archived rows. New protected assets use the `story-media:` file reference and an owner-scoped storage path.
