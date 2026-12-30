import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TraceLab — Tool-Call Agent Debugger',
  description:
    'Browser-based debugger for agents that call tools. Explore a simulated $50 refund double-payout, inspect agent vs service evidence, and verify idempotent fixes.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
