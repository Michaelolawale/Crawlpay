'use client';

import React, { useEffect } from 'react';
import {
  Download,
  Printer,
} from 'lucide-react';
import { SiteHeader, focusRing } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { CheckEngineView } from '@/components/CheckEngineView';
import exampleReportData from '@/data/exampleReport.json';
import { FullAuditReport } from '@/types/audit';

export default function ExampleReportPage() {
  const report = exampleReportData as unknown as FullAuditReport;

  const auditDate = new Date(report.auditTimestamp || '2026-10-22').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  useEffect(() => {
    document.title = 'Sample report | CrawlPay';
  }, []);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crawlpay-sample-report.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#0d0e12] text-ink dark:text-white font-sans selection:bg-lavender-tint selection:text-ink overflow-x-hidden transition-colors">
      {/* 1. SHARED SITE HEADER */}
      <SiteHeader />

      {/* 2. MAIN REPORT CONTENT */}
      <main className="max-w-[1176px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-graphite-100 dark:border-graphite-800 pb-5">
          <div className="flex items-center gap-2.5">
            <h1 className="font-sans font-[600] text-[18px] sm:text-[20px] text-ink dark:text-white">
              Sample report
            </h1>
          </div>

          {/* Right Action Controls: Export JSON & Print or save PDF */}
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={exportJson}
              className={`inline-flex items-center gap-1.5 rounded-[48px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#1a1b22] min-h-[40px] px-4 text-[13px] font-medium text-ink dark:text-white hover:bg-graphite-100/50 dark:hover:bg-[#252631] transition-colors cursor-pointer ${focusRing}`}
              title="Download report JSON"
            >
              <Download className="size-3.5 text-graphite-600 dark:text-graphite-400" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className={`inline-flex items-center gap-1.5 rounded-[48px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#1a1b22] min-h-[40px] px-4 text-[13px] font-medium text-ink dark:text-white hover:bg-graphite-100/50 dark:hover:bg-[#252631] transition-colors cursor-pointer ${focusRing}`}
              title="Print or save as PDF"
            >
              <Printer className="size-3.5 text-graphite-600 dark:text-graphite-400" />
              <span>Print or save PDF</span>
            </button>
          </div>
        </div>

        {/* What this sample is */}
        <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-graphite-50 dark:bg-[#16171d] p-4 sm:p-5 space-y-1">
          <p className="text-[16px] font-semibold text-ink dark:text-white break-words">
            {report.targetUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </p>
          <p className="text-[14px] leading-[1.6] text-graphite-700 dark:text-graphite-300">
            This is a saved audit of one real page, run on {auditDate}. The site may have changed since then.
          </p>
        </div>

        {/* Full Check Engine View */}
        <CheckEngineView report={report} />
      </main>

      {/* 3. SHARED FOOTER */}
      <SiteFooter />
    </div>
  );
}
