# Safe Conn

A private, AI-protected social app built with Next.js 16 (App Router), React 19, TypeScript, SCSS, and Supabase (Postgres, Auth, Storage, Realtime). It has an Instagram-style feed with stories, realtime two-way messaging, notifications, and profiles.

## What works

- Cookie-based Supabase sessions, server-side sign-in redirects for private pages, and server-rendered feed, Explore, post permalinks, and story previews with client-side updates

- Two-step signup like Instagram: email/password/birthday, then username, full name, and optional profile photo
- Email + password sign-in with password reset and session persistence across reloads
- Usernames with live availability checking, editable bio, and profile photos
- Follow and unfollow people, with followers/following lists and follow notifications
- Home feed built from the people you follow, with suggestions when you are new
- Explore page with people search and a photo grid; tap a photo for its own post page
- Share post links and save bookmarks privately in the current browser
- Posts, likes, comments, one story ring per author, and a profile grid of your own posts
- Stories expire from the active viewer after 24 hours. Authors can share with mutual followers or all signed-in members. The share button opens the device sharing menu or copies a link that follows the story audience rules. Settings includes your story history, bookmarks, and sign-out. Replying to another member’s active story sends a private message.
- Realtime two-way chat: both participants see new messages immediately
- Notifications for likes, comments, follows, and new messages, linking to the right place
- Delete your own posts from the post menu
- Photo and video previews before publishing a post or story. Viewed story rings turn white in the current browser.
- AI moderation on messages, captions, comments, and images. Text has an offline fallback. Photo and video safety checks require OpenAI. Videos are checked using three sampled frames.
- Postgres stores social and messaging records. Supabase Realtime delivers updates to subscribed views.

## 1. Create your own Supabase project

1. Go to https://supabase.com/dashboard and sign in (or sign up free).
2. Click **New project**. Pick a name, a region close to you, and the **Free** plan.
3. Save the **Database Password** in your password manager — you will not need it in the app, but keep it.
4. When the project finishes provisioning, click **Connect → App Frameworks → Next.js** and copy the **Project URL** and **Publishable key** (`sb_publishable_...`). They are also under **Project Settings → API Keys**. Authenticated publishing also needs the Supabase **Secret key** in the server-only `SUPABASE_SERVICE_ROLE_KEY` variable. Never expose it with a `NEXT_PUBLIC_` prefix or in browser code.

## 2. Run the database schema

1. In the dashboard open **SQL Editor → New query**.
2. Copy everything from [db/schema.sql](./db/schema.sql) and click **Run** (or press Cmd/Ctrl + Enter).

This creates the tables (`profiles`, `posts`, `post_likes`, `post_comments`, `follows`, `stories`, `chats`, `messages`, `notifications`), enables Row Level Security, publishes realtime changes for social and chat tables, and creates public media, private chat and private story storage buckets with a 50 MB file limit. Post and Story rows can only be published through the authenticated server route, which rechecks the content before writing with the server-only Supabase key. Apply the current schema to enforce story expiration for database reads. The legacy public `media` bucket serves profile, post, and story assets; previously shared direct media URLs do not expire with the viewer. The private `chat-media` bucket restricts downloads to chat participants. Story media playback uses the signed-in viewer's database policy, so it does not require a server storage credential. Story videos have a 50 MB limit.

## 3. Turn off email confirmation

Supabase asks new users to confirm their email by default, which breaks the instant-signup flow this app uses.

1. Open **Authentication → Sign In / Providers → Email**.
2. Switch **Confirm email** off and save.

## 4. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in the two `NEXT_PUBLIC_SUPABASE_*` values from step 1. Set the server-only `OPENAI_API_KEY` to enable image safety checks and OpenAI text moderation. Without it, text moderation uses the built-in fallback and photo and video safety checks return an unavailable error.

### Videos over 50 MB

Supabase Free rejects any single file over 50 MB, and phone videos often exceed that. Set the two optional Cloudinary values so larger uploads skip Supabase and go straight to your own Cloudinary account (Free plan: 25 GB storage, videos up to 100 MB per file). Photos always stay on Supabase — they are compressed in the browser first, so size is never a problem there.

1. Create a free account at https://cloudinary.com/users/register_free
2. Open **Settings (gear) → Upload → Upload presets → Add upload preset**.
3. Name it e.g. `safeconn`, set **Signing Mode = Unsigned**, save.
4. Copy the **Cloud name** from the Cloudinary **Dashboard** home page.
5. Add to `.env.local`:

```bash
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your-cloud-name
NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET=safeconn
```

Without those two values, uploads over 50 MB are refused with a message telling you they are missing.

## 5. Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000, create an account through the signup wizard, and keep a second browser (or private window) signed in as another account. From either account, search on Explore, open a profile, follow it, then test realtime chat and notifications.

## 6. Deploy to Vercel

1. Push this repository to GitHub.
2. On https://vercel.com, **Add New → Project** and import the repo.
3. Add the public Supabase values and moderation settings in **Settings → Environment Variables** (Production, Preview, and Development). Add `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret for publishing; do not expose it to client code.
4. Click **Deploy**. Vercel detects Next.js automatically.

In Supabase, set **Authentication → URL Configuration → Site URL** to your Vercel domain and add it under **Redirect URLs** so password-reset emails return to your app.

## Scripts

```bash
npm run dev      # development server
npm run lint     # ESLint
npm run typecheck # type check
npm run build    # production build
npm start        # serve the production build
npm test         # lint, build, type-check, and run HTTP smoke tests
npm run test:integration # authenticated checks against a disposable local Supabase
```

With the environment configured, `npm test` starts a temporary local server and checks route responses for authentication, the feed, Explore, stories, profiles, chat, and notifications. It also checks the app manifest, missing pages, and the moderation endpoint's sign-in requirement. Run `npm run test:smoke` to check an existing production build.

Run the integration suite against a disposable local Supabase stack with `db/schema.sql` applied and email confirmation disabled. Set `API_URL` and `PUBLISHABLE_KEY` (or `ANON_KEY`) from the local CLI's status output. The suite creates three test accounts and exercises signup, sign-in, password reset requests, profiles, social activity, storage, notification records, and authorized realtime chat.

To include the authenticated smoke tests, enable TOTP enrollment and verification in the disposable project's Supabase Auth config. Build with that stack's URL and publishable key, and set `SMA_TEST_SUPABASE_URL`, `SMA_TEST_SUPABASE_KEY` and `SMA_TEST_SUPABASE_SERVICE_ROLE_KEY` for the smoke run. The tests exercise signed-in server rendering and a real authenticator challenge. Set `SUPABASE_TEST_SMTP=true` for the database integration run if the disposable stack has local mail capture.


## Project records

- [Audit](AUDIT.md), [feature matrix](FEATURE_MATRIX.md), [implementation plan](IMPLEMENTATION_PLAN.md) and [progress](PROGRESS.md)
- [Architecture](ARCHITECTURE.md), [API documentation](API_DOCUMENTATION.md), [database schema](DATABASE_SCHEMA.md) and [security](SECURITY.md)
- [Test report](TEST_REPORT.md), [deployment](DEPLOYMENT.md) and [changelog](CHANGELOG.md)
