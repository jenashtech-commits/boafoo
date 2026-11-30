import './globals.css';
import SW from '@/components/SW';
export const metadata = {
  title: 'Boafoɔ',
  description: 'We connect, you relax, they fix.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
  appleWebApp: { capable: true, title: 'Boafoɔ' },
};
export const viewport = { themeColor: '#ff5a00', width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function RootLayout({ children }) {
  return (<html lang="en"><head><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;700&text=%E2%82%B5&display=swap" /></head><body><div className="bgmark" aria-hidden="true" /><SW />{children}</body></html>);
}
