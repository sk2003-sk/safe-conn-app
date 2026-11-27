# Email Setup Guide for Safe Conn

## Problem: Forgot Password Emails Not Sending

Your forgot password feature isn't sending emails because Supabase's default email provider has restrictions.

## Solution Options

### Option 1: Quick Fix for Testing (Add Your Email to Authorized Recipients)

**This is the fastest way to test password reset:**

1. Go to https://supabase.com/dashboard
2. Select your project: `bolt-new-testing-app`
3. Click **Organization Settings** (or **Team** tab)
4. Find the **Members** section
5. Add your email address as a team member
6. Once added, Supabase will send password reset emails to your email

**Limitations:**
- Only works for team member emails
- Rate limited to 2 emails per hour
- Not suitable for production

---

### Option 2: Production Setup (Configure Custom SMTP)

**Recommended for production use:**

#### Step 1: Choose an Email Provider

Free options for development/testing:
- **Brevo (formerly Sendinblue)** - Free tier: 300 emails/day
- **SendGrid** - Free tier: 100 emails/day
- **Mailgun** - Free trial then paid
- **Resend** - Free tier: 3,000 emails/month

#### Step 2: Setup Your Email Provider (Example: Brevo)

1. Create account at https://www.brevo.com
2. Verify your domain (add DNS records: SPF, DKIM)
3. Create a sender email (e.g., `no-reply@yourdomain.com`)
4. Generate SMTP credentials in Settings → SMTP & API

#### Step 3: Configure SMTP in Supabase

1. In Supabase Dashboard, go to **Project Settings → Authentication → Emails**
2. Scroll to **SMTP Settings**
3. Toggle **Enable custom SMTP** to ON
4. Fill in the details:

**For Brevo:**
- Sender email: `no-reply@yourdomain.com`
- Sender name: `Safe Conn`
- Host: `smtp-relay.brevo.com`
- Port: `587` (STARTTLS) or `465` (SSL/TLS)
- Username: Your Brevo SMTP username
- Password: Your Brevo SMTP key

**For SendGrid:**
- Host: `smtp.sendgrid.net`
- Port: `587`
- Username: `apikey`
- Password: Your SendGrid API key

5. Click **Save**

#### Step 4: Configure Email Templates

1. In Supabase Dashboard, go to **Authentication → Email Templates**
2. Review the **Reset Password** template
3. Customize if needed (the default template should work)
4. Ensure the redirect URL includes your app's domain:
   - Local: `http://localhost:3000/auth/reset`
   - Production: `https://your-domain.com/auth/reset`

#### Step 5: Update Site URL

1. Go to **Authentication → URL Configuration**
2. Set **Site URL** to your app's domain
3. Add the same URL to **Redirect URLs**

---

### Option 3: Use Supabase's Built-in Email Service (Paid)

Supabase offers a managed email service, but it requires a paid plan.

1. Upgrade your Supabase project to a paid plan
2. Go to **Authentication → Emails**
3. Follow the setup wizard

---

## Testing the Fix

After configuring emails:

1. Go to http://localhost:3000/auth/login
2. Enter your email
3. Click "Forgot password?"
4. Check your inbox (and spam folder) for the reset email
5. Click the link and test password reset

---

## Current Configuration

Your app is configured to use:
- Supabase URL: `https://xhfgkkipabicvsccpvqc.supabase.co`
- Project: `bolt-new-testing-app`
- Redirect URL: `http://localhost:3000/auth/reset` (auto-detected)

The password reset code in `src/lib/authService.ts` is correctly implemented and will work once email is configured.

---

## Troubleshooting

### Email not arriving:
- Check spam/junk folder
- Verify email is in authorized recipients (Option 1) or SMTP is configured (Option 2)
- Check Supabase logs: **Project Settings → Logs**

### Error in console:
- Open browser DevTools (F12)
- Check Console tab for error messages
- The app logs detailed error information for email issues

### Rate limit errors:
- Default Supabase email: 2 emails/hour
- Custom SMTP: Check your provider's limits
- Wait before retrying

---

## Next Steps

1. **For immediate testing:** Add your email to Supabase team members (Option 1)
2. **For production:** Configure custom SMTP with Brevo or SendGrid (Option 2)
3. **After setup:** Test the forgot password flow end-to-end

---

## Files Involved

- `src/lib/authService.ts` - Contains `sendPasswordReset()` function
- `src/components/Auth/Login.tsx` - Calls password reset
- `src/app/auth/reset/page.tsx` - Handles password reset flow
