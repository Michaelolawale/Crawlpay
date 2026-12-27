import * as cheerio from 'cheerio';
import { buyCoordinator } from './buyClient';
import { detectSiteArchetype } from '../analyzer/archetypeDetector';
import { parseTechnicalSeo } from '../analyzer/seoParser';
import { auditSemantics } from '../analyzer/semanticAuditor';
import { auditSpeedVitals } from '../analyzer/speedVitals';
import { generateCodePatches } from '../analyzer/fixGenerator';
import { FullAuditReport } from '../types/audit';
import { validateAndNormalizeTargetUrl } from '../utils/security';
import { PageCrawler } from '../crawler/pageCrawler';
import { runAllChecks } from '../engine/checks';
import { groupAndPrioritizeFindings } from '../engine/aggregator';
import { summarizeAuditWithLlm } from '../engine/llmLayer';
import { getFindingKnowledge } from '../analyzer/findingKnowledge';
import { generateKeywordIntelligence } from '../analyzer/keywordEngine';

import { DynamicConfig } from './db';

/** The site could not be read, so there is nothing to report on. */
export class SiteUnreachableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SiteUnreachableError';
  }
}

/**
 * Explains why the first page cannot be audited, or returns null when it can.
 * Auditing an error or bot-block page would report that page's problems as the site's own.
 */
export function getUnreachableReason(
  page: { status: number; fetchError?: string } | undefined,
  hostname: string
): string | null {
  const hint = 'Check the address and try again.';
  if (!page) return `CrawlPay could not load ${hostname}. ${hint}`;
  if (page.fetchError === 'timed out') return `${hostname} took too long to respond. Try again in a few minutes.`;
  if (page.fetchError) return `CrawlPay could not connect to ${hostname} (${page.fetchError}). ${hint}`;
  if (page.status === 429) return `${hostname} is limiting requests right now (HTTP 429). Try again in a few minutes.`;
  if (page.status === 401 || page.status === 403) {
    return `${hostname} blocked our crawler (HTTP ${page.status}). Allow CrawlPayBot in your firewall or bot protection, then try again.`;
  }
  if (page.status >= 500) return `${hostname} returned a server error (HTTP ${page.status}). Try again once the site is back up.`;
  return null;
}

/**
 * Execute a complete deterministic technical audit on a target URL
 * compliant with the Check Engine Specification (10 checks, root cause grouping, Zod LLM layer)
 */
