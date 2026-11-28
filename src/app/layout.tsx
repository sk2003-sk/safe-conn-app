import type { Metadata, Viewport } from 'next';
import { Fraunces, Manrope } from 'next/font/google';
import './globals.scss';
import { AuthProvider } from '@/components/providers/AuthProvider';
import { ChatProvider } from '@/contexts/ChatContext';
import { CreateProvider } from '@/contexts/CreateContext';
import { AppShell } from '@/components/layout/AppShell';
import { Toaster } from '@/components/ui/Toaster';

const displayFont = Fraunces({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const bodyFont = Manrope({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  title: 'Safe Conn — AI protected social',
  description:
    'Share photos and stories, follow people by @username, and chat privately with AI safety checks on every message.',
  applicationName: 'Safe Conn',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Safe Conn' },
};

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        <AuthProvider>
          <ChatProvider>
            <CreateProvider>
              <AppShell>{children}</AppShell>
            </CreateProvider>
          </ChatProvider>
        </AuthProvider>
        <Toaster />
      </body>
    </html>
  );
}
