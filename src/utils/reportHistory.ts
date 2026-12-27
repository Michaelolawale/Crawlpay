import { FullAuditReport } from '@/types/audit';

const STORAGE_KEY = 'crawlpay_reports';
const MAX_SAVED = 50;

export interface SavedReportItem {
  id: string;
  date: string;
  timestamp?: string | number;
  targetUrl: string;
  mode: 'quick' | 'full';
  wallet?: string;
  pagesChecked: number;
  overallScore?: number | null;
  issuesCount: { critical: number; high: number; medium: number; low: number; total: number };
  reportData: FullAuditReport;
  txHash?: string;
  celoscanUrl?: string;
}

/** Counts issue types, the same number the report page lists. */
export function countIssues(report: FullAuditReport): SavedReportItem['issuesCount'] {
  const groups = report.prioritizedGroups || report.checkEngineReport?.prioritizedGroups || [];
  const count = (...severities: string[]) => groups.filter((g) => severities.includes(g.severity)).length;
  return {
    critical: count('critical'),
    high: count('high'),
    medium: count('medium'),
    low: count('low', 'info'),
    total: groups.length,
  };
}

export function readSavedReports(): SavedReportItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((r) => r && r.id && typeof r.targetUrl === 'string') : [];
  } catch {
    return [];
  }
}

/** Saves the newest reports. When the browser runs out of space, the oldest free reports are dropped first. */
function writeSavedReports(items: SavedReportItem[]): boolean {
  const list = items.slice(0, MAX_SAVED);
  while (list.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch {
      if (list.length === 1) return false;
      let drop = list.length - 1;
      while (drop > 0 && list[drop].mode === 'full') drop--;
      list.splice(drop > 0 ? drop : list.length - 1, 1);
    }
  }
  try {
    localStorage.setItem(STORAGE_KEY, '[]');
    return true;
  } catch {
    return false;
  }
}

/** Saves a finished audit under the server's report ID, so its link also works on other devices. */
export function saveReport(
  report: FullAuditReport,
  details: { targetUrl: string; mode: 'quick' | 'full'; wallet?: string; txHash?: string }
): string {
  const id = report.reportId || `rep_${Date.now()}`;
  const item: SavedReportItem = {
    id,
    date: new Date().toISOString(),
    targetUrl: report.targetUrl || details.targetUrl,
    mode: details.mode,
    wallet: details.wallet,
    pagesChecked: report.pagesChecked ?? 1,
    overallScore: report.scores?.overall ?? null,
    issuesCount: countIssues(report),
    reportData: report,
    ...(details.txHash
      ? { txHash: details.txHash, celoscanUrl: `https://celoscan.io/tx/${details.txHash}` }
      : {}),
  };
  writeSavedReports([item, ...readSavedReports().filter((r) => r.id !== id)]);
  return id;
}

export function deleteSavedReport(id: string): void {
  writeSavedReports(readSavedReports().filter((r) => r.id !== id));
}
