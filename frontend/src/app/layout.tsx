import type { Metadata } from 'next';
import './globals.css';
import { PlatformProvider } from '../context/PlatformContext';

export const metadata: Metadata = {
  title: 'FUTA StudyHub — Past Questions, Tests & Course Materials',
  description:
    'Find, preview, download, and study past questions, test questions, and course materials with AI-powered study tools at the Federal University of Technology Akure (200L–500L).',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen text-slate-900 antialiased">
        <PlatformProvider>{children}</PlatformProvider>
      </body>
    </html>
  );
}
