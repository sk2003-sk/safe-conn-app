# Architecture

Next.js App Router serves the UI and moderation API. Authenticated Server Components use Supabase cookie sessions and provide initial route data. React client components handle form submissions, navigation and realtime updates. SCSS and locally bundled fonts support the existing Safe Conn design.

Supabase Auth provides email/password identity. Postgres stores profiles, social activity, stories, conversations and notifications. Postgres grants and RLS define access. Realtime delivers authorized changes, and SQL triggers create notifications. Browser storage supports bookmarks and local progress. Selected account progress also synchronizes through Auth user metadata.

Supabase Storage serves public assets from `media` and participant-only attachments from `chat-media`. New story uploads use the private `story-media` bucket. The server streams the object after a session and story-row authorization check. The optional Cloudinary path handles some uploads beyond the Supabase bucket limits. The moderation API uses a server-only provider credential and a local text fallback. The deployment runs on Vercel.
