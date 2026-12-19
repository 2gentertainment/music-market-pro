'use client';

import React, { useState, useEffect, useRef } from 'react';
import { supabase as _supabase } from '@/utils/supabase';



interface ImpulsePlayerProps {
  trackId: string | number;
}

export default function ImpulsePlayer({ trackId }: ImpulsePlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  
  const [track, setTrack] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(true);
  const [resolvedArtistHandle, setResolvedArtistHandle] = useState<string | null>(null);
  const [isTwoGBrand, setIsTwoGBrand] = useState(false);
  const [isStripeVerified, setIsStripeVerified] = useState(false);	


  useEffect(() => {
    async function fetchSingleTrack() {
      setLoading(true);
      try {
           const { data, error } = await _supabase
          .from('tracks_pro')
          .select('*')
          .eq('id', trackId)
          .is('deleted_at', null)
          .maybeSingle();


        if (error) throw error;

        if (data) {
          const nowMs = Date.now();
          const trackReleaseMs = data?.release_at ? Date.parse(String(data.release_at)) : NaN;
          const isTrackScheduled =
            Boolean(data?.is_scheduled) ||
            (!Number.isNaN(trackReleaseMs) && trackReleaseMs > nowMs);

          if (isTrackScheduled) {
            setTrack(null);
            return;
          }

          if (data?.album_name) {
            const albumNames = String(data.album_name)
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean);

            if (albumNames.length > 0) {
              const { data: albumMetaRows } = await _supabase
                .from('albums_meta')
                .select('album_name, release_at');

              const futureAlbumKeys = new Set<string>();
              if (Array.isArray(albumMetaRows)) {
                albumMetaRows.forEach((meta) => {
                  const key = String(meta?.album_name || '')
                    .trim()
                    .toLowerCase()
                    .replace(/\s+/g, ' ');
                  if (!key || !meta?.release_at) return;
                  const releaseMs = Date.parse(String(meta.release_at));
                  if (!Number.isNaN(releaseMs) && releaseMs > nowMs) {
                    futureAlbumKeys.add(key);
                  }
                });
              }

              const allAlbumsUnreleased = albumNames.every((name) =>
                futureAlbumKeys.has(name.trim().toLowerCase().replace(/\s+/g, ' '))
              );

              if (allAlbumsUnreleased) {
                setTrack(null);
                return;
              }
            }
          }

          let audioUrl = data.audio_file_path;
          if (audioUrl && !audioUrl.startsWith('http')) {
            audioUrl = _supabase.storage.from('v2-audio-vault').getPublicUrl(audioUrl).data.publicUrl;
          }

          let artUrl = data.artwork_url;
          if (data.artwork_file_path && !data.artwork_file_path.startsWith('http')) {
            artUrl = _supabase.storage.from('v2-cover-art').getPublicUrl(data.artwork_file_path).data.publicUrl;
          }

                    setTrack({
            ...data,
            audio_file_path: audioUrl,
            artwork_url: artUrl,
          });

          const rawHandle = data.artist_handle?.trim() || '';
          let stripeVerified = false;

          if (!rawHandle) {
            setResolvedArtistHandle(null);
          } else {
            const { data: matchedProfile } = await _supabase
              .from('profiles')
              .select('id, handle, artist_handle, tier, main_artist_profile_id, parent_label_id, stripe_account_id, stripe_payouts_verified')
              .or(`handle.ilike.${rawHandle},artist_handle.ilike.${rawHandle}`)
              .limit(1)
              .maybeSingle();

            if (matchedProfile) {
              stripeVerified = Boolean(
                matchedProfile.stripe_account_id && matchedProfile.stripe_payouts_verified
              );

              if (!stripeVerified && matchedProfile.parent_label_id) {
                const { data: parentStripeProfile } = await _supabase
                  .from('profiles')
                  .select('stripe_account_id, stripe_payouts_verified')
                  .eq('id', matchedProfile.parent_label_id)
                  .maybeSingle();

                stripeVerified = Boolean(
                  parentStripeProfile?.stripe_account_id &&
                    parentStripeProfile?.stripe_payouts_verified
                );
              }

              let designatedMainHandle: string | null = null;
              if (matchedProfile.main_artist_profile_id) {
                const { data: designatedMain } = await _supabase
                  .from('profiles')
                  .select('artist_handle, handle')
                  .eq('id', matchedProfile.main_artist_profile_id)
                  .maybeSingle();
                designatedMainHandle =
                  designatedMain?.artist_handle?.trim() ||
                  designatedMain?.handle?.trim() ||
                  null;
              }

              const isLabelRow =
                matchedProfile.tier === 'label' ||
                (matchedProfile.handle &&
                  matchedProfile.handle.trim().toLowerCase() === rawHandle.toLowerCase() &&
                  matchedProfile.artist_handle);

              if (designatedMainHandle) {
                setResolvedArtistHandle(designatedMainHandle);
              } else if (matchedProfile.artist_handle?.trim()) {
                setResolvedArtistHandle(matchedProfile.artist_handle.trim());
              } else if (isLabelRow) {
                const { data: firstRoster } = await _supabase
                  .from('profiles')
                  .select('artist_handle, handle, created_at')
                  .eq('parent_label_id', matchedProfile.id)
                  .neq('id', matchedProfile.id)
                  .order('created_at', { ascending: true })
                  .limit(1)
                  .maybeSingle();

                setResolvedArtistHandle(
                  firstRoster?.artist_handle?.trim() ||
                    firstRoster?.handle?.trim() ||
                    rawHandle
                );
              } else {
                setResolvedArtistHandle(rawHandle);
              }
            } else {
              setResolvedArtistHandle(rawHandle);
            }
          }

          setIsStripeVerified(stripeVerified);

          const candidateHandles = Array.from(
            new Set(
              [rawHandle, data.artist_handle, resolvedArtistHandle]
                .map((h) => String(h || '').trim().toLowerCase())
                .filter(Boolean)
            )
          );

          let matchedTwoG = candidateHandles.some((h) => h.includes('2g'));

          const isTwoGProfile = (p: any) =>
            Boolean(
              p &&
                (p.is_super_admin ||
                  String(p.email || '').trim().toLowerCase() === 'lakimgolden@gmail.com' ||
                  String(p.handle || '').toLowerCase().includes('2g') ||
                  String(p.artist_handle || '').toLowerCase().includes('2g'))
            );

          if (!matchedTwoG && candidateHandles.length > 0) {
            const safeHandles = candidateHandles.map((h) => h.replace(/[,()]/g, ''));
            const { data: profileMatch } = await _supabase
              .from('profiles')
              .select('id, handle, artist_handle, email, is_super_admin, parent_label_id')
              .or(
                safeHandles
                  .map((h) => `handle.ilike.${h},artist_handle.ilike.${h}`)
                  .join(',')
              )
              .limit(1)
              .maybeSingle();

            if (profileMatch) {
              matchedTwoG = isTwoGProfile(profileMatch);

              if (!matchedTwoG && profileMatch.parent_label_id) {
                const { data: parentProfile } = await _supabase
                  .from('profiles')
                  .select('id, handle, artist_handle, email, is_super_admin')
                  .eq('id', profileMatch.parent_label_id)
                  .maybeSingle();

                matchedTwoG = isTwoGProfile(parentProfile);
              }
            }
          }

          setIsTwoGBrand(matchedTwoG);
        }
      } catch (err) {

        console.error('Error fetching impulse drop track:', err);
      } finally {
        setLoading(false);
      }
    }

    if (trackId) {
      fetchSingleTrack();
    }
  }, [trackId]);

    function getVisitorId(): string {
    if (typeof window === 'undefined') return 'server';
    let vid = localStorage.getItem('mm_visitor_id');
    if (!vid) {
      vid = `v_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;
      localStorage.setItem('mm_visitor_id', vid);
    }
    return vid;
  }

  async function logImpulseEvent(
    eventType: 'play' | 'outbound_stream',
    extraMetadata: Record<string, any> = {}
  ) {
    if (!track?.id) return;
    const ownerHandle = (resolvedArtistHandle || track.artist_handle || '').trim().toLowerCase();
    if (!ownerHandle) return;

    try {
      await _supabase.from('analytics_events_v2').insert({
        event_type: eventType,
        track_id: String(track.id),
        artist_handle: ownerHandle,
        visitor_id: getVisitorId(),
        metadata: {
          track_title: track.title || null,
          album_name: track.album_name || null,
          source: 'impulse_player',
          ...extraMetadata,
        },
      });
    } catch (err) {
      console.error(`Failed to log ${eventType} event on ImpulsePlayer:`, err);
    }
  }

  const syncImpulseMediaSession = (
    currentTrack: any,
    handle: string | null,
    playingState: boolean
  ) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    try {
      if (!currentTrack) {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
        return;
      }

      const displayHandle =
        handle || currentTrack.artist_handle?.trim() || '2g-entertainment';
      const artworkUrl =
        currentTrack.artwork_url ||
        'https://27593217-482041110881488807.preview.editmysite.com/uploads/2/7/5/9/27593217/logo-box_orig.jpg';

      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title || 'Untitled Drop',
        artist: `@${displayHandle}`,
        album: currentTrack.album_name || 'Official Single Drop',
        artwork: [
          { src: artworkUrl, sizes: '96x96', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '128x128', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '192x192', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '256x256', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '512x512', type: 'image/jpeg' },
        ],
      });

      navigator.mediaSession.playbackState = playingState ? 'playing' : 'paused';
    } catch {
      // Ignore MediaMetadata errors on unsupported browsers
    }
  };

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    syncImpulseMediaSession(track, resolvedArtistHandle, isPlaying);

    const setHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Unsupported action on current browser/OS
      }
    };

    setHandler('play', () => {
      if (audioRef.current && track?.audio_file_path) {
        audioRef.current
          .play()
          .then(() => {
            setIsPlaying(true);
            syncImpulseMediaSession(track, resolvedArtistHandle, true);
            logImpulseEvent('play');
          })
          .catch((err) => {
            if (err?.name !== 'AbortError') {
              console.error('Impulse mediaSession play error:', err);
            }
          });
      }
    });

    setHandler('pause', () => {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
        syncImpulseMediaSession(track, resolvedArtistHandle, false);
      }
    });

    setHandler('seekto', (details) => {
      if (
        audioRef.current &&
        typeof details.seekTime === 'number' &&
        !isNaN(details.seekTime)
      ) {
        audioRef.current.currentTime = details.seekTime;
        setCurrentTime(details.seekTime);
      }
    });

    return () => {
      setHandler('play', null);
      setHandler('pause', null);
      setHandler('seekto', null);
    };
  }, [track, resolvedArtistHandle, isPlaying]);

  const togglePlay = () => {
    if (!audioRef.current || !track?.audio_file_path) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      const playPromise = audioRef.current.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            logImpulseEvent('play');
          })
          .catch((err) => {
            if (err?.name !== 'AbortError') {
              console.error('Impulse audio playback error:', err);
            }
          });
      } else {
        logImpulseEvent('play');
      }
      setIsPlaying(true);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      setDuration(audioRef.current.duration || 0);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = Number(e.target.value);
    setCurrentTime(newTime);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs)) return '0:00';
    const minutes = Math.floor(secs / 60);
    const seconds = Math.floor(secs % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  const handleBuyTrack = async () => {
    if (!isStripeVerified || !track || !track.id) return;
    try {
      const response = await fetch('/api/checkout/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          items: [{ 
            itemType: 'single', 
            trackId: String(track.id), 
            price: track.price, 
            title: track.title,
            artistHandle: resolvedArtistHandle || track.artist_handle

          }]
        })
      });
      const responseText = await response.text();
      let session;
      try {
        session = JSON.parse(responseText);
      } catch (parseErr) {
        console.error('Non-JSON server response:', responseText);
        alert('Server error: received invalid response from checkout route.');
        return;
      }

      if (session.url) {
        window.location.href = session.url;
      } else {
        alert(session.error || 'Could not initiate checkout.');
      }
    } catch (err) {
      console.error('Stripe checkout error:', err);
      alert('Network error connecting to payment gateway.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex items-center justify-center text-sm text-neutral-400">
        Loading drop...
      </div>
    );
  }

  if (!track) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex items-center justify-center text-sm text-neutral-400">
        Track drop not found or unavailable.
      </div>
    );
  }

  const hasStreamLinks = Boolean(
    track.spotify_url?.trim() ||
      track.apple_music_url?.trim() ||
      track.tidal_url?.trim() ||
      track.youtube_url?.trim() ||
      track.pandora_url?.trim()
  );

  return (
    <div className="h-[100dvh] w-full bg-neutral-950 text-white flex flex-col items-center justify-center p-3 sm:p-4 touch-manipulation overflow-hidden selection:bg-[#ff8c00] selection:text-black">
      <style jsx>{`
        @keyframes shine {
          0% { transform: translateX(-150%); }
          100% { transform: translateX(200%); }
        }
        .animate-shine {
          animation: shine 2.5s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }

        /* 11s total loop: Line 1 holds ~5.5s, Line 2 ~2.75s, Line 3 ~2.75s */
        @keyframes tickerSlot1 {
          0%, 46% { transform: translateY(0%); opacity: 1; }
          51%, 95% { transform: translateY(-110%); opacity: 0; }
          100% { transform: translateY(0%); opacity: 1; }
        }

        @keyframes tickerSlot2 {
          0%, 46% { transform: translateY(110%); opacity: 0; }
          51%, 70% { transform: translateY(0%); opacity: 1; }
          75%, 100% { transform: translateY(-110%); opacity: 0; }
        }

        @keyframes tickerSlot3 {
          0%, 70% { transform: translateY(110%); opacity: 0; }
          75%, 95% { transform: translateY(0%); opacity: 1; }
          100% { transform: translateY(-110%); opacity: 0; }
        }

        .animate-buy-line-1 {
          animation: tickerSlot1 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .animate-buy-line-2 {
          animation: tickerSlot2 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .animate-buy-line-3 {
          animation: tickerSlot3 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }

        @keyframes mmImpulsePromoVerticalCycle {
          0%, 65% {
            transform: translateY(0);
          }
          70%, 95% {
            transform: translateY(-20px);
          }
          100% {
            transform: translateY(0);
          }
        }

        @keyframes mmImpulsePromoGlowPulse {
          0%, 100% {
            text-shadow:
              0 0 7px rgba(255, 140, 0, 0.45),
              0 0 14px rgba(46, 204, 113, 0.15);
          }
          50% {
            text-shadow:
              0 0 12px rgba(255, 140, 0, 0.8),
              0 0 22px rgba(46, 204, 113, 0.32);
          }
        }

        .mm-impulse-promo-track {
          display: flex;
          flex-direction: column;
          animation: mmImpulsePromoVerticalCycle 15s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }

        .group:hover .mm-impulse-promo-track {
          animation-play-state: paused;
        }

        .mm-impulse-promo-hype {
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.4px;
          color: #ff9d2e;
          animation: mmImpulsePromoGlowPulse 2s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          .animate-buy-line-1,
          .animate-buy-line-2,
          .animate-buy-line-3,
          .mm-impulse-promo-track,
          .mm-impulse-promo-hype {
            animation: none !important;
            transform: none !important;
          }
          .animate-buy-line-2,
          .animate-buy-line-3 {
            display: none !important;
          }
        }
      `}</style>

      <div className="w-full max-w-[420px] max-h-full mx-auto bg-neutral-900 border border-neutral-800 rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col items-center justify-between gap-3 sm:gap-4 relative overflow-hidden touch-manipulation">
        
        {/* Header Branding */}
        <div className="text-center">
          <span className="text-[10px] bg-[#ff8c00]/15 border border-[#ff8c00]/40 text-[#ff8c00] px-3.5 py-1 rounded-full font-extrabold uppercase tracking-widest shadow-[0_0_15px_rgba(255,140,0,0.25)]">
            Official Single Drop
          </span>
        </div>

        {/* Large Artwork with Play Overlay */}
        <div className="relative group w-44 h-44 sm:w-60 sm:h-60 shrink-0 rounded-2xl overflow-hidden shadow-2xl border border-neutral-800 bg-neutral-950 cursor-pointer" onClick={togglePlay}>
          <img 
            src={track.artwork_url || 'https://27593217-482041110881488807.preview.editmysite.com/uploads/2/7/5/9/27593217/logo-box_orig.jpg'} 
            alt={track.title} 
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity">
            <div className="w-16 h-16 rounded-full bg-[#ff8c00] text-neutral-950 flex items-center justify-center shadow-xl shadow-[#ff8c00]/40">
              {!isPlaying ? (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
              )}
            </div>
          </div>
        </div>

                {/* Track Title & Artist Handle */}
        <div className="text-center space-y-1 w-full truncate px-2">
          <h1 className="text-xl font-extrabold text-white truncate">{track.title}</h1>
          <p className="text-xs text-[#ff8c00] font-bold">
            @{resolvedArtistHandle || track.artist_handle?.trim() || '2g-entertainment'}
          </p>
        </div>


        {/* Progress Bar */}
        <div className="w-full space-y-1.5 px-1">
          <input 
            type="range" 
            className="w-full h-1.5 bg-neutral-800 rounded-lg outline-none cursor-pointer accent-[#ff8c00]"
            value={currentTime} 
            min={0} 
            max={duration || 100} 
            step={0.1} 
            onChange={handleSeek}
          />
          <div className="flex justify-between text-[11px] text-neutral-500 font-medium">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* STREAMING PLATFORM BUTTONS (Strict 2-Column Grid) */}
        {hasStreamLinks && (
          <div className="w-full space-y-2">
            <span className="text-[10px] text-neutral-400 uppercase tracking-widest font-extrabold block text-center">
              Stream On Platforms
            </span>
                        <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Spotify', url: track.spotify_url },
                { label: 'Apple Music', url: track.apple_music_url },
                { label: 'Tidal', url: track.tidal_url },
                { label: 'YouTube', url: track.youtube_url },
                { label: 'Pandora', url: track.pandora_url },
              ]
                .filter((item) => Boolean(item.url?.trim()))
                .map((item) => (
                  <a
                    key={item.label}
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => logImpulseEvent('outbound_stream', { platform: item.label })}
                    className="relative overflow-hidden p-2.5 rounded-xl bg-neutral-950 border border-[#ff8c00]/60 hover:border-[#ff8c00] text-neutral-100 hover:text-white transition-all text-xs font-bold flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(255,140,0,0.18)] group"
                  >
                    <span className="absolute inset-0 bg-gradient-to-r from-transparent via-[#ff8c00]/25 to-transparent -translate-x-full group-hover:animate-shine" />
                    {item.label}
                  </a>
                ))}
            </div>

          </div>
        )}

        {/* Direct Purchase Button with Continuous Seamless Shine & Pattern-Interrupt Copy */}
        {isStripeVerified && Number(track.price) > 0 && (
          <button
            type="button"
            onClick={handleBuyTrack}
            aria-label={`Buy Single $${track.price} — Buy & Support Indie Music. Includes: MP3, Stream Links & Ringtones!`}
            className="relative overflow-hidden w-full h-12 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-extrabold px-4 rounded-2xl text-sm flex items-center justify-center cursor-pointer shadow-lg shadow-emerald-500/25 transition-all group"
          >
            <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-shine pointer-events-none" />

            <span className="relative w-full h-6 overflow-hidden flex items-center justify-center">
              {/* Line 1: Longest hold + price pill */}
              <span className="animate-buy-line-1 absolute inset-0 flex items-center justify-center gap-2 whitespace-nowrap">
                <span>Buy Single</span>
                <span className="bg-emerald-950/20 px-2.5 py-0.5 rounded-lg text-xs font-black">
                  ${track.price}
                </span>
              </span>

              {/* Line 2: Quick upward interrupt */}
              <span className="animate-buy-line-2 absolute inset-0 flex items-center justify-center whitespace-nowrap tracking-tight">
                Buy &amp; Support Indie Music
              </span>

              {/* Line 3: Quick bundle perk callout */}
              <span className="animate-buy-line-3 absolute inset-0 flex items-center justify-center whitespace-nowrap text-xs sm:text-[13px] tracking-tight">
                Includes: MP3, Stream Links &amp; Ringtones!
              </span>
            </span>
          </button>
        )}

      </div>

      {/* Powered by Music Market Stamp Below Card (2G Account Only) */}
      {isTwoGBrand && (
        <div className="w-full max-w-[420px] mx-auto pt-2.5 flex-shrink-0 text-center">
          <a
            href="/create"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 text-[10px] text-[#888] hover:text-white transition-colors tracking-[0.3px] no-underline"
          >
            <span className="inline-flex items-end gap-[2px] h-[11px]" aria-hidden="true">
              <span className="w-[2px] h-full bg-[#ff8c00]" />
              <span className="w-[2px] h-[7px] bg-[#ff8c00]" />
              <span className="w-[2px] h-[5px] bg-[#ff8c00]" />
              <span className="w-[2px] h-[4px] bg-[#ff8c00]" />
              <span className="w-[2px] h-[5px] bg-[#ff8c00]" />
              <span className="w-[2px] h-[9px] bg-[#2ecc71]" />
              <span className="w-[2px] h-full bg-[#ff8c00]" />
            </span>
            <span>Powered by</span>
            <span className="font-bold text-white">Music Market</span>
            <span>&middot;</span>
            <span className="underline text-[#ff8c00] font-semibold">Create Your Account Now</span>
          </a>
        </div>
      )}

      <audio 
        ref={audioRef} 
        preload="metadata"
        src={track.audio_file_path}
        onLoadedMetadata={handleTimeUpdate}
        onPlay={() => {
          setIsPlaying(true);
          syncImpulseMediaSession(track, resolvedArtistHandle, true);
        }}
        onPause={() => {
          setIsPlaying(false);
          syncImpulseMediaSession(track, resolvedArtistHandle, false);
        }}
        onTimeUpdate={handleTimeUpdate} 
        onEnded={() => {
          setIsPlaying(false);
          syncImpulseMediaSession(track, resolvedArtistHandle, false);
        }} 
      />
    </div>
  );
}
