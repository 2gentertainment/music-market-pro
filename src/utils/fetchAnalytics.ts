// utils/fetchAnalytics.ts
import { supabase } from '@/utils/supabase';

export interface TrackBreakdownMetric {
  plays: number;
  clickThroughs: number;
  revenue: number;
}

export interface AlbumBreakdownMetric {
  album_name: string;
  artist_handle: string;
  sales_count: number;
  total_revenue: number;
}

export async function getAnalyticsData(
  timeframe: 'today' | '7d' | '30d' | 'all',
  artistHandle?: string,
  isSuperAdmin: boolean = false,
  rosterHandles?: string[]
) {
  const now = new Date();
  let startDate = new Date(0); // Epoch for 'all'

  if (timeframe === 'today') {
    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (timeframe === '7d') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (timeframe === '30d') {
    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }

  const isoStart = startDate.toISOString();

  const cleanHandle = artistHandle?.trim().toLowerCase() || '';
  const cleanRosterHandles = Array.from(
    new Set(
      (rosterHandles || [])
        .flatMap((h) => [String(h || '').trim(), String(h || '').trim().toLowerCase()])
        .filter(Boolean)
    )
  );

  // 1. Fetch Earnings (includes track_id for per-track revenue breakdown)
  let earningsQuery = supabase
    .from('artist_earnings')
    .select(
      'id, track_id, net_amount, gross_amount, platform_fee, platform_commission, created_at, artist_handle'
    )
    .gte('created_at', isoStart)
    .order('created_at', { ascending: false });

  if (cleanHandle) {
    earningsQuery = earningsQuery.ilike('artist_handle', cleanHandle);
  } else if (!isSuperAdmin && cleanRosterHandles.length > 0) {
    earningsQuery = earningsQuery.in('artist_handle', cleanRosterHandles);
  }
  const { data: earningsData } = await earningsQuery;

  // 2. Fetch Telemetry Events (Plays & Stream Click-Throughs)
  let telemetryQuery = supabase
    .from('analytics_events_v2')
    .select('event_type, track_id, artist_handle, visitor_id, metadata, created_at')
    .gte('created_at', isoStart);

  if (cleanHandle) {
    telemetryQuery = telemetryQuery.ilike('artist_handle', cleanHandle);
  } else if (!isSuperAdmin && cleanRosterHandles.length > 0) {
    telemetryQuery = telemetryQuery.in('artist_handle', cleanRosterHandles);
  }
  const { data: telemetryData } = await telemetryQuery;

  // 3. Fetch Album Purchases from `purchases` (item_type = 'album')
  let albumPurchasesQuery = supabase
    .from('purchases')
    .select('id, artist_handle, item_id, amount_paid, created_at')
    .eq('item_type', 'album')
    .gte('created_at', isoStart)
    .order('created_at', { ascending: false });

  if (cleanHandle) {
    albumPurchasesQuery = albumPurchasesQuery.ilike('artist_handle', cleanHandle);
  } else if (!isSuperAdmin && cleanRosterHandles.length > 0) {
    albumPurchasesQuery = albumPurchasesQuery.in('artist_handle', cleanRosterHandles);
  }
  const { data: albumPurchasesData } = await albumPurchasesQuery;

  let totalGross = 0;
  let totalNet = 0;
  let totalPlatformCommission = 0;
  let totalPlays = 0;
  let totalClickThroughs = 0;
  let albumSalesCount = 0;
  let albumRevenue = 0;

  const artistRevenueMap: Record<
    string,
    { artist_handle: string; total_revenue: number; total_sales: number }
  > = {};
  const trackBreakdown: Record<string, TrackBreakdownMetric> = {};
  const albumBreakdownMap: Record<string, AlbumBreakdownMetric> = {};

  function getOrCreateTrackMetric(trackId: string): TrackBreakdownMetric {
    const key = trackId.toLowerCase();
    if (!trackBreakdown[key]) {
      trackBreakdown[key] = { plays: 0, clickThroughs: 0, revenue: 0 };
    }
    return trackBreakdown[key];
  }

  earningsData?.forEach((row) => {
    const gross = Number(row.gross_amount || 0);
    const fee = Number(row.platform_fee || row.platform_commission || 0);
    const net = Number(row.net_amount || gross - fee);

    totalGross += gross;
    totalNet += net;
    totalPlatformCommission += fee;

    if (row.track_id) {
      const metric = getOrCreateTrackMetric(String(row.track_id));
      // Use net for creator/track view, gross for super-admin global view
      metric.revenue += isSuperAdmin && !artistHandle ? gross : net;
    }

    if (isSuperAdmin && !artistHandle && row.artist_handle) {
      const handle = row.artist_handle.toLowerCase();
      if (!artistRevenueMap[handle]) {
        artistRevenueMap[handle] = { artist_handle: handle, total_revenue: 0, total_sales: 0 };
      }
      artistRevenueMap[handle].total_revenue += gross;
      artistRevenueMap[handle].total_sales += 1;
    }
  });

  albumPurchasesData?.forEach((purchase) => {
    const amount = Number(purchase.amount_paid || 0);
    const handle = String(purchase.artist_handle || cleanHandle || 'unknown')
      .trim()
      .toLowerCase();
    const albumName = String(purchase.item_id || 'Untitled Album').trim() || 'Untitled Album';

    albumSalesCount += 1;
    albumRevenue += amount;

    const albumKey = `${handle}::${albumName.toLowerCase()}`;
    if (!albumBreakdownMap[albumKey]) {
      albumBreakdownMap[albumKey] = {
        album_name: albumName,
        artist_handle: handle,
        sales_count: 0,
        total_revenue: 0,
      };
    }
    albumBreakdownMap[albumKey].sales_count += 1;
    albumBreakdownMap[albumKey].total_revenue += amount;
  });

  telemetryData?.forEach((ev) => {
    const trackKey = ev.track_id ? String(ev.track_id).toLowerCase() : null;

    if (ev.event_type === 'play') {
      totalPlays++;
      if (trackKey) {
        getOrCreateTrackMetric(trackKey).plays++;
      }
    }

    if (
      ev.event_type === 'outbound_stream' ||
      ev.event_type === 'stream_click_through' ||
      ev.event_type === 'click_through' ||
      ev.event_type === 'dsp_redirect'
    ) {
      totalClickThroughs++;
      if (trackKey) {
        getOrCreateTrackMetric(trackKey).clickThroughs++;
      }
    }
  });

  // 4. Super-Admin Only Telemetry
  let tierCounts = { free: 0, artist: 0, label: 0 };
  let rosterArtistCount = 0;
  let commissionAuditLog: typeof earningsData = [];
  let topArtistsLeaderboard: {
    artist_handle: string;
    total_revenue: number;
    total_sales: number;
  }[] = [];

  if (isSuperAdmin && !artistHandle) {
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('tier, parent_label_id');

    profilesData?.forEach((profile) => {
      if (profile.parent_label_id) {
        rosterArtistCount++;
        return;
      }

      const tier = profile.tier?.toLowerCase() || 'free';
      if (tier === 'free') tierCounts.free++;
      else if (tier === 'artist') tierCounts.artist++;
      else if (tier === 'label') tierCounts.label++;
    });

    commissionAuditLog = (earningsData || []).slice(0, 25);

    topArtistsLeaderboard = Object.values(artistRevenueMap)
      .sort((a, b) => b.total_revenue - a.total_revenue)
      .slice(0, 5);
  }

  const albumBreakdown = Object.values(albumBreakdownMap).sort(
    (a, b) => b.total_revenue - a.total_revenue
  );

  return {
    totalGross,
    totalNet,
    totalPlatformCommission,
    totalPlays,
    totalClickThroughs,
    salesCount: (earningsData?.length || 0) + albumSalesCount,
    albumSalesCount,
    albumRevenue,
    albumBreakdown,
    trackBreakdown,
    tierCounts,
    rosterArtistCount,
    commissionAuditLog,
    topArtistsLeaderboard,
  };
}
