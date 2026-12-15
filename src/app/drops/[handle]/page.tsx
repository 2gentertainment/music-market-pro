'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase as _supabase } from '@/utils/supabase';
import { getAnalyticsData } from '@/utils/fetchAnalytics';

export default function ArtistDropCatalogPage() {
  const params = useParams<{ handle: string }>();
  const rawHandle = decodeURIComponent(params?.handle || '').trim();
  const cleanHandle = rawHandle.replace(/^@+/, '');

  const [tracks, setTracks] = useState<Array<any>>([]);
  const [albumScheduleMap, setAlbumScheduleMap] = useState<Record<string, string>>({});
  const [albumArtworkMap, setAlbumArtworkMap] = useState<Record<string, string>>({});
  const [artistProfile, setArtistProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [albumSearchQuery, setAlbumSearchQuery] = useState('');
  const [isAlbumSearchOpen, setIsAlbumSearchOpen] = useState(false);
  const [showAllAlbums, setShowAllAlbums] = useState(false);
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState<'today' | '7d' | '30d' | 'all'>('7d');
  const [modalStats, setModalStats] = useState<{
    totalPlays: number;
    trackBreakdown: Record<string, { plays: number }>;
  }>({
    totalPlays: 0,
    trackBreakdown: {},
  });
  const [loadingModalStats, setLoadingModalStats] = useState(false);
  const [hubStats, setHubStats] = useState<{ totalPlays: number; totalClickThroughs: number }>({
    totalPlays: 0,
    totalClickThroughs: 0,
  });
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadArtistDropCatalog() {
      if (!cleanHandle) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const { data: profileMatch } = await _supabase
          .from('profiles')
          .select('*')
          .or(`artist_handle.ilike.${cleanHandle},handle.ilike.${cleanHandle}`)
          .limit(1)
          .maybeSingle();

        if (!cancelled && profileMatch) {
          setArtistProfile(profileMatch);
        }

        // Check if this artist is the designated Main Artist for a parent label
        const targetHandlesLower = new Set(
          [
            cleanHandle,
            profileMatch?.artist_handle,
            profileMatch?.handle,
          ]
            .map((h) => String(h || '').trim().replace(/^@+/, '').toLowerCase())
            .filter(Boolean)
        );

        if (profileMatch?.parent_label_id) {
          const { data: parentLabel } = await _supabase
            .from('profiles')
            .select('id, handle, artist_handle, main_artist_profile_id')
            .eq('id', profileMatch.parent_label_id)
            .maybeSingle();

          if (parentLabel && parentLabel.main_artist_profile_id === profileMatch.id) {
            if (parentLabel.handle) {
              targetHandlesLower.add(parentLabel.handle.trim().replace(/^@+/, '').toLowerCase());
            }
            if (parentLabel.artist_handle) {
              targetHandlesLower.add(parentLabel.artist_handle.trim().replace(/^@+/, '').toLowerCase());
            }
          }
        }

        const { data, error } = await _supabase
          .from('tracks_pro')
          .select('*')
          .is('deleted_at', null)
          .order('track_order', { ascending: true, nullsFirst: false });

        if (error) throw error;

        const { data: albumMetaRows } = await _supabase
          .from('albums_meta')
          .select('album_name, artist_handle, release_at, artwork_file_path');

        if (!cancelled) {
          const filtered = (data || []).filter((t) => {
            if (t.audio_file_path && String(t.audio_file_path).includes('v1-legacy')) {
              return false;
            }
            const rowHandle = String(t.artist_handle || '')
              .trim()
              .replace(/^@+/, '')
              .toLowerCase();
            return targetHandlesLower.has(rowHandle);
          });
          setTracks(filtered);

          const nextScheduleMap: Record<string, string> = {};
          const nowMs = Date.now();
          (albumMetaRows || []).forEach((meta) => {
            const metaHandle = String(meta.artist_handle || '')
              .trim()
              .replace(/^@+/, '')
              .toLowerCase();
            if (metaHandle && targetHandlesLower.size > 0 && !targetHandlesLower.has(metaHandle)) {
              return;
            }
            if (!meta.album_name || !meta.release_at) return;
            const releaseMs = Date.parse(String(meta.release_at));
            if (!Number.isNaN(releaseMs) && releaseMs > nowMs) {
              const formattedDate = new Date(releaseMs).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              });
              nextScheduleMap[meta.album_name] = formattedDate;
              nextScheduleMap[meta.album_name.trim().toLowerCase()] = formattedDate;
            }
          });
          setAlbumScheduleMap(nextScheduleMap);

          const nextArtworkMap: Record<string, string> = {};
          const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
          (albumMetaRows || []).forEach((meta: any) => {
            const metaHandle = String(meta.artist_handle || '')
              .trim()
              .replace(/^@+/, '')
              .toLowerCase();
            if (metaHandle && targetHandlesLower.size > 0 && !targetHandlesLower.has(metaHandle)) {
              return;
            }
            const cleanName = String(meta?.album_name || '').trim();
            if (!cleanName || !meta?.artwork_file_path) return;

            const resolvedArtUrl = String(meta.artwork_file_path).startsWith('http')
              ? String(meta.artwork_file_path)
              : supabaseUrl
              ? `${supabaseUrl}/storage/v1/object/public/v2-cover-art/${meta.artwork_file_path}`
              : _supabase.storage.from('v2-cover-art').getPublicUrl(String(meta.artwork_file_path))
                  .data.publicUrl;

            if (resolvedArtUrl) {
              nextArtworkMap[cleanName] = resolvedArtUrl;
              nextArtworkMap[cleanName.toLowerCase()] = resolvedArtUrl;
            }
          });
          setAlbumArtworkMap(nextArtworkMap);
        }
      } catch (err) {
        console.error('Error loading artist drop catalog:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadArtistDropCatalog();
    return () => {
      cancelled = true;
    };
  }, [cleanHandle]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://musicmarket.app';

  const resolvedHandle =
    artistProfile?.artist_handle?.trim() || artistProfile?.handle?.trim() || cleanHandle;

  useEffect(() => {
    let cancelled = false;

    async function loadArtistHubStats() {
      const targetHandle = String(resolvedHandle || cleanHandle || '')
        .trim()
        .replace(/^@+/, '')
        .toLowerCase();

      if (!targetHandle) {
        setLoadingStats(false);
        return;
      }

      setLoadingStats(true);
      try {
        const analytics = await getAnalyticsData('all', targetHandle, false, [targetHandle]);
        if (!cancelled && analytics) {
          setHubStats({
            totalPlays: Number(analytics.totalPlays || 0),
            totalClickThroughs: Number(analytics.totalClickThroughs || 0),
          });
        }
      } catch (err) {
        console.error('Error loading artist hub stats:', err);
      } finally {
        if (!cancelled) {
          setLoadingStats(false);
        }
      }
    }

    loadArtistHubStats();
    return () => {
      cancelled = true;
    };
  }, [resolvedHandle, cleanHandle]);

  useEffect(() => {
    if (!isAnalyticsOpen) return;
    let cancelled = false;

    async function loadModalAnalytics() {
      const targetHandle = String(resolvedHandle || cleanHandle || '')
        .trim()
        .replace(/^@+/, '')
        .toLowerCase();

      setLoadingModalStats(true);
      try {
        const analytics = await getAnalyticsData(
          analyticsTimeframe,
          targetHandle || undefined,
          false,
          targetHandle ? [targetHandle] : []
        );
        if (!cancelled && analytics) {
          setModalStats({
            totalPlays: Number(analytics.totalPlays || 0),
            trackBreakdown: analytics.trackBreakdown || {},
          });
        }
      } catch (err) {
        console.error('Error loading drop modal analytics:', err);
      } finally {
        if (!cancelled) {
          setLoadingModalStats(false);
        }
      }
    }

    loadModalAnalytics();
    return () => {
      cancelled = true;
    };
  }, [isAnalyticsOpen, analyticsTimeframe, resolvedHandle, cleanHandle]);

  // Audio / Impulse Player link for this artist
  const audioPlayerUrl = `${origin}/artist/${encodeURIComponent(resolvedHandle)}`;

  const handleCopy = (url: string, key: string) => {
    navigator.clipboard.writeText(url);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  const formattedHandleTitle = cleanHandle
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

  const displayArtistName =
    artistProfile?.stage_name?.trim() ||
    artistProfile?.name?.trim() ||
    formattedHandleTitle ||
    'Artist';

  const trackIncludesAlbum = (track: any, albumName: string) =>
    Boolean(track.album_name) &&
    String(track.album_name)
      .split(',')
      .map((s: string) => s.trim())
      .includes(albumName);

  const uniqueAlbums = Array.from(
    new Set(
      tracks.flatMap((t) =>
        t.album_name
          ? String(t.album_name)
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean)
          : []
      )
    )
  ).sort((a, b) => {
    const indexA = tracks.find((t) => trackIncludesAlbum(t, a))?.album_index ?? 9999;
    const indexB = tracks.find((t) => trackIncludesAlbum(t, b))?.album_index ?? 9999;
    return indexA - indexB;
  });

  const TRACK_PREVIEW_LIMIT = 6;
  const ALBUM_PREVIEW_LIMIT = 4;

  const filteredAlbums = uniqueAlbums.filter((albumName) => {
    const q = albumSearchQuery.trim().toLowerCase();
    if (!q) return true;
    const matchesAlbumName = albumName.toLowerCase().includes(q);
    const matchesTrackInAlbum = tracks
      .filter((t) => trackIncludesAlbum(t, albumName))
      .some(
        (t) =>
          t.title?.toLowerCase().includes(q) ||
          t.artist_handle?.toLowerCase().includes(q)
      );
    return matchesAlbumName || matchesTrackInAlbum;
  });

  const isFilteringAlbums = Boolean(albumSearchQuery.trim());
  const visibleAlbums =
    showAllAlbums || isFilteringAlbums
      ? filteredAlbums
      : filteredAlbums.slice(0, ALBUM_PREVIEW_LIMIT);

  const filteredTracks = tracks.filter((t) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title?.toLowerCase().includes(q) ||
      t.album_name?.toLowerCase().includes(q) ||
      t.artist_handle?.toLowerCase().includes(q)
    );
  });

  const isFilteringTracks = Boolean(searchQuery.trim());
  const visibleTracks =
    showAllTracks || isFilteringTracks
      ? filteredTracks
      : filteredTracks.slice(0, TRACK_PREVIEW_LIMIT);

  return (
    <main className="min-h-screen w-full bg-neutral-950 text-white px-3 py-6 sm:px-6 sm:py-8 flex flex-col items-center touch-manipulation selection:bg-[#ff8c00] selection:text-black">
      <div className="w-full max-w-4xl space-y-6 text-left">
        {/* Top Artist Header & Copy Audio Player Link */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <span className="inline-block text-[10px] font-black uppercase tracking-wider text-[#ff8c00] bg-[#ff8c00]/10 border border-[#ff8c00]/30 px-2.5 py-0.5 rounded-md">
                Artist Hub
              </span>
              <h1 className="text-2xl font-extrabold text-white truncate pt-0.5">
                {displayArtistName}
              </h1>
              <p className="text-xs text-[#ff8c00] font-bold truncate">@{resolvedHandle}</p>
            </div>

            <button
              type="button"
              onClick={() => setIsAnalyticsOpen(true)}
              className="w-[38px] h-[38px] rounded-[10px] bg-[#1e1e1e] hover:bg-[#252525] border border-[#333] hover:border-purple-500 flex items-center justify-center transition-all cursor-pointer shadow-md flex-shrink-0"
              title="Play Analytics"
              aria-label="Play Analytics"
            >
              <svg className="w-4 h-4" fill="none" strokeWidth="2.5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path stroke="#ff8c00" strokeLinecap="round" strokeLinejoin="round" d="M6 20v-6" />
                <path stroke="#2ecc71" strokeLinecap="round" strokeLinejoin="round" d="M12 20V4" />
                <path stroke="#ff8c00" strokeLinecap="round" strokeLinejoin="round" d="M18 20V10" />
              </svg>
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={() => handleCopy(audioPlayerUrl, 'audio_player')}
              className="bg-neutral-800 hover:bg-neutral-700 text-[#ff8c00] font-extrabold px-4 py-2.5 rounded-xl text-xs border border-[#ff8c00]/40 cursor-pointer transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap flex-shrink-0"
            >
              <svg
                className="w-4 h-4 text-[#ff8c00]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                />
              </svg>
              <span>
                {copiedKey === 'audio_player' ? 'Copied Audio Player Link!' : 'Copy Audio Player Link'}
              </span>
            </button>
          </div>
        </div>

        {/* Artist Total Plays Card */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#ff8c00] block">
              Hub Momentum
            </span>
            <div className="flex items-baseline gap-2.5">
              <span className="text-2xl font-extrabold text-white">
                {loadingStats ? '—' : hubStats.totalPlays.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-neutral-300">Total Plays</span>
            </div>
            <p className="text-[11px] text-neutral-400">
              Every share of your hub and drop links drives listeners straight to your audio.
            </p>
          </div>
        </div>

        {/* Albums & Projects Section */}
        {!loading && uniqueAlbums.length > 0 && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-start sm:items-center flex-wrap gap-3">
              <div>
                <h2 className="font-semibold text-lg text-[#ff8c00]">
                  Albums &amp; Projects ({uniqueAlbums.length})
                </h2>
                <p className="text-sm text-neutral-400">
                  Copy a direct link to send listeners straight into a specific album in the player.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {filteredAlbums.length > ALBUM_PREVIEW_LIMIT && !isFilteringAlbums && (
                  <button
                    type="button"
                    onClick={() => setShowAllAlbums((prev) => !prev)}
                    className="bg-neutral-800 hover:bg-neutral-700 text-[#ff8c00] font-bold px-3 py-2 rounded-xl text-xs border border-neutral-700 cursor-pointer transition-all"
                  >
                    {showAllAlbums ? 'Show Less' : `Show All (${filteredAlbums.length})`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsAlbumSearchOpen((prev) => {
                      const next = !prev;
                      if (!next) setAlbumSearchQuery('');
                      return next;
                    });
                  }}
                  className={`font-bold px-3 py-2 rounded-xl text-xs border cursor-pointer transition-all flex items-center gap-1.5 ${
                    isAlbumSearchOpen
                      ? 'bg-[#ff8c00] text-neutral-950 border-[#ff8c00]'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border-neutral-700'
                  }`}
                >
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <span>{isAlbumSearchOpen ? 'Hide Search' : 'Search'}</span>
                </button>
              </div>
            </div>

            {isAlbumSearchOpen && (
              <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                    Album Index Search
                  </label>
                  {albumSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setAlbumSearchQuery('')}
                      className="text-xs text-[#ff8c00] hover:underline cursor-pointer"
                    >
                      Clear filter
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Search projects by title or song..."
                  value={albumSearchQuery}
                  onChange={(e) => setAlbumSearchQuery(e.target.value)}
                  className="w-full bg-neutral-900 border border-neutral-800 focus:border-[#ff8c00] px-4 py-2.5 rounded-xl text-base sm:text-xs text-white outline-none touch-manipulation"
                  autoFocus
                />
              </div>
            )}

            {visibleAlbums.length === 0 ? (
              <div className="text-center py-6 text-neutral-500 text-xs bg-neutral-950 rounded-xl border border-neutral-800">
                No albums or projects matching &ldquo;{albumSearchQuery}&rdquo;
              </div>
            ) : (
              <div className="space-y-3">
                {visibleAlbums.map((albumName, idx) => {
                const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
                const albumTracks = tracks.filter((t) => trackIncludesAlbum(t, albumName));
                const firstWithArt = albumTracks.find((t) => t.artwork_url || t.artwork_file_path);
                const fallbackTrackArtUrl =
                  firstWithArt?.artwork_url ||
                  (firstWithArt?.artwork_file_path && supabaseUrl
                    ? `${supabaseUrl}/storage/v1/object/public/v2-cover-art/${firstWithArt.artwork_file_path}`
                    : null);
                const trimmedAlbumKey = String(albumName || '').trim();
                const albumArtUrl =
                  albumArtworkMap[trimmedAlbumKey] ||
                  albumArtworkMap[trimmedAlbumKey.toLowerCase()] ||
                  fallbackTrackArtUrl;

                const albumShareUrl = `${origin}/artist/${encodeURIComponent(
                  resolvedHandle
                )}?album=${encodeURIComponent(albumName)}`;
                const albumCopyKey = `album_${idx}_${albumName}`;
                const isAlbumCopied = copiedKey === albumCopyKey;
                const scheduledAlbumLabel =
                  albumScheduleMap[albumName] ||
                  albumScheduleMap[albumName?.trim().toLowerCase()] ||
                  null;

                return (
                  <div
                    key={albumCopyKey}
                    className="bg-neutral-950 border border-neutral-800/80 p-3.5 sm:p-4 rounded-xl flex items-center justify-between gap-3 sm:gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-neutral-900 border border-neutral-800 overflow-hidden flex-shrink-0 flex items-center justify-center">
                        {albumArtUrl ? (
                          <img
                            src={albumArtUrl}
                            alt={albumName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[8px] font-black text-neutral-600">PROJECT</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3 className="text-sm font-bold text-white truncate">{albumName}</h3>
                          {scheduledAlbumLabel && (
                            <span className="text-[9px] bg-[#ff8c00]/10 text-[#ff8c00] border border-[#ff8c00]/30 px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider flex-shrink-0">
                              Scheduled · {scheduledAlbumLabel}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-neutral-500 truncate block">
                          {albumTracks.length} Track{albumTracks.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy(albumShareUrl, albumCopyKey)}
                      className="bg-neutral-800 hover:bg-neutral-700 text-[#ff8c00] font-bold px-3 py-2 rounded-lg text-[11px] sm:text-xs cursor-pointer border border-neutral-700 hover:border-[#ff8c00]/50 transition-all whitespace-nowrap flex items-center gap-1.5 flex-shrink-0"
                    >
                      <svg
                        className="w-3.5 h-3.5 text-[#ff8c00]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13 10V3L4 14h7v7l9-11h-7z"
                        />
                      </svg>
                      <span>{isAlbumCopied ? 'Copied!' : 'Copy Album Link'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
            )}

            {!showAllAlbums && !isFilteringAlbums && filteredAlbums.length > ALBUM_PREVIEW_LIMIT && (
              <button
                type="button"
                onClick={() => setShowAllAlbums(true)}
                className="w-full py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-[#ff8c00] cursor-pointer transition-all"
              >
                Show All {filteredAlbums.length} Albums &amp; Projects
              </button>
            )}
          </div>
        )}

        {/* Catalogue & Drop Links Section (Read-Only: No Edit or Delete) */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex justify-between items-start sm:items-center flex-wrap gap-3">
            <div>
              <h2 className="font-semibold text-lg text-[#ff8c00]">Catalogue &amp; Drop Links</h2>
              <p className="text-sm text-neutral-400">
                Download songs or copy individual drop links for social posts and promos.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {filteredTracks.length > TRACK_PREVIEW_LIMIT && !isFilteringTracks && (
                <button
                  type="button"
                  onClick={() => setShowAllTracks((prev) => !prev)}
                  className="bg-neutral-800 hover:bg-neutral-700 text-[#ff8c00] font-bold px-3 py-2 rounded-xl text-xs border border-neutral-700 cursor-pointer transition-all"
                >
                  {showAllTracks ? 'Show Less' : `Show All (${filteredTracks.length})`}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsSearchOpen((prev) => {
                    const next = !prev;
                    if (!next) setSearchQuery('');
                    return next;
                  });
                }}
                className={`font-bold px-3 py-2 rounded-xl text-xs border cursor-pointer transition-all flex items-center gap-1.5 ${
                  isSearchOpen
                    ? 'bg-[#ff8c00] text-neutral-950 border-[#ff8c00]'
                    : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border-neutral-700'
                }`}
              >
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <span>{isSearchOpen ? 'Hide Search' : 'Search'}</span>
              </button>
            </div>
          </div>

          {isSearchOpen && (
            <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                  Filter Catalogue
                </label>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-[#ff8c00] hover:underline cursor-pointer"
                  >
                    Clear filter
                  </button>
                )}
              </div>
              <input
                type="text"
                placeholder="Search by track title or album..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-neutral-900 border border-neutral-800 focus:border-[#ff8c00] px-4 py-2.5 rounded-xl text-base sm:text-xs text-white outline-none touch-manipulation"
                autoFocus
              />
            </div>
          )}

          {loading ? (
            <div className="text-center py-8 text-neutral-500 text-xs">Loading catalogue...</div>
          ) : filteredTracks.length === 0 ? (
            <div className="text-center py-8 text-neutral-500 text-xs bg-neutral-950 rounded-xl border border-neutral-800">
              {searchQuery
                ? `No tracks found matching "${searchQuery}"`
                : `No tracks found for @${resolvedHandle}.`}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTracks.map((track) => {
                const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
                const trackHandle = (track.artist_handle || resolvedHandle).trim();
                const dropUrl = `${origin}/artist/${encodeURIComponent(trackHandle)}?drop=${track.id}`;
                const downloadUrl =
                  track.audio_file_path && supabaseUrl
                    ? track.audio_file_path.startsWith('http')
                      ? track.audio_file_path
                      : `${supabaseUrl}/storage/v1/object/public/v2-audio-vault/${track.audio_file_path}`
                    : null;
                const directTrackArtworkUrl =
                  track.artwork_url ||
                  (track.artwork_file_path && supabaseUrl
                    ? `${supabaseUrl}/storage/v1/object/public/v2-cover-art/${track.artwork_file_path}`
                    : null);
                const firstTrackAlbumName = track.album_name
                  ? String(track.album_name)
                      .split(',')
                      .map((s: string) => s.trim())
                      .find(Boolean) || ''
                  : '';
                const matchedAlbumCoverUrl = firstTrackAlbumName
                  ? albumArtworkMap[firstTrackAlbumName] ||
                    albumArtworkMap[firstTrackAlbumName.toLowerCase()] ||
                    null
                  : null;
                const artworkUrl = directTrackArtworkUrl || matchedAlbumCoverUrl;

                const dropCopyKey = `drop_${track.id}`;
                const isDropCopied = copiedKey === dropCopyKey;
                const trackReleaseMs = track.release_at ? Date.parse(String(track.release_at)) : NaN;
                const isTrackScheduled =
                  Boolean(track.is_scheduled) ||
                  (!Number.isNaN(trackReleaseMs) && trackReleaseMs > Date.now());
                const scheduledTrackLabel =
                  !Number.isNaN(trackReleaseMs) && trackReleaseMs > Date.now()
                    ? new Date(trackReleaseMs).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })
                    : null;

                return (
                  <div
                    key={track.id}
                    className="bg-neutral-950 border border-neutral-800/80 p-3.5 sm:p-4 rounded-xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4"
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-3 min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-neutral-900 border border-neutral-800 overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {artworkUrl ? (
                            <img
                              src={artworkUrl}
                              alt={track.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] font-black text-neutral-600">ART</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <h3 className="text-sm font-bold text-white truncate">{track.title}</h3>
                            {isTrackScheduled && (
                              <span className="text-[9px] bg-[#ff8c00]/10 text-[#ff8c00] border border-[#ff8c00]/30 px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider flex-shrink-0">
                                {scheduledTrackLabel ? `Scheduled · ${scheduledTrackLabel}` : 'Scheduled'}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-neutral-500 truncate block">
                            {track.album_name ? `Album: ${track.album_name}` : 'Direct Download Enabled'}
                            {trackHandle ? ` • @${trackHandle}` : ''}
                          </span>
                        </div>
                      </div>


                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-start sm:justify-end flex-shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-900">


                      {downloadUrl && (
                        <a
                          href={downloadUrl}
                          download
                          className="bg-neutral-800 hover:bg-neutral-700 text-white font-bold px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-lg text-[11px] sm:text-xs cursor-pointer border border-neutral-700 transition-all whitespace-nowrap flex items-center gap-1"
                          title="Download Audio Master"
                        >
                          <svg
                            className="w-3.5 h-3.5 text-[#ff8c00]"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          <span>Download</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopy(dropUrl, dropCopyKey)}
                        className="bg-neutral-800 hover:bg-neutral-700 text-[#ff8c00] font-bold px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-lg text-[11px] sm:text-xs cursor-pointer border border-neutral-700 transition-all whitespace-nowrap flex items-center gap-1"
                      >
                        <svg
                          className="w-3.5 h-3.5 text-[#ff8c00]"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M13 10V3L4 14h7v7l9-11h-7z"
                          />
                        </svg>
                        <span>{isDropCopied ? 'Copied!' : 'Drop Link'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {!showAllTracks && !isFilteringTracks && filteredTracks.length > TRACK_PREVIEW_LIMIT && (
                <button
                  type="button"
                  onClick={() => setShowAllTracks(true)}
                  className="w-full py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-[#ff8c00] cursor-pointer transition-all"
                >
                  Show All {filteredTracks.length} Tracks
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {isAnalyticsOpen && (
        <div className="fixed inset-0 h-[100dvh] w-full bg-neutral-950/85 backdrop-blur-md flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto overscroll-y-contain touch-manipulation">
          <div className="bg-neutral-900 border border-purple-500/35 rounded-3xl w-full max-w-xl p-4 sm:p-6 my-auto space-y-5 text-left shadow-2xl max-h-[88dvh] overflow-y-auto overscroll-y-contain touch-manipulation">
            <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md border bg-purple-500/20 text-purple-400 border-purple-500/30">
                  Drop Analytics
                </span>
                <h3 className="font-extrabold text-xl text-white mt-1">
                  Plays for @{resolvedHandle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAnalyticsOpen(false)}
                className="text-neutral-500 hover:text-white font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex bg-neutral-950 p-1.5 rounded-xl border border-neutral-800 w-fit">
              {(['today', '7d', '30d', 'all'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setAnalyticsTimeframe(tf)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                    analyticsTimeframe === tf
                      ? 'bg-purple-600 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {tf === '7d' ? '7D' : tf === '30d' ? '30D' : tf === 'today' ? 'Today' : 'All'}
                </button>
              ))}
            </div>

            {loadingModalStats ? (
              <div className="text-center py-10 text-neutral-500 text-xs">Loading play stats...</div>
            ) : (
              <>
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-1">
                  <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-bold">
                    Total Plays
                  </span>
                  <h4 className="text-2xl font-extrabold text-white">
                    {modalStats.totalPlays.toLocaleString()}
                  </h4>
                  <p className="text-[11px] text-neutral-400">Audio player interactions</p>
                </div>

                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                    Catalogue Breakdown
                  </h4>

                  {tracks.length === 0 ? (
                    <div className="text-neutral-500 text-xs py-6 text-center bg-neutral-950 rounded-xl border border-neutral-800">
                      No tracks found for @{resolvedHandle}.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {[...tracks]
                        .sort((a, b) => {
                          const idA = String(a.id || '');
                          const idB = String(b.id || '');
                          const playsA = Number(
                            (modalStats.trackBreakdown[idA] || modalStats.trackBreakdown[idA.toLowerCase()])?.plays || 0
                          );
                          const playsB = Number(
                            (modalStats.trackBreakdown[idB] || modalStats.trackBreakdown[idB.toLowerCase()])?.plays || 0
                          );
                          return playsB - playsA;
                        })
                        .map((track) => {
                          const rawId = String(track.id || '');
                          const plays = Number(
                            (modalStats.trackBreakdown[rawId] || modalStats.trackBreakdown[rawId.toLowerCase()])?.plays || 0
                          );

                          return (
                            <div
                              key={track.id}
                              className="bg-neutral-950 border border-neutral-800 p-3 rounded-xl flex items-center justify-between gap-4"
                            >
                              <div className="min-w-0">
                                <h5 className="text-xs font-bold text-white truncate">{track.title}</h5>
                                <span className="text-[10px] text-neutral-500 truncate block">
                                  {track.album_name || 'Single Release'}
                                </span>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <span className="text-[10px] text-neutral-500 block">Plays</span>
                                <span className="text-xs font-bold text-white">{plays}</span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setIsAnalyticsOpen(false)}
                className="w-full bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer transition-all"
              >
                Close Analytics
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