export async function runAuditPipeline(
  targetUrl: string,
  mode: 'quick' | 'full' = 'quick',
  isPaidExecution: boolean = false,
  dynamicConfig?: DynamicConfig
): Promise<FullAuditReport> {
  const validation = await validateAndNormalizeTargetUrl(targetUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    throw new Error(validation.error || 'Invalid or prohibited target URL (SSRF Protection)');
  }

  const normalizedUrl = validation.normalizedUrl;

  // 1. Run BFS Crawler: Single-page strictly enforced for Quick/unpaid audit; multi-page (up to max_pages_full) for Paid Full crawl
  const isQuick = mode === 'quick' || !isPaidExecution;
  const maxPages = isQuick ? 1 : (dynamicConfig?.max_pages_full || 50);
  const maxDepth = isQuick ? 0 : 3;
  const totalTimeoutMs = dynamicConfig?.crawl_timeout_ms ? Math.max(dynamicConfig.crawl_timeout_ms * 4, 15000) : 60000;

  const crawler = new PageCrawler({
    mode: isQuick ? 'quick' : 'full',
    maxPages,
    maxDepth,
    maxResponseBytes: 2 * 1024 * 1024,
    totalTimeoutMs,
    requestsPerSecond: 4,
    userAgent: 'CrawlPayBot/1.0 (+https://crawlpay.vercel.app/bot)',
  });

  const crawlResult = await crawler.crawl(normalizedUrl);
  const { metadata, robotsParser } = crawlResult;

  const unreachableReason = getUnreachableReason(crawlResult.pages[0], metadata.hostname);
  if (unreachableReason) {
    throw new SiteUnreachableError(unreachableReason);
  }

  // Later pages that never responded have no content to check
  const pages = crawlResult.pages.filter((p) => !p.fetchError);

  // Root page data for single-page DOM analysis
  const rootPage = pages[0];

  const $ = cheerio.load(rootPage.html);

  // 2. Run the deterministic checks (including mobile performance, AEO & GEO, Analytics & Local SEO)
  const { findings, notChecked, mobileMetrics, aeoSignals, geoSignals, analyticsSignals, localSeoSignals } = await runAllChecks(pages, metadata, robotsParser);

  // 3. Group by root cause, compute page importance & priorities, attach stackFix
  const { groups, whatPassed } = groupAndPrioritizeFindings(findings, pages, metadata);

  // 4. Summarize and prioritize via Zod-guarded LLM layer
  const llmResult = await summarizeAuditWithLlm(groups, metadata);

  // 5. Archetype, Semantics & Keyword Intelligence Engine
  const archetype = detectSiteArchetype($, rootPage.html, normalizedUrl);
  const technical = parseTechnicalSeo($, normalizedUrl);
  const semantics = auditSemantics($, archetype.type, technical.headings.h1s, technical.title);

  const h2s: string[] = [];
  $('h2').each((_, el) => {
    const text = $(el).text().trim();
    if (text) h2s.push(text);
  });
  const h3s: string[] = [];
  $('h3').each((_, el) => {
    const text = $(el).text().trim();
    if (text) h3s.push(text);
  });

  const keywordIntel = await generateKeywordIntelligence(
    $,
    normalizedUrl,
    technical.title,
    technical.metaDescription,
    technical.headings.h1s,
    h2s,
    h3s,
    archetype.type
  );
  semantics.primaryKeywordDetected = keywordIntel.primaryKeywordDetected;

  const performance = auditSpeedVitals($, rootPage.html.length, mobileMetrics);
  const codePatches = generateCodePatches(normalizedUrl, technical, archetype, metadata.detectedStack);

  // 6. Upstream x402 payment & receipt via buy coordinator on Celo Mainnet (concurrent for low latency)
  const [browserReceipt, socialReceipt] = await Promise.all([
    buyCoordinator.rentBrowserSession(normalizedUrl, isPaidExecution),
    buyCoordinator.querySocialSignals(metadata.hostname, isPaidExecution),
  ]);
  const onchainReceipt = buyCoordinator.buildExecutionLog(normalizedUrl, browserReceipt, socialReceipt, isPaidExecution);

  // 7. Calculate scores from deterministic findings
  const criticalFindings = findings.filter((f) => f.severity === 'critical').length;
  const highFindings = findings.filter((f) => f.severity === 'high').length;
  const mediumFindings = findings.filter((f) => f.severity === 'medium').length;

  let overallScore = 100 - (criticalFindings * 20 + highFindings * 10 + mediumFindings * 5);
  overallScore = Math.max(30, Math.min(100, overallScore));

  let technicalScore = 100 - (findings.filter((f) => f.checkId.startsWith('canonical') || f.checkId.startsWith('indexability') || f.checkId.startsWith('sitemap')).length * 15);
  technicalScore = Math.max(35, Math.min(100, technicalScore));

  let contentScore = 100 - (findings.filter((f) => f.checkId.startsWith('titles') || f.checkId.startsWith('headings') || f.checkId.startsWith('descriptions')).length * 12);
  contentScore = Math.max(40, Math.min(100, contentScore));

  const mobileFindingsCount = findings.filter((f) => f.checkId.startsWith('mobile')).length;
  const mobileScore = mobileMetrics?.mobileScore ?? Math.max(35, 100 - mobileFindingsCount * 15);

  // AEO Score calculation
  let aeoDeductions = 0;
  for (const f of findings) {
    if (f.checkId === 'aeo.question_headings') aeoDeductions += 15;
    else if (f.checkId === 'aeo.faq_schema') aeoDeductions += 10;
    else if (f.checkId === 'aeo.structured_answers') aeoDeductions += 10;
  }
  const aeoScore = Math.max(35, Math.min(100, 100 - aeoDeductions));

  // GEO Score calculation (AI Search Readiness)
  let geoDeductions = 0;
  let unknownChecksCount = 0;
  for (const f of findings) {
    if (f.checkId === 'geo.ai_bot_access') geoDeductions += 25;
    else if (f.checkId === 'geo.waf_probe') geoDeductions += 20;
    else if (f.checkId === 'geo.client_render_barrier') geoDeductions += 25;
    else if (f.checkId === 'geo.entity_declared') geoDeductions += 15;
    else if (f.checkId === 'geo.authorship_freshness') geoDeductions += 10;
  }
  if (geoSignals?.aiBots.some((b) => b.status === 'unknown')) {
    unknownChecksCount++;
  }
  const geoScore = Math.max(35, Math.min(100, 100 - geoDeductions));

  const totalCheckFamilies = 13;
  const evaluatedChecks = totalCheckFamilies - unknownChecksCount;
  const coveragePercentage = Math.round((evaluatedChecks / totalCheckFamilies) * 100);

  // 8. Map Top Needle Movers directly from highest priority FindingGroups
  const topNeedleMovers: Array<{ priority: 'Critical' | 'High' | 'Quick Win'; title: string; description: string; action: string; snippet?: string }> = [];

  for (const group of groups.slice(0, 3)) {
    const p = group.severity === 'critical' ? 'Critical' : group.severity === 'high' ? 'High' : 'Quick Win';
    const sample = group.findings[0];
    const knowledge = getFindingKnowledge(
      group.checkId,
      sample?.evidence?.observed,
      metadata.detectedStack,
      metadata.hostname,
      sample?.evidence?.snippet
    );
    const title = knowledge?.title || group.checkId;
    topNeedleMovers.push({
      priority: p,
      title,
      description: sample ? sample.evidence.observed : (group.totalPagesChecked === 1 ? `Affects 1 page (${group.affectedCount} instances).` : `Affects ${group.affectedCount} instances across the crawl.`),
      snippet: sample ? sample.evidence.snippet : undefined,
      action: group.stackFix || (sample ? sample.evidence.expected : 'Review and correct on affected templates.'),
    });
  }

  // Fallback needle movers if clean
  if (topNeedleMovers.length === 0) {
    topNeedleMovers.push({
      priority: 'Quick Win',
      title: 'Maintain Current Search Best Practices',
      description: 'Zero critical or high severity SEO errors were identified during crawl.',
      action: 'Continue monitoring sitemap freshness and mobile performance vitals.',
    });
  }

  return {
    schemaVersion: '2.0.0',
    auditVersion: '1.2.0',
    targetUrl: normalizedUrl,
    auditTimestamp: new Date().toISOString(),
    isFreeTier: !isPaidExecution,
    coverage: {
      totalChecks: totalCheckFamilies,
      evaluatedChecks,
      unknownChecks: unknownChecksCount,
      coveragePercentage,
    },
    summary: llmResult.summary,
    siteSummary: keywordIntel.siteSummary,
    keywords: {
      suggestedKeywords: keywordIntel.suggestedKeywords,
      questionMatrix: keywordIntel.questionMatrix,
      plainLanguageAdvice: keywordIntel.plainLanguageAdvice,
      keywordAlignment: keywordIntel.keywordAlignment,
    },
    scores: {
      overall: overallScore,
      technical: technicalScore,
      content: contentScore,
      performance: performance.score,
      mobile: mobileScore,
      aeo: aeoScore,
      geo: geoScore,
    },
    aeoSignals,
    geoSignals,
    analyticsSignals,
    localSeoSignals,
    mobileMetrics,
    archetype,
    topNeedleMovers,
    prioritizedGroups: groups,
    prioritiesFromLlm: llmResult.priorities,
    whatPassed,
    notChecked,
    allFindings: findings,
    pagesChecked: pages.length,
    detectedStack: metadata.detectedStack,
    technical,
    semantics,
    performance,
    codePatches,
    onchainReceipt,
    checkEngineReport: {
      summary: llmResult.summary,
      meta: {
        targetUrl: normalizedUrl,
        auditTimestamp: new Date().toISOString(),
        mode,
        pagesChecked: pages.length,
        detectedStack: metadata.detectedStack,
        durationMs: 0,
      },
      prioritizedGroups: groups,
      prioritiesFromLlm: llmResult.priorities,
      whatPassed,
      notChecked,
      allFindings: findings,
    },
  };
}
