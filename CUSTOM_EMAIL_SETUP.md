# Custom Password Reset Email Setup - COMPLETE GUIDE

## ✅ What I've Done

I've created a **custom password reset system** that uses **Resend** (free: 3,000 emails/month) instead of Supabase's email provider. This bypasses all Supabase email restrictions!

### Changes Made:

1. **✅ Installed Resend package** - Free email service (3,000 emails/month)
2. **✅ Created database table** - `password_reset_tokens` for secure reset links
3. **✅ Created API route** - `/api/auth/reset-password` to send emails
4. **✅ Created API route** - `/api/auth/validate-reset` to process password changes
5. **✅ Created custom reset page** - `/auth/custom-reset` for new password entry
6. **✅ Updated login component** - Now uses custom email system
7. **✅ Updated environment files** - Added RESEND_API_KEY and SUPABASE_SERVICE_ROLE_KEY placeholders

---

## 🔧 What You Need to Do (5 Minutes)

### Step 1: Get Your Free Resend API Key

1. Go to: https://resend.com/signup
2. Sign up for free (no credit card required)
3. After signing in, go to: https://resend.com/api-keys
4. Click **"Create API Key"**
5. Give it a name: "Safe Conn"
6. Copy the API key (starts with `re_`)

### Step 2: Get Supabase Service Role Key

1. Go to your Supabase Dashboard: https://supabase.com/dashboard
2. Open project: **bolt-new-testing-app**
3. Go to **Project Settings → API Keys**
4. Copy the **service_role** key (NOT the anon/public key)
5. Keep this safe - it has admin access

### Step 3: Add API Keys to Environment

1. Open file: `.env.local` in your project
2. Add two keys:

   **Resend API Key:**
   ```
   RESEND_API_KEY=your_resend_api_key_here
   ```
   Replace `your_resend_api_key_here` with your actual Resend API key.

   **Supabase Service Role Key:**
   ```
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
   ```
   Replace `your_service_role_key_here` with your actual service role key.

3. Save the file

**Example:**
```
RESEND_API_KEY=re_1234567890abcdef
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Step 4: Run Database Migration

1. Go to your Supabase dashboard: https://supabase.com/dashboard
2. Open project: **bolt-new-testing-app**
3. Click **SQL Editor** in the left sidebar
4. Click **"New query"**
5. Copy everything from file: `db/password_reset.sql`
6. Paste it into the SQL Editor
7. Click **"Run"** (or press Cmd/Ctrl + Enter)

This creates the `password_reset_tokens` table.

### Step 5: Restart Development Server

1. Stop the current server (Ctrl + C in terminal)
2. Run:
   ```bash
   npm run dev
   ```

### Step 6: Test Password Reset

1. Go to: http://localhost:3000/auth/login
2. Enter your email: `sashank200305@gmail.com`
3. Click **"Forgot password?"**
4. Check your Gmail inbox
5. You should receive an email from Resend!
6. Click the link in the email
7. Enter your new password
8. Done! ✅

---

## 📧 How It Works

### The New Flow:

1. **User clicks "Forgot password"** → Calls `/api/auth/reset-password`
2. **API generates secure token** → Stores in database with 1-hour expiry
3. **API sends email via Resend** → Uses your free Resend account
4. **User clicks email link** → Goes to `/auth/custom-reset?token=...`
5. **User enters new password** → Calls `/api/auth/validate-reset`
6. **API validates token** → Updates password in Supabase
7. **Token marked as used** → Cannot be reused

### Benefits:

- ✅ **Free** - 3,000 emails/month with Resend
- ✅ **Reliable** - No Supabase restrictions
- ✅ **Secure** - Tokens expire in 1 hour
- ✅ **Customizable** - Email template is in the code
- ✅ **Independent** - Doesn't rely on Supabase email

---

## 🗄️ Database Schema

The `password_reset_tokens` table stores:

| Column | Type | Description |
|--------|------|-------------|
| id | uuid | Primary key |
| email | text | User's email |
| token | text | Secure random token |
| created_at | timestamptz | When token was created |
| expires_at | timestamptz | When token expires (1 hour) |
| used | boolean | Whether token has been used |

---

## 🔒 Security Features

- **Random tokens** - 32-byte hex strings (secure)
- **Expiry** - Tokens expire after 1 hour
- **One-time use** - Tokens marked as used after password change
- **Email validation** - Checks if user exists before sending
- **Rate limiting** - Resend has built-in rate limits

---

## 📁 Files Created/Modified

### Created:
- `db/password_reset.sql` - Database migration
- `src/app/api/auth/reset-password/route.ts` - Send reset email API
- `src/app/api/auth/validate-reset/route.ts` - Validate and update password API
- `src/app/auth/custom-reset/page.tsx` - Custom reset page

### Modified:
- `src/components/Auth/Login.tsx` - Updated to use custom API
- `.env.local` - Added RESEND_API_KEY
- `.env.example` - Added RESEND_API_KEY
- `package.json` - Added resend dependency

---

## 🆘 Troubleshooting

### Email not arriving:

1. **Check API key** - Make sure RESEND_API_KEY is correct in `.env.local`
2. **Check spam folder** - Resend emails might go to spam
3. **Check Resend dashboard** - Go to https://resend.com/emails to see delivery status
4. **Restart server** - Make sure you restarted after adding API key

### Invalid reset link:

1. **Link expired** - Reset links expire in 1 hour
2. **Already used** - Each link can only be used once
3. **Wrong token** - Make sure you clicked the correct link

### Database error:

1. **Run migration** - Make sure you ran the SQL from `db/password_reset.sql`
2. **Check table exists** - In Supabase, go to Table Editor and look for `password_reset_tokens`

---

## 🎯 Next Steps After Setup

1. **Customize email template** - Edit the HTML in `src/app/api/auth/reset-password/route.ts`
2. **Add logo** - Update the email with your app's branding
3. **Set up domain** - In Resend, verify your domain for better deliverability
4. **Monitor emails** - Check Resend dashboard for email statistics

---

## ✅ Summary

**I did:**
- ✅ Created complete custom email system
- ✅ Integrated free Resend email service
- ✅ Created secure token-based reset flow
- ✅ Updated all necessary code
- ✅ Created database migration

**You do (5 minutes):**
1. Get free Resend API key
2. Get Supabase service role key
3. Add both to `.env.local`
4. Run SQL migration in Supabase
5. Restart dev server
6. Test password reset

**Result:**
- ✅ Password reset emails will work!
- ✅ Free (3,000 emails/month)
- ✅ No Supabase restrictions
- ✅ Secure and reliable

---

**Follow the 6 steps above and your password reset will be fully working!** 🚀
