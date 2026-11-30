export const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

if (!url?.trim() || !key?.trim()) {
  throw new Error(
    'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local (and your hosting provider).',
  );
}
