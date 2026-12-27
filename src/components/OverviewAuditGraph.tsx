'use client';

import React from 'react';
import { FullAuditReport } from '@/types/audit';
import { CompetitorComparison } from '@/analyzer/competitorComparator';

interface OverviewAuditGraphProps {
  report: FullAuditReport | null;
  comparison?: CompetitorComparison | null;
  auditedDomain: string;
  competitorDomain?: string;
}

const barColor = (score: number) => (score >= 80 ? 'bg-emerald-500' : score >= 60 ? 'bg-amber-500' : 'bg-rose-500');

function ScoreBar({ label, score }: { label: string; score: number | null | undefined }) {
  const measured = typeof score === 'number';
  return (
    <li className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-[14px]">
      <span className="truncate text-graphite-800 dark:text-graphite-300">{label}</span>
      <span className="h-2 overflow-hidden rounded-full bg-graphite-100 dark:bg-graphite-800" aria-hidden="true">
        {measured && <span className={`block h-full rounded-full ${barColor(score)}`} style={{ width: `${score}%` }} />}
      </span>
      <span className="min-w-[6.5rem] text-right font-medium text-ink dark:text-white">
        {measured ? `${score} / 100` : 'Not measured'}
      </span>
    </li>
  );
}

/**
 * Shows only scores this audit produced. The competitor check returns an overall score,
 * so there is no per-area competitor figure to draw.
 */
export function OverviewAuditGraph({ report, comparison, auditedDomain, competitorDomain }: OverviewAuditGraphProps) {
  const scores = report?.scores;
  const areas = [
    { label: 'Indexing', score: scores?.technical },
    { label: 'Content', score: scores?.content },
    { label: 'Speed', score: scores?.performance ?? report?.performance?.score },
    { label: 'Mobile', score: scores?.mobile ?? report?.performance?.mobile?.mobileScore },
    { label: 'Direct answers', score: scores?.aeo },
    { label: 'AI crawler access', score: scores?.geo },
  ];
  const competitorName = (competitorDomain || comparison?.competitor?.url || '')
    .replace(/^(https?:\/\/)?(www\.)?/, '')
    .replace(/\/.*$/, '');

  return (
    <section className="space-y-6 rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6">
      {comparison && (
        <div className="space-y-3">
          <h3 className="text-[16px] font-semibold text-ink dark:text-white">Overall score</h3>
          <ul className="space-y-3">
            <ScoreBar label={auditedDomain} score={comparison.target.score} />
            <ScoreBar label={competitorName || 'Competitor'} score={comparison.competitor.score} />
          </ul>
        </div>
      )}
      <div className="space-y-3">
        <h3 className="text-[16px] font-semibold text-ink dark:text-white">Your scores by area</h3>
        <ul className="space-y-3">
          {areas.map((area) => (
            <ScoreBar key={area.label} {...area} />
          ))}
        </ul>
      </div>
    </section>
  );
}
