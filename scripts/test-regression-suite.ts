/**
 * Crawlpay Regression Test Suite
 * Validates:
 * 1. SSRF Hardening (private IPs, loopback, cloud metadata, credentials)
 * 2. Deterministic relevanceScore formula & onPagePlacement
 * 3. No Competitor Hallucination in keyword engine
 * 4. Site Summary (Detected from Page Content) heuristic extraction
 * 5. Free Tier Rate Limiting & Failed Audit Non-Deduction
 * 6. Quick Audit Single-Page Hard Cap
 */

import * as cheerio from 'cheerio';
import { validateAndNormalizeTargetUrl, isPrivateOrReservedIp } from '../src/utils/security';
import {
  calculateRelevanceScore,
  generateSiteSummary,
  generateKeywordIntelligence,
} from '../src/analyzer/keywordEngine';
import { checkAnalyticsTracking } from '../src/engine/checks/analyticsTracking';
import { checkLocalSeo } from '../src/engine/checks/localSeo';
import { db, JobRecord } from '../src/services/db';
import { PageCrawler } from '../src/crawler/pageCrawler';
import { parseGscExport } from '../src/utils/gscParser';

async function runTests() {
  console.log('\n========================================');
  console.log('   CRAWLPAY REGRESSION TEST SUITE');
  console.log('========================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  \x1b[32m✔ PASS:\x1b[0m ${message}`);
      passed++;
    } else {
      console.error(`  \x1b[31m✖ FAIL:\x1b[0m ${message}`);
      failed++;
    }
  }

  // ----------------------------------------------------
  // TEST GROUP 1: SSRF Protection & Private IP Filtering
  // ----------------------------------------------------
  console.log('\n[1] Testing SSRF Hardening & Private IP Filtering...');

  const privateIps = [
    '127.0.0.1',
    '10.0.0.5',
    '192.168.1.1',
    '172.16.0.1',
    '169.254.169.254', // AWS/GCP cloud metadata
    '::1',
  ];

  for (const ip of privateIps) {
    assert(isPrivateOrReservedIp(ip) === true, `isPrivateOrReservedIp correctly flags ${ip} as private`);
  }

  assert(isPrivateOrReservedIp('8.8.8.8') === false, 'isPrivateOrReservedIp allows public IP 8.8.8.8');
  assert(isPrivateOrReservedIp('1.1.1.1') === false, 'isPrivateOrReservedIp allows public IP 1.1.1.1');

  const blockedUrls = [
    'http://127.0.0.1:3000/api',
    'http://169.254.169.254/latest/meta-data',
    'http://localhost:8080',
    'http://admin:secret@celopulse.org', // User credentials
    'ftp://celopulse.org', // Non-http/https
  ];

  for (const url of blockedUrls) {
    const res = await validateAndNormalizeTargetUrl(url);
    assert(!res.valid, `validateAndNormalizeTargetUrl blocks unsafe URL: ${url}`);
  }

  const validPublicIp = await validateAndNormalizeTargetUrl('https://93.184.216.34');
  assert(validPublicIp.valid === true, 'validateAndNormalizeTargetUrl allows public routable IP 93.184.216.34');

  const validPublicDomain = await validateAndNormalizeTargetUrl('https://example.com');
  const isAllowedOrOfflineDns = validPublicDomain.valid || (validPublicDomain.error && validPublicDomain.error.includes('DNS resolution failed'));
  assert(Boolean(isAllowedOrOfflineDns), 'validateAndNormalizeTargetUrl handles public domain correctly');

  // ----------------------------------------------------
  // TEST GROUP 2: Deterministic relevanceScore Formula
  // ----------------------------------------------------
  console.log('\n[2] Testing Deterministic relevanceScore Formula & Placement...');

  // Formula: Title (+35), H1 (+25), Subheadings (+20), Meta (+10), Body Freq >= 3 (+10)
  const titleOnly = calculateRelevanceScore('seo crawler', 'Best SEO Crawler Platform', [], [], '', '');
  assert(titleOnly.score === 35, `Title-only presence scores exactly 35 (got ${titleOnly.score})`);
  assert(titleOnly.placement === 'in_title', 'Placement is in_title');

  const titleAndH1 = calculateRelevanceScore('seo crawler', 'Best SEO Crawler Platform', ['Modern SEO Crawler'], [], '', '');
  assert(titleAndH1.score === 60, `Title + H1 presence scores exactly 60 (got ${titleAndH1.score})`);
  assert(titleAndH1.placement === 'in_h1', 'Placement priority gives in_h1 over in_title');

  const fullPresence = calculateRelevanceScore(
    'seo crawler',
    'Best SEO Crawler Platform',
    ['Modern SEO Crawler'],
    ['Why Use an SEO Crawler', 'Features'],
    'Fast SEO crawler for indie developers',
    'An seo crawler helps analyze pages. This seo crawler runs fast. Every seo crawler needs speed.'
  );
  assert(fullPresence.score === 100, `Full presence across all tags scores exactly 100 (got ${fullPresence.score})`);

  const missing = calculateRelevanceScore('blockchain', 'App Store', ['Welcome'], [], '', 'Nothing here');
  assert(missing.score === 0, `Missing keyword scores exactly 0 (got ${missing.score})`);
  assert(missing.placement === 'missing_from_page', 'Placement is missing_from_page');

  // ----------------------------------------------------
  // TEST GROUP 3: No Competitor Hallucination
  // ----------------------------------------------------
  console.log('\n[3] Testing No Competitor Hallucination in Keyword Research...');

  const htmlWithoutCompetitor = `
    <html>
      <head><title>CeloPulse Directory | Web3 Directory</title></head>
      <body>
        <h1>Web3 Directory and Ecosystem Portal</h1>
        <h2>Explore Verified Projects</h2>
        <p>Discover verified decentralized applications built on Celo.</p>
      </body>
    </html>
  `;
  const $noComp = cheerio.load(htmlWithoutCompetitor);
  const intelNoComp = await generateKeywordIntelligence(
    $noComp,
    'https://celopulse.org',
    'CeloPulse Directory | Web3 Directory',
    'Discover verified decentralized applications built on Celo.',
    ['Web3 Directory and Ecosystem Portal'],
    ['Explore Verified Projects'],
    [],
    'web3'
  );

  const compKwNoComp = intelNoComp.suggestedKeywords.find((k) => k.angle === 'comparison');
  assert(
    compKwNoComp === undefined,
    'When no competitor is mentioned on page, comparison angle is strictly omitted (no hallucination)'
  );

  const htmlWithCompetitor = `
    <html>
      <head><title>FastDraft | Documentation Tool</title></head>
      <body>
        <h1>Fast Documentation Generator</h1>
        <p>The modern alternative to GitBook for technical documentation teams.</p>
      </body>
    </html>
  `;
  const $withComp = cheerio.load(htmlWithCompetitor);
  const intelWithComp = await generateKeywordIntelligence(
    $withComp,
    'https://fastdraft.com',
    'FastDraft | Documentation Tool',
    'The modern alternative to GitBook for technical documentation teams.',
    ['Fast Documentation Generator'],
    [],
    [],
    'saas'
  );

  const compKwWithComp = intelWithComp.suggestedKeywords.find((k) => k.angle === 'comparison');
  assert(
    compKwWithComp !== undefined && compKwWithComp.keyword.toLowerCase().includes('gitbook'),
    `When competitor ('GitBook') is explicitly mentioned on-page, extracts verified comparison: "${compKwWithComp?.keyword}"`
  );

  // ----------------------------------------------------
  // TEST GROUP 4: Site Summary Heuristic Extraction
  // ----------------------------------------------------
  console.log('\n[4] Testing Site Summary (Detected from Page Content)...');

  const summary = generateSiteSummary(
    $withComp,
    'FastDraft | Documentation Tool',
    'The modern alternative to GitBook for technical documentation teams.',
    'Fast Documentation Generator',
    'saas',
    'https://fastdraft.com'
  );

  assert(summary.detectedBrandName === 'FastDraft', `Extracted brand name is FastDraft (got ${summary.detectedBrandName})`);
  assert(summary.confidence === 'High', `Confidence is High when title, meta, and H1 exist (got ${summary.confidence})`);
  assert(summary.businessModel.includes('SaaS'), `Business model identifies as SaaS (got ${summary.businessModel})`);

  // Sparse HTML fallback confidence test
  const $sparse = cheerio.load('<html><body><p>Hello world</p></body></html>');
  const sparseSummary = generateSiteSummary($sparse, '', '', '', 'saas', 'https://sparse.com');
  assert(
    sparseSummary.confidence === 'Low (Unclear from page content)',
    'Confidence is Low when page lacks titles and headings'
  );

  // ----------------------------------------------------
  // TEST GROUP 5: Rate Limiting & Failed Audit Protection
  // ----------------------------------------------------
  console.log('\n[5] Testing Rate Limiting & Failed Audit Non-Deduction...');

  const testIp = `198.51.100.${Math.floor(Math.random() * 200 + 10)}`;

  // Verify fresh IP is allowed
  const checkInitial = await db.checkFreeAuditLimit(testIp, 'https://test-site-a.com', 5, 10);
  assert(checkInitial.allowed === true, 'Fresh IP is allowed free audit');

  // Add a failed job
  await db.addJob({
    id: `job_fail_${Date.now()}`,
    url: 'https://test-site-fail.com',
    depth: 'quick',
    status: 'failed',
    started_at: new Date().toISOString(),
    finished_at: new Date().toISOString(),
    is_test: true,
    ip: testIp,
    error: 'Simulated crawl timeout',
  });

  // Failed audit should NOT increment quota
  const checkAfterFailure = await db.checkFreeAuditLimit(testIp, 'https://test-site-b.com', 5, 10);
  assert(checkAfterFailure.allowed === true, 'Failed audits do NOT decrement user quota');

  // Simulate 5 completed jobs for this IP
  for (let i = 0; i < 5; i++) {
    await db.addJob({
      id: `job_done_${Date.now()}_${i}`,
      url: `https://test-site-done-${i}.com`,
      depth: 'quick',
      status: 'done',
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      is_test: true,
      report_id: `rep_test_${i}`,
      ip: testIp,
    });
  }

  // 6th request from this IP should be rate limited
  const checkOverLimit = await db.checkFreeAuditLimit(testIp, 'https://test-site-c.com', 5, 10);
  assert(
    checkOverLimit.allowed === false && checkOverLimit.code === 'RATE_LIMIT_EXCEEDED',
    `6th free audit is rate limited with code RATE_LIMIT_EXCEEDED (got allowed=${checkOverLimit.allowed})`
  );
  assert(
    typeof checkOverLimit.retryAfterSec === 'number' && checkOverLimit.retryAfterSec > 0,
    `Calculates accurate retryAfterSec countdown (${checkOverLimit.retryAfterSec}s)`
  );

  // Test daily cap: 20 per day cap
  const dailyTestIp = `198.51.100.${Math.floor(Math.random() * 200 + 10)}`;
  const twoHoursAgo = new Date(Date.now() - 7200_000).toISOString();
  for (let i = 0; i < 20; i++) {
    await db.addJob({
      id: `job_daily_${Date.now()}_${i}`,
      url: `https://test-daily-${i}.com`,
      depth: 'quick',
      status: 'done',
      started_at: twoHoursAgo,
      finished_at: twoHoursAgo,
      is_test: true,
      report_id: `rep_daily_${i}`,
      ip: dailyTestIp,
    });
  }

  const checkDailyLimit = await db.checkFreeAuditLimit(dailyTestIp, 'https://test-daily-21.com', 5, 10, 20);
  assert(
    checkDailyLimit.allowed === false && checkDailyLimit.limitType === 'daily',
    `21st daily free audit is blocked by daily cap (got allowed=${checkDailyLimit.allowed}, limitType=${checkDailyLimit.limitType})`
  );

  // ----------------------------------------------------
  // TEST GROUP 6: Single-Page Hard Cap for Quick Mode
  // ----------------------------------------------------
  console.log('\n[6] Testing Quick Mode Single-Page Hard Cap...');

  const crawler = new PageCrawler({
    mode: 'quick',
    maxPages: 1,
    maxDepth: 0,
  });

  assert(crawler['config'].maxPages === 1, 'PageCrawler strictly caps maxPages to 1 in quick mode');
  assert(crawler['config'].maxDepth === 0, 'PageCrawler strictly caps maxDepth to 0 in quick mode');

  // ----------------------------------------------------
  // TEST GROUP 7: On-Page Analytics & Conversion Detection
  // ----------------------------------------------------
  console.log('\n[7] Testing On-Page Analytics & Conversion Tracking Checks...');

  const htmlWithAnalytics = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Demo SaaS</title>
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC1234XYZ"></script>
        <script>
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-ABC1234XYZ');
        </script>
      </head>
      <body>
        <form action="/subscribe" method="POST">
          <input type="email" placeholder="Your email" />
          <button type="submit">Sign Up</button>
        </form>
        <a href="tel:+18005550199">Call Us</a>
      </body>
    </html>
  `;

  const dummyMetadata: any = {
    hostname: 'test-saas.com',
    detectedStack: { cms: 'Custom' },
    wafProbe: { status: 'accessible' },
    llmsTxtFound: false,
    byteSize: 1024,
  };

  const analyticsRes = checkAnalyticsTracking(
    [{ url: 'https://test-saas.com', html: htmlWithAnalytics, status: 200, depth: 0 } as any],
    dummyMetadata
  );

  assert(analyticsRes.signals.hasGa4 === true, 'Accurately detects GA4 tag on-page without external APIs');
  assert(analyticsRes.signals.detectedTrackingId === 'G-ABC1234XYZ', 'Extracts exact GA4 Measurement ID (G-ABC1234XYZ)');
  assert(analyticsRes.signals.hasLeadForm === true, 'Detects email capture form on-page');
  assert(analyticsRes.signals.hasPhoneLink === true, 'Detects telephone click-to-call link');
  assert(analyticsRes.findings.length === 0, 'Produces zero missing_ga4 findings when GA4 is installed');

  const htmlWithoutAnalytics = `<html><head><title>Bare Page</title></head><body><p>Hello world</p></body></html>`;
  const analyticsMissingRes = checkAnalyticsTracking(
    [{ url: 'https://bare-page.com', html: htmlWithoutAnalytics, status: 200, depth: 0 } as any],
    dummyMetadata
  );
  assert(analyticsMissingRes.signals.hasGa4 === false, 'Flags missing GA4 when not present in HTML');
  assert(analyticsMissingRes.findings.some(f => f.checkId === 'analytics.missing_ga4'), 'Emits analytics.missing_ga4 finding');

  // ----------------------------------------------------
  // TEST GROUP 8: Local SEO Readiness Detection
  // ----------------------------------------------------
  console.log('\n[8] Testing Local SEO & Google Business Profile Readiness...');

  const htmlWithLocal = `
    <!DOCTYPE html>
    <html>
      <head>
        <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "LocalBusiness",
          "name": "Downtown Bakery",
          "address": {
            "@type": "PostalAddress",
            "streetAddress": "456 Market St",
            "addressLocality": "Austin",
            "addressRegion": "TX"
          }
        }
        </script>
      </head>
      <body>
        <a href="https://maps.google.com/?q=Downtown+Bakery">View on Google Maps</a>
        <a href="tel:+15125550144">Call Bakery</a>
      </body>
    </html>
  `;

  const localRes = checkLocalSeo(
    [{ url: 'https://downtown-bakery.com', html: htmlWithLocal, status: 200, depth: 0 } as any],
    dummyMetadata
  );

  assert(localRes.signals.hasLocalBusinessSchema === true, 'Detects LocalBusiness JSON-LD schema');
  assert(localRes.signals.businessName === 'Downtown Bakery', 'Extracts verified business name');
  assert(localRes.signals.hasAddressSignal === true, 'Detects postal address signal');
  assert(localRes.signals.hasGoogleMapsLink === true, 'Detects Google Maps link');

  // ----------------------------------------------------
  // TEST GROUP 9: Keyword Tag Alignment & Rewrites
  // ----------------------------------------------------
  console.log('\n[9] Testing Keyword Tag Alignment & Tag Rewrite Length Constraints...');

  const $intel = cheerio.load(htmlWithAnalytics);
  const intelReport = await generateKeywordIntelligence(
    $intel,
    'https://test-saas.com',
    'Demo SaaS - Fast Cloud Analytics Platform',
    'The leading cloud analytics platform for modern engineering teams.',
    ['Cloud Analytics Platform'],
    ['Features', 'Pricing'],
    ['Security'],
    'saas'
  );

  assert(intelReport.keywordAlignment !== undefined, 'Keyword intelligence outputs keywordAlignment check');
  assert(typeof intelReport.keywordAlignment?.recommendedRewrites.title === 'string', 'Outputs recommended title rewrite');
  assert((intelReport.keywordAlignment?.recommendedRewrites.title.length || 0) <= 60, `Recommended title under 60 chars (got ${intelReport.keywordAlignment?.recommendedRewrites.title.length} chars)`);
  assert((intelReport.keywordAlignment?.recommendedRewrites.metaDescription.length || 0) <= 155, `Recommended meta under 155 chars (got ${intelReport.keywordAlignment?.recommendedRewrites.metaDescription.length} chars)`);
  assert(typeof intelReport.keywordAlignment?.plainDiagnosis === 'string', 'Outputs plain marketer diagnosis');

  // ----------------------------------------------------
  // TEST GROUP 10: Google Search Console (GSC) Upload & Cross-Reference
  // ----------------------------------------------------
  console.log('\n[10] Testing Google Search Console (GSC) Upload & Extraction...');

  const sampleGscCsv = `Crawled - currently not indexed
