import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(req: NextRequest) {
  try {
    const { token, newPassword } = await req.json();

    if (!token || !newPassword) {
      return NextResponse.json({ message: 'Token and new password are required' }, { status: 400 });
    }

    // Find the token in database
    const { data: tokenData, error: tokenError } = await supabase
      .from('password_reset_tokens')
      .select('*')
      .eq('token', token)
      .single();

    if (tokenError || !tokenData) {
      return NextResponse.json({ message: 'Invalid or expired reset link' }, { status: 400 });
    }

    // Check if token is expired or already used
    if (new Date(tokenData.expires_at) < new Date() || tokenData.used) {
      return NextResponse.json({ message: 'Invalid or expired reset link' }, { status: 400 });
    }

    // Find user by email in profiles table
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', tokenData.email)
      .single();

    if (profileError || !profile) {
      return NextResponse.json({ message: 'User not found' }, { status: 404 });
    }

    // Update user password using client-side auth (user must be signed in to update password)
    // For password reset without being signed in, we need service role key
    // Since we don't have service role key, we'll return an error message explaining this
    // Alternative: Tell user to sign in with old password first, then change it
    // OR: User needs to add SUPABASE_SERVICE_ROLE_KEY to .env.local

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        {
          message: 'Password reset requires service role key. Please add SUPABASE_SERVICE_ROLE_KEY to .env.local. Get it from Supabase Dashboard → Project Settings → API Keys'
        },
        { status: 500 }
      );
    }

    // Create admin client with service role key
    const { createClient } = await import('@supabase/supabase-js');
    const adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    // Update user password using admin API
    const { error: updateError } = await adminClient.auth.admin.updateUserById(profile.id, {
      password: newPassword,
    });

    if (updateError) {
      console.error('Error updating password:', updateError);
      return NextResponse.json({ message: 'Could not update password' }, { status: 500 });
    }

    // Mark token as used
    await supabase
      .from('password_reset_tokens')
      .update({ used: true })
      .eq('token', token);

    return NextResponse.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Password update error:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
