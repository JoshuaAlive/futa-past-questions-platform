import type { Metadata } from 'next';
import './globals.css';
import { PlatformProvider } from '../context/PlatformContext';

export const metadata: Metadata = {
  title: 'FUTA Digital Past Questions (DigitalPQ)',
  description:
    'Find, preview, download, and contribute past questions, test questions, and course materials at the Federal University of Technology Akure (200L–500L).',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <PlatformProvider>{children}</PlatformProvider>
      </body>
    </html>
  );
}
