/**
 * Wallet sign-in for paid deep crawl reports. Free audits never need it.
 * The customer signs a short text message, which proves the wallet is theirs and costs nothing.
 */

export const SIGN_IN_VALID_MS = 24 * 60 * 60 * 1000;

/** Clocks on two machines can differ slightly. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export interface WalletSignIn {
  wallet: string;
  issuedAt: string;
  signature: string;
}

/** The website name is part of the message, so a signature collected by another site does not work here. */
export function buildSignInMessage(host: string, wallet: string, issuedAt: string): string {
  return [
    'Show my paid CrawlPay reports.',
    '',
    'Signing is free and does not send a transaction.',
    '',
    `Website: ${host.toLowerCase()}`,
    `Wallet: ${wallet.toLowerCase()}`,
    `Time: ${issuedAt}`,
  ].join('\n');
}

export function isSignInCurrent(issuedAt: string, now: number = Date.now()): boolean {
  const time = Date.parse(issuedAt);
  // Only the exact format we produce is accepted
  if (!Number.isFinite(time) || new Date(time).toISOString() !== issuedAt) return false;
  return time <= now + CLOCK_SKEW_MS && now - time < SIGN_IN_VALID_MS;
}
