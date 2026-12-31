import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { headers } from 'next/headers';
import PlausibleProvider from 'next-plausible';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: {
    template: '%s | Musaium',
    default: 'Musaium',
  },
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://musaium.com'),
  icons: {
    icon: [
      { url: '/images/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/images/favicon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/images/apple-touch-icon.png',
  },
};

const PLAUSIBLE_DOMAIN = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
const PLAUSIBLE_ENABLED = process.env.NODE_ENV === 'production' && Boolean(PLAUSIBLE_DOMAIN);

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const headersList = await headers();
  const locale = headersList.get('x-locale') ?? 'fr';
  const nonce = headersList.get('x-nonce') ?? undefined;

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>{nonce ? <meta property="csp-nonce" content={nonce} /> : null}</head>
      <body className={`${inter.variable} font-sans antialiased`}>
        <PlausibleProvider
          domain={PLAUSIBLE_DOMAIN ?? 'musaium.local'}
          enabled={PLAUSIBLE_ENABLED}
          trackOutboundLinks
          exclude="/*/reset-password, /*/verify-email, /*/confirm-email-change"
        >
          {children}
        </PlausibleProvider>
      </body>
    </html>
  );
}
