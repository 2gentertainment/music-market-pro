'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AudioPlayer, { type DemoFeatureKey } from '@/components/AudioPlayer';
import LabelStorefront from '@/components/LabelStorefront';
import ImpulsePlayer from '@/components/ImpulsePlayer';
import TrialSignupModal from '@/components/TrialSignupModal';
import { supabase as _supabase } from '@/utils/supabase';

type PreviewMode = 'label' | 'artist' | 'drop';

const LABEL_HANDLE = '@2g-entertainment';
const ARTIST_HANDLE = '@jair-tha-popstar';

const MODE_META: Record<
  PreviewMode,
  {
    badge: string;
    title: string;
    subtitle: string;
    tier: 'artist' | 'label';
    defaultSignupTier: 'artist' | 'label';
  }
> = {
  label: {
    badge: 'Label Storefront Demo',
    title: '2G Entertainment Label Hub',
    subtitle: 'Full roster showcase, catalog playback, fan capture & direct sales.',
    tier: 'label',
    defaultSignupTier: 'label',
  },
  artist: {
    badge: 'Artist Storefront Demo',
    title: 'Jair Tha Popstar Artist Hub',
    subtitle: 'Dedicated artist storefront with streaming links, fan signup & direct checkout.',
    tier: 'artist',
    defaultSignupTier: 'artist',
  },
  drop: {
    badge: 'Single Drop Demo',
    title: 'Single Track Focus Player',
    subtitle: 'Streamlined single-release experience built for ad clicks & quick drops.',
    tier: 'artist',
    defaultSignupTier: 'artist',
  },
};

const FEATURE_GUIDE: Record<
  DemoFeatureKey,
  { badge: string; title: string; summary: string }
> = {
  overview: {
    badge: 'Interactive Demo',
    title: 'Play Audio or Tap Any Button to Preview',
    summary:
      'Tap tracks to hear live playback or tap any player control to see how fans interact with this store mode.',
  },
  search: {
    badge: 'Catalog Search',
    title: 'Search Tracks, Artists & Genres',
    summary:
      'Lets visitors search through songs by title, artist handle, or genre right inside the player.',
  },
  fan_signup: {
    badge: 'Fan Capture',
    title: 'Become a Fan Email Box',
    summary:
      'Opens an inline email signup so fans can join the list directly from the storefront.',
  },
  stream_links: {
    badge: 'Streaming Links',
    title: 'Stream Now DSP Drawer',
    summary:
      'Opens streaming links (Apple Music, Spotify, Tidal, YouTube, Pandora) and logs stream clicks.',
  },
  buy_checkout: {
    badge: 'Direct Sales',
    title: 'Buy Track / Project Checkout',
    summary:
      'Starts direct checkout so buyers get downloads, streaming links, and song ringtones automatically.',
  },
  albums_view: {
    badge: 'Projects & Albums',
    title: 'Browse Projects & Albums',
    summary:
      'Lets listeners open an artist’s projects/albums to listen through a release in order.',
  },
  share_track: {
    badge: 'Share Link',
    title: 'Copy Direct Track Link',
    summary:
      'Copies a shareable link for that song so fans can send it in messages or social posts.',
  },
  playback_controls: {
    badge: 'Playback Controls',
    title: 'Shuffle, Skip, Play/Pause & Repeat',
    summary:
      'Controls queue order, track skipping, play/pause, and repeat with lock-screen media sync.',
  },
};

function normalizeHandle(raw: string): string {
  return raw.replace(/^@/, '').trim().toLowerCase();
}

