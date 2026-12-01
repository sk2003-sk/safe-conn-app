# Complete Application Setup Guide

## 🎯 What Needs to Be Done

To complete your Safe Conn application, you need to:

1. ✅ Run database schema in Supabase (CRITICAL - creates all tables)
2. ✅ Run password reset tokens table
3. ✅ Configure Supabase email settings
4. ✅ Add real API keys to Vercel
5. ✅ Test the application

---

## 📋 STEP 1: Run Database Schema (CRITICAL)

This is the most important step - without this, nothing will work!

### 1.1 Run Main Schema

1. Go to: https://supabase.com/dashboard
2. Sign in with your account
3. Open project: **bolt-new-testing-app**
4. Click **SQL Editor** in the left sidebar
5. Click **"New query"**
6. Open this file in your project: `db/schema.sql`
7. Copy ALL the SQL code (scroll to the bottom to get everything)
8. Paste it into the Supabase SQL Editor
9. Click **"Run"** (or press Cmd/Ctrl + Enter)

**This creates:**
- profiles table
- posts table
- post_likes table
- post_comments table
- follows table
- stories table
- chats table
- messages table
- notifications table
- All indexes and policies
- Storage bucket configuration

### 1.2 Run Password Reset Tokens Table

1. In the same SQL Editor, click **"New query"**
2. Open this file: `db/password_reset.sql`
3. Copy ALL the SQL code
4. Paste it into the SQL Editor
5. Click **"Run"**

**This creates:**
- password_reset_tokens table
- Reset token management system

### 1.3 Verify Tables Were Created

1. Click **Table Editor** in the left sidebar
2. You should see these tables:
   - profiles
   - posts
   - post_likes
   - post_comments
   - follows
   - stories
   - chats
   - messages
   - notifications
   - password_reset_tokens

---

## 📋 STEP 2: Configure Supabase Email Settings

### 2.1 Turn Off Email Confirmation (For Easy Signup)

1. In Supabase Dashboard, go to **Authentication**
2. Click **Providers** → **Email**
3. Find **"Confirm email"**
4. Toggle it **OFF**
5. Click **Save**

This allows instant signup without email verification.

### 2.2 Set Site URL

1. Go to **Authentication** → **URL Configuration**
2. Set **Site URL** to: `https://sma-app-3.vercel.app`
3. Add the same URL to **Redirect URLs**
4. Click **Save**

---

## 📋 STEP 3: Add Real API Keys to Vercel

Currently using placeholder keys. Add real ones:

### 3.1 Get Resend API Key

1. Go to: https://resend.com/signup
2. Sign up (free, no credit card)
3. After signing in, go to: https://resend.com/api-keys
4. Click **"Create API Key"**
5. Name it: "Safe Conn"
6. Copy the API key (starts with `re_`)

### 3.2 Get Supabase Service Role Key

1. Go to: https://supabase.com/dashboard
2. Open project: **bolt-new-testing-app**
3. Go to **Project Settings** → **API Keys**
4. Find **service_role** key (NOT anon/public)
5. Copy it
6. ⚠️ Keep this safe - it has admin access

### 3.3 Add Keys to Vercel

Open your terminal in the project directory and run:

```bash
# Add Resend API key
vercel env add RESEND_API_KEY production --value "your_resend_key_here" --yes

# Add Supabase service role key
vercel env add SUPABASE_SERVICE_ROLE_KEY production --value "your_service_role_key_here" --yes
```

Replace the placeholder values with your actual keys.

### 3.4 Redeploy to Vercel

```bash
vercel --prod
```

---

## 📋 STEP 4: Test the Application

### 4.1 Create Your First Account

1. Go to: https://sma-app-3.vercel.app/auth/signup
2. Enter your email: `sashank200305@gmail.com`
3. Enter a password (minimum 6 characters)
4. Enter your birthday (must be 13+ years old)
5. Click **"Continue"**
6. Choose a username (3-24 characters)
7. Enter your full name
8. (Optional) Add a profile photo
9. Click **"Create account"**

