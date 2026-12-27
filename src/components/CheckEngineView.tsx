'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCircle2,
  XCircle,
  Lock,
  FileCode,
  Copy,
  Check,
  ChevronDown,
  Layers,
  Globe,
  ExternalLink,
  Gauge,
  Zap,
  TrendingDown,
  Swords,
  Activity,
  FileText,
  FileQuestion,
  Clock,
  Code2,
  Smartphone,
  Terminal,
  CheckCheck,
  BarChart3,
  Bot,
  Search,
  MapPin,
  FileSpreadsheet,
  X,
  SlidersHorizontal,
  Image as ImageIcon,
} from 'lucide-react';
import { FindingGroup } from '../engine/types';
import { getStackFix } from '../engine/utils/stackDetector';
import { GscAnalysisResult } from '../utils/gscParser';
import { FullAuditReport } from '../types/audit';
import { CompetitorComparison } from '../analyzer/competitorComparator';
import { generateCodePatches } from '../analyzer/fixGenerator';
import { getSuggestedContentFix } from '../analyzer/contentFixes';
import { getFindingKnowledge } from '../analyzer/findingKnowledge';
import { OverviewAuditGraph } from './OverviewAuditGraph';
import { SiteLogo } from './audit/ui/SiteLogo';
import { CardCarousel } from './audit/ui/CardCarousel';
import { useConfig } from '@/context/ConfigContext';
import { focusRing } from './SiteHeader';

interface CheckEngineViewProps {
  groups?: FindingGroup[];
  whatPassed?: string;
  notChecked?: string[];
  pagesChecked?: number;
  targetUrl?: string;
  detectedStack?: {
    cms?: string;
    seoPlugin?: string;
    framework?: string;
  };
  gscAnalysis?: GscAnalysisResult | null;
  report?: FullAuditReport;
}

