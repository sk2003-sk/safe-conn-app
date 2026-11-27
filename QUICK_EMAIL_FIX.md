# Quick Fix: Enable Password Reset Emails

## The Problem
You clicked "Forgot password" and saw "a reset link is on its way" but no email arrived.

**Why:** Supabase's free email provider only sends emails to team members of your project. Your email `sashank200305@gmail.com` is not yet added as a team member.

## The Solution (2 minutes)

### Step 1: Go to Supabase Dashboard
1. Open https://supabase.com/dashboard
2. Sign in with your account
3. Click on your project: **bolt-new-testing-app**

### Step 2: Add Your Email as Team Member
1. In the left sidebar, click **Organization Settings** (or look for **Team** / **Members**)
2. Click **Add member** or **Invite**
3. Enter your email: `sashank200305@gmail.com`
4. Click **Send invite**

### Step 3: Accept the Invitation
1. Check your inbox for the Supabase invitation email
2. Click the link to accept and join the team
3. Once accepted, you're now an authorized recipient

### Step 4: Test Password Reset
1. Go back to http://localhost:3000/auth/login
2. Enter your email: `sashank200305@gmail.com`
3. Click "Forgot password?"
4. Check your inbox (and spam folder) - the email should arrive now!

---

## Alternative: Configure Custom SMTP (Better for Production)

If you want to send emails to ANY user (not just team members), you need to configure a custom SMTP provider.

### Using Brevo (Free - 300 emails/day)

1. **Create Brevo Account**
   - Go to https://www.brevo.com
   - Sign up for free
   - Verify your email

2. **Configure SMTP in Supabase**
   - In Supabase Dashboard, go to **Project Settings → Authentication → Emails**
   - Scroll to **SMTP Settings**
   - Toggle **Enable custom SMTP** to ON
   - Fill in:
     - Sender email: `no-reply@yourdomain.com` (or your email)
     - Sender name: `Safe Conn`
     - Host: `smtp-relay.brevo.com`
     - Port: `587`
     - Username: Your Brevo username
     - Password: Your Brevo SMTP key (get from Brevo Settings → SMTP & API)
   - Click **Save**

3. **Test Again**
   - Now password reset emails will work for ANY email address

---

## Current Status

✅ Your app code is 100% correct
✅ The password reset flow is working
❌ Supabase email provider is blocking delivery to non-team members

**Fix:** Add your email to Supabase team members (above) - takes 2 minutes!
