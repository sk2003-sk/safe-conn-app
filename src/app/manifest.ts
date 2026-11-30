import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Safe Conn — AI protected social',
    short_name: 'Safe Conn',
    description:
      'Share photos and stories, follow people by @username, and chat privately with AI safety checks on every message.',
    start_url: '/posts',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icons/icon-192.png?v=charcoal-sk', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png?v=charcoal-sk', sizes: '512x512', type: 'image/png' },
    ],
  };
}
