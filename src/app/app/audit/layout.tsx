import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Audit your website',
  description:
    'Check whether Google and AI search can read your website. The quick audit is free and needs no account.',
  alternates: { canonical: '/app/audit' },
};

export default function AuditLayout({ children }: { children: React.ReactNode }) {
  return children;
}