### 4.2 Test Login

1. Go to: https://sma-app-3.vercel.app/auth/login
2. Enter your email and password
3. Click **"Sign in"**
4. You should be redirected to the posts page

### 4.3 Test Password Reset

1. On the login page, click **"Forgot password?"**
2. Enter your email
3. Check your Gmail inbox
4. Click the reset link in the email
5. Enter a new password
6. Login with the new password

---

## 📋 STEP 5: Test All Features

### Posts
- ✅ Create a post with text
- ✅ Create a post with an image
- ✅ Like a post
- ✅ Comment on a post
- ✅ Delete your own post

### Chat
- ✅ Create a second account (different email)
- ✅ Find the first account in Explore
- ✅ Start a chat
- ✅ Send messages (realtime)
- ✅ Receive messages (realtime)

### Stories
- ✅ Upload a story (image or video)
- ✅ View stories
- ✅ Stories expire after 24 hours

### Profile
- ✅ View your profile
- ✅ Edit your profile (bio, avatar)
- ✅ Follow other users
- ✅ See followers/following

### Notifications
- ✅ Receive notifications for likes
- ✅ Receive notifications for comments
- ✅ Receive notifications for follows
- ✅ Receive notifications for new messages

---

## 🔧 Troubleshooting

### Login Doesn't Work

**Error: "Email or password is incorrect"**
- You might not have an account yet
- Run the database schema (STEP 1)
- Create a new account

**Error: "Network problem"**
- Check your internet connection
- Verify Supabase is accessible

### Password Reset Email Not Arriving

**Check:**
1. RESEND_API_KEY is correct in Vercel
2. SUPABASE_SERVICE_ROLE_KEY is correct in Vercel
3. Database migration was run (password_reset_tokens table exists)
4. Check Gmail spam folder
5. Check Resend dashboard: https://resend.com/emails

### Tables Not Visible

**If tables don't appear in Table Editor:**
- Make sure you ran both SQL files
- Check for errors in SQL Editor output
- Try running the schema again

### Build Errors

**If Vercel build fails:**
- Make sure all environment variables are set
- Check the Vercel deployment logs
- Update dependencies: `npm install`

---

## 📊 Application Architecture

**Frontend:** Vercel (https://sma-app-3.vercel.app)
- Next.js 16.4.6
- React 19
- TypeScript
- SCSS

**Database:** Supabase (https://xhfgkkipabicvsccpvqc.supabase.co)
- PostgreSQL
- Authentication
- Storage
- Realtime

**Email:** Resend (free tier)
- 3,000 emails/month
- Password reset emails

**AI Moderation:** OpenAI
- Content moderation
- Image scanning

---

## 🎯 Checklist

- [ ] Run db/schema.sql in Supabase SQL Editor
- [ ] Run db/password_reset.sql in Supabase SQL Editor
- [ ] Verify all tables exist in Table Editor
- [ ] Turn off "Confirm email" in Supabase Authentication
- [ ] Set Site URL in Supabase Authentication
- [ ] Get Resend API key
- [ ] Get Supabase service role key
- [ ] Add both keys to Vercel
- [ ] Redeploy to Vercel
- [ ] Create first account
- [ ] Test login
- [ ] Test password reset
- [ ] Test posts, chat, stories, notifications

---

## ✅ Completion Status

**Done:**
- ✅ Application code complete
- ✅ Deployed to Vercel
- ✅ GitHub repository created
- ✅ Environment variables configured (with placeholders)
- ✅ Database schema files created

**Needs Your Action:**
- ⚠️ Run database schema in Supabase (STEP 1)
- ⚠️ Add real API keys to Vercel (STEP 3)
- ⚠️ Test all features (STEP 4 & 5)

---

## 🚀 After Completion

Once you complete all steps:
- Your app will be fully functional
- Password reset will work
- All features will be operational
- You can start using Safe Conn!

---

**Follow these steps in order and your application will be complete!** 🎉
