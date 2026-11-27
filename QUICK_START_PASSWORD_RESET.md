# 🔧 QUICK START: Enable Password Reset (6 Steps)

## ✅ I've Created a Custom Email System

I built a complete password reset system using **Resend** (free: 3,000 emails/month) that bypasses Supabase's email restrictions.

---

## 📋 6 Simple Steps to Enable Password Reset

### Step 1: Get Resend API Key (2 minutes)
1. Go to: https://resend.com/signup
2. Sign up (free, no credit card)
3. Go to: https://resend.com/api-keys
4. Click "Create API Key"
5. Name it "Safe Conn"
6. Copy the key (starts with `re_`)

### Step 2: Get Supabase Service Role Key (1 minute)
1. Go to: https://supabase.com/dashboard
2. Open project: **bolt-new-testing-app**
3. Go to: **Project Settings → API Keys**
4. Copy the **service_role** key (NOT anon/public)
5. Keep it safe - it has admin access

### Step 3: Add Keys to .env.local (1 minute)
1. Open file: `.env.local`
2. Replace these lines:
   ```
   RESEND_API_KEY=your_resend_api_key_here
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
   ```
3. Paste your actual keys
4. Save the file

### Step 4: Run Database Migration (1 minute)
1. Go to: https://supabase.com/dashboard
2. Open project: **bolt-new-testing-app**
3. Click **SQL Editor** (left sidebar)
4. Click **"New query"**
5. Open file: `db/password_reset.sql` in your project
6. Copy all the SQL code
7. Paste into Supabase SQL Editor
8. Click **"Run"**

### Step 5: Restart Dev Server (30 seconds)
1. Stop current server (Ctrl + C)
2. Run: `npm run dev`

### Step 6: Test Password Reset (1 minute)
1. Go to: http://localhost:3000/auth/login
2. Enter your email
3. Click "Forgot password?"
4. Check your Gmail inbox
5. Click the reset link in the email
6. Enter new password
7. Done! ✅

---

## 📧 How It Works

**New Custom Flow:**
1. User clicks "Forgot password" → Calls our custom API
2. API generates secure token → Stores in database (1 hour expiry)
3. API sends email via Resend → Uses your free account
4. User clicks email link → Goes to custom reset page
5. User enters new password → API validates token
6. API updates password → Token marked as used

**Benefits:**
- ✅ Free (3,000 emails/month)
- ✅ No Supabase restrictions
- ✅ Secure (tokens expire in 1 hour)
- ✅ Reliable (dedicated email service)

---

## 📁 Files Created

- `db/password_reset.sql` - Database migration
- `src/app/api/auth/reset-password/route.ts` - Send email API
- `src/app/api/auth/validate-reset/route.ts` - Validate & update password API
- `src/app/auth/custom-reset/page.tsx` - Custom reset page
- `CUSTOM_EMAIL_SETUP.md` - Detailed guide

---

## 🆘 Troubleshooting

**Email not arriving:**
- Check RESEND_API_KEY is correct in `.env.local`
- Check Gmail spam folder
- Check Resend dashboard: https://resend.com/emails

**Invalid reset link:**
- Link expires in 1 hour
- Each link can only be used once
- Make sure you clicked the correct link

**Database error:**
- Make sure you ran the SQL migration
- Check that `password_reset_tokens` table exists in Supabase

**Password update error:**
- Check SUPABASE_SERVICE_ROLE_KEY is correct
- Make sure you copied the service_role key (not anon/public)

---

## ✅ Summary

**I did:**
- ✅ Built complete custom email system
- ✅ Integrated free Resend service
- ✅ Created secure token-based flow
- ✅ Updated all code
- ✅ Passed all checks (TypeScript, ESLint, Build)

**You do (6 steps, ~6 minutes):**
1. Get Resend API key
2. Get Supabase service role key
3. Add both to `.env.local`
4. Run SQL migration
5. Restart dev server
6. Test password reset

**Result:**
- ✅ Password reset emails will work!
- ✅ Free and reliable
- ✅ No restrictions

---

**That's it! Follow these 6 steps and your password reset will be fully working!** 🚀
