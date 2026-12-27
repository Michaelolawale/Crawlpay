import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sample report',
  description:
    'A real CrawlPay audit report. See the problems it finds and the fixes it gives you.',
  alternates: { canonical: '/example' },
};

export default function ExampleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
