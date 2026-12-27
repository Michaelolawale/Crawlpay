import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms and refund policy',
  description:
    'CrawlPay terms of service, refund policy and how our crawler treats your website.',
  alternates: { canonical: '/terms' },
};

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
