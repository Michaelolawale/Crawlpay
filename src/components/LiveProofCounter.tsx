'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ExternalLink,
  CheckCircle2,
  Copy,
  Check,
  X,
  ChevronDown,
  ArrowUpRight,
  Radio,
} from 'lucide-react';
import { CONFIG } from '@/config';
import { useConfig } from '@/context/ConfigContext';
import { focusRing } from '@/components/SiteHeader';

const DEFAULT_WALLET = CONFIG.AGENT_WALLET_ADDRESS || '0xf06c2b754d07cba299751f0985a48f8013bb6b39';
const ATTRIBUTION_TAG = CONFIG.ATTRIBUTION_TAG || 'celo_757c2ac3b70c';
const CELOSCAN_BASE = `https://celoscan.io/address/${DEFAULT_WALLET}`;
const CURRENT_VERIFIED_COUNT = 253;

export interface PublicLiveTransaction {
  hash: string;
  from: string;
  amount: string;
  token: string;
  timestamp: string;
  type: string;
  attributionTag: string;
  celoscanUrl: string;
  isSponsored?: boolean;
}

interface LiveProofCounterProps {
  variant?: 'badge' | 'card' | 'bar';
  className?: string;
  initialCount?: number;
}

function formatRelativeTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    const now = Date.now();
    const diffSec = Math.floor((now - d.getTime()) / 1000);
    if (diffSec < 15) return 'Just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function LiveProofCounter({
  variant = 'badge',
  className = '',
  initialCount,
}: LiveProofCounterProps) {
  const { fullPriceFormatted } = useConfig();
  // Always initialize identically on server and client to prevent hydration mismatch
  const [count, setCount] = useState<number>(initialCount ?? CURRENT_VERIFIED_COUNT);

  const [wallet, setWallet] = useState<string>(DEFAULT_WALLET);
  const [tag, setTag] = useState<string>(ATTRIBUTION_TAG);
  const [celoscanUrl, setCeloscanUrl] = useState<string>(CELOSCAN_BASE);
  const [transactions, setTransactions] = useState<PublicLiveTransaction[]>([]);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const copyToClipboard = (text: string, id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedHash(id);
        setTimeout(() => setCopiedHash(null), 2000);
      })
      .catch(() => {});
  };

  const fetchProof = () => {
    fetch('/api/live-proof')
      .then((res) => res.json())
      .then((data) => {
        if (data?.transactionCount) {
          const fresh = Number(data.transactionCount);
          if (!isNaN(fresh) && fresh >= CURRENT_VERIFIED_COUNT) {
            setCount(fresh);
            try {
              localStorage.setItem('crawlpay_live_tx_count', String(fresh));
            } catch {}
          }
        }
        if (data?.agentWallet) setWallet(data.agentWallet);
        if (data?.attributionTag) setTag(data.attributionTag);
        if (data?.celoscanUrl) setCeloscanUrl(data.celoscanUrl);
        if (Array.isArray(data?.recentTransactions)) {
          setTransactions(data.recentTransactions);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    // Read persisted count client-side only (after initial hydration)
    try {
      const cached = localStorage.getItem('crawlpay_live_tx_count');
      if (cached) {
        const num = parseInt(cached, 10);
        if (!isNaN(num) && num >= CURRENT_VERIFIED_COUNT) {
          setCount(num);
        }
      }
    } catch {}

    fetchProof();
    const interval = setInterval(fetchProof, 12000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!showModal) return;
    const opener = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = setTimeout(() => dialogRef.current?.focus(), 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowModal(false);
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('a[href], button'));
      if (items.length === 0) return;
      const active = document.activeElement;
      if (e.shiftKey && (active === items[0] || active === dialogRef.current)) {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (!e.shiftKey && active === items[items.length - 1]) {
        e.preventDefault();
        items[0].focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      opener?.focus?.();
    };
  }, [showModal]);

  // Dialog listing recent transactions. Rendered on the body so the hero cannot clip it.
  const renderTransactionsModal = () => {
    if (!showModal) return null;
    return createPortal(
      <div
        className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-4 bg-black/60"
        onClick={() => setShowModal(false)}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-proof-title"
          tabIndex={-1}
          className="flex w-full max-w-[640px] max-h-[85vh] flex-col overflow-hidden rounded-t-[24px] sm:rounded-[24px] border border-graphite-100 dark:border-graphite-800 bg-white dark:bg-[#16171d] text-left text-ink dark:text-white shadow-2xl outline-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 border-b border-graphite-100 dark:border-graphite-800 p-5">
            <div>
              <h2 id="live-proof-title" className="text-[18px] font-semibold">
                Transactions on Celo
              </h2>
              <p className="mt-1 text-[14px] text-graphite-700 dark:text-graphite-300">
                CrawlPay&apos;s wallet activity. This includes usage records that carry no payment, wallet top-ups and
                customer payments. You can check each one on Celoscan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowModal(false)}
              aria-label="Close"
              className={`flex size-10 shrink-0 items-center justify-center rounded-[10px] text-graphite-700 dark:text-graphite-300 hover:bg-graphite-50 dark:hover:bg-graphite-800 cursor-pointer ${focusRing}`}
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5">
            {transactions.length === 0 ? (
              <p className="py-10 text-center text-[14px] text-graphite-700 dark:text-graphite-300">
                No recent transactions to show here. The full history is on Celoscan.
              </p>
            ) : (
              <ul className="divide-y divide-graphite-100 dark:divide-graphite-800">
                {transactions.map((tx, idx) => {
                  const isUsageRecord = tx.isSponsored || tx.type.includes('--sponsored');
                  return (
                    <li key={tx.hash || idx} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium">
                          {isUsageRecord ? 'Usage record' : tx.type}
                        </p>
                        <a
                          href={tx.celoscanUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 font-mono text-[13px] text-violet hover:underline ${focusRing}`}
                        >
                          <span>{tx.hash.slice(0, 10)}...{tx.hash.slice(-6)}</span>
                          <ExternalLink className="size-3" />
                        </a>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[14px] font-medium">
                          {isUsageRecord ? 'No payment' : `${tx.amount} ${tx.token}`}
                        </p>
                        <p className="text-[13px] text-graphite-600 dark:text-graphite-400">
                          {formatRelativeTime(tx.timestamp)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-graphite-100 dark:border-graphite-800 p-5 text-[13px]">
            <button
              type="button"
              onClick={(e) => copyToClipboard(wallet, 'modal-wallet', e)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 text-graphite-700 dark:text-graphite-300 hover:text-ink dark:hover:text-white cursor-pointer ${focusRing}`}
            >
              {copiedHash === 'modal-wallet' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              <span>{copiedHash === 'modal-wallet' ? 'Copied' : `Copy wallet address (${wallet.slice(0, 6)}...${wallet.slice(-4)})`}</span>
            </button>
            <a
              href={celoscanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white px-5 font-semibold text-white dark:text-ink hover:opacity-90 transition-opacity ${focusRing}`}
            >
              <span>View all on Celoscan</span>
              <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  // 1. Compact badge (landing page hero)
  if (variant === 'badge') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-[48px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#16171d] px-4 text-[13px] font-medium text-ink dark:text-white hover:border-violet transition-colors cursor-pointer whitespace-nowrap ${focusRing} ${className}`}
        >
          <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
          <span suppressHydrationWarning>{count}+ transactions on Celo</span>
          <ChevronDown className="size-3.5 text-graphite-600 dark:text-graphite-400" />
        </button>
        {renderTransactionsModal()}
      </>
    );
  }

  // 2. Full Horizontal Bar Variant (Top of Audit Page or Reports Archive)
  if (variant === 'bar') {
    return (
      <>
        <div
          className={`rounded-[16px] border border-violet/20 bg-gradient-to-r from-violet/5 via-white to-white dark:from-violet/10 dark:via-[#16171d] dark:to-[#16171d] p-3 sm:p-4 text-[13px] shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${className}`}
        >
          <div className="flex items-center gap-2.5">
            <span className="relative flex size-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
            </span>
            <div>
              <div className="flex items-center gap-1.5 font-semibold text-ink dark:text-white">
                <span>Live Usage Proof:</span>
                <span className="font-mono text-violet font-bold text-[13px]" suppressHydrationWarning>{count}+ Attributed Transactions</span>
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/80 px-2 py-0.2 text-[13px] font-mono font-medium">
                  Celo Mainnet (42220)
                </span>
              </div>
              <p className="text-[13px] text-graphite-600 dark:text-graphite-400 mt-0.5">
                Every crawl executes an ERC-8021 attributed transaction with calldata tag <code className="font-mono text-violet font-medium">{tag}</code>. Zero simulated usage.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-1.5 rounded-[48px] border border-violet/30 bg-violet/10 text-violet px-3 py-1.5 text-[13px] font-semibold hover:bg-violet/20 transition-all cursor-pointer"
            >
              <Radio className="size-3 text-violet animate-pulse" />
              <span>View Live Transactions</span>
            </button>

            <a
              href={celoscanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[48px] bg-ink dark:bg-white text-white dark:text-ink px-3 py-1.5 text-[13px] font-semibold hover:opacity-90 transition-all shadow-xs"
            >
              <span>Celoscan</span>
              <ExternalLink className="size-3" />
            </a>
          </div>
        </div>
        {renderTransactionsModal()}
      </>
    );
  }

  // 3. Editorial Showcase Card Variant (Landing Page Showcase with Embedded Live Transactions Feed)
  return (
    <>
      <div
        className={`rounded-[20px] border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#16171d] p-5 sm:p-6 shadow-sm space-y-5 text-left ${className}`}
      >
        <div className="flex items-center justify-between border-b border-graphite-100 dark:border-graphite-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-[10px] bg-violet/10 text-violet border border-violet/20 shrink-0">
              <Activity className="size-4 text-violet" />
            </div>
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-ink dark:text-white">
                Autonomous Agent Live Proof
              </h3>
              <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">
                Verifiable real-time micro-settlements on Celo Mainnet
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 px-2.5 py-0.5 text-[13px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Mainnet</span>
            </span>

            <a
              href={celoscanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-[32px] border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#20212b] px-2.5 py-1 text-[13px] font-semibold text-ink dark:text-white hover:text-violet transition-colors"
              title="Inspect on Celoscan"
            >
              <span>Celoscan</span>
              <ExternalLink className="size-2.5" />
            </a>
          </div>
        </div>

        {/* 4 Summary Stat Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[13px]">
          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6] dark:bg-[#20212b] p-3 space-y-0.5">
            <span className="text-[13px] font-semibold text-graphite-600 dark:text-graphite-400 block">
              On-Chain Txs
            </span>
            <div className="font-mono text-xl sm:text-2xl font-bold text-ink dark:text-white" suppressHydrationWarning>
              {count}+
            </div>
            <span className="text-[13px] text-emerald-600 dark:text-emerald-400 font-medium block">
              Mainnet Verified
            </span>
          </div>

          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6] dark:bg-[#20212b] p-3 space-y-0.5">
            <span className="text-[13px] font-semibold text-graphite-600 dark:text-graphite-400 block">
              Attribution
            </span>
            <div className="font-mono text-sm sm:text-base font-bold text-violet truncate">
              {tag}
            </div>
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">
              ERC-8021 tag
            </span>
          </div>

          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6] dark:bg-[#20212b] p-3 space-y-0.5">
            <span className="text-[13px] font-semibold text-graphite-600 dark:text-graphite-400 block">
              Chain Finality
            </span>
            <div className="font-mono text-xl sm:text-2xl font-bold text-ink dark:text-white">
              &lt; 1s
            </div>
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">
              Celo Mainnet (42220)
            </span>
          </div>

          <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#f4f4f6] dark:bg-[#20212b] p-3 space-y-0.5">
            <span className="text-[13px] font-semibold text-graphite-600 dark:text-graphite-400 block">
              Deep Crawl Cost
            </span>
            <div className="font-mono text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400" suppressHydrationWarning>
              {fullPriceFormatted}
            </div>
            <span className="text-[13px] text-graphite-600 dark:text-graphite-400 block">
              in USDT on Celo
            </span>
          </div>
        </div>

        {/* Embedded Live Onchain Transactions Table */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[13px] font-semibold text-graphite-700 dark:text-graphite-300">
            <div className="flex items-center gap-1.5">
              <Radio className="size-3 text-emerald-500 animate-pulse" />
              <span>Live Customer Settlement Stream</span>
            </div>
            <span className="text-[13px] font-mono text-graphite-600 dark:text-graphite-400">Auto-synced</span>
          </div>

          {transactions.length === 0 ? (
            <div className="p-4 rounded-[12px] border border-graphite-100 dark:border-graphite-800 bg-[#f9f9fb] dark:bg-[#121317] text-center space-y-1">
              <p className="text-[13px] font-semibold text-ink dark:text-white">
                No Customer Settlements Recorded Yet
              </p>
              <p className="text-[13px] text-graphite-600 dark:text-graphite-400">
                Verified on-chain customer payments will appear here in real-time as paid deep crawls are executed.
              </p>
              <div className="pt-1">
                <a
                  href={celoscanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-violet hover:underline"
                >
                  <span>View Agent Ledger on Celoscan</span>
                  <ExternalLink className="size-2.5" />
                </a>
              </div>
            </div>
          ) : (
            <div className="rounded-[12px] border border-graphite-100 dark:border-graphite-800 overflow-hidden divide-y divide-graphite-100 dark:divide-graphite-800 bg-[#f9f9fb] dark:bg-[#121317]">
              {transactions.slice(0, 5).map((tx, idx) => (
                <div
                  key={tx.hash || idx}
                  className="px-3 py-2.5 flex items-center justify-between gap-2 text-[13px] hover:bg-white dark:hover:bg-[#1a1b22] transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                    {tx.from && (
                      <span className="font-mono text-[13px] text-graphite-600 dark:text-graphite-400 hidden sm:inline">
                        {tx.from.slice(0, 6)}...{tx.from.slice(-4)} &bull;
                      </span>
                    )}
                    <a
                      href={tx.celoscanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[13px] text-ink dark:text-white font-medium hover:text-violet hover:underline truncate"
                      title="View transaction on Celoscan"
                    >
                      {tx.hash.slice(0, 8)}...{tx.hash.slice(-6)}
                    </a>
                    <span className="text-graphite-600 dark:text-graphite-400 hidden sm:inline">&bull;</span>
                    <span className="text-graphite-600 dark:text-graphite-400 truncate hidden sm:inline max-w-[180px]">
                      {tx.type}
                    </span>
                    {tx.isSponsored || tx.type.includes('--sponsored') ? (
                      <span className="rounded-full bg-violet/10 text-violet border border-violet/20 px-1.5 py-0.2 text-[13px] font-mono font-bold shrink-0">
                        --sponsored
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 font-mono text-[13px]">
                    {tx.isSponsored || tx.type.includes('--sponsored') ? (
                      <span className="text-violet font-bold">0.00 CELO</span>
                    ) : tx.token === 'CELO' ? (
                      <span className="text-amber-600 dark:text-amber-400 font-bold">
                        {tx.amount} CELO
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {tx.amount} USDT
                      </span>
                    )}
                    <span className="text-graphite-600 dark:text-graphite-400 text-[13px] hidden sm:inline">
                      {formatRelativeTime(tx.timestamp)}
                    </span>
                    <a
                      href={tx.celoscanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-graphite-600 dark:text-graphite-400 hover:text-violet transition-colors"
                      title="Inspect on Celoscan"
                    >
                      <ExternalLink className="size-2.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card Footer */}
        <div className="pt-1 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[13px] border-t border-graphite-100 dark:border-graphite-800">
          <div className="flex items-center gap-1.5 font-mono text-[13px] text-graphite-600 dark:text-graphite-400 truncate max-w-full">
            <span>Agent Wallet:</span>
            <code className="text-ink dark:text-white font-bold truncate">{wallet}</code>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="text-[13px] font-semibold text-violet hover:underline cursor-pointer"
            >
              View All {count}+ Transactions
            </button>
            <span className="text-graphite-300 dark:text-graphite-700">&bull;</span>
            <a
              href={celoscanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink dark:text-white hover:text-violet hover:underline shrink-0"
            >
              <span>Celoscan Explorer</span>
              <ExternalLink className="size-3" />
            </a>
          </div>
        </div>
      </div>
      {renderTransactionsModal()}
    </>
  );
}
