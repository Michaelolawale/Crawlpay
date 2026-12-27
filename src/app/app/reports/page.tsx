'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText,
  RotateCcw,
  ExternalLink,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Calendar,
  Globe,
  Search,
  ArrowRight,
  Wallet,
} from 'lucide-react';
import { SavedReportItem, readSavedReports, deleteSavedReport } from '@/utils/reportHistory';
import { WalletSignIn, buildSignInMessage, isSignInCurrent } from '@/utils/walletSignIn';
import { focusRing } from '@/components/SiteHeader';
import { useConfig } from '@/context/ConfigContext';

const SIGN_IN_KEY = 'crawlpay_wallet_sign_in';

const utf8ToHex = (text: string) =>
  `0x${Array.from(new TextEncoder().encode(text), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;

/** Kept for this tab only, so going back to the list does not ask for another signature. */
function readSignIn(): WalletSignIn | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SIGN_IN_KEY) || 'null');
    return saved?.wallet && saved?.signature && isSignInCurrent(saved.issuedAt) ? saved : null;
  } catch {
    return null;
  }
}

function storeSignIn(value: WalletSignIn | null) {
  try {
    if (value) sessionStorage.setItem(SIGN_IN_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(SIGN_IN_KEY);
  } catch {
    // Storage is blocked: the customer signs again next time
  }
}

export default function AppReportsPage() {
  const router = useRouter();
  const { fullPriceFormatted } = useConfig();
  const [reports, setReports] = useState<SavedReportItem[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [activeWallet, setActiveWallet] = useState<string | null>(null);
  const [walletReportIds, setWalletReportIds] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Saved reports | CrawlPay';
  }, []);

  // Paid reports are also stored on the server, for the wallet that paid
  const loadPaidReports = async (signIn: WalletSignIn) => {
    const res = await fetch(`/api/reports?wallet=${encodeURIComponent(signIn.wallet)}`, {
      headers: { 'x-wallet-signature': signIn.signature, 'x-wallet-issued-at': signIn.issuedAt },
    });
    if (res.status === 401) {
      storeSignIn(null);
      throw new Error('We could not confirm that signature. Try signing in again.');
    }
    if (!res.ok) throw new Error('Your paid reports could not be loaded. Try again in a moment.');
    const remote: SavedReportItem[] = (await res.json())?.reports || [];
    const local = readSavedReports();
    const known = new Set(local.map((r) => r.id));
    setReports(
      [...local, ...remote.filter((r) => !known.has(r.id))].sort(
        (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
      )
    );
    setWalletReportIds(new Set(remote.map((r) => r.id)));
    storeSignIn(signIn);
    setActiveWallet(signIn.wallet);
  };

  useEffect(() => {
    setReports(readSavedReports());
    setLoaded(true);

    const saved = readSignIn();
    if (saved) {
      setSigningIn(true);
      loadPaidReports(saved)
        .catch((err) => setSignInError(err instanceof TypeError ? 'You appear to be offline. Reconnect and try again.' : err.message))
        .finally(() => setSigningIn(false));
    }
  }, []);

  const handleSignIn = async () => {
    setSignInError(null);
    const ethereum = (window as unknown as { ethereum?: any })?.ethereum;
    if (!ethereum) {
      setSignInError('No wallet was found in this browser. Open this page in the browser or app where you have the wallet you paid with.');
      return;
    }
    setSigningIn(true);
    try {
      let signIn = readSignIn();
      if (!signIn) {
        const [wallet] = await ethereum.request({ method: 'eth_requestAccounts' });
        if (!wallet) throw new Error('Your wallet did not share an account. Unlock it and try again.');
        const issuedAt = new Date().toISOString();
        const message = buildSignInMessage(window.location.host, wallet, issuedAt);
        const signature = await ethereum.request({ method: 'personal_sign', params: [utf8ToHex(message), wallet] });
        signIn = { wallet, issuedAt, signature };
      }
      await loadPaidReports(signIn);
    } catch (err: any) {
      if (err?.code === 4001) setSignInError('You cancelled the request in your wallet. Nothing was charged.');
      else if (err?.code === -32601 || err?.code === 4200) setSignInError('This wallet app cannot sign messages. Reports you ran in this browser are still listed below.');
      else if (err?.code === -32002) setSignInError('Your wallet already has a request open. Finish it there, then try again.');
      else if (err instanceof TypeError) setSignInError('You appear to be offline. Reconnect and try again.');
      else setSignInError(err?.message || 'Sign-in did not finish. Try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = () => {
    storeSignIn(null);
    setActiveWallet(null);
    setWalletReportIds(new Set());
    setReports(readSavedReports());
  };

  const handleDelete = (id: string) => {
    if (!confirm('Remove this report from this browser?')) return;
    setReports((prev) => prev.filter((r) => r.id !== id));
    deleteSavedReport(id);
  };

  const filteredReports = reports.filter((r) =>
    r.targetUrl.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div className="w-full space-y-6 sm:space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-graphite-100 dark:border-graphite-800 pb-6">
        <div>
          <h1 className="font-sans text-[26px] sm:text-[34px] font-[600] tracking-tight text-ink dark:text-white leading-tight">
            Saved reports
          </h1>
          <p className="mt-1.5 text-[14px] sm:text-[15px] text-graphite-700 dark:text-graphite-300">
            Reports are kept in this browser. Clearing your browser data removes them.
          </p>
        </div>

        <Link
          href="/app/audit"
          className={`inline-flex items-center justify-center gap-2 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-5 py-2.5 text-[14px] font-medium hover:opacity-90 transition-opacity shadow-sm self-start sm:self-auto ${focusRing}`}
        >
          <Search className="size-4" />
          <span>Run free audit</span>
        </Link>
      </div>

      {/* Paid reports: the only part of CrawlPay that needs a wallet sign-in */}
      <section
        aria-label="Paid reports"
        className="flex flex-col gap-4 rounded-[16px] border border-graphite-200 dark:border-graphite-800 bg-[#f4f4f6] dark:bg-[#16171d] p-5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink dark:text-white">
            {activeWallet
              ? `Signed in as ${activeWallet.slice(0, 6)}...${activeWallet.slice(-4)}`
              : 'Paid for a deep crawl?'}
          </h2>
          <p className="mt-1 text-[14px] text-graphite-700 dark:text-graphite-300">
            {!activeWallet
              ? 'Sign in with the wallet you paid with to see your paid reports on any device. Signing is free. Free audits need no sign-in.'
              : walletReportIds.size === 0
                ? 'No paid reports were found for this wallet.'
                : `${walletReportIds.size} paid ${walletReportIds.size === 1 ? 'report is' : 'reports are'} kept on our server for this wallet.`}
          </p>
          {signInError && (
            <p role="alert" className="mt-2 text-[14px] text-rose-700 dark:text-rose-300">
              {signInError}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={activeWallet ? handleSignOut : handleSignIn}
          disabled={signingIn}
          className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 self-start rounded-[48px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#1a1b22] px-5 text-[14px] font-medium text-ink dark:text-white hover:bg-graphite-100 dark:hover:bg-[#252631] transition-colors disabled:opacity-60 sm:self-auto ${focusRing}`}
        >
          <Wallet className="size-4" />
          <span aria-live="polite">
            {activeWallet ? 'Sign out' : signingIn ? 'Waiting for your wallet...' : 'Sign in with wallet'}
          </span>
        </button>
      </section>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-graphite-600 dark:text-graphite-400" />
          <input
            type="search"
            aria-label="Filter reports by website"
            placeholder="Filter by website"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className={`w-full rounded-[32px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#111216] py-2.5 pl-10 pr-4 text-[16px] text-ink dark:text-white placeholder:text-graphite-500 transition-colors ${focusRing}`}
          />
        </div>
        <span className="text-[13px] font-medium text-graphite-700 dark:text-graphite-300">
          {filteredReports.length} {filteredReports.length === 1 ? 'report' : 'reports'} saved
        </span>
      </div>

      {/* Reports List */}
      {!loaded ? (
        <p role="status" className="text-[14px] text-graphite-700 dark:text-graphite-300">
          Loading your reports...
        </p>
      ) : filteredReports.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-graphite-200 dark:border-graphite-800 p-12 text-center bg-[#f4f4f6] dark:bg-[#16171d]">
          <div className="flex size-12 items-center justify-center rounded-[12px] bg-white dark:bg-[#1a1b22] border border-graphite-200 dark:border-graphite-700 text-ink dark:text-white mb-4 shadow-sm">
            <FileText className="size-6 text-ink dark:text-white" />
          </div>
          <h2 className="font-sans text-[18px] font-semibold text-ink dark:text-white">{searchFilter ? 'No matching reports' : 'No reports yet'}</h2>
          <p className="mt-1.5 max-w-sm text-[14px] text-graphite-700 dark:text-graphite-300">
            {searchFilter
              ? 'No saved report matches that website.'
              : 'Audits you run in this browser will show up here. The quick audit is free.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/app/audit"
              className={`inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-5 py-2.5 text-[14px] font-medium hover:opacity-90 transition-opacity ${focusRing}`}
            >
              <span>Run free audit</span>
              <ArrowRight className="size-3.5" />
            </Link>
            <Link
              href="/example"
              className={`inline-flex items-center gap-1.5 rounded-[48px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#1a1b22] px-5 py-2.5 text-[14px] font-medium text-ink dark:text-white hover:bg-graphite-100 dark:hover:bg-[#252631] transition-colors ${focusRing}`}
            >
              <span>Sample report</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReports.map((item) => {
            const counts = item.issuesCount;
            const critical = (counts?.critical || 0) + (counts?.high || 0);
            const warnings = counts?.medium || 0;
            const minor = counts?.low || 0;
            const score = item.overallScore ?? item.reportData?.scores?.overall ?? null;
            return (
            <div
              key={item.id}
              className="relative flex flex-col justify-between gap-4 rounded-[16px] border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 transition-colors hover:border-violet sm:flex-row sm:items-center"
            >
              {/* URL & Meta */}
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <Globe className="size-4 text-violet shrink-0" />
                  {/* The link covers the whole card; the buttons sit above it */}
                  <Link
                    href={`/app/reports/${item.id}`}
                    className="text-[15px] sm:text-[16px] font-semibold text-ink dark:text-white truncate after:absolute after:inset-0 after:rounded-[16px] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-violet"
                  >
                    {item.targetUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                  </Link>
                  <span className="rounded-full bg-[#f4f4f6] dark:bg-[#1a1b22] border border-graphite-200 dark:border-graphite-700 px-2.5 py-0.5 text-[13px] font-semibold text-graphite-800 dark:text-graphite-200 shrink-0">
                    {item.mode === 'full' ? 'Deep crawl' : 'Quick audit'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-graphite-600 dark:text-graphite-400">
                  <span className="flex items-center gap-1">
                    <Calendar className="size-3.5" />
                    <span>{new Date(item.date || item.timestamp || Date.now()).toLocaleDateString()}</span>
                  </span>
                  <span>{item.pagesChecked || item.reportData?.pagesChecked || 1} page{(item.pagesChecked || item.reportData?.pagesChecked || 1) !== 1 ? 's' : ''}</span>

                  {item.txHash && (
                    <>
                      <a
                        href={item.celoscanUrl || `https://celoscan.io/tx/${item.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`relative z-10 inline-flex items-center gap-1 text-[13px] text-violet hover:underline ${focusRing}`}
                      >
                        <span>Payment</span>
                        <ExternalLink className="size-3" />
                      </a>
                    </>
                  )}
                </div>
              </div>

              {/* Score and issue counts, grouped the same way as on the report page */}
              <div className="flex flex-wrap items-center gap-2 text-[13px] shrink-0">
                <span className="font-semibold text-ink dark:text-white">
                  {score !== null ? `Score ${score}` : 'No score'}
                </span>
                {critical > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-2.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="size-3" />
                    <span>{critical} critical</span>
                  </span>
                )}
                {warnings > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="size-3" />
                    <span>{warnings} {warnings === 1 ? 'warning' : 'warnings'}</span>
                  </span>
                )}
                {critical === 0 && warnings === 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-graphite-50 dark:bg-graphite-800 border border-graphite-200 dark:border-graphite-700 px-2.5 py-0.5 font-semibold text-graphite-800 dark:text-graphite-200">
                    {minor === 0 && <CheckCircle2 className="size-3" />}
                    <span>{minor > 0 ? `${minor} minor` : 'No issues found'}</span>
                  </span>
                )}
              </div>

              {/* Actions */}
              <div className="relative z-10 flex items-center gap-2 pt-2 sm:pt-0 border-t border-graphite-100 dark:border-graphite-800 sm:border-t-0 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const rerunMode = item.mode === 'full' ? 'full' : 'quick';
                    router.push(`/app/audit?target=${encodeURIComponent(item.targetUrl)}&mode=${rerunMode}`);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[48px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#1a1b22] min-h-[40px] px-4 text-[13px] font-medium text-ink dark:text-white hover:bg-graphite-100 dark:hover:bg-[#252631] transition-colors cursor-pointer ${focusRing}`}
                  title={item.mode === 'full' ? `Re-run deep crawl (${fullPriceFormatted} in USDT)` : 'Re-run free quick audit'}
                >
                  <RotateCcw className="size-3.5 text-violet" />
                  <span suppressHydrationWarning>{item.mode === 'full' ? `Run again (${fullPriceFormatted})` : 'Run again'}</span>
                </button>
                {!walletReportIds.has(item.id) && (
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className={`flex size-10 items-center justify-center rounded-full border border-graphite-200 dark:border-graphite-700 text-graphite-600 dark:text-graphite-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900 transition-colors cursor-pointer ${focusRing}`}
                  title="Delete report"
                  aria-label={`Delete report for ${item.targetUrl}`}
                >
                  <Trash2 className="size-4" />
                </button>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