export function CheckEngineView(props: CheckEngineViewProps) {
  const { fullPriceFormatted } = useConfig();
  const groups = props.groups || props.report?.prioritizedGroups || props.report?.checkEngineReport?.prioritizedGroups || [];
  const whatPassed = props.whatPassed || props.report?.whatPassed || props.report?.checkEngineReport?.whatPassed || '';
  const notChecked = props.notChecked || props.report?.notChecked || props.report?.checkEngineReport?.notChecked || [];
  const pagesChecked = props.pagesChecked ?? props.report?.pagesChecked ?? 1;
  const targetUrl = props.targetUrl || props.report?.targetUrl || '';
  const detectedStack = props.detectedStack || props.report?.detectedStack;
  const gscAnalysis = props.gscAnalysis;
  const report = props.report;

  // Clean domain extraction for identity, storage keys, and logo resolution
  const cleanDomain = targetUrl ? targetUrl.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/.*$/, '') : 'yourdomain.com';
  const logoCandidates = props.report?.logoCandidates || props.report?.siteSummary?.logoCandidates || [];

  // Workspace Main Navigation Tab (Marketer Command Center: 5 Focused Categories)
  const [activeMainTab, setActiveMainTab] = useState<'issues' | 'keywords' | 'visibility' | 'vitals' | 'competitor'>('issues');
  const [activeQuestionCategory, setActiveQuestionCategory] = useState<'questions' | 'comparisons' | 'prepositions'>('questions');

  // Sync active tab with URL hash (#issues, #keywords, #visibility, #vitals, #competitor)
  useEffect(() => {
    const validTabs: Array<'issues' | 'keywords' | 'visibility' | 'vitals' | 'competitor'> = [
      'issues',
      'keywords',
      'visibility',
      'vitals',
      'competitor',
    ];
    if (typeof window !== 'undefined') {
      const currentHash = window.location.hash.replace('#', '');
      if (validTabs.includes(currentHash as typeof validTabs[number])) {
        setActiveMainTab(currentHash as typeof validTabs[number]);
      }
    }

    const handleHashChange = () => {
      const currentHash = window.location.hash.replace('#', '');
      if (validTabs.includes(currentHash as typeof validTabs[number])) {
        setActiveMainTab(currentHash as typeof validTabs[number]);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleTabChange = (tab: 'issues' | 'keywords' | 'visibility' | 'vitals' | 'competitor') => {
    setActiveMainTab(tab);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${tab}`);
    }
  };

  // Issue Filtering & State
  const [filterTab, setFilterTab] = useState<'all' | 'errors' | 'warnings' | 'notices'>('all');
  const [activePillarFilter, setActivePillarFilter] = useState<'indexing' | 'vitals' | 'mobile' | 'content' | 'aeo' | 'geo' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'priority' | 'pages' | 'severity'>('priority');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);

  // Fix Tracker State (persist fixed IDs per domain in localStorage, loaded post-hydration)
  const [fixedKeys, setFixedKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`crawlpay_fixed_${cleanDomain}`);
      if (raw) {
        setFixedKeys(JSON.parse(raw));
      }
    } catch {}
  }, [cleanDomain]);

  const toggleFixed = (key: string) => {
    setFixedKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(`crawlpay_fixed_${cleanDomain}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Right-Side "How to fix" Drawer State & Handlers
  interface DrawerItemData {
    id: string;
    title: string;
    checkId: string;
    severity?: string;
    observed?: string;
    expected?: string;
    actionSteps: string[];
    codeSnippet?: string;
  }
  const [drawerItem, setDrawerItem] = useState<DrawerItemData | null>(null);
  const isDrawerOpen = Boolean(drawerItem);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerCloseBtnRef = useRef<HTMLButtonElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  const openDrawer = (item: DrawerItemData) => {
    if (typeof document !== 'undefined') {
      previousActiveElementRef.current = (document.activeElement as HTMLElement) || null;
    }
    setDrawerItem(item);
  };

  const closeDrawer = () => {
    setDrawerItem(null);
    if (previousActiveElementRef.current && typeof previousActiveElementRef.current.focus === 'function') {
      previousActiveElementRef.current.focus();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isDrawerOpen) return;
      if (e.key === 'Escape') {
        closeDrawer();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusableEls = drawerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusableEls.length > 0) {
          const firstEl = focusableEls[0];
          const lastEl = focusableEls[focusableEls.length - 1];
          if (e.shiftKey) {
            if (document.activeElement === firstEl) {
              e.preventDefault();
              lastEl.focus();
            }
          } else {
            if (document.activeElement === lastEl) {
              e.preventDefault();
              firstEl.focus();
            }
          }
        }
      }
    };
    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
      setTimeout(() => {
        drawerCloseBtnRef.current?.focus();
      }, 50);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen]);

  // Pillar match helper
  const matchesPillar = (checkId: string, pillar: string) => {
    const id = checkId.toLowerCase();
    if (pillar === 'indexing') return id.includes('canonical') || id.includes('indexability') || id.includes('sitemap') || id.includes('robots') || id.includes('redirect');
    if (pillar === 'vitals') return id.includes('performance') || id.includes('speed') || id.includes('vitals') || id.includes('lcp') || id.includes('cls') || id.includes('fid') || id.includes('inp');
    if (pillar === 'mobile') return id.includes('mobile') || id.includes('viewport') || id.includes('touch') || id.includes('responsive');
    if (pillar === 'content') return id.includes('title') || id.includes('heading') || id.includes('content') || id.includes('duplicate') || id.includes('image') || id.includes('thin') || id.includes('description');
    if (pillar === 'aeo') return id.includes('aeo') || id.includes('faq') || id.includes('schema') || id.includes('structured') || id.includes('citation') || id.includes('llm');
    if (pillar === 'geo') return id.includes('geo') || id.includes('local') || id.includes('bot') || id.includes('map') || id.includes('address');
    return true;
  };

  const handlePillarClick = (pillar: 'indexing' | 'vitals' | 'mobile' | 'content' | 'aeo' | 'geo') => {
    if (activePillarFilter === pillar) {
      setActivePillarFilter(null);
    } else {
      setActivePillarFilter(pillar);
      setFilterTab('all');
      handleTabChange('issues');
    }
  };

  // Active Code Patch Tab
  const [activeCodeTab, setActiveCodeTab] = useState<'nextjs' | 'wordpress' | 'shopify' | 'astro' | 'html' | 'schema' | 'robots' | 'faq'>('nextjs');
  const [aiSnippetTab, setAiSnippetTab] = useState<'robots' | 'llms' | 'faq'>('robots');

  // Auto-sync code tab with detected stack
  useEffect(() => {
    const cms = detectedStack?.cms?.toLowerCase() || '';
    if (cms.includes('wordpress')) setActiveCodeTab('wordpress');
    else if (cms.includes('shopify')) setActiveCodeTab('shopify');
    else if (cms.includes('astro')) setActiveCodeTab('astro');
    else if (cms.includes('next')) setActiveCodeTab('nextjs');
  }, [detectedStack]);

  // Competitor Analysis State
  const [competitorUrl, setCompetitorUrl] = useState('');
  const [compLoading, setCompLoading] = useState(false);
  const [compError, setCompError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<CompetitorComparison | null>(null);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Safe fallback if clipboard access denied
    }
  };

  // Group Categorization
  const errorGroups = groups.filter((g) => g.severity === 'critical' || g.severity === 'high');
  const warningGroups = groups.filter((g) => g.severity === 'medium');
  const noticeGroups = groups.filter((g) => g.severity === 'low' || g.severity === 'info');

  const totalIssuesCount = groups.length;

  // Filter and sort findings: sequential pipeline (severity -> pillar -> search)
  const displayedGroups = React.useMemo(() => {
    let result = groups.filter((g) => {
      const isErr = g.severity === 'critical' || g.severity === 'high';
      const isWarn = g.severity === 'medium';
      const isNotice = g.severity === 'low' || g.severity === 'info';

      const sevOk =
        filterTab === 'all' ||
        (filterTab === 'errors' && isErr) ||
        (filterTab === 'warnings' && isWarn) ||
        (filterTab === 'notices' && isNotice);

      if (!sevOk) return false;

      if (activePillarFilter && !matchesPillar(g.checkId, activePillarFilter)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const sample = g.findings[0];
        const knowledge = getFindingKnowledge(
          g.checkId,
          sample?.evidence?.observed,
          detectedStack,
          cleanDomain,
          sample?.evidence?.snippet
        );
        const searchTarget = `${g.checkId} ${g.rootCauseKey} ${knowledge.title} ${knowledge.whyItMatters} ${sample?.evidence?.observed || ''}`.toLowerCase();
        if (!searchTarget.includes(q)) return false;
      }

      return true;
    });

    result.sort((a, b) => {
      if (sortBy === 'priority') {
        return (b.priority ?? 0) - (a.priority ?? 0);
      }
      if (sortBy === 'pages') {
        return (b.affectedCount ?? 0) - (a.affectedCount ?? 0);
      }
      if (sortBy === 'severity') {
        const score = (s: string) => (s === 'critical' ? 4 : s === 'high' ? 3 : s === 'medium' ? 2 : 1);
        return score(b.severity) - score(a.severity);
      }
      return 0;
    });

    return result;
  }, [groups, filterTab, activePillarFilter, searchQuery, sortBy, detectedStack, cleanDomain]);

  // Truthful checks verification: require explicit checksRun & checksPassed from the engine
  const checksRun = report?.coverage?.evaluatedChecks ?? report?.checksRun;
  const checksPassed = report?.checksPassed;
  const hasVerifiedCheckCounts = typeof checksRun === 'number' && typeof checksPassed === 'number' && checksRun > 0;

  // Health Scores (Truthful: engine-measured scores only, no fabricated formulas)
  const overallScore = report?.scores?.overall;
  const technicalScore = report?.scores?.technical;
  const contentScore = report?.scores?.content;
  const performanceScore = report?.scores?.performance ?? report?.performance?.score;
  const mobileScore = report?.scores?.mobile ?? report?.performance?.mobile?.mobileScore;
  const aeoScore = report?.scores?.aeo;
  const geoScore = report?.scores?.geo;
  const aeoSignals = report?.aeoSignals;
  const geoSignals = report?.geoSignals;
  const mobileMetrics = report?.mobileMetrics || report?.performance?.mobile;

  // Pillar Issue Counts for truthful display when score is not measured
  const indexingIssuesCount = groups.filter((g) => matchesPillar(g.checkId, 'indexing')).length;
  const vitalsIssuesCount = groups.filter((g) => matchesPillar(g.checkId, 'vitals')).length;
  const mobileIssuesCount = groups.filter((g) => matchesPillar(g.checkId, 'mobile')).length;
  const contentIssuesCount = groups.filter((g) => matchesPillar(g.checkId, 'content')).length;

  // Site Summary & Keyword Research Intelligence
  const siteSummary = report?.siteSummary;
  const keywordData = report?.keywords;
  const suggestedKeywords = keywordData?.suggestedKeywords || [];
  const questionMatrix = keywordData?.questionMatrix;
  const keywordAlignment = keywordData?.keywordAlignment;
  const analyticsSignals = report?.analyticsSignals;
  const localSeoSignals = report?.localSeoSignals;
  const isMultiPage = pagesChecked > 1 || report?.isFreeTier === false || report?.mode === 'full';
  const isDeepCrawl = isMultiPage;

  // Code Patches
  const generatedPatches = (targetUrl || report?.targetUrl) ? generateCodePatches(
    targetUrl || report?.targetUrl || '',
    report?.technical || {
      title: '',
      titleLength: 0,
      metaDescription: '',
      metaDescriptionLength: 0,
      canonicalUrl: '',
      robots: '',
      isIndexable: true,
      openGraph: { title: '', description: '', image: '', type: 'website', siteName: '', hasCompleteOg: false },
      twitterCard: { card: 'summary', title: '', description: '', image: '', hasCompleteTwitter: false },
      headings: { h1s: [], h2Count: 0, h3Count: 0, hasSingleH1: false },
      images: { total: 0, missingAlt: 0, altCoveragePercent: 100 },
      links: { internalCount: 0, externalCount: 0 },
      technical: { hasViewport: true, hasCharset: true, lang: 'en', hasJsonLd: false, existingSchemas: [] },
    },
    report?.archetype || { type: 'saas', label: 'Website', confidence: 90, detectedSignals: [], primarySchemaNeeded: '', keyAuditFocus: '' },
    detectedStack
  ) : null;

  const effectivePatches = {
    ...generatedPatches,
    ...report?.codePatches,
    wordPressPhp: report?.codePatches?.wordPressPhp || generatedPatches?.wordPressPhp || '',
    astroSeo: report?.codePatches?.astroSeo || generatedPatches?.astroSeo || '',
    nextJsMetadata: report?.codePatches?.nextJsMetadata || generatedPatches?.nextJsMetadata || '',
    shopifyLiquid: report?.codePatches?.shopifyLiquid || generatedPatches?.shopifyLiquid || '',
    htmlHeadBlock: report?.codePatches?.htmlHeadBlock || generatedPatches?.htmlHeadBlock || '',
    schemaJsonLd: report?.codePatches?.schemaJsonLd || generatedPatches?.schemaJsonLd || '',
    aeoFaqSchema: report?.codePatches?.aeoFaqSchema || generatedPatches?.aeoFaqSchema || '',
    geoRobotsBlock: report?.codePatches?.geoRobotsBlock || generatedPatches?.geoRobotsBlock || '',
  };

  // Top Action Items / Needle Movers (Ranked by crawl & search impact)
  const mapSeverityToLabel = (sev: string): 'Critical' | 'Warning' | 'Notice' => {
    if (sev === 'critical' || sev === 'error' || sev === 'high') return 'Critical';
    if (sev === 'medium' || sev === 'warning' || sev === 'warn') return 'Warning';
    return 'Notice';
  };

  // Built from the same groups as the list below, so the badges and counts always agree
  const topActionItems = [...groups]
        .sort((a, b) => {
          if (b.priority !== a.priority) return b.priority - a.priority;
          const sevRank = (s: string) => (s === 'critical' || s === 'error' ? 4 : s === 'high' ? 3 : s === 'medium' || s === 'warning' ? 2 : 1);
          return sevRank(b.severity) - sevRank(a.severity);
        })
        .slice(0, 3)
        .map((g) => {
          const uniqueUrls = new Set(g.findings && g.findings.length > 0 ? g.findings.map((f) => f.url) : (g.exampleUrls || [])).size;
          const pCount = uniqueUrls > 0 ? uniqueUrls : (g.totalPagesChecked || 1);
          const descFallback = pCount === 1
            ? (g.affectedCount > 1 ? `Affects 1 page (${g.affectedCount} instances).` : 'Affects 1 page.')
            : `Affects ${pCount} page(s) (${g.affectedCount} instances).`;
          return {
            rootCauseKey: g.rootCauseKey,
            priority: mapSeverityToLabel(g.severity),
            title: g.checkId,
            description: g.findings[0]?.evidence?.observed || descFallback,
            snippet: g.findings[0]?.evidence?.snippet,
            action: g.stackFix || g.findings[0]?.evidence?.expected || 'Review affected template code.',
          };
        });

  // Health Rating Metadata (Handles 'Clean' when 0 findings, 'Not measured' when unevaluated)
  const getHealthColor = (val?: number, isZeroFindings: boolean = false) => {
    if (val === undefined || val === null) {
      if (isZeroFindings) {
        return { stroke: '#10b981', text: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-950/40', border: 'border-emerald-200 dark:border-emerald-800', label: 'No issues found' };
      }
      return { stroke: '#94a3b8', text: 'text-graphite-600 dark:text-graphite-400', bg: 'bg-graphite-100 dark:bg-graphite-800', border: 'border-graphite-200 dark:border-graphite-700', label: 'No score' };
    }
    if (val >= 90) return { stroke: '#10b981', text: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-950/40', border: 'border-emerald-200 dark:border-emerald-800', label: 'Good' };
    if (val >= 75) return { stroke: '#3b82f6', text: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-950/40', border: 'border-blue-200 dark:border-blue-800', label: 'Fair' };
    if (val >= 60) return { stroke: '#f59e0b', text: 'text-amber-800 dark:text-amber-300', bg: 'bg-amber-50 dark:bg-amber-950/40', border: 'border-amber-200 dark:border-amber-800', label: 'Needs work' };
    return { stroke: '#ef4444', text: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50 dark:bg-rose-950/40', border: 'border-rose-200 dark:border-rose-800', label: 'Poor' };
  };

  const healthMeta = getHealthColor(overallScore, groups.length === 0);

  // Performance telemetry (Never synthesize fake LCP or CLS formulas)
  const performance = report?.performance;

  // Competitor Run
  const handleRunCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    let rawInput = competitorUrl.trim();
    if (!rawInput) return;

    // Normalize URL
    if (!/^https?:\/\//i.test(rawInput)) {
      rawInput = `https://${rawInput}`;
    }

    try {
      const parsedUrl = new URL(rawInput);
      if (!parsedUrl.hostname || !parsedUrl.hostname.includes('.')) {
        setCompError('Please enter a valid competitor domain (e.g. competitor.com).');
        return;
      }
      if (['localhost', '127.0.0.1', '0.0.0.0'].includes(parsedUrl.hostname)) {
        setCompError('Private or local addresses cannot be audited.');
        return;
      }
      rawInput = parsedUrl.origin;
    } catch {
      setCompError('Please enter a valid competitor website URL.');
      return;
    }

    setCompLoading(true);
    setCompError(null);

    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: targetUrl || report?.targetUrl,
          competitorUrl: rawInput,
          mode: 'quick',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to compare competitor');
      setComparison(data.comparison);
    } catch (err: any) {
      setCompError(err?.message || 'Comparison request failed.');
    } finally {
      setCompLoading(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* =========================================================================
          PRINT-ONLY PROFESSIONAL AUDIT DOCUMENT HEADER
          ========================================================================= */}
      <div className="print-only border-b-2 border-graphite-900 pb-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <SiteLogo domain={cleanDomain} candidates={logoCandidates} size="sm" />
            <div>
              <h1 className="font-sans font-bold text-xl text-ink">CrawlPay technical audit report</h1>
              <div className="text-[13px] text-graphite-600 mt-0.5">
                Audited Target: <strong className="text-ink">{targetUrl}</strong>
              </div>
            </div>
          </div>
          <div className="text-right text-[13px] text-graphite-600">
            {report?.auditTimestamp && <div>{new Date(report.auditTimestamp).toLocaleDateString()}</div>}
            <div>{isDeepCrawl ? 'Deep crawl' : 'Quick audit'}</div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          SUMMARY: SCORE, ISSUE COUNTS AND AREAS (MEASURED DATA ONLY)
          ========================================================================= */}
      <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 space-y-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="relative flex size-24 shrink-0 items-center justify-center">
              <svg
                className="size-full -rotate-90"
                viewBox="0 0 100 100"
                role="img"
                aria-label={typeof overallScore === 'number' ? `Overall score ${overallScore} out of 100` : 'No score'}
              >
                <circle cx="50" cy="50" r="42" fill="none" stroke="#e6e6e8" strokeWidth="6" />
                {typeof overallScore === 'number' && (
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke={healthMeta.stroke}
                    strokeWidth="6"
                    strokeDasharray={2 * Math.PI * 42}
                    strokeDashoffset={2 * Math.PI * 42 * (1 - overallScore / 100)}
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
                {typeof overallScore === 'number' ? (
                  <>
                    <span className="text-[28px] font-semibold leading-none text-ink dark:text-white">{overallScore}</span>
                    <span className="mt-1 text-[13px] text-graphite-600 dark:text-graphite-400">of 100</span>
                  </>
                ) : (
                  <span className="text-[13px] font-medium text-graphite-600 dark:text-graphite-400">No score</span>
                )}
              </div>
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <SiteLogo domain={cleanDomain} candidates={logoCandidates} size="sm" className="shrink-0" />
                <h2 className="min-w-0 text-[18px] sm:text-[20px] font-semibold text-ink dark:text-white break-words">
                  {cleanDomain}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-graphite-600 dark:text-graphite-400">
                {(typeof overallScore === 'number' || groups.length === 0) && (
                  <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${healthMeta.bg} ${healthMeta.text} ${healthMeta.border}`}>
                    {healthMeta.label}
                  </span>
                )}
                <span>
                  {pagesChecked} {pagesChecked === 1 ? 'page' : 'pages'} checked
                </span>
                {detectedStack?.cms && !/unknown/i.test(detectedStack.cms) && <span>Built with {detectedStack.cms}</span>}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-[14px] text-graphite-800 dark:text-graphite-300">
              {totalIssuesCount === 0
                ? 'No issues found'
                : `${totalIssuesCount} ${totalIssuesCount === 1 ? 'issue' : 'issues'} to fix`}
              {hasVerifiedCheckCounts && `. ${checksPassed} of ${checksRun} checks passed.`}
            </p>
            {totalIssuesCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'errors', label: 'Critical', count: errorGroups.length, on: 'bg-rose-700 border-rose-700', off: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/60' },
                    { id: 'warnings', label: warningGroups.length === 1 ? 'Warning' : 'Warnings', count: warningGroups.length, on: 'bg-amber-700 border-amber-700', off: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/60' },
                    { id: 'notices', label: noticeGroups.length === 1 ? 'Notice' : 'Notices', count: noticeGroups.length, on: 'bg-violet border-violet', off: 'bg-violet/10 text-violet border-violet/20' },
                  ] as const
                ).map((sev) => (
                  <button
                    key={sev.id}
                    type="button"
                    aria-pressed={filterTab === sev.id}
                    onClick={() => {
                      setFilterTab(filterTab === sev.id ? 'all' : sev.id);
                      handleTabChange('issues');
                    }}
                    className={`inline-flex min-h-[40px] items-center rounded-full border px-4 text-[13px] font-semibold transition-colors cursor-pointer ${focusRing} ${
                      filterTab === sev.id
                        ? `${sev.on} text-white`
                        : sev.count > 0
                        ? sev.off
                        : 'border-graphite-200 dark:border-graphite-700 text-graphite-600 dark:text-graphite-400'
                    }`}
                  >
                    {sev.count} {sev.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Areas. Choosing one filters the list of fixes. */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 border-t border-graphite-100 dark:border-graphite-800 pt-5">
          {(
            [
              { id: 'indexing', label: 'Indexing', icon: Globe, score: technicalScore, issues: indexingIssuesCount },
              { id: 'vitals', label: 'Speed', icon: Zap, score: performanceScore, issues: vitalsIssuesCount },
              { id: 'mobile', label: 'Mobile', icon: Smartphone, score: mobileScore, issues: mobileIssuesCount },
              { id: 'content', label: 'Content', icon: Layers, score: contentScore, issues: contentIssuesCount },
              { id: 'aeo', label: 'Answers', icon: FileQuestion, score: aeoScore, issues: null },
              { id: 'geo', label: 'AI access', icon: Bot, score: geoScore, issues: null },
            ] as const
          ).map((area) => {
            const Icon = area.icon;
            const measured = typeof area.score === 'number';
            const active = activePillarFilter === area.id;
            return (
              <button
                key={area.id}
                type="button"
                aria-pressed={active}
                onClick={() => handlePillarClick(area.id)}
                className={`flex flex-col rounded-[12px] border p-3 text-left text-[13px] transition-colors cursor-pointer ${focusRing} ${
                  active
                    ? 'border-violet bg-violet/5 dark:bg-violet/10'
                    : 'border-graphite-100 dark:border-graphite-800 bg-graphite-50 dark:bg-[#1a1b22] hover:border-graphite-300 dark:hover:border-graphite-700'
                }`}
              >
                <span className="flex items-center gap-1.5 text-graphite-800 dark:text-graphite-300">
                  <Icon className="size-3.5 shrink-0" />
                  {area.label}
                </span>
                <span className="mt-1.5 block font-semibold text-ink dark:text-white">
                  {measured
                    ? `${area.score} of 100`
                    : area.issues !== null && area.issues > 0
                    ? `${area.issues} ${area.issues === 1 ? 'issue' : 'issues'}`
                    : 'Not measured'}
                </span>
                {measured && (
                  <span className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-graphite-100 dark:bg-graphite-800" aria-hidden="true">
                    <span
                      className={`block h-full rounded-full ${
                        area.score >= 80 ? 'bg-emerald-500' : area.score >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${area.score}%` }}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* =========================================================================
          WHAT THIS SITE IS ABOUT (DETECTED FROM PAGE CONTENT - STRUCTURED TABLE)
          ========================================================================= */}
      <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-100 dark:border-graphite-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-[10px] bg-violet/10 text-violet">
              <FileText className="size-4" />
            </span>
            <div>
              <h3 className="font-display text-base font-bold text-ink dark:text-white">
                What this site is about
              </h3>
              <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Worked out from the page's own text, titles and headings</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400">Detection confidence:</span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
              siteSummary?.confidence === 'High'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                : siteSummary?.confidence === 'Moderate'
                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400 border border-graphite-200 dark:border-graphite-700'
            }`}>
              {siteSummary?.confidence ? (
                <>
                  <CheckCircle2 className="size-3" />
                  <span>{siteSummary.confidence}</span>
                </>
              ) : (
                <span>Not evaluated</span>
              )}
            </span>
          </div>
        </div>

        <p className="text-[13px] sm:text-[14px] text-ink dark:text-graphite-200 leading-relaxed font-normal">
          {siteSummary?.summary || `No on-page summary could be extracted for ${cleanDomain}. Add descriptive title, meta description, and <h1> heading tags to clarify its core purpose.`}
        </p>

        {/* Mobile-Friendly Entity Cards (< md) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:hidden">
          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] p-3 space-y-1">
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">What this site does</span>
            <span className="font-semibold text-[13px] text-ink dark:text-white leading-relaxed block">{siteSummary?.primaryOffering || report?.archetype?.keyAuditFocus || 'Not detected'}</span>
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">On-page headings &amp; copy</span>
          </div>

          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] p-3 space-y-1">
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Detected brand name</span>
            <span className="font-semibold text-[13px] text-ink dark:text-white block">{siteSummary?.detectedBrandName || 'Not detected'}</span>
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Title tag &amp; OpenGraph</span>
          </div>

          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] p-3 space-y-1">
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Business model</span>
            <span className="text-[13px] text-ink dark:text-white block">{siteSummary?.businessModel || report?.archetype?.label || 'Not detected'}</span>
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Navigation &amp; structure signals</span>
          </div>

          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] p-3 space-y-1">
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Target audience</span>
            <span className="text-[13px] text-ink dark:text-white block">{siteSummary?.targetAudience || 'Not detected'}</span>
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Content intent signals</span>
          </div>
        </div>

        {/* Structured Site Summary Entity Table (>= md) */}
        <div className="hidden md:block overflow-x-auto rounded-[14px] border border-graphite-100 dark:border-graphite-800">
          <table className="w-full text-left text-[13px] min-w-[550px]">
            <thead className="bg-[#f4f4f6]/80 dark:bg-[#1a1b22] text-graphite-600 dark:text-graphite-400 text-[13px] border-b border-graphite-100 dark:border-graphite-800">
              <tr>
                <th scope="col" className="py-2.5 px-4 font-semibold w-1/4">Entity property</th>
                <th scope="col" className="py-2.5 px-4 font-semibold w-1/2">Detected meaning</th>
                <th scope="col" className="py-2.5 px-4 font-semibold w-1/4">Source evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
              <tr className="hover:bg-[#fafafb] dark:hover:bg-[#1a1b22]/40 transition-colors">
                <td className="py-3 px-4 font-medium text-graphite-600 dark:text-graphite-400">What this site does</td>
                <td className="py-3 px-4 font-semibold text-ink dark:text-white leading-relaxed">{siteSummary?.primaryOffering || report?.archetype?.keyAuditFocus || 'Not detected'}</td>
                <td className="py-3 px-4 text-[13px] text-graphite-600 dark:text-graphite-400">On-page headings &amp; copy</td>
              </tr>
              <tr className="hover:bg-[#fafafb] dark:hover:bg-[#1a1b22]/40 transition-colors">
                <td className="py-3 px-4 font-medium text-graphite-600 dark:text-graphite-400">Detected brand name</td>
                <td className="py-3 px-4 font-semibold text-ink dark:text-white">{siteSummary?.detectedBrandName || 'Not detected'}</td>
                <td className="py-3 px-4 text-[13px] text-graphite-600 dark:text-graphite-400">Title tag &amp; OpenGraph</td>
              </tr>
              <tr className="hover:bg-[#fafafb] dark:hover:bg-[#1a1b22]/40 transition-colors">
                <td className="py-3 px-4 font-medium text-graphite-600 dark:text-graphite-400">Business model</td>
                <td className="py-3 px-4 text-ink dark:text-white">{siteSummary?.businessModel || report?.archetype?.label || 'Not detected'}</td>
                <td className="py-3 px-4 text-[13px] text-graphite-600 dark:text-graphite-400">Navigation &amp; structure signals</td>
              </tr>
              <tr className="hover:bg-[#fafafb] dark:hover:bg-[#1a1b22]/40 transition-colors">
                <td className="py-3 px-4 font-medium text-graphite-600 dark:text-graphite-400">Target audience</td>
                <td className="py-3 px-4 text-ink dark:text-white">{siteSummary?.targetAudience || 'Not detected'}</td>
                <td className="py-3 px-4 text-[13px] text-graphite-600 dark:text-graphite-400">Content intent signals</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* =========================================================================
          GOOGLE SEARCH CONSOLE CROSS-REFERENCE (IF UPLOADED)
          ========================================================================= */}
      {gscAnalysis && (
        <section className="rounded-[20px] border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-5 sm:p-6 space-y-4 shadow-sm animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/80 dark:border-amber-900/50 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-7 items-center justify-center rounded-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <FileSpreadsheet className="size-4" />
              </span>
              <div>
                <h3 className="font-display text-base font-bold text-ink dark:text-white flex items-center gap-2">
                  <span>Google Search Console cross-reference</span>
                  <span className="rounded-full bg-amber-100 dark:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[13px]">
                    {gscAnalysis.fileName}
                  </span>
                </h3>
                <p className="text-[13px] text-graphite-600 dark:text-graphite-400 mt-0.5">
                  Verified real Google crawl &amp; indexing status data cross-referenced with on-page audits.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="rounded-full bg-white dark:bg-[#1a1b22] border border-amber-200 dark:border-amber-800/60 px-3 py-1 text-ink dark:text-graphite-200">
                Total in export: <strong>{gscAnalysis.totalUrls.toLocaleString()}</strong>
              </span>
              <span className="rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3 py-1 text-rose-700 dark:text-rose-300">
                Unindexed: <strong>{gscAnalysis.unindexedUrls.length}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
            <div className="rounded-[12px] bg-white dark:bg-[#16171d] border border-amber-200/70 dark:border-amber-900/40 p-3 space-y-1">
              <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Detected issue types</span>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {gscAnalysis.reasonsDetected.length > 0 ? (
                  gscAnalysis.reasonsDetected.map((reason, idx) => (
                    <span key={idx} className="rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[13px] font-medium">
                      {reason}
                    </span>
                  ))
                ) : (
                  <span className="text-graphite-600 dark:text-graphite-400 text-[13px]">Crawled - not indexed</span>
                )}
              </div>
            </div>

            <div className="rounded-[12px] bg-white dark:bg-[#16171d] border border-amber-200/70 dark:border-amber-900/40 p-3 space-y-1">
              <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Diagnostic impact</span>
              <p className="text-graphite-700 dark:text-graphite-300 text-[13px] leading-relaxed">
                Google crawled these URLs but withheld indexation. CrawlPay checks identify the technical blockers behind each.
              </p>
            </div>

            <div className="rounded-[12px] bg-white dark:bg-[#16171d] border border-amber-200/70 dark:border-amber-900/40 p-3 space-y-1">
              <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Recommended action</span>
              <p className="text-graphite-700 dark:text-graphite-300 text-[13px] leading-relaxed">
                Review the canonical tags, duplicate body copy, and thin content fixes highlighted in the list of fixes below.
              </p>
            </div>
          </div>

          {/* Unindexed URLs List (Scrollable) */}
          {gscAnalysis.unindexedUrls.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">
                Sample flagged URLs ({Math.min(gscAnalysis.unindexedUrls.length, 10)} of {gscAnalysis.unindexedUrls.length})
              </span>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {gscAnalysis.unindexedUrls.slice(0, 10).map((url, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-amber-200/80 dark:border-amber-900/40 bg-white dark:bg-[#16171d] px-3 py-2 text-[13px] font-mono shadow-xs"
                  >
                    <span className="truncate text-ink dark:text-graphite-200 flex-1">{url}</span>
                    <span className="shrink-0 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 px-2 py-0.5 text-[13px] font-sans font-medium">
                      {gscAnalysis.reasonsDetected[0] || 'Crawled - not indexed'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* =========================================================================
          WORKSPACE NAVIGATION BAR (TABBED ARCHITECTURE)
          ========================================================================= */}
      <div className="print-only border-b border-graphite-300 pb-2 mb-3">
        <h2 className="font-sans font-bold text-base text-ink">
          {activeMainTab === 'issues' && 'Fixes and findings'}
          {activeMainTab === 'keywords' && 'Keyword strategy'}
          {activeMainTab === 'visibility' && 'AI Search Engine & LLM Crawler Readiness'}
          {activeMainTab === 'vitals' && 'Core Web Vitals & speed performance'}
          {activeMainTab === 'competitor' && 'Competitor side-by-side comparison'}
        </h2>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-graphite-100 dark:border-graphite-800 pb-2 gap-2 no-print">
        <nav
          role="tablist"
          aria-label="Audit report navigation"
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar w-full sm:w-auto -mx-1 px-1 sm:mx-0 sm:px-0 py-1"
        >
          <button
            type="button"
            role="tab"
            id="tab-issues"
            aria-selected={activeMainTab === 'issues'}
            onClick={() => handleTabChange('issues')}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-[48px] px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer ${
              activeMainTab === 'issues'
                ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                : 'text-graphite-800 dark:text-graphite-300 hover:text-ink dark:hover:text-white hover:bg-graphite-100 dark:hover:bg-[#202129]'
            }`}
          >
            <ShieldAlert className="size-3.5 shrink-0" />
            <span className="shrink-0 whitespace-nowrap">Fixes</span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[13px] leading-none ${activeMainTab === 'issues' ? 'bg-white/20 text-white dark:bg-black/20 dark:text-ink' : 'bg-graphite-200 dark:bg-graphite-800 text-graphite-800 dark:text-graphite-300'}`}>
              {totalIssuesCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-keywords"
            aria-selected={activeMainTab === 'keywords'}
            onClick={() => handleTabChange('keywords')}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-[48px] px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer ${
              activeMainTab === 'keywords'
                ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                : 'text-graphite-800 dark:text-graphite-300 hover:text-ink dark:hover:text-white hover:bg-graphite-100 dark:hover:bg-[#202129]'
            }`}
          >
            <Search className="size-3.5 shrink-0 text-violet" />
            <span className="shrink-0 whitespace-nowrap">Keyword strategy</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-visibility"
            aria-selected={activeMainTab === 'visibility'}
            onClick={() => handleTabChange('visibility')}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-[48px] px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer ${
              activeMainTab === 'visibility'
                ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                : 'text-graphite-800 dark:text-graphite-300 hover:text-ink dark:hover:text-white hover:bg-graphite-100 dark:hover:bg-[#202129]'
            }`}
          >
            <Bot className="size-3.5 shrink-0 text-violet" />
            <span className="shrink-0 whitespace-nowrap">Google &amp; AI visibility</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-vitals"
            aria-selected={activeMainTab === 'vitals'}
            onClick={() => handleTabChange('vitals')}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-[48px] px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer ${
              activeMainTab === 'vitals'
                ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                : 'text-graphite-800 dark:text-graphite-300 hover:text-ink dark:hover:text-white hover:bg-graphite-100 dark:hover:bg-[#202129]'
            }`}
          >
            <Smartphone className="size-3.5 shrink-0" />
            <span className="shrink-0 whitespace-nowrap">Speed and tracking</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-competitor"
            aria-selected={activeMainTab === 'competitor'}
            onClick={() => handleTabChange('competitor')}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 rounded-[48px] px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer ${
              activeMainTab === 'competitor'
                ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                : 'text-graphite-800 dark:text-graphite-300 hover:text-ink dark:hover:text-white hover:bg-graphite-100 dark:hover:bg-[#202129]'
            }`}
          >
            <Swords className="size-3.5 shrink-0 text-blue-500" />
            <span className="shrink-0 whitespace-nowrap">Competitor analysis</span>
            {!isDeepCrawl && <Lock className="size-3 shrink-0" aria-label="Included in the deep crawl" />}
          </button>
        </nav>

        <button
          type="button"
          onClick={() => setShowJson(!showJson)}
          className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-[48px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#202129] px-3.5 py-1.5 text-[13px] font-semibold text-graphite-800 dark:text-graphite-300 hover:text-ink dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileCode className="size-3.5 text-violet" />
          <span>{showJson ? 'Hide JSON' : 'Export JSON'}</span>
        </button>
      </div>

      {/* Raw Agent JSON Modal/Drawer */}
      {showJson && (
        <div className="rounded-[16px] border border-graphite-800 bg-[#0d0e12] p-4 shadow-md text-gray-100 space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-graphite-800">
            <span className="text-[13px] text-gray-400">Report data (JSON)</span>
            <button
              onClick={() => handleCopy(JSON.stringify(groups, null, 2), 'raw-json')}
              className="inline-flex items-center gap-1.5 rounded-[48px] bg-graphite-800 px-3 py-1 text-[13px] text-gray-200 hover:text-white cursor-pointer"
            >
              {copiedKey === 'raw-json' ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
              <span>{copiedKey === 'raw-json' ? 'Copied' : 'Copy payload'}</span>
            </button>
          </div>
          <pre className="max-h-64 overflow-y-auto text-[13px] font-mono text-gray-300 select-all p-2 bg-black/40 rounded-lg">
            {JSON.stringify(groups, null, 2)}
          </pre>
        </div>
      )}

      {/* =========================================================================
          TAB 2: KEYWORD STRATEGY & CONTENT OPPORTUNITIES
          ========================================================================= */}
      {activeMainTab === 'keywords' && (() => {
        const primaryTopic = suggestedKeywords[0]?.keyword || report?.semantics?.primaryKeywordDetected || '';
        const currentTitleText = keywordAlignment?.currentTags?.title || report?.technical?.title || 'No title tag found';
        const currentH1Text = keywordAlignment?.currentTags?.h1 || report?.technical?.headings?.h1s?.[0] || 'No main headline found';
        const currentMetaText = keywordAlignment?.currentTags?.metaDescription || report?.technical?.metaDescription || 'No meta description found';

        const hasTopic = primaryTopic.trim().length > 0;
        const titleHasTopic = hasTopic && (keywordAlignment?.hasTitleMatch ?? currentTitleText.toLowerCase().includes(primaryTopic.toLowerCase()));
        const h1HasTopic = hasTopic && (keywordAlignment?.hasH1Match ?? currentH1Text.toLowerCase().includes(primaryTopic.toLowerCase()));
        const metaHasTopic = hasTopic && (keywordAlignment?.hasMetaMatch ?? currentMetaText.toLowerCase().includes(primaryTopic.toLowerCase()));
        const isFullyAligned = hasTopic && (keywordAlignment?.isFullyAligned ?? (titleHasTopic && h1HasTopic));
        const hasRewrites = Boolean(
          keywordAlignment?.recommendedRewrites?.title ||
          keywordAlignment?.recommendedRewrites?.h1 ||
          keywordAlignment?.recommendedRewrites?.metaDescription
        );

        const cleanRewrites = {
          title: keywordAlignment?.recommendedRewrites?.title || (hasTopic ? `${primaryTopic} — ${cleanDomain}` : ''),
          h1: keywordAlignment?.recommendedRewrites?.h1 || (hasTopic ? primaryTopic : ''),
          meta: keywordAlignment?.recommendedRewrites?.metaDescription || (hasTopic ? `Discover ${primaryTopic} on ${cleanDomain}. Official features, pricing, and direct answers.` : ''),
        };

        const activeQuestionsList =
          activeQuestionCategory === 'questions'
            ? questionMatrix?.questions || []
            : activeQuestionCategory === 'comparisons'
            ? questionMatrix?.comparisons || []
            : questionMatrix?.prepositions || [];

        return (
          <div
            role="tabpanel"
            id="panel-keywords"
            aria-labelledby="tab-keywords"
            className="space-y-6 tab-panel-enter"
          >
            {/* Header: Overview of Page Topic */}
            <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-graphite-100 dark:border-graphite-800 pb-3">
                <div>
                  <span className="text-[13px] text-violet font-semibold">
                    Keyword strategy
                  </span>
                  <h3 className="font-display text-lg font-bold text-ink dark:text-white mt-0.5">
                    How search engines and AI understand your page topic
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[13px] text-graphite-600 dark:text-graphite-400">Primary topic:</span>
                  <span className="rounded-full bg-violet/10 border border-violet/20 px-3 py-1 text-[13px] font-bold text-violet">
                    {hasTopic ? primaryTopic : 'Not detected'}
                  </span>
                </div>
              </div>

              <p className="text-[13px] sm:text-[14px] text-graphite-700 dark:text-graphite-300 leading-relaxed font-normal">
                {report?.keywords?.plainLanguageAdvice ||
                  'Search engines and AI assistants rank your page by checking whether your title, main headline, and description focus on the same core topic. When your tags align, your ranking power is focused rather than split.'}
              </p>
            </div>

            {/* Part 1: Tag Alignment Audit & Paste-Ready Fixes */}
            <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-graphite-100 dark:border-graphite-800 pb-3">
                <div>
                  <h4 className="font-display text-base font-bold text-ink dark:text-white">
                    Step 1: align your main page tags
                  </h4>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400 mt-0.5">
                    Compare what is currently on your page with recommended copy-paste replacements
                  </p>
                </div>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold shrink-0 ${
                  isFullyAligned
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                }`}>
                  {isFullyAligned ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                  <span>{isFullyAligned ? 'Tags fully aligned' : 'Tags need alignment'}</span>
                </span>
              </div>

              <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed">
                {keywordAlignment?.plainDiagnosis ||
                  (hasTopic
                    ? `Your page title, main headline (H1), and description should all feature "${primaryTopic}". When they target different terms, search engines cannot determine your primary subject.`
                    : 'Your page title, main headline (H1), and description should target a consistent primary topic so search engines can determine your main subject.')}
              </p>

              {/* 3-Card Tag Comparison Grid or Empty State */}
              {!hasTopic && !hasRewrites ? (
                <div className="rounded-[14px] border border-dashed border-graphite-200 dark:border-graphite-800 p-8 text-center space-y-2">
                  <Search className="mx-auto size-6 text-graphite-600 dark:text-graphite-400" />
                  <p className="text-[13px] font-semibold text-ink dark:text-white">
                    No primary topic detected, so no rewrite can be suggested
                  </p>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400 max-w-sm mx-auto">
                    We could not identify a clear focus keyword from page headings or titles to generate tag recommendations.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  {/* 1. Title Tag Card */}
                  <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] p-4 flex flex-col justify-between space-y-3.5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-ink dark:text-white">&lt;title&gt; tag</span>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-semibold ${
                          titleHasTopic
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80'
                        }`}>
                          {titleHasTopic ? 'Matches topic' : 'Missing topic'}
                        </span>
                      </div>

                      <div>
                        <span className="text-[13px] font-medium text-graphite-600 dark:text-graphite-400 block">Current on page:</span>
                        <p className="text-[13px] text-graphite-700 dark:text-graphite-300 line-clamp-2 mt-0.5" title={currentTitleText}>
                          {currentTitleText}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-graphite-200/60 dark:border-graphite-800 space-y-2">
                      <span className="text-[13px] font-semibold text-violet block">Recommended rewrite (under 60 chars):</span>
                      <div className="p-2.5 rounded-[8px] bg-white dark:bg-[#1a1b22] border border-graphite-200/60 dark:border-graphite-800 text-[13px] font-medium text-ink dark:text-white break-words">
                        {cleanRewrites.title}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(cleanRewrites.title, 'copy-title-tag')}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-3 py-1.5 text-[13px] font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                      >
                        {copiedKey === 'copy-title-tag' ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                        <span>{copiedKey === 'copy-title-tag' ? 'Copied title' : 'Copy title'}</span>
                      </button>
                    </div>
                  </div>

                  {/* 2. Main Headline (H1) Card */}
                  <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] p-4 flex flex-col justify-between space-y-3.5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-ink dark:text-white">&lt;h1&gt; main headline</span>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-semibold ${
                          h1HasTopic
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80'
                        }`}>
                          {h1HasTopic ? 'Matches topic' : 'Missing topic'}
                        </span>
                      </div>

                      <div>
                        <span className="text-[13px] font-medium text-graphite-600 dark:text-graphite-400 block">Current on page:</span>
                        <p className="text-[13px] text-graphite-700 dark:text-graphite-300 line-clamp-2 mt-0.5" title={currentH1Text}>
                          {currentH1Text}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-graphite-200/60 dark:border-graphite-800 space-y-2">
                      <span className="text-[13px] font-semibold text-violet block">Recommended headline:</span>
                      <div className="p-2.5 rounded-[8px] bg-white dark:bg-[#1a1b22] border border-graphite-200/60 dark:border-graphite-800 text-[13px] font-medium text-ink dark:text-white break-words">
                        {cleanRewrites.h1}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(cleanRewrites.h1, 'copy-h1-tag')}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-3 py-1.5 text-[13px] font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                      >
                        {copiedKey === 'copy-h1-tag' ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                        <span>{copiedKey === 'copy-h1-tag' ? 'Copied headline' : 'Copy headline'}</span>
                      </button>
                    </div>
                  </div>

                  {/* 3. Meta Description Card */}
                  <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] p-4 flex flex-col justify-between space-y-3.5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-ink dark:text-white">Meta description</span>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-semibold ${
                          metaHasTopic
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80'
                        }`}>
                          {metaHasTopic ? 'Matches topic' : 'Missing topic'}
                        </span>
                      </div>

                      <div>
                        <span className="text-[13px] font-medium text-graphite-600 dark:text-graphite-400 block">Current on page:</span>
                        <p className="text-[13px] text-graphite-700 dark:text-graphite-300 line-clamp-2 mt-0.5" title={currentMetaText}>
                          {currentMetaText}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-graphite-200/60 dark:border-graphite-800 space-y-2">
                      <span className="text-[13px] font-semibold text-violet block">Recommended rewrite (under 155 chars):</span>
                      <div className="p-2.5 rounded-[8px] bg-white dark:bg-[#1a1b22] border border-graphite-200/60 dark:border-graphite-800 text-[13px] font-medium text-ink dark:text-white break-words">
                        {cleanRewrites.meta}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(cleanRewrites.meta, 'copy-meta-tag')}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-3 py-1.5 text-[13px] font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                      >
                        {copiedKey === 'copy-meta-tag' ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                        <span>{copiedKey === 'copy-meta-tag' ? 'Copied description' : 'Copy description'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Part 2: Target Search Keywords */}
            <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] shadow-sm overflow-hidden space-y-0">
              <div className="p-4 sm:p-5 border-b border-graphite-100 dark:border-graphite-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-base font-bold text-ink dark:text-white">
                    Step 2: recommended search keywords
                  </h4>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400 mt-0.5">
                    Core search phrases detected from your content, mapped by search intent and on-page presence
                  </p>
                </div>
                <span className="text-[13px] text-graphite-600 dark:text-graphite-400">
                  {suggestedKeywords.length} Primary Keywords
                </span>
              </div>

              {/* Mobile Card View (< 768px) */}
              {suggestedKeywords.length === 0 ? (
                <div className="p-6 text-center space-y-1.5 md:hidden">
                  <Search className="mx-auto size-6 text-graphite-600 dark:text-graphite-400" />
                  <p className="text-[13px] font-semibold text-ink dark:text-white">
                    No target keywords extracted
                  </p>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400 max-w-sm mx-auto">
                    No explicit keyword themes were identified in headlines or body text on the crawled pages.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-graphite-100 dark:divide-graphite-800 md:hidden">
                  {suggestedKeywords.map((kw) => {
                  const isFound = kw.onPagePlacement === 'in_h1' || kw.onPagePlacement === 'in_title';
                  const isPartial = kw.onPagePlacement === 'in_subheading' || kw.onPagePlacement === 'in_body_only';

                  const statusLabel =
                    kw.onPagePlacement === 'in_h1'
                      ? 'Found in H1 Headline'
                      : kw.onPagePlacement === 'in_title'
                      ? 'Found in Page Title'
                      : kw.onPagePlacement === 'in_subheading'
                      ? 'In subheading'
                      : kw.onPagePlacement === 'in_body_only'
                      ? 'In body text only'
                      : 'Missing from Page';

                  return (
                    <div key={kw.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-ink dark:text-white text-[14px] break-words">
                          {kw.keyword}
                        </span>
                        <span className="inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-bold whitespace-nowrap bg-graphite-100 dark:bg-graphite-800 text-graphite-700 dark:text-graphite-300 border border-graphite-200 dark:border-graphite-700 shrink-0">
                          {kw.intent}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] text-graphite-600 dark:text-graphite-400">Status:</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-medium ${
                            isFound
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : isPartial
                              ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                              : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                          }`}
                        >
                          {isFound ? (
                            <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <AlertTriangle className="size-3 text-amber-600 dark:text-amber-400" />
                          )}
                          <span>{statusLabel}</span>
                        </span>
                      </div>
                      <div className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed bg-[#f8f8fa] dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800 space-y-1">
                        <p className="font-medium text-ink dark:text-white">{kw.recommendedPlacement}</p>
                        <p className="text-[13px] text-graphite-600 dark:text-graphite-400">{kw.whyItMatters}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}

              {/* Desktop Table View (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-[13px] min-w-[650px]">
                  <thead className="bg-[#f4f4f6]/80 dark:bg-[#1a1b22] text-graphite-600 dark:text-graphite-400 text-[13px] border-b border-graphite-100 dark:border-graphite-800">
                    <tr>
                      <th scope="col" className="py-3 px-4 font-semibold w-1/4">Target keyword</th>
                      <th scope="col" className="py-3 px-3 font-semibold w-28">Search intent</th>
                      <th scope="col" className="py-3 px-3 font-semibold w-36">Current status</th>
                      <th scope="col" className="py-3 px-4 font-semibold">Where to place on page</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
                    {suggestedKeywords.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-[13px] text-graphite-600 dark:text-graphite-400">
                          <Search className="mx-auto size-6 text-graphite-600 dark:text-graphite-400 mb-2" />
                          <p className="font-semibold text-ink dark:text-white">No target keywords extracted</p>
                          <p className="text-[13px] text-graphite-600 dark:text-graphite-400 mt-1">No explicit keyword themes were identified in headlines or body text on the crawled pages.</p>
                        </td>
                      </tr>
                    ) : (
                      suggestedKeywords.map((kw) => {
                      const isFound = kw.onPagePlacement === 'in_h1' || kw.onPagePlacement === 'in_title';
                      const isPartial = kw.onPagePlacement === 'in_subheading' || kw.onPagePlacement === 'in_body_only';

                      const statusLabel =
                        kw.onPagePlacement === 'in_h1'
                          ? 'Found in H1 Headline'
                          : kw.onPagePlacement === 'in_title'
                          ? 'Found in Page Title'
                          : kw.onPagePlacement === 'in_subheading'
                          ? 'In subheading'
                          : kw.onPagePlacement === 'in_body_only'
                          ? 'In body text only'
                          : 'Missing from Page';

                      return (
                        <tr key={kw.id} className="hover:bg-[#fafafb] dark:hover:bg-[#1a1b22]/50 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-ink dark:text-white text-[13px]">
                            {kw.keyword}
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-bold whitespace-nowrap bg-graphite-100 dark:bg-graphite-800 text-graphite-700 dark:text-graphite-300 border border-graphite-200 dark:border-graphite-700">
                              {kw.intent}
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${
                              isFound
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : isPartial
                                ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                            }`}>
                              {isFound ? <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" /> : <AlertTriangle className="size-3 text-amber-600 dark:text-amber-400" />}
                              <span>{statusLabel}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-graphite-700 dark:text-graphite-300 leading-relaxed">
                            <p className="font-medium text-ink dark:text-white">{kw.recommendedPlacement}</p>
                            <p className="text-[13px] text-graphite-600 dark:text-graphite-400 mt-0.5">{kw.whyItMatters}</p>
                          </td>
                        </tr>
                      );
                    }))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Part 3: Questions Customers & AI Ask */}
            <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] shadow-sm overflow-hidden space-y-0">
              <div className="p-4 sm:p-5 border-b border-graphite-100 dark:border-graphite-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-base font-bold text-ink dark:text-white">
                    Step 3: Questions Customers &amp; AI Ask
                  </h4>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400 mt-0.5">
                    Answer these questions on your page in an FAQ section to get cited by ChatGPT, Claude, and Google AI Overviews
                  </p>
                </div>

                {/* Sub-Category Filter Buttons */}
                <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 rounded-[16px] sm:rounded-[32px] bg-[#f4f4f6] dark:bg-[#1a1b22] p-1 border border-graphite-200 dark:border-graphite-800">
                  <button
                    type="button"
                    onClick={() => setActiveQuestionCategory('questions')}
                    className={`rounded-full px-2.5 sm:px-3 py-1 text-[13px] font-semibold transition-all cursor-pointer ${
                      activeQuestionCategory === 'questions'
                        ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                        : 'text-graphite-700 dark:text-graphite-300 hover:text-ink dark:hover:text-white'
                    }`}
                  >
                    Questions ({questionMatrix?.questions?.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveQuestionCategory('comparisons')}
                    className={`rounded-full px-2.5 sm:px-3 py-1 text-[13px] font-semibold transition-all cursor-pointer ${
                      activeQuestionCategory === 'comparisons'
                        ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                        : 'text-graphite-700 dark:text-graphite-300 hover:text-ink dark:hover:text-white'
                    }`}
                  >
                    Comparisons ({questionMatrix?.comparisons?.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveQuestionCategory('prepositions')}
                    className={`rounded-full px-2.5 sm:px-3 py-1 text-[13px] font-semibold transition-all cursor-pointer ${
                      activeQuestionCategory === 'prepositions'
                        ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                        : 'text-graphite-700 dark:text-graphite-300 hover:text-ink dark:hover:text-white'
                    }`}
                  >
                    Prepositions ({questionMatrix?.prepositions?.length ?? 0})
                  </button>
                </div>
              </div>

              {activeQuestionsList.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-graphite-600 dark:text-graphite-400 space-y-1">
                  <p className="font-semibold text-graphite-700 dark:text-graphite-300">No question opportunities detected in this category</p>
                  <p>Add descriptive Q&amp;A copy on your page matching user queries to populate this section.</p>
                </div>
              ) : (
                <>
                  {/* Mobile Card View (< 768px) */}
                  <div className="divide-y divide-graphite-100 dark:divide-graphite-800 md:hidden">
                    {activeQuestionsList.map((item, idx) => (
                      <div key={idx} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-sans font-bold text-ink dark:text-white text-[13px] leading-snug">
                            &ldquo;{item.query}&rdquo;
                          </span>
                          <span className="inline-flex rounded-[6px] bg-graphite-100 dark:bg-[#202129] px-2 py-0.5 text-[13px] font-medium text-graphite-800 dark:text-graphite-300 whitespace-nowrap shrink-0">
                            {item.targetContentFormat}
                          </span>
                        </div>
                        <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed bg-[#f8f8fa] dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                          {item.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table View (>= 768px) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-[13px] min-w-[650px]">
                      <thead className="bg-[#f4f4f6]/80 dark:bg-[#1a1b22] text-graphite-600 dark:text-graphite-400 text-[13px] border-b border-graphite-100 dark:border-graphite-800">
                        <tr>
                          <th scope="col" className="py-3 px-4 font-semibold w-1/3">Search question</th>
                          <th scope="col" className="py-3 px-3 font-semibold w-32">Recommended format</th>
                          <th scope="col" className="py-3 px-4 font-semibold">How to answer on your page</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
                        {activeQuestionsList.map((item, idx) => (
                          <tr key={idx} className="hover:bg-[#fafafb] dark:hover:bg-[#1a1b22]/50 transition-colors">
                            <td className="py-3.5 px-4 font-sans font-bold text-ink dark:text-white text-[13px]">
                              &ldquo;{item.query}&rdquo;
                            </td>
                            <td className="py-3.5 px-3">
                              <span className="inline-flex rounded-[6px] bg-graphite-100 dark:bg-[#202129] px-2.5 py-1 text-[13px] font-medium text-graphite-800 dark:text-graphite-300 whitespace-nowrap">
                                {item.targetContentFormat}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-graphite-700 dark:text-graphite-300 leading-relaxed">
                              {item.recommendation}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* =========================================================================
          TAB 1: PRIORITY ACTION PLAN & FINDINGS EXPLORER
          ========================================================================= */}
      {activeMainTab === 'issues' && (
        <div
          role="tabpanel"
          id="panel-issues"
          aria-labelledby="tab-issues"
          className="space-y-5 tab-panel-enter"
        >

          {/* Active Pillar Filter Indicator Banner */}
          {activePillarFilter && (
            <div className="flex items-center justify-between rounded-[12px] bg-violet/5 dark:bg-violet/10 border border-violet/20 px-4 py-2.5 text-[13px]">
              <span className="font-medium text-graphite-800 dark:text-graphite-200 flex items-center gap-2">
                <span className="size-2 rounded-full bg-violet animate-pulse" />
                Showing one area: <strong className="text-violet">{({ indexing: 'Indexing', vitals: 'Speed', mobile: 'Mobile', content: 'Content', aeo: 'Answers', geo: 'AI access' } as const)[activePillarFilter]}</strong> ({displayedGroups.length} finding{displayedGroups.length === 1 ? '' : 's'})
              </span>
              <button
                type="button"
                onClick={() => setActivePillarFilter(null)}
                className="text-violet hover:underline font-semibold cursor-pointer"
              >
                Show all
              </button>
            </div>
          )}

          {/* Top Priority Fixes Carousel */}
          {topActionItems.length > 0 && filterTab === 'all' && !activePillarFilter && (
            <CardCarousel
              label={
                <div className="flex items-center gap-2">
                  <h3 className="text-[16px] font-semibold text-ink dark:text-white">Fix these first</h3>
                </div>
              }
              ariaLabel="Fix these first"
              action={
                <span className="text-[13px] text-graphite-600 dark:text-graphite-400">
                  Biggest search impact first
                </span>
              }
              cardClass="w-[85%] sm:w-[340px]"
            >
              {topActionItems.map((item, idx) => {
                const knowledge = getFindingKnowledge(item.title, item.description, detectedStack, cleanDomain, item.snippet);
                const topFix = getSuggestedContentFix(item.title, item.description, cleanDomain, item.snippet);
                const specificAction =
                  item.action &&
                  !item.action.includes('Appearance > Customize') &&
                  !item.action.includes('Review affected template')
                    ? item.action
                    : getStackFix(item.title, detectedStack) || knowledge.actionSteps[0];
                const fixCode = knowledge.suggestedFix || topFix?.text || specificAction || '';
                const fixKey = item.rootCauseKey || groups.find((g) => g.checkId === item.title)?.rootCauseKey || item.title;

                return (
                  <div
                    key={idx}
                    className="group h-full flex flex-col justify-between rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-4 space-y-3.5 shadow-xs transition-all duration-200"
                  >
                    <div className="space-y-3">
                      {/* Header: Severity badge + Check ID */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold whitespace-nowrap ${
                            item.priority === 'Critical'
                              ? 'bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20'
                              : item.priority === 'Warning'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                              : 'bg-violet/10 text-violet border border-violet/20'
                          }`}
                        >
                          {item.priority === 'Critical' ? (
                            <ShieldAlert className="size-2.5" />
                          ) : item.priority === 'Warning' ? (
                            <AlertTriangle className="size-2.5" />
                          ) : (
                            <Info className="size-2.5" />
                          )}
                          <span>{item.priority}</span>
                        </span>
                      </div>

                      {/* Title */}
                      <h4 className="font-bold text-ink dark:text-white text-[14px] leading-snug">
                        {knowledge.title}
                      </h4>

                      {/* 3-line "why it matters" */}
                      <p className="text-[13px] text-graphite-600 dark:text-graphite-300 leading-relaxed bg-[#f8f8fa] dark:bg-[#121317] p-2.5 rounded-[10px] border border-graphite-100 dark:border-graphite-800/80">
                        <strong className="text-ink dark:text-white font-semibold">Why it matters: </strong>
                        {knowledge.whyItMatters}
                      </p>
                    </div>

                    {/* Footer: How to fix link + Copy Fix button */}
                    <div className="pt-2 border-t border-graphite-100 dark:border-graphite-800/60 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          openDrawer({
                            id: fixKey,
                            title: knowledge.title,
                            checkId: item.title,
                            severity: item.priority,
                            observed: item.description,
                            expected: specificAction,
                            actionSteps: knowledge.actionSteps,
                            codeSnippet: fixCode,
                          })
                        }
                        className="text-[13px] font-semibold text-violet hover:underline inline-flex items-center gap-1 cursor-pointer"
                        aria-expanded={drawerItem?.id === fixKey}
                      >
                        <span>How to fix &rarr;</span>
                      </button>

                      {fixCode ? (
                        <button
                          type="button"
                          onClick={() => handleCopy(fixCode, `topfix-${idx}`)}
                          className="inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink hover:opacity-90 px-3 py-1 text-[13px] font-semibold transition-all cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                        >
                          {copiedKey === `topfix-${idx}` ? (
                            <Check className="size-3 text-emerald-400" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                          <span>{copiedKey === `topfix-${idx}` ? 'Copied' : 'Copy fix'}</span>
                        </button>
                      ) : (
                        <span className="text-[13px] text-graphite-600 dark:text-graphite-400">Manual review</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardCarousel>
          )}

          {/* Search & Sort Controls for Findings */}
          <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-3.5 sm:p-4 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Search input */}
              <div className="relative flex-1">
                <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-graphite-600 dark:text-graphite-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search findings by check, title, or code..."
                  aria-label="Search findings"
                  className="w-full pl-8 pr-7 py-1.5 text-[13px] rounded-xl border border-graphite-200 dark:border-graphite-700 bg-[#fafafc] dark:bg-[#121317] text-ink dark:text-white placeholder:text-graphite-400 focus:outline-none focus:ring-1 focus:ring-violet"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-graphite-600 dark:text-graphite-400 hover:text-ink dark:hover:text-white cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>

              {/* Sort Select */}
              <div className="flex items-center gap-2 shrink-0">
                <SlidersHorizontal className="size-3.5 text-graphite-600 dark:text-graphite-400 shrink-0" />
                <span className="text-[13px] text-graphite-600 dark:text-graphite-400 whitespace-nowrap">Sort by:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'priority' | 'pages' | 'severity')}
                  aria-label="Sort findings"
                  className="text-[13px] rounded-xl border border-graphite-200 dark:border-graphite-700 bg-[#fafafc] dark:bg-[#121317] text-ink dark:text-white px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-violet cursor-pointer"
                >
                  <option value="priority">Priority (highest first)</option>
                  <option value="pages">Pages affected</option>
                  <option value="severity">Severity</option>
                </select>
              </div>
            </div>

            {/* Filter pills: All, Errors, Warnings, Notices, Passed */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-graphite-100 dark:border-graphite-800">
              <button
                type="button"
                aria-pressed={filterTab === 'all'}
                onClick={() => setFilterTab('all')}
                className={`rounded-full min-h-[40px] px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                  filterTab === 'all'
                    ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-xs'
                    : 'text-graphite-600 dark:text-graphite-400 hover:bg-graphite-100 dark:hover:bg-graphite-800'
                }`}
              >
                All findings ({totalIssuesCount})
              </button>
              <button
                type="button"
                aria-pressed={filterTab === 'errors'}
                onClick={() => setFilterTab('errors')}
                className={`rounded-full min-h-[40px] px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                  filterTab === 'errors'
                    ? 'bg-rose-700 text-white'
                    : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                }`}
              >
                Critical ({errorGroups.length})
              </button>
              <button
                type="button"
                aria-pressed={filterTab === 'warnings'}
                onClick={() => setFilterTab('warnings')}
                className={`rounded-full min-h-[40px] px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                  filterTab === 'warnings'
                    ? 'bg-amber-700 text-white'
                    : 'text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                }`}
              >
                Warnings ({warningGroups.length})
              </button>
              <button
                type="button"
                aria-pressed={filterTab === 'notices'}
                onClick={() => setFilterTab('notices')}
                className={`rounded-full min-h-[40px] px-4 text-[13px] font-semibold transition-colors cursor-pointer ${
                  filterTab === 'notices'
                    ? 'bg-violet text-white shadow-xs'
                    : 'text-violet hover:bg-violet/10'
                }`}
              >
                Notices ({noticeGroups.length})
              </button>
            </div>
          </div>

          {/* Filter Status Sub-bar */}
          {filterTab !== 'all' && (
            <div className="flex items-center justify-between rounded-[12px] bg-violet/5 dark:bg-violet/10 border border-violet/20 px-4 py-2.5 text-[13px]">
              <span className="font-medium text-graphite-800 dark:text-graphite-200">
                Filtered view: Showing <strong className="text-violet">{filterTab}</strong> ({displayedGroups.length} items)
              </span>
              <button
                type="button"
                onClick={() => setFilterTab('all')}
                className="text-violet hover:underline font-semibold cursor-pointer"
              >
                Reset to all findings
              </button>
            </div>
          )}

          {displayedGroups.length === 0 ? (
            (searchQuery.trim().length > 0 || activePillarFilter || filterTab !== 'all') ? (
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-8 text-center space-y-3">
                <Search className="mx-auto size-8 text-graphite-600 dark:text-graphite-400" />
                <h4 className="font-display text-base font-bold text-ink dark:text-white">No findings match your filters</h4>
                <p className="text-[13px] text-graphite-600 dark:text-graphite-400 max-w-sm mx-auto">
                  Try adjusting your search or choosing a different filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFilterTab('all');
                    setActivePillarFilter(null);
                    setSearchQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-4 py-1.5 text-[13px] font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <span>Clear all filters</span>
                </button>
              </div>
            ) : (
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-8 text-center space-y-3">
                <CheckCircle2 className="mx-auto size-8 text-emerald-500" />
                <h4 className="font-display text-base font-bold text-ink dark:text-white">No issues found</h4>
                <p className="text-[13px] text-graphite-600 dark:text-graphite-400">
                  Every check we ran on this site passed.
                </p>
              </div>
            )
          ) : (
            displayedGroups.map((group) => {
              const isExpanded = !!expandedKeys[group.rootCauseKey];
              const sampleFinding = group.findings[0];
              const knowledge = getFindingKnowledge(
                group.checkId,
                sampleFinding?.evidence?.observed,
                detectedStack,
                cleanDomain,
                sampleFinding?.evidence?.snippet
              );
              const contentFix = getSuggestedContentFix(
                group.checkId,
                sampleFinding?.evidence?.observed,
                cleanDomain,
                sampleFinding?.evidence?.snippet
              );

              const isCritical = group.severity === 'critical' || group.severity === 'high';
              const isWarning = group.severity === 'medium';

              const distinctPages = new Set(
                group.findings && group.findings.length > 0
                  ? group.findings.map((f) => f.url)
                  : group.exampleUrls || []
              ).size;
              const pagesCount = distinctPages > 0 ? distinctPages : (group.totalPagesChecked || 1);
              const pageImpactText = pagesCount === 1
                ? (group.affectedCount > 1
                    ? `Affects 1 page (${group.affectedCount} instances)`
                    : 'Affects 1 page')
                : `Affects ${pagesCount} pages (${group.affectedCount} instances)`;

              return (
                <div
                  key={group.rootCauseKey}
                  className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] shadow-sm overflow-hidden transition-all hover:border-graphite-300 dark:hover:border-graphite-700"
                >
                  <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 text-left gap-3 hover:bg-[#fafafb] dark:hover:bg-[#1b1c23] transition-colors">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={`accordion-content-${group.rootCauseKey}`}
                      onClick={() => toggleExpand(group.rootCauseKey)}
                      className="flex items-start sm:items-center gap-3 min-w-0 flex-1 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-violet rounded-lg"
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-bold shrink-0 ${
                          isCritical
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60'
                            : isWarning
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60'
                            : 'bg-violet/10 text-violet border border-violet/20'
                        }`}
                      >
                        {isCritical ? <ShieldAlert className="size-3" /> : isWarning ? <AlertTriangle className="size-3" /> : <Info className="size-3" />}
                        <span>{mapSeverityToLabel(group.severity)}</span>
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-ink dark:text-white block break-words sm:truncate">
                            {knowledge.title}
                          </span>
                          <span className="rounded-full bg-graphite-100 dark:bg-graphite-800 px-2 py-0.2 text-[13px] text-graphite-800 dark:text-graphite-400 shrink-0">
                            {knowledge.category}
                          </span>
                        </div>
                        <span className="text-[13px] text-graphite-800 dark:text-graphite-400">
                          {pageImpactText}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                      {/* "How to fix ->" Drawer Trigger */}
                      <button
                        type="button"
                        onClick={() => {
                          openDrawer({
                            id: group.rootCauseKey,
                            title: knowledge.title,
                            checkId: group.checkId,
                            severity: mapSeverityToLabel(group.severity),
                            observed: sampleFinding?.evidence?.observed,
                            expected: sampleFinding?.evidence?.expected || knowledge.actionSteps[0],
                            actionSteps: knowledge.actionSteps,
                            codeSnippet: knowledge.suggestedFix || contentFix?.text || '',
                          });
                        }}
                        aria-expanded={isDrawerOpen && drawerItem?.id === group.rootCauseKey}
                        className="text-[13px] font-semibold text-violet hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>How to fix &rarr;</span>
                      </button>

                      {/* Expand Toggle Button */}
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={`accordion-content-${group.rootCauseKey}`}
                        onClick={() => toggleExpand(group.rootCauseKey)}
                        className="flex items-center gap-1 text-[13px] text-graphite-600 dark:text-graphite-400 hover:text-ink dark:hover:text-white cursor-pointer"
                      >
                        <span className="hidden sm:inline">{isExpanded ? 'Hide details' : 'View action'}</span>
                        <ChevronDown className={`size-4 text-violet transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Issue Action Drawer */}
                  {isExpanded && (
                    <div id={`accordion-content-${group.rootCauseKey}`} className="border-t border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#14151a] p-4 sm:p-5 space-y-4 animate-slide-up">
                      {/* 1. WHY THIS MATTERS (PLAIN ENGLISH EXPLANATION) */}
                      <div className="rounded-[14px] border border-violet/20 bg-violet/5 dark:bg-violet/10 p-4 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[13px] font-bold text-violet">
                          <Info className="size-3.5 text-violet shrink-0" />
                          <span>Why it matters</span>
                        </div>
                        <p className="text-[13px] text-ink dark:text-white leading-relaxed">
                          {knowledge.whyItMatters}
                        </p>
                      </div>

                      {/* 2. OBSERVED EVIDENCE VS EXPECTED STANDARD */}
                      {sampleFinding && (
                        <div className="grid gap-3 sm:grid-cols-2 text-[13px]">
                          <div className="rounded-[14px] border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 p-3.5 space-y-1.5">
                            <span className="text-[13px] font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1">
                              <XCircle className="size-3 text-rose-600 dark:text-rose-400" />
                              <span>What we found</span>
                            </span>
                            <p className="text-ink dark:text-white font-medium">{sampleFinding.evidence.observed}</p>
                            {sampleFinding.evidence.snippet && (
                              <pre className="mt-2 text-[13px] font-mono text-gray-200 bg-graphite-900 dark:bg-black/60 p-2.5 rounded-[8px] overflow-x-auto whitespace-pre-wrap break-all border border-graphite-800">
                                {sampleFinding.evidence.snippet}
                              </pre>
                            )}
                          </div>

                          <div className="rounded-[14px] border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-1.5">
                            <span className="text-[13px] font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                              <span>What it should be</span>
                            </span>
                            <p className="text-ink dark:text-white font-medium">{sampleFinding.evidence.expected}</p>
                            {group.exampleUrls.length > 0 && (
                              <div className="pt-2">
                                <span className="text-[13px] font-semibold text-graphite-800 dark:text-graphite-400 block mb-1">
                                  Where we found it
                                </span>
                                {group.exampleUrls.slice(0, 2).map((u, i) => (
                                  <a key={i} href={u} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[13px] font-mono text-violet hover:underline truncate">
                                    <ExternalLink className="size-2.5 shrink-0" />
                                    <span className="truncate">{u}</span>
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* 3. STEP-BY-STEP ACTIONABLE REMEDIATION */}
                      <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#1a1b22] p-4 space-y-2">
                        <span className="text-[13px] font-bold text-ink dark:text-white block">
                          How to fix it
                        </span>
                        <div className="space-y-1.5 text-[13px] text-graphite-800 dark:text-graphite-300">
                          {knowledge.actionSteps.map((step, idx) => (
                            <div key={idx} className="flex items-start gap-2">
                              <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-violet/10 text-violet text-[13px] font-bold mt-0.5">
                                {idx + 1}
                              </span>
                              <span className="leading-snug">{step}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 4. READY-TO-COPY CODE SOLUTION */}
                      {(knowledge.suggestedFix || contentFix) && (
                        <div className="rounded-[14px] border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 p-4 space-y-2.5 shadow-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                              <Code2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Code for {detectedStack?.cms || 'your site'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(knowledge.suggestedFix || contentFix?.text || '', `fix-${group.rootCauseKey}`)}
                              className="inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink hover:opacity-90 px-3 py-1.5 text-[13px] font-semibold transition-all cursor-pointer shadow-xs shrink-0"
                            >
                              {copiedKey === `fix-${group.rootCauseKey}` ? (
                                <>
                                  <Check className="size-3 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3" />
                                  <span>Copy solution code</span>
                                </>
                              )}
                            </button>
                          </div>

                          <pre className="rounded-[10px] bg-white dark:bg-[#0c0d10] border border-emerald-200 dark:border-emerald-900/60 p-3 text-[13px] text-ink dark:text-white font-mono leading-relaxed select-all overflow-x-auto whitespace-pre-wrap">
                            {knowledge.suggestedFix || contentFix?.text}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Clean Verification Summary */}
          {Boolean(whatPassed && whatPassed.trim().length > 0) && (
            <div className="rounded-[16px] border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 text-[13px] space-y-1">
              <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-400">
                <CheckCheck className="size-4" />
                <span>What passed</span>
              </div>
              <p className="text-graphite-800 dark:text-graphite-200 leading-relaxed">
                {whatPassed}
              </p>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 3: GOOGLE & AI VISIBILITY (AEO & GEO ACTION PLAN)
          ========================================================================= */}
      {activeMainTab === 'visibility' && (() => {
        const aiBotsList = (geoSignals?.aiBots && geoSignals.aiBots.length > 0)
          ? geoSignals.aiBots
          : [];

        const botProfiles: Record<string, { engine: string; provider: string; impact: string }> = {
          GPTBot: {
            engine: 'ChatGPT & SearchGPT',
            provider: 'OpenAI',
            impact: 'Enables live source citations and referenced links in ChatGPT answers.',
          },
          ClaudeBot: {
            engine: 'Claude Search',
            provider: 'Anthropic',
            impact: 'Allows Claude to crawl and quote your pages during conversational research.',
          },
          PerplexityBot: {
            engine: 'Perplexity AI',
            provider: 'Perplexity',
            impact: 'Powers real-time citation cards and clickable source footnotes.',
          },
          'Google-Extended': {
            engine: 'Gemini & AI Overviews',
            provider: 'Google',
            impact: 'Supplies source references for Google AI summaries above standard search.',
          },
        };

        const robotsSnippet = effectivePatches?.geoRobotsBlock || `# CrawlPay Recommended robots.txt (AI Search Enabled)
User-agent: *
Allow: /

# Permit AI Search and Answer Engine crawlers
User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /`;

        const llmsSummary = siteSummary?.summary || `[Describe what ${cleanDomain} provides]`;
        const llmsFocus = siteSummary?.primaryOffering || '[Describe your primary focus]';
        const llmsAudience = siteSummary?.targetAudience || '[Describe your target audience]';

        const llmsSnippet = `# ${cleanDomain}
> ${llmsSummary}

## Overview
- Website: https://${cleanDomain}
- Primary Focus: ${llmsFocus}
- Target Audience: ${llmsAudience}

## Essential Pages
- [/](https://${cleanDomain}): Homepage`;

        const faqAnswerText = siteSummary?.summary || `[Describe what ${cleanDomain} provides and who it is for]`;
        const faqSchemaObj = {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: `What is ${cleanDomain}?`,
              acceptedAnswer: {
                '@type': 'Answer',
                text: faqAnswerText,
              },
            },
          ],
        };
        const faqSchemaSnippet = effectivePatches?.aeoFaqSchema || `<script type="application/ld+json">\n${JSON.stringify(faqSchemaObj, null, 2)}\n</script>`;

        const activeSnippetCode =
          aiSnippetTab === 'robots'
            ? robotsSnippet
            : aiSnippetTab === 'llms'
            ? llmsSnippet
            : faqSchemaSnippet;

        const activeSnippetDestination =
          aiSnippetTab === 'robots'
            ? 'Place in your root public folder: /robots.txt'
            : aiSnippetTab === 'llms'
            ? 'Place in your root public folder: /llms.txt'
            : 'Insert inside the <head> tag on your homepage or template';

        const isAiCitationReady = typeof aeoScore === 'number' && typeof geoScore === 'number'
          ? (aeoScore >= 70 && geoScore >= 70)
          : null;

        return (
          <div
            role="tabpanel"
            id="panel-visibility"
            aria-labelledby="tab-visibility"
            className="space-y-6 tab-panel-enter"
          >
            {/* Executive Overview & AI Citation Readiness */}
            <div className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-100 dark:border-graphite-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-violet/10 flex items-center justify-center text-violet shrink-0">
                    <Bot className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-ink dark:text-white">
                      Google and AI visibility
                    </h3>
                    <p className="text-[13px] text-graphite-700 dark:text-graphite-400">
                      Can ChatGPT, Claude, Perplexity, and Google Gemini discover and cite your content?
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isAiCitationReady === true ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-[13px] font-semibold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Ready for AI citations</span>
                    </span>
                  ) : isAiCitationReady === false ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1 text-[13px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Action recommended</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-graphite-100 dark:bg-graphite-800 border border-graphite-200 dark:border-graphite-700 px-3 py-1 text-[13px] font-semibold text-graphite-600 dark:text-graphite-400">
                      <span>Not evaluated</span>
                    </span>
                  )}
                </div>
              </div>

              {/* 2 Core Score Cards */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-[16px] border border-violet/20 bg-violet/5 dark:bg-violet/10 p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-violet">
                      Answer engine score (AEO)
                    </span>
                    <span className="text-2xl font-black text-ink dark:text-white">
                      {aeoScore !== undefined ? (
                        <>{aeoScore}<span className="text-[13px] text-graphite-600 dark:text-graphite-400 font-normal">/100</span></>
                      ) : (
                        <span className="text-sm font-semibold text-graphite-600 dark:text-graphite-400">Not measured</span>
                      )}
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed">
                    Evaluates conversational question headings, structured answers, and definition clarity for Google AI Overviews and voice search.
                  </p>
                </div>

                <div className="rounded-[16px] border border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-emerald-700 dark:text-emerald-400">
                      Generative engine score (GEO)
                    </span>
                    <span className="text-2xl font-black text-ink dark:text-white">
                      {geoScore !== undefined ? (
                        <>{geoScore}<span className="text-[13px] text-graphite-600 dark:text-graphite-400 font-normal">/100</span></>
                      ) : (
                        <span className="text-sm font-semibold text-graphite-600 dark:text-graphite-400">Not measured</span>
                      )}
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed">
                    Evaluates crawler permissions for ChatGPT, Claude, and Perplexity, brand authority knowledge graph links, and /llms.txt context files.
                  </p>
                </div>
              </div>
            </div>

            {/* STEP 1: AI Search Crawler Access (CardCarousel) */}
            <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-xs space-y-4">
              {aiBotsList.length === 0 ? (
                <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-6 text-center space-y-2">
                  <Bot className="mx-auto size-7 text-graphite-600 dark:text-graphite-400" />
                  <div className="text-[13px] font-semibold text-ink dark:text-white">
                    AI bot crawl permissions not evaluated
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400 max-w-md mx-auto">
                    robots.txt crawler access rules for AI bots (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) were not inspected in this run.
                  </p>
                </div>
              ) : (
                <CardCarousel
                  label={
                    <div className="flex items-center gap-2.5">
                      <span className="size-6 rounded-full bg-violet/10 text-violet text-[13px] font-bold flex items-center justify-center">
                        1
                      </span>
                      <div>
                        <h4 className="font-display text-sm font-bold text-ink dark:text-white">
                          AI search crawler access (robots.txt)
                        </h4>
                        <p className="text-[13px] text-graphite-600 dark:text-graphite-400">
                          Permissions verified for the 4 primary search and answer engine crawlers.
                        </p>
                      </div>
                    </div>
                  }
                  ariaLabel="AI search crawler access"
                  action={
                    <span className="text-[13px] text-graphite-600 dark:text-graphite-400">
                      RFC 9309 rules
                    </span>
                  }
                  cardClass="w-[85%] sm:w-[280px]"
                >
                  {aiBotsList.map((b: any, idx: number) => {
                    const meta = botProfiles[b.bot] || {
                      engine: b.bot,
                      provider: 'AI Crawler',
                      impact: 'Indexes website content to generate cited responses.',
                    };
                    const isBlocked = b.status === 'blocked';
                    const isUnknown = b.status === 'unknown';

                    return (
                      <div
                        key={idx}
                        className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold text-ink dark:text-white">
                              {b.bot}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold ${
                                isBlocked
                                  ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300'
                                  : isUnknown
                                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                              }`}
                            >
                              {isBlocked ? (
                                <XCircle className="size-2.5" />
                              ) : isUnknown ? (
                                <AlertTriangle className="size-2.5" />
                              ) : (
                                <CheckCircle2 className="size-2.5" />
                              )}
                              <span>{isBlocked ? 'Blocked' : isUnknown ? 'Review' : 'Allowed'}</span>
                            </span>
                          </div>

                          <div>
                            <div className="text-[13px] font-semibold text-ink dark:text-white">
                              {meta.engine}
                            </div>
                            <div className="text-[13px] text-graphite-600 dark:text-graphite-400">
                              {meta.provider}
                            </div>
                          </div>

                          <p className="text-[13px] text-graphite-700 dark:text-graphite-400 leading-snug">
                            {meta.impact}
                          </p>
                        </div>

                        <div
                          className="pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60 text-[13px] font-mono text-graphite-600 dark:text-graphite-400 truncate"
                          title={b.matchedRule || 'Allowed by Default (No Disallow directive found)'}
                        >
                          {b.matchedRule || 'No Disallow rule (Allowed)'}
                        </div>
                      </div>
                    );
                  })}
                </CardCarousel>
              )}
            </section>

            {/* STEP 2: Content Citation Readiness */}
            <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-100 dark:border-graphite-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="size-6 rounded-full bg-violet/10 text-violet text-[13px] font-bold flex items-center justify-center">
                    2
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-bold text-ink dark:text-white">
                      Content citation readiness
                    </h4>
                    <p className="text-[13px] text-graphite-600 dark:text-graphite-400">
                      Key structure and brand signals AI models look for when attributing answers.
                    </p>
                  </div>
                </div>
                <span className="text-[13px] text-graphite-600 dark:text-graphite-400">
                  4 signals
                </span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                {/* Signal 1: Question Headings */}
                <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-ink dark:text-white">
                      Question-based headings
                    </span>
                    {aeoSignals === undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400">
                        <Info className="size-2.5" />
                        <span>Not measured</span>
                      </span>
                    ) : (aeoSignals.questionHeadingsCount ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="size-2.5" />
                        <span>{aeoSignals.questionHeadingsCount} Found</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="size-2.5" />
                        <span>None found</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed">
                    AI models scan section headings for conversational question patterns (What, How, Why, Can) to match direct search queries.
                  </p>
                  {aeoSignals?.questionHeadings && aeoSignals.questionHeadings.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {aeoSignals.questionHeadings.slice(0, 4).map((q, qIdx) => (
                        <span
                          key={qIdx}
                          className="rounded-full bg-violet/10 border border-violet/20 px-2.5 py-0.5 text-[13px] text-violet truncate max-w-full"
                        >
                          {q}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Signal 2: Machine FAQ Schema */}
                <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-ink dark:text-white">
                      Structured FAQ schema
                    </span>
                    {aeoSignals === undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400">
                        <Info className="size-2.5" />
                        <span>Not measured</span>
                      </span>
                    ) : aeoSignals.hasFaqSchema ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="size-2.5" />
                        <span>FAQPage detected</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="size-2.5" />
                        <span>Missing FAQ schema</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed">
                    Structured FAQ markup enables search engines and LLMs to extract exact question-and-answer pairs cleanly without hallucination.
                  </p>
                </div>

                {/* Signal 3: Brand Authority & sameAs */}
                <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-ink dark:text-white">
                      Brand Authority &amp; Profiles
                    </span>
                    {geoSignals === undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400">
                        <Info className="size-2.5" />
                        <span>Not measured</span>
                      </span>
                    ) : geoSignals.brandEntityDeclared ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="size-2.5" />
                        <span>{geoSignals.declaredSameAsCount} Linked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="size-2.5" />
                        <span>No profiles linked</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed">
                    Links your website to verified social profiles, GitHub, and corporate entries in the Google Knowledge Graph.
                  </p>
                  {geoSignals?.declaredSameAsLinks && geoSignals.declaredSameAsLinks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {geoSignals.declaredSameAsLinks.slice(0, 3).map((link, lIdx) => (
                        <span
                          key={lIdx}
                          className="rounded-full bg-graphite-100 dark:bg-graphite-800 border border-graphite-200 dark:border-graphite-700 px-2 py-0.5 text-[13px] text-graphite-700 dark:text-graphite-300 truncate max-w-[200px]"
                        >
                          {link}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Signal 4: /llms.txt Context File */}
                <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-ink dark:text-white">
                      AI context file (/llms.txt)
                    </span>
                    {geoSignals === undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400">
                        <Info className="size-2.5" />
                        <span>Not measured</span>
                      </span>
                    ) : geoSignals.hasLlmsTxt ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="size-2.5" />
                        <span>Found at /llms.txt</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold bg-graphite-200 dark:bg-graphite-800 text-graphite-700 dark:text-graphite-300">
                        <Info className="size-2.5" />
                        <span>Not found</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-graphite-700 dark:text-graphite-300 leading-relaxed">
                    A standardized markdown specification file at /llms.txt that gives AI assistants a clean overview and index of key documentation.
                  </p>
                </div>
              </div>

              {/* Delivery Health Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-graphite-100 dark:border-graphite-800">
                <span className="text-[13px] font-semibold text-graphite-600 dark:text-graphite-400">
                  Delivery health:
                </span>
                {geoSignals === undefined ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-graphite-100 dark:bg-graphite-800 border border-graphite-200 dark:border-graphite-700 px-2.5 py-0.5 text-[13px] text-graphite-700 dark:text-graphite-300 font-semibold">
                    <Info className="size-3 text-graphite-600 dark:text-graphite-400" />
                    <span>Rendering: not measured</span>
                  </span>
                ) : geoSignals.isClientRendered ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-[13px] text-amber-800 dark:text-amber-300 font-semibold">
                    <AlertTriangle className="size-3 text-amber-600" />
                    <span>Client-side rendered (slower for bots)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[13px] text-emerald-800 dark:text-emerald-300 font-semibold">
                    <CheckCircle2 className="size-3 text-emerald-600" />
                    <span>Server-rendered HTML (optimal for crawlers)</span>
                  </span>
                )}

                {geoSignals === undefined ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-graphite-100 dark:bg-graphite-800 border border-graphite-200 dark:border-graphite-700 px-2.5 py-0.5 text-[13px] text-graphite-700 dark:text-graphite-300 font-semibold">
                    <Info className="size-3 text-graphite-600 dark:text-graphite-400" />
                    <span>Firewall: not measured</span>
                  </span>
                ) : geoSignals.wafStatus === 'waf_blocked' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-2.5 py-0.5 text-[13px] text-rose-800 dark:text-rose-300 font-semibold">
                    <XCircle className="size-3 text-rose-600" />
                    <span>Firewall blocking AI bots (HTTP 403)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[13px] text-emerald-800 dark:text-emerald-300 font-semibold">
                    <CheckCircle2 className="size-3 text-emerald-600" />
                    <span>Accessible (no firewall block)</span>
                  </span>
                )}
              </div>
            </section>

            {/* STEP 3: Copy-paste Fixes */}
            <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-100 dark:border-graphite-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="size-6 rounded-full bg-violet/10 text-violet text-[13px] font-bold flex items-center justify-center">
                    3
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-bold text-ink dark:text-white">
                      Copy-paste fixes for AI citations
                    </h4>
                    <p className="text-[13px] text-graphite-600 dark:text-graphite-400">
                      Pre-generated snippets customized for {cleanDomain} to enable AI search crawling and citations.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(activeSnippetCode, `ai-snippet-${aiSnippetTab}`)}
                  className="inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-3.5 py-1.5 text-[13px] font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                >
                  {copiedKey === `ai-snippet-${aiSnippetTab}` ? (
                    <>
                      <Check className="size-3 text-emerald-400" />
                      <span>Copied to clipboard</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      <span>Copy snippet</span>
                    </>
                  )}
                </button>
              </div>

              {/* Tab Selector */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiSnippetTab('robots')}
                  className={`rounded-[48px] px-3.5 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
                    aiSnippetTab === 'robots'
                      ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-xs'
                      : 'bg-[#f4f4f6] dark:bg-[#1a1b22] text-graphite-700 dark:text-graphite-300 hover:text-ink dark:hover:text-white'
                  }`}
                >
                  robots.txt (AI Crawlers)
                </button>
                <button
                  type="button"
                  onClick={() => setAiSnippetTab('llms')}
                  className={`rounded-[48px] px-3.5 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
                    aiSnippetTab === 'llms'
                      ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-xs'
                      : 'bg-[#f4f4f6] dark:bg-[#1a1b22] text-graphite-700 dark:text-graphite-300 hover:text-ink dark:hover:text-white'
                  }`}
                >
                  /llms.txt (AI Context Index)
                </button>
                <button
                  type="button"
                  onClick={() => setAiSnippetTab('faq')}
                  className={`rounded-[48px] px-3.5 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
                    aiSnippetTab === 'faq'
                      ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-xs'
                      : 'bg-[#f4f4f6] dark:bg-[#1a1b22] text-graphite-700 dark:text-graphite-300 hover:text-ink dark:hover:text-white'
                  }`}
                >
                  FAQ schema (JSON-LD)
                </button>
              </div>

              {/* File Destination & Code Snippet Box */}
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-1.5 text-[13px] text-graphite-600 dark:text-graphite-400">
                  <FileCode className="size-3.5 text-violet" />
                  <span>{activeSnippetDestination}</span>
                </div>

                <div className="rounded-[14px] bg-[#0c0d12] border border-graphite-800 p-4 overflow-x-auto max-w-full">
                  <pre className="font-mono text-[13px] text-graphite-200 leading-relaxed whitespace-pre">
                    <code>{activeSnippetCode}</code>
                  </pre>
                </div>
              </div>
            </section>
          </div>
        );
      })()}

      {/* =========================================================================
          TAB 4: MOBILE & CORE WEB VITALS
          ========================================================================= */}
      {activeMainTab === 'vitals' && (
        <div
          role="tabpanel"
          id="panel-vitals"
          aria-labelledby="tab-vitals"
          className="space-y-6 tab-panel-enter"
        >
          {/* Mobile Telemetry Grid */}
          <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-100 dark:border-graphite-800 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="size-4 text-emerald-600" />
                <h3 className="font-display text-sm font-bold text-ink dark:text-white">
                  Mobile
                </h3>
              </div>
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[13px] font-bold">
                Mobile score: {mobileScore !== undefined ? `${mobileScore}/100` : mobileIssuesCount === 0 ? 'Not measured' : `${mobileIssuesCount} issues detected`}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-graphite-800 dark:text-graphite-300">Viewport tag</span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold ${
                    mobileMetrics?.hasViewportTag === true
                      ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                      : mobileMetrics?.hasViewportTag === false
                      ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300'
                      : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                  }`}>
                    {mobileMetrics?.hasViewportTag === true ? (
                      <CheckCircle2 className="size-2.5" />
                    ) : mobileMetrics?.hasViewportTag === false ? (
                      <XCircle className="size-2.5" />
                    ) : (
                      <AlertTriangle className="size-2.5 text-graphite-600 dark:text-graphite-400" />
                    )}
                    <span>
                      {mobileMetrics?.hasViewportTag === true
                        ? 'Passed'
                        : mobileMetrics?.hasViewportTag === false
                        ? 'Missing'
                        : 'Not measured'}
                    </span>
                  </span>
                </div>
                <div className="font-mono text-[13px] font-bold text-ink dark:text-white break-all leading-tight">
                  {mobileMetrics?.viewportContent || (mobileMetrics?.hasViewportTag === false ? 'No viewport tag detected' : 'Not evaluated')}
                </div>
                <p className="text-[13px] text-graphite-800 dark:text-graphite-400">
                  {mobileMetrics?.isUserScalableDisabled
                    ? 'Zoom disabled (WCAG warning)'
                    : mobileMetrics?.hasViewportTag === true
                    ? 'Permits user pinch-to-zoom'
                    : 'Viewport responsive rule check'}
                </p>
              </div>

              <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-graphite-800 dark:text-graphite-300">Tap targets (48px)</span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold ${
                    mobileMetrics?.tapTargetsOptimal === true
                      ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                      : mobileMetrics?.tapTargetsOptimal === false
                      ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                      : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                  }`}>
                    {mobileMetrics?.tapTargetsOptimal === true ? (
                      <CheckCircle2 className="size-2.5" />
                    ) : mobileMetrics?.tapTargetsOptimal === false ? (
                      <AlertTriangle className="size-2.5" />
                    ) : (
                      <AlertTriangle className="size-2.5 text-graphite-600 dark:text-graphite-400" />
                    )}
                    <span>
                      {mobileMetrics?.tapTargetsOptimal === true
                        ? 'Optimal'
                        : mobileMetrics?.tapTargetsOptimal === false
                        ? `${mobileMetrics?.smallTapTargetCount || 0} tight targets`
                        : 'Not measured'}
                    </span>
                  </span>
                </div>
                <div className="text-sm font-bold text-ink dark:text-white">
                  {mobileMetrics?.tapTargetsOptimal === true
                    ? '48×48px Standard'
                    : mobileMetrics?.tapTargetsOptimal === false
                    ? 'Spacing needed'
                    : 'Not evaluated'}
                </div>
                <p className="text-[13px] text-graphite-800 dark:text-graphite-400">
                  Finger touch spacing between buttons &amp; links.
                </p>
              </div>

              <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-graphite-800 dark:text-graphite-300">Layout shifts (CLS)</span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold ${
                    typeof mobileMetrics?.imagesMissingDimensionsCount === 'number'
                      ? mobileMetrics.imagesMissingDimensionsCount <= 2
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                      : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                  }`}>
                    {typeof mobileMetrics?.imagesMissingDimensionsCount === 'number' ? (
                      mobileMetrics.imagesMissingDimensionsCount <= 2 ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <AlertTriangle className="size-2.5" />
                      )
                    ) : (
                      <AlertTriangle className="size-2.5 text-graphite-600 dark:text-graphite-400" />
                    )}
                    <span>
                      {typeof mobileMetrics?.imagesMissingDimensionsCount === 'number'
                        ? mobileMetrics.imagesMissingDimensionsCount <= 2
                          ? 'CLS Protected'
                          : 'Shifts detected'
                        : 'Not measured'}
                    </span>
                  </span>
                </div>
                <div className="text-sm font-bold text-ink dark:text-white">
                  {typeof mobileMetrics?.imagesMissingDimensionsCount === 'number'
                    ? mobileMetrics.imagesMissingDimensionsCount <= 2
                      ? 'Zero shift risk'
                      : `${mobileMetrics.imagesMissingDimensionsCount} undimensioned`
                    : 'Not evaluated'}
                </div>
                <p className="text-[13px] text-graphite-800 dark:text-graphite-400">
                  Explicit aspect-ratios prevent sudden mobile jumps.
                </p>
              </div>

              <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-graphite-800 dark:text-graphite-300">Mobile LCP (4G)</span>
                  <span className={`rounded-full px-2 py-0.5 text-[13px] font-bold ${
                    typeof mobileMetrics?.mobileLcpSeconds === 'number'
                      ? mobileMetrics.mobileLcpSeconds <= 2.5
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                      : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                  }`}>
                    {typeof mobileMetrics?.mobileLcpSeconds === 'number'
                      ? `~${mobileMetrics.mobileLcpSeconds}s`
                      : 'Not measured'}
                  </span>
                </div>
                <div className="text-sm font-bold text-ink dark:text-white">
                  {typeof mobileMetrics?.mobileLcpSeconds === 'number'
                    ? mobileMetrics.mobileLcpSeconds <= 2.5
                      ? 'Good (<2.5s)'
                      : 'Needs improvement (>2.5s)'
                    : 'Not measured'}
                </div>
                <p className="text-[13px] text-graphite-800 dark:text-graphite-400">
                  {typeof mobileMetrics?.mobileLcpSeconds === 'number'
                    ? 'Measured main content rendering speed on mobile.'
                    : 'Requires active mobile device rendering trace.'}
                </p>
              </div>
            </div>
          </section>

          {/* Desktop Core Web Vitals */}
          <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-100 dark:border-graphite-800 pb-3">
              <div className="flex items-center gap-2">
                <Gauge className="size-4 text-amber-500" />
                <h3 className="font-display text-sm font-bold text-ink dark:text-white">
                  Page speed
                </h3>
              </div>
              <span className="text-[13px] font-bold text-ink dark:text-white">
                Speed score: {performance?.score !== undefined ? `${performance.score}/100` : 'Not measured'}
              </span>
            </div>

            {!performance ? (
              <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-6 text-center space-y-2">
                <Gauge className="mx-auto size-7 text-graphite-600 dark:text-graphite-400" />
                <div className="text-[13px] font-semibold text-ink dark:text-white">
                  Page speed was not measured
                </div>
                <p className="text-[13px] text-graphite-600 dark:text-graphite-400 max-w-md mx-auto">
                  Core Web Vitals were not captured in this audit.
                </p>
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                    <span className="text-[13px] text-graphite-800 dark:text-graphite-400 flex items-center gap-1">
                      <Clock className="size-3 text-violet" />
                      Estimated loading time (LCP)
                    </span>
                    <div className="text-xl font-bold text-ink dark:text-white">
                      {performance.lcpEstimateSeconds !== undefined ? `${performance.lcpEstimateSeconds}s` : 'Not measured'}
                    </div>
                    <p className="text-[13px] text-graphite-800 dark:text-graphite-400">Desktop main content rendering mark.</p>
                  </div>

                  <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                    <span className="text-[13px] text-graphite-800 dark:text-graphite-400 flex items-center gap-1">
                      <Activity className="size-3 text-blue-500" />
                      Layout shift (CLS)
                    </span>
                    <div className="text-xl font-bold text-ink dark:text-white">
                      {performance.clsEstimate !== undefined ? performance.clsEstimate : 'Not measured'}
                    </div>
                    <p className="text-[13px] text-graphite-800 dark:text-graphite-400">Visual page stability threshold.</p>
                  </div>

                  <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                    <span className="text-[13px] text-graphite-800 dark:text-graphite-400 flex items-center gap-1">
                      <Code2 className="size-3 text-rose-500" />
                      Render-blocking scripts
                    </span>
                    <div className="text-xl font-bold text-ink dark:text-white">
                      {performance.renderBlockingScriptsCount !== undefined ? performance.renderBlockingScriptsCount : 'Not measured'}
                    </div>
                    <p className="text-[13px] text-graphite-800 dark:text-graphite-400">Synchronous scripts lacking async/defer.</p>
                  </div>

                  <div className="rounded-[14px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22] p-4 space-y-1">
                    <span className="text-[13px] text-graphite-800 dark:text-graphite-400 flex items-center gap-1">
                      <ImageIcon className="size-3 text-emerald-500" />
                      Asset delivery
                    </span>
                    <div className="text-sm font-bold text-ink dark:text-white truncate pt-1">
                      {performance.usesModernImageFormats !== undefined
                        ? (performance.usesModernImageFormats
                            ? 'WebP / AVIF'
                            : (typeof performance.heavyAssetCount === 'number'
                                ? `${performance.heavyAssetCount} legacy formats`
                                : 'Legacy formats'))
                        : 'Not measured'}
                    </div>
                    <p className="text-[13px] text-graphite-800 dark:text-graphite-400">Next-gen media compression rating.</p>
                  </div>
                </div>

                {performance.opportunities && performance.opportunities.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <span className="text-[13px] font-bold text-graphite-800 dark:text-graphite-400 block">
                      Ways to speed up the page
                    </span>
                    <div className="grid gap-2 sm:grid-cols-2 text-[13px]">
                      {performance.opportunities.map((opp, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 p-3 rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6]/60 dark:bg-[#1a1b22]">
                          <span className="font-medium text-ink dark:text-white">{opp.title}</span>
                          <span className="text-[13px] font-bold text-violet shrink-0">{opp.savingEstimate}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Web Analytics & Conversion Tracking (CardCarousel) */}
          <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-4">
            <CardCarousel
              label={
                <div className="flex items-center gap-2">
                  <BarChart3 className="size-4 text-violet" />
                  <span className="font-display text-sm font-bold text-ink dark:text-white">
                    Analytics and tracking
                  </span>
                </div>
              }
              ariaLabel="Analytics and tracking"
              action={
                <span className="text-[13px] text-graphite-600 dark:text-graphite-400">
                  Verified on-page tags
                </span>
              }
              cardClass="w-[85%] sm:w-[320px]"
            >
              {/* Card 1: GA4 */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">Google Analytics 4 (GA4)</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      analyticsSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : analyticsSignals.hasGa4
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                    }`}>
                      {analyticsSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : analyticsSignals.hasGa4 ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <AlertTriangle className="size-2.5" />
                      )}
                      <span>
                        {analyticsSignals === undefined
                          ? 'Not measured'
                          : analyticsSignals.hasGa4
                          ? 'Installed'
                          : 'Missing tag'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Traffic &amp; pageview analytics</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {analyticsSignals === undefined
                      ? 'Analytics signals were not evaluated for this crawl run.'
                      : analyticsSignals.detectedTrackingId
                      ? `Active ID: ${analyticsSignals.detectedTrackingId}`
                      : analyticsSignals.hasGa4
                      ? 'Google gtag.js script detected in page head'
                      : 'No GA4 measurement code detected. Add gtag.js to record visitor metrics.'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  {analyticsSignals === undefined
                    ? 'Telemetry not evaluated'
                    : analyticsSignals.hasGa4
                    ? 'Found on the page'
                    : 'Recommended for user telemetry'}
                </div>
              </div>

              {/* Card 2: GTM */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">Google Tag Manager (GTM)</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      analyticsSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : analyticsSignals.hasGtm
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                    }`}>
                      {analyticsSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : analyticsSignals.hasGtm ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <Info className="size-2.5" />
                      )}
                      <span>
                        {analyticsSignals === undefined
                          ? 'Not measured'
                          : analyticsSignals.hasGtm
                          ? 'Installed'
                          : 'Not used'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Central tag container</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {analyticsSignals === undefined
                      ? 'Tag container evaluation was not performed in this crawl run.'
                      : analyticsSignals.hasGtm
                      ? 'GTM container script active on page'
                      : 'Optional if GA4 is loaded directly via script'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  Tag container status
                </div>
              </div>

              {/* Card 3: Meta Pixel */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">Meta / Facebook Pixel</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      analyticsSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : analyticsSignals.hasMetaPixel
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                    }`}>
                      {analyticsSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : analyticsSignals.hasMetaPixel ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <Info className="size-2.5" />
                      )}
                      <span>
                        {analyticsSignals === undefined
                          ? 'Not measured'
                          : analyticsSignals.hasMetaPixel
                          ? 'Detected'
                          : 'Not used'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Paid social ad retargeting</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {analyticsSignals === undefined
                      ? 'Ad pixel signals were not evaluated for this crawl run.'
                      : analyticsSignals.hasMetaPixel
                      ? 'fbq tracking script initialized'
                      : 'No Meta tracking snippet discovered'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  Ad retargeting status
                </div>
              </div>

              {/* Card 4: Lead Capture Forms */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">Lead capture forms</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      analyticsSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : analyticsSignals.hasLeadForm
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                    }`}>
                      {analyticsSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : analyticsSignals.hasLeadForm ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <AlertTriangle className="size-2.5" />
                      )}
                      <span>
                        {analyticsSignals === undefined
                          ? 'Not measured'
                          : analyticsSignals.hasLeadForm
                          ? 'Active form'
                          : 'No form'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Customer inquiry collection</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {analyticsSignals === undefined
                      ? 'Form detection was not evaluated for this crawl run.'
                      : analyticsSignals.hasLeadForm
                      ? 'Interactive lead capture form detected'
                      : 'No input form detected on this landing page'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  Lead funnel telemetry
                </div>
              </div>

              {/* Card 5: Phone Links */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">Click-to-call link (tel:)</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      analyticsSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : analyticsSignals.hasPhoneLink
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                    }`}>
                      {analyticsSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : analyticsSignals.hasPhoneLink ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <Info className="size-2.5" />
                      )}
                      <span>
                        {analyticsSignals === undefined
                          ? 'Not measured'
                          : analyticsSignals.hasPhoneLink
                          ? 'Active'
                          : 'Not present'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Mobile customer dialer</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {analyticsSignals === undefined
                      ? 'Telephone dialer links were not evaluated in this crawl run.'
                      : analyticsSignals.hasPhoneLink
                      ? 'Direct telephone dialer link available'
                      : 'Recommended for local businesses and immediate phone leads'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  Direct call conversion
                </div>
              </div>
            </CardCarousel>
          </section>

          {/* Local SEO Readiness (CardCarousel) */}
          <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-4">
            <CardCarousel
              label={
                <div className="flex items-center gap-2">
                  <MapPin className="size-4 text-emerald-600" />
                  <span className="font-display text-sm font-bold text-ink dark:text-white">
                    Local SEO &amp; Google Maps
                  </span>
                </div>
              }
              ariaLabel="Local SEO &amp; Google Maps"
              action={
                <span className="text-[13px] text-graphite-600 dark:text-graphite-400">
                  On-page verification
                </span>
              }
              cardClass="w-[85%] sm:w-[320px]"
            >
              {/* Card 1: LocalBusiness Schema */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">LocalBusiness schema (JSON-LD)</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      localSeoSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : localSeoSignals.hasLocalBusinessSchema
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                    }`}>
                      {localSeoSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : localSeoSignals.hasLocalBusinessSchema ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <AlertTriangle className="size-2.5" />
                      )}
                      <span>
                        {localSeoSignals === undefined
                          ? 'Not measured'
                          : localSeoSignals.hasLocalBusinessSchema
                          ? 'Schema verified'
                          : 'Missing schema'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Structured business entity</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {localSeoSignals === undefined
                      ? 'LocalBusiness schema was not evaluated for this crawl run.'
                      : localSeoSignals.hasLocalBusinessSchema
                      ? `Configured: ${localSeoSignals.businessName || 'LocalBusiness entity active'}`
                      : 'Add LocalBusiness structured data declaring address and opening hours for Google Maps.'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  Map pack ranking factor
                </div>
              </div>

              {/* Card 2: Google Maps Embed / Link */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">Google Maps integration</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      localSeoSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : localSeoSignals.hasGoogleMapsLink
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                    }`}>
                      {localSeoSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : localSeoSignals.hasGoogleMapsLink ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <Info className="size-2.5" />
                      )}
                      <span>
                        {localSeoSignals === undefined
                          ? 'Not measured'
                          : localSeoSignals.hasGoogleMapsLink
                          ? 'Map linked'
                          : 'No link'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Directions &amp; map link</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {localSeoSignals === undefined
                      ? 'Maps integrations were not evaluated in this crawl run.'
                      : localSeoSignals.hasGoogleMapsLink
                      ? 'Google Maps link or embed discovered'
                      : 'Linking to your Google Business Profile assists customers seeking directions.'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  Customer direction signal
                </div>
              </div>

              {/* Card 3: Physical Address (NAP Consistency) */}
              <div className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#1a1b22] p-4 flex flex-col justify-between h-full space-y-3 transition-all duration-200">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink dark:text-white text-[13px]">Physical address (NAP consistency)</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-bold shrink-0 ${
                      localSeoSignals === undefined
                        ? 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                        : localSeoSignals.hasAddressSignal
                        ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-400'
                    }`}>
                      {localSeoSignals === undefined ? (
                        <Info className="size-2.5" />
                      ) : localSeoSignals.hasAddressSignal ? (
                        <CheckCircle2 className="size-2.5" />
                      ) : (
                        <Info className="size-2.5" />
                      )}
                      <span>
                        {localSeoSignals === undefined
                          ? 'Not measured'
                          : localSeoSignals.hasAddressSignal
                          ? 'Address found'
                          : 'No address'}
                      </span>
                    </span>
                  </div>
                  <p className="text-[13px] text-graphite-600 dark:text-graphite-400">Name, address &amp; zip</p>
                  <div className="text-[13px] text-graphite-800 dark:text-graphite-200 bg-white dark:bg-[#121317] p-2.5 rounded-[8px] border border-graphite-100 dark:border-graphite-800">
                    {localSeoSignals === undefined
                      ? 'Address signals were not evaluated for this crawl run.'
                      : localSeoSignals.hasAddressSignal
                      ? 'Physical location signals verified on-page'
                      : 'Ensure your physical street address matches your Google Business Profile exactly.'}
                  </div>
                </div>
                <div className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-2 border-t border-graphite-200/60 dark:border-graphite-700/60">
                  Local authority verification
                </div>
              </div>
            </CardCarousel>
          </section>

          {/* Code for your site */}
          <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-100 dark:border-graphite-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Code2 className="size-4 text-violet" />
                <h3 className="font-display text-base font-bold text-ink dark:text-white">
                  Code for your site
                </h3>
                <span className="rounded-full bg-violet/10 border border-violet/20 px-2.5 py-0.5 text-[13px] font-bold text-violet">
                  {detectedStack?.cms || 'Detected stack'}
                </span>
              </div>
              <p className="text-[13px] text-graphite-800 dark:text-graphite-400">
                Ready-to-deploy code snippets eliminating mobile CLS and optimizing indexability.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const codeToCopy =
                  activeCodeTab === 'nextjs'
                    ? effectivePatches?.nextJsMetadata
                    : activeCodeTab === 'wordpress'
                    ? effectivePatches?.wordPressPhp
                    : activeCodeTab === 'shopify'
                    ? effectivePatches?.shopifyLiquid
                    : activeCodeTab === 'astro'
                    ? effectivePatches?.astroSeo
                    : activeCodeTab === 'schema'
                    ? effectivePatches?.schemaJsonLd
                    : activeCodeTab === 'robots'
                    ? effectivePatches?.geoRobotsBlock
                    : activeCodeTab === 'faq'
                    ? effectivePatches?.aeoFaqSchema
                    : effectivePatches?.htmlHeadBlock;
                if (codeToCopy) {
                  handleCopy(codeToCopy, `patch-${activeCodeTab}`);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white px-4 py-2 text-[13px] font-semibold text-white dark:text-ink hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
            >
              {copiedKey === `patch-${activeCodeTab}` ? (
                <>
                  <Check className="size-3.5 text-emerald-400 dark:text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  <span>Copy active patch</span>
                </>
              )}
            </button>
          </div>

          {/* Framework Tab Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-graphite-100 dark:border-graphite-800">
            {([
              { id: 'nextjs', label: 'Next.js App Router', icon: Code2, match: detectedStack?.cms === 'Next.js' },
              { id: 'wordpress', label: 'WordPress / PHP', icon: FileCode, match: detectedStack?.cms === 'WordPress' },
              { id: 'shopify', label: 'Shopify Liquid', icon: Globe, match: detectedStack?.cms === 'Shopify' },
              { id: 'astro', label: 'Astro layout', icon: FileCode, match: detectedStack?.cms === 'Astro' },
              { id: 'schema', label: 'JSON-LD Schema', icon: Layers, match: false },
              { id: 'robots', label: 'robots.txt Configuration', icon: Terminal, match: false },
              { id: 'faq', label: 'Visible FAQ schema', icon: FileQuestion, match: false },
              { id: 'html', label: 'Standard HTML', icon: Code2, match: false },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeCodeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCodeTab(tab.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-[48px] px-3.5 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-ink dark:bg-white text-white dark:text-ink shadow-sm'
                      : 'text-graphite-800 dark:text-graphite-300 hover:text-ink dark:hover:text-white hover:bg-graphite-100 dark:hover:bg-[#252631]'
                  }`}
                >
                  <Icon className="size-3.5" />
                  <span>{tab.label}</span>
                  {tab.match && <span className={`size-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-emerald-500'}`} />}
                </button>
              );
            })}
          </div>

          {/* Target File Instruction & Monospaced Code Viewer */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between text-[13px] text-graphite-800 dark:text-graphite-400 px-1 gap-2">
              <span className="flex items-center gap-1.5">
                <span className="font-semibold text-ink dark:text-white">Target file:</span>
                <code className="bg-[#f4f4f6] dark:bg-[#22232c] px-2 py-0.5 rounded text-violet font-bold">
                  {activeCodeTab === 'nextjs'
                    ? 'src/app/layout.tsx (or src/app/[slug]/page.tsx)'
                    : activeCodeTab === 'wordpress'
                    ? 'wp-content/themes/your-theme/functions.php'
                    : activeCodeTab === 'shopify'
                    ? 'layout/theme.liquid (inside <head>)'
                    : activeCodeTab === 'astro'
                    ? 'src/layouts/Layout.astro'
                    : activeCodeTab === 'schema'
                    ? 'Insert inside <head> on root template'
                    : activeCodeTab === 'robots'
                    ? 'public/robots.txt (Web Server Root)'
                    : activeCodeTab === 'faq'
                    ? 'Insert inside <head> matching visible Q&A'
                    : 'index.html (inside <head>)'}
                </code>
              </span>
              <span className="text-[13px]">
                Auto-configured for {cleanDomain}
              </span>
            </div>

            <div className="relative rounded-[16px] border border-graphite-800 bg-[#0d0e12] p-4 text-gray-100 shadow-md">
              <pre className="text-[13px] font-mono overflow-x-auto max-h-[360px] leading-relaxed select-all">
                {activeCodeTab === 'nextjs'
                  ? effectivePatches?.nextJsMetadata
                  : activeCodeTab === 'wordpress'
                  ? effectivePatches?.wordPressPhp
                  : activeCodeTab === 'shopify'
                  ? effectivePatches?.shopifyLiquid
                  : activeCodeTab === 'astro'
                  ? effectivePatches?.astroSeo
                  : activeCodeTab === 'schema'
                  ? effectivePatches?.schemaJsonLd
                  : activeCodeTab === 'robots'
                  ? effectivePatches?.geoRobotsBlock
                  : activeCodeTab === 'faq'
                  ? effectivePatches?.aeoFaqSchema
                  : effectivePatches?.htmlHeadBlock}
              </pre>
            </div>
          </div>
        </section>
      </div>
    )}

      {/* =========================================================================
          TAB 5: COMPETITOR ANALYSIS & BENCHMARK INTELLIGENCE
          ========================================================================= */}
      {activeMainTab === 'competitor' && (
        <div
          role="tabpanel"
          id="panel-competitor"
          aria-labelledby="tab-competitor"
          className="space-y-6 tab-panel-enter"
        >
          {!isDeepCrawl ? (
            /* 1. DEEP CRAWL GATE FOR FREE AUDITS */
            <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-6 sm:p-10 shadow-sm text-center relative overflow-hidden">
              <div className="relative z-10 max-w-[640px] mx-auto space-y-5">
                <div className="inline-flex size-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-8 ring-amber-500/5 mx-auto">
                  <Lock className="size-7" />
                </div>

                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80">
                    <Lock className="size-3" />
                    Included in the deep crawl
                  </span>
                  <h3 className="font-sans text-xl sm:text-2xl font-bold text-ink dark:text-white tracking-tight">
                    Compare with a competitor
                  </h3>
                  <p className="text-sm text-graphite-700 dark:text-graphite-300 leading-relaxed">
                    See how <strong className="text-ink dark:text-white">{cleanDomain}</strong> scores against another website, and what to change first.
                  </p>
                </div>

                {/* Features Unlocked Grid */}
                <div className="grid gap-3 sm:grid-cols-2 text-left pt-2 pb-2 text-[13px]">
                  <div className="flex items-start gap-2.5 rounded-[14px] bg-[#f4f4f6]/70 dark:bg-[#1a1b22] p-3.5 border border-graphite-100 dark:border-graphite-800">
                    <Activity className="size-4 text-violet shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <strong className="text-ink dark:text-white block font-semibold">Score and speed</strong>
                      <span className="text-graphite-600 dark:text-graphite-400 text-[13px] leading-relaxed">
                        Overall score and estimated loading time, side by side
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 rounded-[14px] bg-[#f4f4f6]/70 dark:bg-[#1a1b22] p-3.5 border border-graphite-100 dark:border-graphite-800">
                    <Bot className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <strong className="text-ink dark:text-white block font-semibold">Structured data</strong>
                      <span className="text-graphite-600 dark:text-graphite-400 text-[13px] leading-relaxed">
                        How much structured data each site gives search engines
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 rounded-[14px] bg-[#f4f4f6]/70 dark:bg-[#1a1b22] p-3.5 border border-graphite-100 dark:border-graphite-800">
                    <CheckCircle2 className="size-4 text-blue-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <strong className="text-ink dark:text-white block font-semibold">What to change first</strong>
                      <span className="text-graphite-600 dark:text-graphite-400 text-[13px] leading-relaxed">
                        Where they are ahead and what to change first
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 rounded-[14px] bg-[#f4f4f6]/70 dark:bg-[#1a1b22] p-3.5 border border-graphite-100 dark:border-graphite-800">
                    <Layers className="size-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <strong className="text-ink dark:text-white block font-semibold">Up to 50 pages checked</strong>
                      <span className="text-graphite-600 dark:text-graphite-400 text-[13px] leading-relaxed">
                        Orphan pages, redirect loops and broken links across your site
                      </span>
                    </div>
                  </div>
                </div>

                {/* Call to Actions */}
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Link
                    href={`/app/audit?target=${encodeURIComponent(targetUrl || cleanDomain)}&mode=full`}
                    className="inline-flex items-center justify-center gap-2 rounded-[48px] bg-ink dark:bg-white px-6 py-3 text-[13px] font-semibold text-white dark:text-ink hover:opacity-90 transition-all shadow-sm w-full sm:w-auto cursor-pointer"
                  >
                    <Zap className="size-3.5 fill-current" />
                    <span suppressHydrationWarning>Run deep crawl ({fullPriceFormatted} in USDT)</span>
                  </Link>

                  <Link
                    href="/example"
                    className="inline-flex items-center justify-center gap-2 rounded-[48px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#1a1b22] px-5 py-3 text-[13px] font-medium text-ink dark:text-white hover:bg-graphite-100 dark:hover:bg-[#252631] transition-colors w-full sm:w-auto cursor-pointer"
                  >
                    <Swords className="size-3.5 text-blue-500" />
                    <span>See sample report</span>
                  </Link>
                </div>

                <p className="text-[13px] text-graphite-600 dark:text-graphite-400 pt-1">
                  One payment in USDT on Celo. No subscription.
                </p>
              </div>
            </section>
          ) : (
            /* 2. UNLOCKED COMPETITOR INTELLIGENCE (UN-NESTED SIBLING CARDS) */
            <>
              {/* Card 1: Search & Benchmark Control Center */}
              <section className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-100 dark:border-graphite-800 pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="size-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                        <Swords className="size-5" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-ink dark:text-white">
                          Compare with a competitor
                        </h3>
                        <p className="text-[13px] text-graphite-600 dark:text-graphite-400">
                          Compare your score, speed and structured data with another website.
                        </p>
                      </div>
                    </div>
                  </div>
                  {comparison ? (
                    <span className="rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3 py-1 text-[13px] font-bold text-blue-700 dark:text-blue-300">
                      Compared with {comparison.competitor.url}
                    </span>
                  ) : (
                    <span className="rounded-full bg-graphite-100 dark:bg-graphite-800 border border-graphite-200 dark:border-graphite-700 px-3 py-1 text-[13px] font-semibold text-graphite-600 dark:text-graphite-300">
                      No competitor chosen
                    </span>
                  )}
                </div>

                <form onSubmit={handleRunCompetitor} className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Globe className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 size-4 text-graphite-600 dark:text-graphite-400" />
                      <input
                        id="competitor-domain-input"
                        type="text"
                        aria-label="Competitor website"
                        value={competitorUrl}
                        onChange={(e) => setCompetitorUrl(e.target.value)}
                        placeholder="competitor.com"
                        className="w-full rounded-[48px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6] dark:bg-[#1a1b22] pl-10 pr-4 py-2.5 text-[13px] text-ink dark:text-white placeholder:text-graphite-400 focus:outline-none focus:ring-1 focus:ring-ink dark:focus:ring-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={compLoading}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[48px] bg-ink dark:bg-white px-5 py-2.5 text-[13px] font-semibold text-white dark:text-ink hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer shrink-0 shadow-xs"
                    >
                      {compLoading ? (
                        <>
                          <Activity className="size-3.5 animate-spin" />
                          <span>Checking...</span>
                        </>
                      ) : (
                        <>
                          <Swords className="size-3.5" />
                          <span>Run comparison</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Quick Rival Suggestions */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] pt-1">
                    <span className="text-graphite-600 dark:text-graphite-400">Try:</span>
                    {['ahrefs.com', 'semrush.com', 'moz.com'].map((rival) => (
                      <button
                        key={rival}
                        type="button"
                        onClick={() => setCompetitorUrl(rival)}
                        className="rounded-full border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#1a1b22] px-2.5 py-0.5 text-graphite-700 dark:text-graphite-300 hover:text-blue-500 hover:border-blue-400 transition-all cursor-pointer"
                      >
                        {rival}
                      </button>
                    ))}
                  </div>
                </form>

                {compError && (
                  <div className="rounded-[12px] border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3 text-[13px] text-rose-700 dark:text-rose-400">
                    {compError}
                  </div>
                )}
              </section>

              {/* Card 2: Head-to-Head Metric Summary Cards (when comparison active) */}
              {comparison && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-4 sm:p-5 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-ink dark:text-white">{cleanDomain}</span>
                      <span className="rounded-full bg-violet/10 text-violet px-2.5 py-0.5 text-[13px] font-bold">Your site</span>
                    </div>
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="text-graphite-600 dark:text-graphite-400">Health score</span>
                      <strong className="text-ink dark:text-white">
                        {typeof comparison.target.score === 'number' ? `${comparison.target.score}/100` : '—'}
                      </strong>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[13px] pt-2 border-t border-graphite-200/50 dark:border-graphite-700/50">
                      <div>
                        <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Estimated loading time</span>
                        <strong className="text-ink dark:text-white">
                          {typeof comparison.target.lcpSeconds === 'number' ? `${comparison.target.lcpSeconds}s` : '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Structured schemas</span>
                        <strong className="text-ink dark:text-white">
                          {typeof comparison.target.schemaCount === 'number' ? `${comparison.target.schemaCount}` : '—'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[20px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-4 sm:p-5 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-ink dark:text-white">{comparison.competitor.url}</span>
                      <span className="rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 text-[13px] font-bold">Competitor</span>
                    </div>
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="text-graphite-600 dark:text-graphite-400">Health score</span>
                      <strong className="text-ink dark:text-white">
                        {typeof comparison.competitor.score === 'number' ? `${comparison.competitor.score}/100` : '—'}
                      </strong>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[13px] pt-2 border-t border-graphite-200/50 dark:border-graphite-700/50">
                      <div>
                        <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Estimated loading time</span>
                        <strong className="text-ink dark:text-white">
                          {typeof comparison.competitor.lcpSeconds === 'number' ? `${comparison.competitor.lcpSeconds}s` : '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">Structured schemas</span>
                        <strong className="text-ink dark:text-white">
                          {typeof comparison.competitor.schemaCount === 'number' ? `${comparison.competitor.schemaCount}` : '—'}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Card 3: Standalone Un-nested Performance & Benchmark Graph */}
              <OverviewAuditGraph
                report={report || null}
                comparison={comparison || null}
                auditedDomain={cleanDomain}
                competitorDomain={comparison?.competitor?.url}
              />

              {/* Card 4: Strategic Playbook (when comparison active) */}
              {comparison && (
                <div className="grid gap-3 sm:grid-cols-2 text-[13px]">
                  <div className="rounded-[20px] border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-5 space-y-2.5 shadow-xs">
                    <span className="font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                      <TrendingDown className="size-3.5" />
                      <span>Where they are ahead</span>
                    </span>
                    <ul className="space-y-1.5 text-graphite-800 dark:text-graphite-300 text-[13px]">
                      {comparison.whyTheyAreWinning.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-rose-500 mt-0.5">&bull;</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-[20px] border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-5 space-y-2.5 shadow-xs">
                    <span className="font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="size-3.5" />
                      <span>What to change first</span>
                    </span>
                    <ul className="space-y-1.5 text-graphite-800 dark:text-graphite-300 text-[13px]">
                      {(comparison.threeStepsToBeatThem || []).map((step, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">{idx + 1}.</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

    {/* =========================================================================
        AUDIT TRANSPARENCY & DATA BOUNDARIES
        ========================================================================= */}
    <section className="rounded-[16px] border border-graphite-100 dark:border-graphite-800 bg-[#fafafb] dark:bg-[#16171d] p-4 text-[13px] space-y-2">
      <div className="flex items-center gap-2 font-semibold text-ink dark:text-white">
        <Info className="size-4 text-violet" />
        <span>What this audit covers</span>
      </div>
      <p className="text-graphite-600 dark:text-graphite-400 leading-relaxed">
        {isMultiPage
          ? `This audit covers ${pagesChecked} ${pagesChecked === 1 ? 'page' : 'pages'}.`
          : 'This audit covers one page. A deep crawl checks up to 50 pages and finds orphan pages and broken links across the site.'}{' '}
        Loading times are estimates. Anything we could not measure is marked instead of guessed.
      </p>
      {notChecked && notChecked.length > 0 && (
        <div className="pt-2 border-t border-graphite-100 dark:border-graphite-800 space-y-1.5">
          <span className="font-semibold text-graphite-700 dark:text-graphite-300 block text-[13px]">
            Not checked in this audit ({notChecked.length})
          </span>
          <div className="flex flex-wrap gap-1.5">
            {notChecked.map((nc, idx) => (
              <span
                key={idx}
                className="rounded-full bg-graphite-200/60 dark:bg-graphite-800 px-2 py-0.5 text-[13px] text-graphite-600 dark:text-graphite-400"
              >
                {nc}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>

    {/* =========================================================================
        RIGHT-SIDE "HOW TO FIX" DRAWER (ACCESSIBLE DIALOG)
        ========================================================================= */}
    {isDrawerOpen && drawerItem && (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="fixed inset-0 z-50 overflow-hidden"
      >
        {/* Backdrop */}
        <div
          onClick={closeDrawer}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300"
          aria-hidden="true"
        />

        {/* Drawer Panel */}
        <div className="fixed inset-y-0 right-0 max-w-full flex pl-4 sm:pl-10">
          <div className="w-screen max-w-md sm:max-w-lg bg-white dark:bg-[#16171d] border-l border-graphite-200 dark:border-graphite-800 shadow-2xl flex flex-col justify-between overflow-hidden transition-transform duration-300 ease-out transform translate-x-0">
            {/* Header */}
            <div className="p-5 sm:p-6 border-b border-graphite-100 dark:border-graphite-800 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet/10 text-violet border border-violet/20 px-2.5 py-0.5 text-[13px] font-bold">
                    How to fix
                  </span>
                  <h3 id="drawer-title" className="font-display text-lg font-bold text-ink dark:text-white leading-snug">
                    {drawerItem.title}
                  </h3>
                </div>
                <button
                  ref={drawerCloseBtnRef}
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close dialog"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#1a1b22] text-graphite-600 dark:text-graphite-400 hover:text-ink dark:hover:text-white cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {drawerItem.severity && (
                  <span className={`rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${drawerItem.severity === 'Critical' ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/60' : drawerItem.severity === 'Warning' ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/60' : 'bg-violet/10 text-violet border-violet/20'}`}>
                    {drawerItem.severity}
                  </span>
                )}
              </div>
            </div>

            {/* Scrollable Body: Observed vs Expected, Steps, Code */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
              <div className="space-y-3">
                <h4 className="font-display text-[13px] font-bold text-graphite-700 dark:text-graphite-300">
                  What we found
                </h4>
                <div className="space-y-2 text-[13px]">
                  <div className="rounded-xl p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 space-y-1">
                    <span className="font-bold text-rose-700 dark:text-rose-400 text-[13px] block">
                      On your page
                    </span>
                    <p className="text-graphite-700 dark:text-graphite-300 leading-relaxed text-[13px] break-words">
                      {drawerItem.observed || 'Issue detected in page structure or crawl response.'}
                    </p>
                  </div>
                  <div className="rounded-xl p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-1">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 text-[13px] block">
                      What it should be
                    </span>
                    <p className="text-graphite-700 dark:text-graphite-300 leading-relaxed">
                      {drawerItem.expected || 'Conform to search engine and modern web standard guidelines.'}
                    </p>
                  </div>
                </div>
              </div>

              {drawerItem.actionSteps && drawerItem.actionSteps.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-display text-[13px] font-bold text-graphite-700 dark:text-graphite-300">
                    How to fix it
                  </h4>
                  <ol className="space-y-2">
                    {drawerItem.actionSteps.map((step, sIdx) => (
                      <li key={sIdx} className="flex items-start gap-2.5 text-[13px] text-graphite-700 dark:text-graphite-300">
                        <span className="size-5 rounded-full bg-violet/10 text-violet text-[13px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {sIdx + 1}
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {drawerItem.codeSnippet && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-[13px] font-bold text-graphite-700 dark:text-graphite-300">
                      Code to paste
                    </h4>
                    <button
                      type="button"
                      onClick={() => handleCopy(drawerItem.codeSnippet || '', 'drawer-code')}
                      className="inline-flex items-center gap-1 text-[13px] text-violet font-semibold hover:underline cursor-pointer"
                    >
                      {copiedKey === 'drawer-code' ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
                      <span>{copiedKey === 'drawer-code' ? 'Copied' : 'Copy code'}</span>
                    </button>
                  </div>
                  <div className="relative rounded-xl border border-graphite-200 dark:border-graphite-800 bg-[#121317] p-3 text-white font-mono text-[13px] overflow-x-auto max-h-60">
                    <pre className="whitespace-pre-wrap break-all">{drawerItem.codeSnippet}</pre>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-5 border-t border-graphite-100 dark:border-graphite-800 bg-[#fafafc] dark:bg-[#121317] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={closeDrawer}
                className="rounded-[48px] border border-graphite-200 dark:border-graphite-700 px-5 py-2.5 text-[13px] font-semibold text-graphite-700 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800 cursor-pointer"
              >
                Close
              </button>
              {drawerItem.codeSnippet && (
                <button
                  type="button"
                  onClick={() => handleCopy(drawerItem.codeSnippet || '', 'drawer-code')}
                  className="inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-5 py-2.5 text-[13px] font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-sm"
                >
                  {copiedKey === 'drawer-code' ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                  <span>{copiedKey === 'drawer-code' ? 'Code copied' : 'Copy solution'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )}
    </div>
  );
}
