import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import localFont from 'next/font/local';
import './globals.scss';
import { AuthProvider } from '@/components/providers/AuthProvider';
import { SavedPostsProvider } from '@/contexts/SavedPostsContext';
import { UnreadActivityProvider } from '@/contexts/UnreadActivityContext';
import { ChatProvider } from '@/contexts/ChatContext';
import { CreateProvider } from '@/contexts/CreateContext';
import { AppShell } from '@/components/layout/AppShell';
import { getServerSession } from '@/lib/serverSession';
import { Toaster } from '@/components/ui/Toaster';
import { StartupScreen } from '@/components/layout/StartupScreen';
import { StartupGate } from '@/components/layout/StartupGate';
import { appleStartupImages } from '@/lib/appleStartupImages.mjs';

const displayFont = localFont({
  src: './fonts/instrument-serif.woff2',
  weight: '400',
  variable: '--font-display',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
const bodyFont = localFont({
  src: './fonts/geist.woff2',
  weight: '100 900',
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Safe Conn — AI protected social',
  description:
    'Share photos and stories, follow people by @username, and chat privately with AI safety checks on every message.',
  applicationName: 'Safe Conn',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Safe Conn',
    startupImage: appleStartupImages.map(({ url, media }) => ({ url, media })),
  },
};

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

async function SessionLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getServerSession();
  return (
    <AuthProvider initialUser={user}>
      <ChatProvider>
        <CreateProvider>
          <UnreadActivityProvider>
            <SavedPostsProvider>
              <AppShell initialUser={user}>{children}</AppShell>
            </SavedPostsProvider>
          </UnreadActivityProvider>
        </CreateProvider>
      </ChatProvider>
    </AuthProvider>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        <StartupGate>
          <Suspense fallback={<StartupScreen />}>
            <SessionLayout>{children}</SessionLayout>
          </Suspense>
        </StartupGate>
        <Toaster />
      </body>
    </html>
  );
}
