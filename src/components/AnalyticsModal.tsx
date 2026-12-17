'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { getAnalyticsData } from '@/utils/fetchAnalytics';
import { supabase } from '@/utils/supabase';

interface AnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  artistHandle?: string;
  isAdminView?: boolean;     // Label Executive view (scoped to roster)
  isSuperAdmin?: boolean;    // Platform Super-Admin view (global ecosystem)
  userTier?: string;
  rosterArtists?: any[];
}

interface TrackMetricRow {
  plays: number;
  clickThroughs: number;
  revenue: number;
}

type Timeframe = 'today' | '7d' | '30d' | 'all';
type TrackSortBy = 'plays' | 'clickThroughs' | 'revenue';

const PLATFORM_GENRES = [
  'Hip-Hop',
  'Rap',
  'R&B',
  'Trap',
  'Drill',
  'Soul',
  'Pop',
  'Afrobeats',
  'Electronic / Dance',
  'Rock / Alternative',
  'Instrumental / Beat',
  'Other',
];

export default function AnalyticsModal({ 
  isOpen, 
  onClose, 
  artistHandle, 
  isAdminView, 
  isSuperAdmin = false,
  userTier, 
  rosterArtists = []
}: AnalyticsModalProps) {
  
  const [timeframe, setTimeframe] = useState<Timeframe>('7d');
  const [trackSortBy, setTrackSortBy] = useState<TrackSortBy>('plays');
  const [loading, setLoading] = useState(true);
  
  // Roster Filter State for Label / Super-Admin tiers (default to 'all' for super admins)
  const [selectedRosterFilter, setSelectedRosterFilter] = useState<string>('all');

  // Fan Acquisition & Genre Mega-List State
  const [fanRecords, setFanRecords] = useState<any[]>([]);
  const [selectedGenreFilter, setSelectedGenreFilter] = useState<string>('all');

  const [metrics, setMetrics] = useState<{
    totalGross: number;
    totalNet: number;
    totalPlatformCommission: number;
    totalPlays: number;
    totalClickThroughs: number;
    salesCount: number;
    albumSalesCount: number;
    albumRevenue: number;
    trackBreakdown: Record<string, TrackMetricRow>;
    tierCounts: { free: number; artist: number; label: number };
    rosterArtistCount: number;
    commissionAuditLog: any[];
    topArtistsLeaderboard: { artist_handle: string; total_revenue: number; total_sales: number }[];
  }>({
    totalGross: 0,
    totalNet: 0,
    totalPlatformCommission: 0,
    totalPlays: 0,
    totalClickThroughs: 0,
    salesCount: 0,
    albumSalesCount: 0,
    albumRevenue: 0,
    trackBreakdown: {},
    tierCounts: { free: 0, artist: 0, label: 0 },
    rosterArtistCount: 0,
    commissionAuditLog: [],
    topArtistsLeaderboard: [],
  });

  const [trackStats, setTrackStats] = useState<any[]>([]);
  const [albumBreakdown, setAlbumBreakdown] = useState<
    Array<{ albumName: string; artistHandle: string; sales: number; revenue: number }>
  >([]);

  const hasElevatedView = Boolean(isAdminView || isSuperAdmin);
  const isFreeTier = userTier === 'free' && !hasElevatedView;
  
  // Global View is active only if super admin and dropdown is set to global 'all'
  const isGlobalMasterView = isSuperAdmin && selectedRosterFilter === 'all';

  function getTimeframeStartIso(tf: Timeframe): string | null {
    if (tf === 'all') return null;
    const now = new Date();
    if (tf === 'today') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      return startOfDay.toISOString();
    }
    const days = tf === '7d' ? 7 : 30;
    const startDate = new Date(now);
    startDate.setDate(now.getDate() - days);
    return startDate.toISOString();
  }

  useEffect(() => {
    if (isOpen) {
      setSelectedRosterFilter('all');
      setSelectedGenreFilter('all');
    }
  }, [isOpen, artistHandle]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    async function loadData() {
      setLoading(true);

      // Determine handle scope: normalized single-account handle when not in global/roster master view
      const rawHandle = hasElevatedView
        ? (selectedRosterFilter === 'all' || selectedRosterFilter === 'roster_all' ? undefined : selectedRosterFilter)
        : artistHandle;
      const effectiveHandle = rawHandle ? String(rawHandle).trim().toLowerCase() : undefined;

      // Only query global ecosystem data if super admin is viewing the global 'all' option
      const querySuperAdmin = isSuperAdmin && selectedRosterFilter === 'all';

      const normalizedArtistHandle = String(artistHandle || '').trim().toLowerCase();
      const normalizedRosterHandles = Array.from(
        new Set(
          (rosterArtists || [])
            .map((a) => String(a?.artist_handle || a?.handle || '').trim().toLowerCase())
            .filter(Boolean)
        )
      );

      // Fetch Macro & Super-Admin Telemetry
      const data = await getAnalyticsData(timeframe, effectiveHandle, querySuperAdmin, normalizedRosterHandles);

      let albumPurchaseQuery = supabase
        .from('purchases')
        .select('id, artist_handle, item_id, amount_paid, created_at')
        .eq('item_type', 'album')
        .order('created_at', { ascending: false });

      if (querySuperAdmin) {
        // Super-Admin Global Master View sees all album purchases across the platform
      } else if (effectiveHandle) {
        albumPurchaseQuery = albumPurchaseQuery.ilike('artist_handle', effectiveHandle.trim());
      } else if (hasElevatedView) {
        if (normalizedRosterHandles.length > 0) {
          albumPurchaseQuery = albumPurchaseQuery.in('artist_handle', normalizedRosterHandles);
        } else {
          albumPurchaseQuery = albumPurchaseQuery.eq('artist_handle', '__none__');
        }
      } else if (normalizedArtistHandle) {
        albumPurchaseQuery = albumPurchaseQuery.ilike('artist_handle', normalizedArtistHandle);
      } else {
        albumPurchaseQuery = albumPurchaseQuery.eq('artist_handle', '__none__');
      }

      const purchaseStartIso = getTimeframeStartIso(timeframe);
      if (purchaseStartIso) {
        albumPurchaseQuery = albumPurchaseQuery.gte('created_at', purchaseStartIso);
      }

      const { data: albumPurchases } = await albumPurchaseQuery;
      const validAlbumPurchases = Array.isArray(albumPurchases) ? albumPurchases : [];

      const computedAlbumRevenue = validAlbumPurchases.reduce(
        (sum, row) => sum + Number(row?.amount_paid || 0),
        0
      );
      const computedAlbumSalesCount = validAlbumPurchases.length;

      const groupedAlbumsMap = new Map<
        string,
        { albumName: string; artistHandle: string; sales: number; revenue: number }
      >();

      for (const row of validAlbumPurchases) {
        const albumLabel = String(row?.item_id || 'Untitled Album').trim() || 'Untitled Album';
        const handleLabel = String(row?.artist_handle || effectiveHandle || artistHandle || 'unknown')
          .trim()
          .toLowerCase();
        const key = `${handleLabel}::${albumLabel.toLowerCase()}`;
        const existing = groupedAlbumsMap.get(key) || {
          albumName: albumLabel,
          artistHandle: handleLabel,
          sales: 0,
          revenue: 0,
        };
        existing.sales += 1;
        existing.revenue += Number(row?.amount_paid || 0);
        groupedAlbumsMap.set(key, existing);
      }

      setAlbumBreakdown(
        Array.from(groupedAlbumsMap.values()).sort((a, b) => b.revenue - a.revenue)
      );

      setMetrics({
        totalGross: data.totalGross,
        totalNet: data.totalNet,
        totalPlatformCommission: data.totalPlatformCommission,
        totalPlays: data.totalPlays,
        totalClickThroughs: data.totalClickThroughs,
        salesCount: data.salesCount,
        albumSalesCount: computedAlbumSalesCount,
        albumRevenue: computedAlbumRevenue,
        trackBreakdown: data.trackBreakdown || {},
        tierCounts: data.tierCounts || { free: 0, artist: 0, label: 0 },
        rosterArtistCount: data.rosterArtistCount ?? 0,
        commissionAuditLog: data.commissionAuditLog || [],
        topArtistsLeaderboard: data.topArtistsLeaderboard || [],
      });

      // Fetch Track-Level Performance Breakdown (exclude soft-deleted tracks)
      let trackQuery = supabase
        .from('tracks_pro')
        .select('*')
        .is('deleted_at', null);

      if (effectiveHandle) {
        trackQuery = trackQuery.ilike('artist_handle', effectiveHandle.trim());
      } else if (isAdminView && !isSuperAdmin) {
        if (normalizedRosterHandles.length > 0) {
          trackQuery = trackQuery.in('artist_handle', normalizedRosterHandles);
        } else {
          trackQuery = trackQuery.eq('artist_handle', '__none__');
        }
      } else if (isSuperAdmin && selectedRosterFilter === 'roster_all') {
        if (normalizedRosterHandles.length > 0) {
          trackQuery = trackQuery.in('artist_handle', normalizedRosterHandles);
        } else {
          trackQuery = trackQuery.eq('artist_handle', '__none__');
        }
      }
      const { data: tracks } = await trackQuery;
      setTrackStats(tracks || []);

      // Fetch Captured Fans (artist_fans) strictly scoped to the active account / roster
      if (isFreeTier) {
        setFanRecords([]);
      } else {
        let fanQuery = supabase
          .from('artist_fans')
          .select('*')
          .order('created_at', { ascending: false });

        if (isGlobalMasterView) {
          // Only Super-Admin in Global Master View sees all platform fan records
        } else if (effectiveHandle) {
          fanQuery = fanQuery.ilike('artist_handle', effectiveHandle.trim());
        } else if (hasElevatedView) {
          // Label Admin or Super-Admin viewing roster scope: restrict strictly to roster handles
          if (normalizedRosterHandles.length > 0) {
            fanQuery = fanQuery.in('artist_handle', normalizedRosterHandles);
          } else {
            fanQuery = fanQuery.eq('artist_handle', '__none__');
          }
        } else if (normalizedArtistHandle) {
          fanQuery = fanQuery.ilike('artist_handle', normalizedArtistHandle);
        } else {
          fanQuery = fanQuery.eq('artist_handle', '__none__');
        }

        const startIso = getTimeframeStartIso(timeframe);
        if (startIso) {
          fanQuery = fanQuery.gte('created_at', startIso);
        }

        const { data: fansData } = await fanQuery;
        setFanRecords(fansData || []);
      }

      setLoading(false);
    }

    loadData();
  }, [isOpen, timeframe, artistHandle, selectedRosterFilter, hasElevatedView, isSuperAdmin, isFreeTier, rosterArtists.length]);

  const filteredFans = fanRecords.filter((fan) => {
    if (!isGlobalMasterView || selectedGenreFilter === 'all') return true;
    return (fan.source_genre || 'Untagged').toLowerCase() === selectedGenreFilter.toLowerCase();
  });

  function downloadCsvFile(headers: string[], rows: any[][], filename: string) {
    const csvContent = [
      headers.join(','),
      ...rows.map((row: any[]) => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Fan Emails CSV Export Handler
  const exportFansToCSV = () => {
    if (isFreeTier) {
      return;
    }

    if (!filteredFans || filteredFans.length === 0) {
      alert('No fan emails to export for the current filter/timeframe.');
      return;
    }

    const headers = ['Email', 'Artist Handle', 'Source Genre', 'Source Track', 'Joined Date'];
    const rows = filteredFans.map((fan: any) => [
      `"${fan.email || ''}"`,
      `"@${fan.artist_handle || 'unknown'}"`,
      `"${fan.source_genre || 'Untagged'}"`,
      `"${fan.source_track_title || ''}"`,
      fan.created_at ? new Date(fan.created_at).toISOString().split('T')[0] : ''
    ]);

    const genreSlug = isGlobalMasterView && selectedGenreFilter !== 'all'
      ? `_${selectedGenreFilter.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
      : '';

    const scopeSlug = isGlobalMasterView
      ? 'global'
      : (selectedRosterFilter !== 'all' && selectedRosterFilter !== 'roster_all'
        ? selectedRosterFilter
        : (artistHandle || 'roster'));

    downloadCsvFile(headers, rows, `2g_fans_${scopeSlug}${genreSlug}_${timeframe}_${Date.now()}.csv`);
  };

  // Universal CSV Export Handler for All Tiers
  const exportAnalyticsToCSV = () => {
    let headers: string[];
    let rows: any[];
    let filename = '';

    if (isSuperAdmin && selectedRosterFilter === 'all') {
      if (!metrics.commissionAuditLog || metrics.commissionAuditLog.length === 0) {
        alert('No ecosystem audit log transactions to export for this timeframe.');
        return;
      }
      headers = ['Transaction ID', 'Artist Handle', 'Created At', 'Gross Amount ($)', 'Platform Fee ($)', 'Net Amount ($)'];
      rows = metrics.commissionAuditLog.map((tx: any) => [
        tx.id,
        `@${tx.artist_handle || 'unknown'}`,
        new Date(tx.created_at).toISOString().split('T')[0],
        Number(tx.gross_amount || 0).toFixed(2),
        Number(tx.platform_fee || 0).toFixed(2),
        Number(tx.net_amount || 0).toFixed(2)
      ]);
      filename = `2g_ecosystem_audit_${timeframe}_${Date.now()}.csv`;
    } else {
      if (!trackStats || trackStats.length === 0) {
        alert('No catalogue performance data available to export for this timeframe.');
        return;
      }
      headers = ['Track Title', 'Album', 'Price ($)', 'Artist Handle'];
      rows = trackStats.map((track: any) => [
        `"${track.title || 'Untitled'}"`,
        `"${track.album_name || 'Single'}"`,
        Number(track.price || 0).toFixed(2),
        `@${track.artist_handle || artistHandle || 'unknown'}`
      ]);
      filename = `2g_analytics_report_${timeframe}_${Date.now()}.csv`;
    }

    downloadCsvFile(headers, rows, filename);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 h-[100dvh] w-full bg-neutral-950/85 backdrop-blur-md flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto overscroll-y-contain touch-manipulation">
      <div className="bg-neutral-900 border border-purple-500/35 rounded-3xl w-full max-w-4xl p-4 sm:p-6 my-auto space-y-5 sm:space-y-6 text-left shadow-2xl animate-fadeIn max-h-[88dvh] overflow-y-auto overscroll-y-contain touch-manipulation">
        
        {/* Modal Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md border ${
                isSuperAdmin && selectedRosterFilter === 'all'
                  ? 'bg-orange-500/20 text-orange-400 border-orange-500/30' 
                  : 'bg-purple-500/20 text-purple-400 border-purple-500/30'
              }`}>
                {isSuperAdmin && selectedRosterFilter === 'all' ? 'Super-Admin Chessboard' : isAdminView || isSuperAdmin ? 'Label Master View' : 'Performance Analytics'}
              </span>
            </div>
            <h3 className="font-extrabold text-xl text-white mt-1">
              {isSuperAdmin && selectedRosterFilter === 'all'
                ? 'Global Ecosystem Telemetry' 
                : hasElevatedView 
                  ? 'Roster Performance Telemetry' 
                  : `Analytics for @${artistHandle}`}
            </h3>
          </div>
          
          <button onClick={onClose} className="text-neutral-500 hover:text-white font-bold text-lg cursor-pointer">✕</button>
        </div>

        {/* Master Timeframe, Export CSV, & Dynamic Roster Filter Row */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          
          <div className="flex items-center gap-2 flex-wrap">
            {/* Master Timeframe Switcher Tabs */}
            <div className="flex bg-neutral-950 p-1.5 rounded-xl border border-neutral-800">
              {(['today', '7d', '30d', 'all'] as Timeframe[]).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                    timeframe === tf
                      ? 'bg-purple-600 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {tf === '7d' ? '7D' : tf === '30d' ? '30D' : tf === 'today' ? 'Today' : 'All'}
                </button>
              ))}
            </div>

            {/* Universal Export CSV Button or Upgrade Prompt */}
            {isFreeTier ? (
              <Link
                href="/upgrade"
                onClick={onClose}
                className="bg-neutral-950 hover:bg-neutral-800 text-[#ff8c00] border border-[#ff8c00]/40 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 shadow-sm"
              >
                🔒 Upgrade for Audience & CSV
              </Link>
            ) : (
              <button
                onClick={exportAnalyticsToCSV}
                className="bg-neutral-950 hover:bg-neutral-800 text-purple-400 border border-purple-500/30 px-3.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shadow-sm"
                title="Export report for current view"
              >
                ↓ Export {isSuperAdmin && selectedRosterFilter === 'all' ? 'Ecosystem' : hasElevatedView ? 'Roster' : 'Artist'} CSV
              </button>
            )}
          </div>

          {/* Dynamic Roster / Tenant Filter Dropdown */}
          {hasElevatedView && (
            <div className="flex items-center gap-2">
              <div className="text-purple-400 flex items-center justify-center" title="Master View">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <circle cx="5" cy="5" r="2" />
                  <circle cx="19" cy="5" r="2" />
                  <circle cx="5" cy="19" r="2" />
                  <circle cx="19" cy="19" r="2" />
                  <line x1="9.5" y1="9.5" x2="6.5" y2="6.5" />
                  <line x1="14.5" y1="9.5" x2="17.5" y2="6.5" />
                  <line x1="9.5" y1="14.5" x2="6.5" y2="17.5" />
                  <line x1="14.5" y1="14.5" x2="17.5" y2="17.5" />
                </svg>
              </div>

              <select
                value={selectedRosterFilter}
                onChange={(e) => setSelectedRosterFilter(e.target.value)}
                className="bg-neutral-950 border border-neutral-800 hover:border-purple-500/50 text-neutral-200 text-base sm:text-xs font-bold rounded-xl px-3 py-2.5 outline-none cursor-pointer transition-all shadow-sm"
              >
                {isSuperAdmin && (
                  <option value="all">All Platform (Global Master View)</option>
                )}
                <option value="roster_all">All Roster Artists (Master View)</option>
                
                {rosterArtists.map((artist) => {
                  const handle = artist.artist_handle || artist.handle;
                  if (!handle) return null;

                  const stageName = String(handle)
                    .replace(/[-_]+/g, ' ')
                    .replace(/\b\w/g, (c: string) => c.toUpperCase());

                  return (
                    <option key={artist.id || handle} value={handle}>
                      {stageName} (@{handle})
                    </option>
                  );
                })}
              </select>
            </div>
          )}
        </div>

        {/* Macro Metrics Cards */}
        {loading ? (
          <div className="text-center py-12 text-neutral-500 text-xs">Crunching ecosystem metrics...</div>
        ) : (
          <>
            <div className={`grid grid-cols-1 ${isFreeTier ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4`}>
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-1">
                <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-bold">Total Revenue</span>
                <h4 className="text-2xl font-extrabold text-emerald-400">
                  ${hasElevatedView ? metrics.totalGross.toFixed(2) : metrics.totalNet.toFixed(2)}
                </h4>
                <p className="text-[11px] text-neutral-400">
                  {hasElevatedView
                    ? `Platform Commission: $${metrics.totalPlatformCommission.toFixed(2)}`
                    : `${metrics.salesCount} completed sales`}
                </p>
              </div>

              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-1">
                <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-bold">Total Vault Plays</span>
                <h4 className="text-2xl font-extrabold text-white">{metrics.totalPlays}</h4>
                <p className="text-[11px] text-neutral-400">Audio player interactions</p>
              </div>

              {!isFreeTier && (
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-1">
                  <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-bold">Stream Click-Throughs</span>
                  <h4 className="text-2xl font-extrabold text-purple-400">{metrics.totalClickThroughs}</h4>
                  <p className="text-[11px] text-neutral-400">Transitions to DSPs / Links</p>
                </div>
              )}
            </div>

            {/* ================================================================= */}
            {/* FAN ACQUISITION & GENRE LIST EXPORT SUITE (Paid / Elevated Only)   */}
            {/* ================================================================= */}
            {!isFreeTier && (
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] text-[#ff8c00] uppercase tracking-wider font-bold block">
                      Fan Base & Audience List
                    </span>
                    <h4 className="text-xl font-extrabold text-white">
                      {filteredFans.length} {filteredFans.length === 1 ? 'Subscriber' : 'Subscribers'}
                      {isGlobalMasterView && selectedGenreFilter !== 'all' ? ` · ${selectedGenreFilter}` : ''}
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      {isGlobalMasterView
                        ? 'Filter captured listeners by genre to export targeted campaign & lookalike lists.'
                        : 'Emails collected via Become a Fan on your store, synced to AWeber & ready for export.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {isGlobalMasterView && (
                      <select
                        value={selectedGenreFilter}
                        onChange={(e) => setSelectedGenreFilter(e.target.value)}
                        className="bg-neutral-900 border border-neutral-700 hover:border-[#ff8c00] text-neutral-200 text-base sm:text-xs font-bold rounded-xl px-3 py-2 outline-none cursor-pointer"
                      >
                        <option value="all">All Genres (Mega-List)</option>
                        {PLATFORM_GENRES.map((genre) => (
                          <option key={genre} value={genre}>
                            {genre}
                          </option>
                        ))}
                        <option value="Untagged">Untagged</option>
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={exportFansToCSV}
                      className="bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 font-extrabold px-3.5 py-2 rounded-xl text-xs cursor-pointer transition-all flex items-center gap-1.5"
                    >
                      ↓ Download Fan CSV ({filteredFans.length})
                    </button>
                  </div>
                </div>

                {filteredFans.length > 0 && (
                  <div className="border-t border-neutral-900 pt-2.5 max-h-36 overflow-y-auto space-y-1.5">
                    {filteredFans.slice(0, 15).map((fan) => (
                      <div key={fan.id} className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-neutral-900/70">
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-semibold text-white truncate">{fan.email}</span>
                          {fan.source_genre && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#ff8c00]/15 text-[#ff8c00] border border-[#ff8c00]/30 flex-shrink-0">
                              {fan.source_genre}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-500 flex-shrink-0">
                          @{fan.artist_handle} · {fan.created_at ? new Date(fan.created_at).toLocaleDateString() : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* SUPER-ADMIN ONLY TELEMETRY SUITE (Hidden from all regular users)  */}
            {/* ================================================================= */}
            {isGlobalMasterView && (
              <div className="space-y-6 pt-2 border-t border-neutral-800/80">
                
                                {/* 1. Ecosystem Tier Distribution Bar (Standalone Tenants vs. Label Roster Profiles) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-orange-400">
                      Ecosystem Tenant Distribution
                    </h4>
                    <div className="flex items-center gap-3 text-[10px] font-semibold">
                      <span className="text-neutral-500">
                        Standalone Tenants: {metrics.tierCounts.free + metrics.tierCounts.artist + metrics.tierCounts.label}
                      </span>
                      <span className="text-purple-400 bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 rounded-md">
                        Label Roster Artists: {metrics.rosterArtistCount}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-neutral-950 border border-neutral-800 p-3 rounded-xl flex justify-between items-center">
                      <span className="text-xs text-neutral-400 font-semibold">Free Tier</span>
                      <span className="text-sm font-extrabold text-white">{metrics.tierCounts.free}</span>
                    </div>
                    <div className="bg-neutral-950 border border-neutral-800 p-3 rounded-xl flex justify-between items-center">
                      <span className="text-xs text-neutral-400 font-semibold">Artist Tier</span>
                      <span className="text-sm font-extrabold text-purple-400">{metrics.tierCounts.artist}</span>
                    </div>
                    <div className="bg-neutral-950 border border-neutral-800 p-3 rounded-xl flex justify-between items-center">
                      <span className="text-xs text-neutral-400 font-semibold">Label Tier</span>
                      <span className="text-sm font-extrabold text-orange-400">{metrics.tierCounts.label}</span>
                    </div>
                  </div>
                </div>

                {/* 2. Global Top Performers & 3. Commission Audit Ledger (Side-by-Side) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  
                  {/* Global Top Performers Leaderboard */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-orange-400">
                      Global Top Performers (Gross)
                    </h4>
                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2 max-h-56 overflow-y-auto">
                      {metrics.topArtistsLeaderboard.length === 0 ? (
                        <p className="text-xs text-neutral-500 text-center py-6">No gross revenue recorded in this window.</p>
                      ) : (
                        metrics.topArtistsLeaderboard.map((item, index) => (
                          <div key={item.artist_handle} className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-900 last:border-0">
                            <div className="flex items-center gap-2 truncate">
                              <span className="w-5 h-5 rounded-md bg-neutral-900 text-orange-400 font-black text-[10px] flex items-center justify-center">
                                #{index + 1}
                              </span>
                              <span className="font-bold text-white truncate">@{item.artist_handle}</span>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <span className="font-extrabold text-emerald-400 block">${item.total_revenue.toFixed(2)}</span>
                              <span className="text-[10px] text-neutral-500">{item.total_sales} sales</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Platform Commission Audit Ledger */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-orange-400">
                      Platform Commission Audit Trail
                    </h4>
                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2 max-h-56 overflow-y-auto">
                      {metrics.commissionAuditLog.length === 0 ? (
                        <p className="text-xs text-neutral-500 text-center py-6">No transactions logged in this window.</p>
                      ) : (
                        metrics.commissionAuditLog.map((tx: any) => (
                          <div key={tx.id} className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-900 last:border-0">
                            <div className="truncate">
                              <span className="font-bold text-white block truncate">@{tx.artist_handle || 'unknown'}</span>
                              <span className="text-[10px] text-neutral-500">
                                {new Date(tx.created_at).toLocaleDateString()} • Gross: ${Number(tx.gross_amount || 0).toFixed(2)}
                              </span>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <span className="font-extrabold text-orange-400 block">
                                +${Number(tx.platform_fee || 0).toFixed(2)} fee
                              </span>
                              <span className="text-[10px] text-neutral-500">
                                Net: ${Number(tx.net_amount || 0).toFixed(2)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* Album Sales Breakdown */}
            {!isFreeTier && (
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-emerald-400 uppercase tracking-wider font-bold block">
                      Album Sales
                    </span>
                    <h4 className="text-lg font-extrabold text-white">
                      {metrics.albumSalesCount} {metrics.albumSalesCount === 1 ? 'Album Sale' : 'Album Sales'} · ${metrics.albumRevenue.toFixed(2)}
                    </h4>
                  </div>
                </div>

                {albumBreakdown.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    No album purchases recorded in this timeframe.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {albumBreakdown.map((album) => (
                      <div
                        key={`${album.artistHandle}-${album.albumName}`}
                        className="bg-neutral-900/80 border border-neutral-800/80 p-3 rounded-xl flex items-center justify-between gap-4"
                      >
                        <div className="truncate">
                          <h5 className="text-xs font-bold text-white truncate">{album.albumName}</h5>
                          <span className="text-[10px] text-neutral-500">@{album.artistHandle}</span>
                        </div>
                        <div className="flex items-center gap-4 text-right flex-shrink-0">
                          <div>
                            <span className="text-[10px] text-neutral-500 block">Albums Sold</span>
                            <span className="text-xs font-bold text-white">{album.sales}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-neutral-500 block">Album Revenue</span>
                            <span className="text-xs font-bold text-emerald-400">
                              ${album.revenue.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Track-Level Micro Breakdown Table */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">Catalogue Breakdown</h4>

                {trackStats.length > 1 && (
                  <div className="flex bg-neutral-950 p-1 rounded-xl border border-neutral-800 self-start sm:self-auto">
                    {(
                      [
                        { key: 'plays', label: 'Most Played' },
                        ...(!isFreeTier ? [{ key: 'clickThroughs' as const, label: 'Most Click-Throughs' }] : []),
                        { key: 'revenue', label: 'Highest Earnings' },
                      ] as Array<{ key: TrackSortBy; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setTrackSortBy(tab.key)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          trackSortBy === tab.key
                            ? 'bg-purple-600 text-white'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              
              {trackStats.length === 0 ? (
                <div className="text-neutral-500 text-xs py-6 text-center bg-neutral-950 rounded-xl border border-neutral-800">
                  No active tracks found for this timeframe window.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {[...trackStats]
                    .sort((a, b) => {
                      const idA = String(a.id || '');
                      const idB = String(b.id || '');
                      const statsA = metrics.trackBreakdown[idA] ||
                        metrics.trackBreakdown[idA.toLowerCase()] || {
                          plays: 0,
                          clickThroughs: 0,
                          revenue: 0,
                        };
                      const statsB = metrics.trackBreakdown[idB] ||
                        metrics.trackBreakdown[idB.toLowerCase()] || {
                          plays: 0,
                          clickThroughs: 0,
                          revenue: 0,
                        };

                      const activeKey: TrackSortBy =
                        isFreeTier && trackSortBy === 'clickThroughs' ? 'plays' : trackSortBy;

                      return Number(statsB[activeKey] || 0) - Number(statsA[activeKey] || 0);
                    })
                    .map((track) => {
                    const rawId = String(track.id || '');
                    const stats =
                      metrics.trackBreakdown[rawId] ||
                      metrics.trackBreakdown[rawId.toLowerCase()] || {
                        plays: 0,
                        clickThroughs: 0,
                        revenue: 0,
                      };

                    return (
                      <div key={track.id} className="bg-neutral-950 border border-neutral-800 p-3 rounded-xl flex items-center justify-between gap-4">
                        <div className="truncate">
                          <h5 className="text-xs font-bold text-white truncate">{track.title}</h5>
                          <span className="text-[10px] text-neutral-500">
                            {track.album_name || 'Single Release'} • ${track.price} {track.artist_handle ? `• @${track.artist_handle}` : ''}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-right flex-shrink-0">
                          <div>
                            <span className="text-[10px] text-neutral-500 block">Plays</span>
                            <span className="text-xs font-bold text-white">{stats.plays}</span>
                          </div>

                          {!isFreeTier && (
                            <div>
                              <span className="text-[10px] text-neutral-500 block">Click-Throughs</span>
                              <span className="text-xs font-bold text-purple-400">{stats.clickThroughs}</span>
                            </div>
                          )}

                          <div>
                            <span className="text-[10px] text-neutral-500 block">Record Revenue</span>
                            <span className="text-xs font-bold text-emerald-400">${stats.revenue.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Footer Actions */}
        <div className="pt-2">
          <button
            onClick={onClose}
            className="w-full bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer transition-all"
          >
            Close Analytics
          </button>
        </div>

      </div>
    </div>
  );
}