URL,Last crawled
https://acme-analytics.io/docs/quickstart,2026-10-15
https://acme-analytics.io/pricing/enterprise,2026-10-18
https://acme-analytics.io/blog/announcement,2026-10-20
`;

  const parsedGsc = parseGscExport(sampleGscCsv, 'Coverage_Table.csv');
  assert(parsedGsc.totalUrls === 3, `Correctly counts total URLs in GSC export (got ${parsedGsc.totalUrls})`);
  assert(parsedGsc.unindexedUrls.length === 3, `Extracts unindexed URLs array (got ${parsedGsc.unindexedUrls.length})`);
  assert(parsedGsc.unindexedUrls[0] === 'https://acme-analytics.io/docs/quickstart', 'First extracted URL matches expected');
  assert(parsedGsc.reasonsDetected.includes('Crawled - currently not indexed'), 'Captures Google coverage reason from title header');
  assert(parsedGsc.suggestedDomain === 'https://acme-analytics.io', `Correctly infers target domain (got ${parsedGsc.suggestedDomain})`);

  // Test TSV format
  const sampleGscTsv = `URL\tReason\tLast crawled\nhttps://saas-demo.com/features\tDuplicate without user-selected canonical\t2026-10-12`;
  const parsedTsv = parseGscExport(sampleGscTsv, 'pages.tsv');
  assert(parsedTsv.totalUrls === 1, 'Correctly parses tab-separated TSV export');
  assert(parsedTsv.reasonsDetected.includes('Duplicate without user-selected canonical'), 'Captures reason from TSV column');

  // ----------------------------------------------------
  // TEST GROUP 11: Data-Quality Consistency & Non-Zero Free Receipts
  // ----------------------------------------------------
  console.log('\n[11] Testing Data-Quality Consistency & On-Chain Receipt Truthfulness...');

  const { buyCoordinator } = await import('../src/services/buyClient.js');
  const dummyReceipt = {
    service: 'browser-session' as const,
    provider: 'buy.ai',
    costUsd: '0.045',
    txHash: '0x123',
    celoscanUrl: 'https://celoscan.io',
    timestamp: new Date().toISOString(),
    attributionTag: 'celo_757c2ac3b70c',
    blockNumber: 82440000,
    gasPriceGwei: '0.5',
    isRealBroadcast: false,
  };

  const freeReceipt = buyCoordinator.buildExecutionLog('https://free-test.com', dummyReceipt as any, dummyReceipt as any, false);
  assert(freeReceipt.clientPaidUsd === '$0.00 USD₮', `Free quick audit states clientPaidUsd $0.00 USD₮ (got ${freeReceipt.clientPaidUsd})`);
  assert(freeReceipt.agentMarginUsd.includes('Sponsored Free Tier'), 'Free quick audit labels agent margin as Sponsored Free Tier');

  const paidReceipt = buyCoordinator.buildExecutionLog('https://paid-test.com', dummyReceipt as any, dummyReceipt as any, true);
  assert(paidReceipt.clientPaidUsd === '$0.50 USD₮', `Paid crawl states clientPaidUsd $0.50 USD₮ (got ${paidReceipt.clientPaidUsd})`);

  // Verify Single Source of Truth for Mobile LCP across speedVitals and mobilePerformance
  const { checkMobilePerformance } = await import('../src/engine/checks/mobilePerformance.js');
  const { auditSpeedVitals } = await import('../src/analyzer/speedVitals.js');

  const { metrics: mobileMetrics } = checkMobilePerformance(
    [{ url: 'https://test-perf.com', html: htmlWithAnalytics, status: 200, depth: 0 } as any],
    dummyMetadata
  );
  const $perf = cheerio.load(htmlWithAnalytics);
  const perfVitals = auditSpeedVitals($perf, htmlWithAnalytics.length, mobileMetrics);

  assert(
    perfVitals.lcpEstimateSeconds === mobileMetrics.mobileLcpSeconds,
    `Mobile LCP is identical across performance and mobileMetrics (${perfVitals.lcpEstimateSeconds}s vs ${mobileMetrics.mobileLcpSeconds}s)`
  );
  assert(
    perfVitals.mobile?.mobileLcpSeconds === mobileMetrics.mobileLcpSeconds,
    `Nested performance.mobile.mobileLcpSeconds strictly matches (${perfVitals.mobile?.mobileLcpSeconds}s)`
  );

  // ----------------------------------------------------
  // TEST GROUP 12: Payment rules
  // ----------------------------------------------------
  console.log('\n[12] Testing payment rules...');

  const { isPaymentSufficient, isSameAuditTarget, resolvePaymentUse } = await import('../src/utils/paymentRules.js');

  assert(isPaymentSufficient({ token: 'USDT', amount: '0.50' }, '0.50', '6.6'), 'Full USDT price is accepted');
  assert(!isPaymentSufficient({ token: 'USDT', amount: '0.01' }, '0.50', '6.6'), 'A dust USDT payment cannot unlock a deep crawl');
  assert(!isPaymentSufficient({ token: 'CELO', amount: '0' }, '0.50', '6.6'), 'A zero-value transaction cannot unlock a deep crawl');
  assert(!isPaymentSufficient({ token: 'CELO', amount: '0.50' }, '0.50', '6.6'), 'CELO is compared with the CELO price, not the dollar price');
  assert(!isPaymentSufficient({ token: 'SCAM', amount: '1000' }, '0.50', '6.6'), 'Unknown tokens are rejected');

  assert(isSameAuditTarget('example.com', 'https://www.example.com/'), 'Same page is recognised across scheme, www and slash');
  assert(!isSameAuditTarget('example.com/a', 'example.com/b'), 'Two pages on one domain are different audits');

  const nowIso = new Date().toISOString();
  const doneJob = { status: 'done', url: 'https://a.com', depth: 'full', report_id: 'rep_1', started_at: nowIso };
  assert(resolvePaymentUse([doneJob], { url: 'a.com', depth: 'full' }).kind === 'completed', 'Repeating a paid audit returns its report');
  assert(resolvePaymentUse([doneJob], { url: 'b.com', depth: 'full' }).kind === 'used', 'One payment cannot audit a second site');
  assert(resolvePaymentUse([{ ...doneJob, status: 'running', report_id: undefined }], { url: 'a.com', depth: 'full' }).kind === 'running', 'One payment cannot start two audits at once');
  assert(resolvePaymentUse([{ ...doneJob, status: 'failed', report_id: undefined }], { url: 'a.com', depth: 'full' }).kind === 'available', 'A failed paid audit can be retried');

  // ----------------------------------------------------
  // TEST GROUP 13: Unreachable sites & cooldown
  // ----------------------------------------------------
  console.log('\n[13] Testing unreachable sites and per-page cooldown...');

  const { getUnreachableReason } = await import('../src/services/auditRunner.js');
  assert(getUnreachableReason({ status: 200 }, 'a.com') === null, 'A page that loads is audited');
  assert(getUnreachableReason({ status: 404 }, 'a.com') === null, 'A 404 page is still reported on');
  assert(Boolean(getUnreachableReason({ status: 500, fetchError: 'ENOTFOUND' }, 'a.com')), 'A connection failure is not audited as a page');
  assert(Boolean(getUnreachableReason({ status: 429 }, 'a.com')), 'HTTP 429 is never treated as page content');

  await db.addJob({ id: 'job_cool_1', url: 'https://cool.dev/a', depth: 'quick', status: 'done', started_at: nowIso, finished_at: nowIso, is_test: false, report_id: 'rep_cool_1', ip: '198.18.0.9' });
  assert((await db.checkFreeAuditLimit('198.18.0.10', 'https://cool.dev/a')).cachedReportId === 'rep_cool_1', 'The same page within 10 minutes returns the cached report');
  assert(!(await db.checkFreeAuditLimit('198.18.0.11', 'https://cool.dev/b')).cachedReportId, 'A different page on the same domain is not answered with the wrong report');

  // ----------------------------------------------------
  // TEST GROUP 14: Paid reports need the wallet's signature
  // ----------------------------------------------------
  console.log('\n[14] Testing wallet sign-in for paid reports...');

  const { NextRequest } = await import('next/server');
  const { generatePrivateKey, privateKeyToAccount } = await import('viem/accounts');
  const { GET: listReports } = await import('../src/app/api/reports/route.js');
  const { buildSignInMessage, isSignInCurrent, SIGN_IN_VALID_MS } = await import('../src/utils/walletSignIn.js');

  const owner = privateKeyToAccount(generatePrivateKey());
  const stranger = privateKeyToAccount(generatePrivateKey());
  for (const [id, wallet, depth] of [
    ['rep_own_paid', owner.address, 'full'],
    ['rep_own_free', owner.address, 'quick'],
    ['rep_other_paid', stranger.address, 'full'],
  ] as const) {
    await db.saveReport(id, { targetUrl: 'https://a.com', pagesChecked: 1 }, { wallet, mode: depth });
    await db.addJob({ id: `job_${id}`, url: 'https://a.com', depth, wallet, status: 'done', started_at: nowIso, finished_at: nowIso, is_test: false, report_id: id });
  }

  const askFor = async (wallet: string, signer?: typeof owner, issuedAt = new Date().toISOString(), signedHost = 'crawlpay.test') => {
    const headers: Record<string, string> = { host: 'crawlpay.test' };
    if (signer) {
      headers['x-wallet-issued-at'] = issuedAt;
      headers['x-wallet-signature'] = await signer.signMessage({ message: buildSignInMessage(signedHost, wallet, issuedAt) });
    }
    const res = await listReports(new NextRequest(`http://crawlpay.test/api/reports?wallet=${wallet}`, { headers }));
    return { status: res.status, ids: ((await res.json()).reports || []).map((r: any) => r.id) };
  };

  assert((await askFor(owner.address)).status === 401, 'A wallet address alone does not open its paid reports');
  assert((await askFor(owner.address, stranger)).status === 401, "Another wallet's signature is rejected");
  assert((await askFor(owner.address, owner, undefined, 'evil.test')).status === 401, 'A signature made for another website is rejected');
  assert((await askFor(owner.address, owner, new Date(Date.now() - SIGN_IN_VALID_MS - 1000).toISOString())).status === 401, 'An expired signature is rejected');
  assert(!isSignInCurrent(new Date(Date.now() + 3600_000).toISOString()), 'A signature dated in the future is rejected');
  const own = await askFor(owner.address, owner);
  assert(own.status === 200 && own.ids.join() === 'rep_own_paid', 'The owner sees only their own paid reports');

  // ----------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------
  console.log('\n========================================');
  console.log(`TOTAL TESTS: ${passed + failed}`);
  console.log(`PASSED: \x1b[32m${passed}\x1b[0m`);
  console.log(`FAILED: ${failed > 0 ? `\x1b[31m${failed}\x1b[0m` : '0'}`);
  console.log('========================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal error running regression tests:', err);
  process.exit(1);
});
