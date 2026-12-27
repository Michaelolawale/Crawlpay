/**
 * Pure rules that decide whether a recorded or freshly verified payment covers an audit.
 * Kept free of I/O so the regression suite can test them directly.
 */

/** Payments may fall up to 5% short, to absorb rounding by wallets. */
const TOLERANCE = 0.95;

/** Labels used for the two dollar stablecoins the agent accepts on Celo (explorers write USDT as "USD₮"). */
const DOLLAR_TOKENS = new Set(['USDT', 'USD₮', 'CUSD', 'USDM']);

/** How long a paid job may stay "running" before the same payment can be retried. */
export const RUNNING_JOB_WINDOW_MS = 75_000;

export function isPaymentSufficient(
  payment: { token?: string; amount?: string | number },
  priceUsd: string | number,
  priceCelo: string | number
): boolean {
  const token = (payment.token || '').toUpperCase();
  const amount = Number(payment.amount);
  if (!Number.isFinite(amount) || amount <= 0) return false;

  if (DOLLAR_TOKENS.has(token)) return amount >= Number(priceUsd) * TOLERANCE;
  if (token === 'CELO') return amount >= Number(priceCelo) * TOLERANCE;
  return false;
}

/** Compares two audit targets by page: scheme, "www.", trailing slash and hash do not matter. */
export function isSameAuditTarget(a: string, b: string): boolean {
  const key = (raw: string): string | null => {
    try {
      const url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
      return `${url.host.toLowerCase().replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}${url.search}`;
    } catch {
      return null;
    }
  };
  const left = key(a);
  return left !== null && left === key(b);
}

export type PaymentUse =
  | { kind: 'available' }
  | { kind: 'running' }
  | { kind: 'completed'; reportId: string }
  | { kind: 'used' };

/** Decides what one payment can still be used for, given the jobs already attached to it. */
export function resolvePaymentUse(
  jobs: Array<{ status: string; url: string; depth: string; report_id?: string; started_at: string }>,
  target: { url: string; depth: string },
  now: number = Date.now()
): PaymentUse {
  const done = jobs.filter((j) => j.status === 'done' && j.report_id);
  const sameAudit = done.find((j) => j.depth === target.depth && isSameAuditTarget(j.url, target.url));
  if (sameAudit?.report_id) return { kind: 'completed', reportId: sameAudit.report_id };
  if (done.length > 0) return { kind: 'used' };

  const running = jobs.some(
    (j) => j.status === 'running' && now - new Date(j.started_at).getTime() < RUNNING_JOB_WINDOW_MS
  );
  return running ? { kind: 'running' } : { kind: 'available' };
}
