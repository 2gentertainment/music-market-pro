'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { supabase as _supabase } from '@/utils/supabase';

interface BalanceCardProps {
  artistHandle: string;
  tier: string;
  stripeAccountId?: string | null;
  profileId?: string | null;
  email?: string | null;
  displayName?: string | null;
  onboardEndpoint?: string;
  rosterHandles?: string[];
  rosterArtists?: Array<any>;
}

type TimeframeKey = 'today' | '7d' | '30d' | 'all';

const TIMEFRAME_ORDER: TimeframeKey[] = ['today', '7d', '30d', 'all'];

const TIMEFRAME_LABELS: Record<TimeframeKey, string> = {
  today: 'Today',
  '7d': 'Past 7 Days',
  '30d': 'Past 30 Days',
  all: 'All-Time',
};

export default function DirectBalanceButton({
  artistHandle,
  tier,
  stripeAccountId,
  profileId,
  email,
  displayName,
  onboardEndpoint = '/api/connect/onboard',
  rosterHandles = [],
  rosterArtists = [],
}: BalanceCardProps) {
  const isPaid = tier !== 'free';
  const isLabelTier = tier === 'label';
  const needsPayoutSetup = !stripeAccountId;

  const targetHandles = useMemo(() => {
    const mainHandle = String(artistHandle || '').trim().toLowerCase();
    if (!isLabelTier) {
      return mainHandle ? [mainHandle] : [];
    }

    const fromRosterArtists = (rosterArtists || []).map((a) =>
      String(a?.artist_handle || a?.handle || '').trim().toLowerCase()
    );
    const fromRosterHandles = (rosterHandles || []).map((h) =>
      String(h || '').trim().toLowerCase()
    );

    return Array.from(
      new Set([mainHandle, ...fromRosterHandles, ...fromRosterArtists].filter(Boolean))
    );
  }, [artistHandle, isLabelTier, rosterHandles, rosterArtists]);

  const handlesKey = targetHandles.join('|');

  const [timeframe, setTimeframe] = useState<TimeframeKey>('today');
  const [balances, setBalances] = useState<Record<TimeframeKey, number>>({
    today: 0,
    '7d': 0,
    '30d': 0,
    all: 0,
  });
  const [loading, setLoading] = useState(true);
  const [startingOnboarding, setStartingOnboarding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isPaid) {
      setTimeframe('today');
    }
  }, [isPaid]);

  useEffect(() => {
    let active = true;

    async function fetchBalances() {
      if (targetHandles.length === 0 || needsPayoutSetup) {
        if (active) {
          setBalances({ today: 0, '7d': 0, '30d': 0, all: 0 });
          setLoading(false);
        }
        return;
      }

      if (active) {
        setLoading(true);
        setErrorMsg(null);
      }

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const handleSet = new Set(targetHandles);

      try {
        if (!isPaid) {
          // FREE TIER: Minimal bandwidth — only fetch today's records
          const { data, error } = await _supabase
            .from('artist_earnings')
            .select('net_amount, artist_handle')
            .ilike('artist_handle', targetHandles[0])
            .gte('created_at', startOfToday);

          if (error) throw error;

          if (active && data) {
            const todayTotal = data.reduce((sum, row) => sum + Number(row.net_amount || 0), 0);
            setBalances({
              today: todayTotal,
              '7d': 0,
              '30d': 0,
              all: 0,
            });
          }
        } else if (targetHandles.length === 1) {
          // SINGLE HANDLE (Artist tier or Label with 1 handle): Single query for all buckets
          const { data, error } = await _supabase
            .from('artist_earnings')
            .select('net_amount, created_at, artist_handle')
            .ilike('artist_handle', targetHandles[0]);

          if (error) throw error;

          if (active && data) {
            const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
            const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

            let todaySum = 0;
            let sevenDaySum = 0;
            let thirtyDaySum = 0;
            let allTimeSum = 0;

            for (const row of data) {
              const amt = Number(row.net_amount || 0);
              const ts = row.created_at;

              allTimeSum += amt;
              if (ts >= thirtyDaysAgo) thirtyDaySum += amt;
              if (ts >= sevenDaysAgo) sevenDaySum += amt;
              if (ts >= startOfToday) todaySum += amt;
            }

            setBalances({
              today: todaySum,
              '7d': sevenDaySum,
              '30d': thirtyDaySum,
              all: allTimeSum,
            });
          }
        } else {
          // LABEL TIER WITH MULTIPLE ARTISTS: Fetch rows and match case-insensitively across roster
          const { data, error } = await _supabase
            .from('artist_earnings')
            .select('net_amount, created_at, artist_handle');

          if (error) throw error;

          if (active && data) {
            const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
            const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

            let todaySum = 0;
            let sevenDaySum = 0;
            let thirtyDaySum = 0;
            let allTimeSum = 0;

            for (const row of data) {
              const rowHandle = String(row.artist_handle || '').trim().toLowerCase();
              if (!handleSet.has(rowHandle)) continue;

              const amt = Number(row.net_amount || 0);
              const ts = row.created_at;

              allTimeSum += amt;
              if (ts >= thirtyDaysAgo) thirtyDaySum += amt;
              if (ts >= sevenDaysAgo) sevenDaySum += amt;
              if (ts >= startOfToday) todaySum += amt;
            }

            setBalances({
              today: todaySum,
              '7d': sevenDaySum,
              '30d': thirtyDaySum,
              all: allTimeSum,
            });
          }
        }
      } catch (err) {
        console.error('Error fetching artist balance:', err);
        if (active) {
          setErrorMsg('Could not refresh balance right now.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchBalances();
    return () => {
      active = false;
    };
  }, [handlesKey, isPaid, needsPayoutSetup, targetHandles]);

  async function handleCardClick() {
    if (needsPayoutSetup) {
      if (startingOnboarding) return;
      setStartingOnboarding(true);
      setErrorMsg(null);

      try {
        const res = await fetch(onboardEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId,
            userId: profileId,
            email,
            tier,
            handle: artistHandle,
            handleName: displayName || artistHandle,
            startPayoutOnboarding: true,
          }),
        });

        const data = await res.json();
        if (res.ok && data.url) {
          window.location.href = data.url;
          return;
        }
        throw new Error(data.error || 'Could not start Stripe payout setup.');
      } catch (err: any) {
        console.error('Payout onboarding error:', err);
        setErrorMsg(err.message || 'Failed to launch Stripe payout setup.');
        setStartingOnboarding(false);
      }
      return;
    }

    if (!isPaid) return;
    const currentIndex = TIMEFRAME_ORDER.indexOf(timeframe);
    const nextIndex = (currentIndex + 1) % TIMEFRAME_ORDER.length;
    setTimeframe(TIMEFRAME_ORDER[nextIndex]);
  }

  const displayedTimeframe: TimeframeKey = isPaid ? timeframe : 'today';
  const activeAmount = balances[displayedTimeframe] ?? 0;
  const isInteractive = needsPayoutSetup ? !startingOnboarding : isPaid;

  return (
    <button
      type="button"
      onClick={handleCardClick}
      disabled={!isInteractive}
      className={`p-5 bg-neutral-900 border rounded-xl flex items-center justify-between gap-3 transition-all text-left w-full touch-manipulation ${
        needsPayoutSetup
          ? 'border-emerald-500/40 hover:border-emerald-400 cursor-pointer active:scale-[0.99]'
          : isPaid
            ? 'border-neutral-800 hover:border-[#ff8c00] cursor-pointer active:scale-[0.99]'
            : 'border-neutral-800 cursor-default'
      }`}
    >
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-neutral-500 uppercase tracking-wider font-semibold">
            Direct Balance
          </span>
          {!needsPayoutSetup && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ff8c00]/15 text-[#ff8c00] border border-[#ff8c00]/30">
              {TIMEFRAME_LABELS[displayedTimeframe]}
            </span>
          )}
          {isLabelTier && targetHandles.length > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-neutral-800 text-neutral-300 border border-neutral-700">
              {targetHandles.length} {targetHandles.length === 1 ? 'Artist' : 'Roster'}
            </span>
          )}
        </div>

        {needsPayoutSetup ? (
          <>
            <h3 className="font-bold text-lg text-emerald-400">
              {startingOnboarding ? 'Opening Stripe...' : 'Verify Payout Method'}
            </h3>
            <p className="text-xs text-emerald-400/80">
              Create your Stripe payout account for net earnings
            </p>
          </>
        ) : (
          <>
            <h3 className="font-bold text-lg text-emerald-400">
              {loading ? '...' : `$${activeAmount.toFixed(2)}`}
            </h3>
            <p className="text-xs text-neutral-400">
              Net after fees &amp; commission •{' '}
              <span className="text-emerald-400/90">
                {isPaid ? 'Tap card to cycle timeframe' : '24h view • Upgrade for history'}
              </span>
            </p>
          </>
        )}

        {errorMsg && (
          <p className="text-[11px] text-red-400 font-medium pt-0.5">
            {errorMsg}
          </p>
        )}
      </div>

      {(needsPayoutSetup || isPaid) && (
        <div
          className={`p-2 rounded-lg border flex-shrink-0 ${
            needsPayoutSetup
              ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
              : 'text-[#ff8c00] bg-[#ff8c00]/10 border-[#ff8c00]/20'
          }`}
        >
          {needsPayoutSetup ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14"></path>
              <path d="m12 5 7 7-7 7"></path>
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="17 1 21 5 17 9"></polyline>
              <path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
              <polyline points="7 23 3 19 7 15"></polyline>
              <path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
            </svg>
          )}
        </div>
      )}
    </button>
  );
}
