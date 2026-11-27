import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { supabase } from '@/lib/supabase';
import crypto from 'crypto';

const resend = new Resend(process.env.RESEND_API_KEY);

// Generate a secure random token
function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ message: 'Email is required' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Try to check if user exists by attempting to sign in (this won't reveal password)
    // If user doesn't exist, we still send the "email sent" message for security
    // But we can check profiles table to see if email exists there
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('email')
      .eq('email', normalizedEmail)
      .maybeSingle();

    // For security, we always say "email sent" even if user doesn't exist
    // But we only actually send if the email exists in profiles
    const shouldSendEmail = !profileError && profile;

    if (!shouldSendEmail) {
      // Don't reveal if user exists for security
      return NextResponse.json({ message: 'If an account exists, a reset link will be sent' });
    }

    // Generate reset token
    const token = generateToken();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

    // Store token in database
    const { error: dbError } = await supabase
      .from('password_reset_tokens')
      .insert({
        email: normalizedEmail,
        token,
        expires_at: expiresAt.toISOString(),
      });

    if (dbError) {
      console.error('Error storing reset token:', dbError);
      return NextResponse.json({ message: 'Could not create reset token' }, { status: 500 });
    }

    // Build reset URL
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const resetUrl = `${baseUrl}/auth/custom-reset?token=${token}`;

    // Send email using Resend
    if (!process.env.RESEND_API_KEY) {
      console.error('RESEND_API_KEY is not configured');
      return NextResponse.json(
        { message: 'Email service not configured. Please add RESEND_API_KEY to .env.local' },
        { status: 500 }
      );
    }

    try {
      await resend.emails.send({
        from: 'Safe Conn <onboarding@resend.dev>',
        to: normalizedEmail,
        subject: 'Reset your Safe Conn password',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">Reset Your Password</h2>
            <p style="color: #666;">Hi,</p>
            <p style="color: #666;">We received a request to reset your password for your Safe Conn account.</p>
            <p style="color: #666;">Click the button below to reset your password:</p>
            <a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 4px; margin: 16px 0;">Reset Password</a>
            <p style="color: #666;">Or copy and paste this link into your browser:</p>
            <p style="color: #666; word-break: break-all;">${resetUrl}</p>
            <p style="color: #999; font-size: 12px;">This link will expire in 1 hour.</p>
            <p style="color: #999; font-size: 12px;">If you didn't request this, you can safely ignore this email.</p>
          </div>
        `,
      });

      console.log('Password reset email sent to:', normalizedEmail);
    } catch (emailError) {
      console.error('Error sending email:', emailError);
      return NextResponse.json({ message: 'Could not send email' }, { status: 500 });
    }

    return NextResponse.json({ message: 'Password reset email sent' });
  } catch (error) {
    console.error('Password reset error:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
