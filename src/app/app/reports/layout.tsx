import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Saved reports',
  description:
    'Reports from audits you ran in this browser.',
  alternates: { canonical: '/app/reports' },
  // Reports are personal to each visitor, so there is nothing here for a search engine
  robots: { index: false, follow: true },
};

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
