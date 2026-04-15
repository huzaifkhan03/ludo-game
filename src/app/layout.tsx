import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ludo Arena - Multiplayer Ludo Game',
  description: 'Play Ludo online with friends! Create or join rooms, roll dice, and compete in real-time.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
