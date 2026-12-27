import { NextRequest, NextResponse } from 'next/server';
import { isAddress, isHex, verifyMessage } from 'viem';
import { publicClient } from '@/agent/wallet';
import { db } from '@/services/db';
import { buildSignInMessage, isSignInCurrent } from '@/utils/walletSignIn';

export const dynamic = 'force-dynamic';

async function isSignedByWallet(wallet: `0x${string}`, message: string, signature: `0x${string}`): Promise<boolean> {
  try {
    if (await verifyMessage({ address: wallet, message, signature })) return true;
  } catch {
    // Not an ordinary wallet signature. It may still come from a smart contract wallet.
  }
  try {
    return await publicClient.verifyMessage({ address: wallet, message, signature });
  } catch {
    return false;
  }
}

/** Lists the paid deep crawl reports of one wallet. The wallet's owner must have signed the request. */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const wallet = (searchParams.get('wallet') || '').trim();

  if (!isAddress(wallet, { strict: false })) {
    return NextResponse.json(
      { error: 'A valid wallet address is required, for example /api/reports?wallet=0x...' },
      { status: 400 }
    );
  }

  // Wallet addresses are public, so knowing one is not enough to see its paid reports
  const signature = req.headers.get('x-wallet-signature') || '';
  const issuedAt = req.headers.get('x-wallet-issued-at') || '';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const signed =
    isHex(signature) &&
    isSignInCurrent(issuedAt) &&
    (await isSignedByWallet(wallet, buildSignInMessage(host, wallet, issuedAt), signature));
  if (!signed) {
    return NextResponse.json(
      { error: 'Sign in with this wallet to see its paid reports.', code: 'SIGNATURE_REQUIRED' },
      { status: 401 }
    );
  }

  const rawReports = (await db.listReportsForWallet(wallet)).filter((item) => item.mode === 'full');

  // Map to the shape expected by the frontend
  const reports = rawReports.map((item) => {
    const reportData = item.report_data || {};
    const prioritizedGroups = reportData.prioritizedGroups || [];

    return {
      id: item.id,
      date: item.created_at,
      targetUrl: item.target_url,
      mode: item.mode,
      wallet: item.wallet,
      pagesChecked: reportData.pagesChecked ?? (item.mode === 'quick' ? 1 : 0),
      issuesCount: {
        critical: prioritizedGroups.filter((g: any) => g.severity === 'critical').length,
        high: prioritizedGroups.filter((g: any) => g.severity === 'high').length,
        medium: prioritizedGroups.filter((g: any) => g.severity === 'medium').length,
        low: prioritizedGroups.filter((g: any) => g.severity === 'low').length,
        total: prioritizedGroups.length,
      },
      reportData,
    };
  });

  return NextResponse.json({ reports }, { headers: { 'Cache-Control': 'private, no-store' } });
}
