# API documentation

| Interface | Access | Contract |
| --- | --- | --- |
| `POST /api/moderation` | Supabase access token in a Bearer header | JSON with `text` and/or `imageDataUrl`. Returns `flagged`, `reasons` and `provider`. Text over 4,000 characters returns 413. Other errors include 400, 401 and 503. |
| `get_or_create_direct_chat(other_id uuid)` | Authenticated Supabase RPC | Returns a conversation UUID for the session user and target profile. Invalid/self targets return SQLSTATE `22023` and missing profiles return `23503`. |
| `reserve_username(candidate)`, `username_taken(candidate)`, `get_my_profile()` | Supabase RPC with database-defined grants | Reserve or look up usernames and retrieve the caller's private profile. |
| Supabase CRUD and Realtime | Session and RLS as defined in the schema | Client services use the generated table interfaces. Notification inserts are produced by database triggers. |

See [db/schema.sql](db/schema.sql) for exact grants, policy predicates and function signatures.

`GET /api/story-media/{storyId}` requires a valid session and a visible protected story. It creates a short-lived storage URL under the viewer's Row Level Security policy, then returns a private, uncached media response with byte-range support. Unauthenticated requests receive 401, and inaccessible or missing stories receive 404.

`/stories/{storyId}` opens an active visible story and preserves its destination through sign-in. Sharing a link grants no additional permissions.