function PreviewContent() {
  const router = useRouter();
  const params = useParams<{ mode?: string }>();
  const rawMode = (params?.mode || 'artist').toLowerCase();
  const mode: PreviewMode =
    rawMode === 'label' || rawMode === 'artist' || rawMode === 'drop' ? rawMode : 'artist';

  const meta = MODE_META[mode];

  const [tracks, setTracks] = useState<any[]>([]);
  const [labelProfile, setLabelProfile] = useState<any>(null);
  const [dropTrackId, setDropTrackId] = useState<string | number | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeFeature, setActiveFeature] = useState<DemoFeatureKey>('overview');
  const [pulseKey, setPulseKey] = useState(0);
  const [showSignupModal, setShowSignupModal] = useState(false);

  const handleFeatureSelect = (feature: DemoFeatureKey) => {
    setActiveFeature(feature);
    setPulseKey((prev) => prev + 1);
  };

  const handlePreviewCaptureClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
    if (anchor) {
      e.preventDefault();
      e.stopPropagation();
      handleFeatureSelect('stream_links');
      return;
    }

    const button = target.closest('button') as HTMLButtonElement | null;
    if (!button) return;

    const labelText = (button.textContent || '').toLowerCase();
    const ariaLabel = (button.getAttribute('aria-label') || '').toLowerCase();
    const titleAttr = (button.getAttribute('title') || '').toLowerCase();
    const combined = `${labelText} ${ariaLabel} ${titleAttr}`;

    if (combined.includes('buy') || combined.includes('album') || labelText.includes('$')) {
      e.preventDefault();
      e.stopPropagation();
      handleFeatureSelect('buy_checkout');
      return;
    }

    if (combined.includes('share')) {
      e.preventDefault();
      e.stopPropagation();
      handleFeatureSelect('share_track');
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function loadModeData() {
      setLoading(true);
      const cleanLabel = normalizeHandle(LABEL_HANDLE);
      const cleanArtist = normalizeHandle(ARTIST_HANDLE);

      const [{ data: profileData }, { data, error }] = await Promise.all([
        _supabase
          .from('profiles')
          .select('*')
          .or(`handle.ilike.${cleanLabel},artist_handle.ilike.${cleanLabel}`)
          .limit(1)
          .maybeSingle(),
        _supabase
          .from('tracks_pro')
          .select('*')
          .eq('is_archived', false)
          .is('deleted_at', null)
          .order('track_order', { ascending: true, nullsFirst: false })
          .limit(50),
      ]);

      if (cancelled) return;

      if (profileData) {
        setLabelProfile({
          ...profileData,
          tier: profileData.tier || 'label',
        });
      } else {
        setLabelProfile({
          id: 'preview-2g-label',
          handle: cleanLabel,
          display_name: '2G Entertainment',
          tier: 'label',
        });
      }

      if (error) {
        console.error('Error loading preview tracks:', error);
        setTracks([]);
        setDropTrackId(null);
        setLoading(false);
        return;
      }

      const v2Only = (data || []).filter(
        (t) => t.audio_file_path && !String(t.audio_file_path).includes('v1-legacy')
      );

      const artistMatches = v2Only.filter(
        (t) => normalizeHandle(String(t.artist_handle || '')) === cleanArtist
      );

      const preferredDropTrack = artistMatches[0] || v2Only[0] || null;
      setDropTrackId(preferredDropTrack?.id ?? null);

      if (mode === 'artist') {
        setTracks(artistMatches.length > 0 ? artistMatches : v2Only);
      } else {
        setTracks(v2Only);
      }

      setLoading(false);
    }

    loadModeData();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const guide = FEATURE_GUIDE[activeFeature];

  const tutorialFooter = (
    <div
      key={pulseKey}
      className="bg-[#1b140c] border border-[#ff8c00]/55 rounded-xl px-3 py-2 text-left space-y-0.5 shadow-[0_0_20px_rgba(255,140,0,0.16)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] font-black uppercase tracking-wider text-[#ff8c00] bg-[#ff8c00]/15 px-2 py-0.5 rounded">
          {guide.badge}
        </span>
        {activeFeature !== 'overview' && (
          <button
            type="button"
            onClick={() => handleFeatureSelect('overview')}
            className="text-[10px] text-neutral-400 hover:text-white underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>
      <p className="text-[11px] font-bold text-white leading-tight">{guide.title}</p>
      <p className="text-[10px] text-neutral-300 leading-snug">{guide.summary}</p>
    </div>
  );

  return (
    <main className="h-[100dvh] w-full bg-neutral-950 text-white flex flex-col items-center justify-between px-3 py-1.5 sm:px-6 sm:py-2 overflow-hidden touch-manipulation selection:bg-[#ff8c00] selection:text-black">
      {/* Top Bar */}
      <div className="w-full max-w-[520px] flex items-center justify-between gap-2 flex-shrink-0 mb-1.5">
        <button
          type="button"
          onClick={() => router.push('/market?slide=stores')}
          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#ff8c00] hover:text-[#ffa733] py-1 transition-colors cursor-pointer flex-shrink-0"
        >
          <span aria-hidden="true">←</span>
          <span>Back to Stores</span>
        </button>

        <div className="min-w-0 text-right">
          <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider text-[#ff8c00] bg-[#2a1f12] border border-[#ff8c00]/30 px-2 py-0.5 rounded-full">
            {meta.badge}
          </span>
        </div>
      </div>

      {/* Mode Header Strip */}
      <div className="w-full max-w-[520px] bg-[#141414] border border-[#262626] rounded-xl px-3 py-1.5 flex-shrink-0 mb-1.5 text-left">
        <p className="text-xs font-extrabold text-white truncate">{meta.title}</p>
        <p className="text-[10px] text-neutral-400 truncate">{meta.subtitle}</p>
      </div>

      {/* Player Stage */}
      <div className="w-full flex-1 min-h-0 flex flex-col justify-center items-center overflow-hidden gap-1.5">
        {loading ? (
          <div className="text-xs text-neutral-400 font-semibold">Loading {meta.title}...</div>
        ) : mode === 'label' ? (
          <>
            <div
              onClickCapture={handlePreviewCaptureClick}
              className="market-label-preview-wrap w-full flex-1 min-h-0 overflow-y-auto rounded-2xl border border-[#242424] bg-neutral-950 pb-4"
            >
              <style jsx>{`
                .market-label-preview-wrap :global(.fixed.bottom-2\\.5),
                .market-label-preview-wrap :global(.fixed.z-40) {
                  display: none !important;
                }
              `}</style>
              <LabelStorefront
                profile={labelProfile}
                tracks={tracks}
                labelHandle={normalizeHandle(LABEL_HANDLE)}
              />
            </div>
            <div className="w-full max-w-[520px] flex-shrink-0">{tutorialFooter}</div>
          </>
        ) : mode === 'drop' ? (
          dropTrackId ? (
            <>
              <div
                onClickCapture={handlePreviewCaptureClick}
                className="w-full flex-1 min-h-0 flex justify-center items-center overflow-hidden"
              >
                <div className="w-full h-full flex justify-center items-center origin-center scale-[0.92] sm:scale-100">
                  <ImpulsePlayer trackId={dropTrackId} />
                </div>
              </div>
              <div className="w-full max-w-[520px] flex-shrink-0">{tutorialFooter}</div>
            </>
          ) : (
            <div className="text-xs text-neutral-400 font-semibold">
              No drop track available for preview.
            </div>
          )
        ) : (
          <div className="w-full h-full flex justify-center items-center overflow-hidden">
            <div className="w-full h-full flex justify-center items-center origin-center scale-[0.86] sm:scale-[0.94] md:scale-100">
              <AudioPlayer
                artistHandle={ARTIST_HANDLE}
                initialTracks={tracks.length > 0 ? tracks : undefined}
                tier="artist"
                demoMode={true}
                demoIntercept={true}
                onDemoAction={handleFeatureSelect}
                demoFooterContent={tutorialFooter}
              />
            </div>
          </div>
        )}
      </div>

      {/* Persistent Signup Bar */}
      <div className="w-full max-w-[520px] flex-shrink-0 mt-1 bg-[#141414] border border-[#2a2a2a] rounded-2xl px-3.5 py-2 flex items-center justify-between gap-3 shadow-xl">
        <div className="min-w-0 text-left">
          <p className="text-xs font-extrabold text-white truncate">
            Want a store like this?
          </p>
          <p className="text-[10px] text-emerald-400 font-semibold truncate">
            30-Day Free Trial · Artist or Label
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSignupModal(true)}
          className="flex-shrink-0 bg-[#ff8c00] hover:bg-[#e07b00] text-black font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-[0_0_16px_rgba(255,140,0,0.28)]"
        >
          Create Account →
        </button>
      </div>

      <TrialSignupModal
        isOpen={showSignupModal}
        onClose={() => setShowSignupModal(false)}
        defaultTier={meta.defaultSignupTier}
      />
    </main>
  );
}

export default function MarketPreviewModePage() {
  return (
    <Suspense
      fallback={
        <div className="h-[100dvh] w-full bg-neutral-950 text-neutral-400 flex items-center justify-center text-sm">
          Loading Preview...
        </div>
      }
    >
      <PreviewContent />
    </Suspense>
  );
}
