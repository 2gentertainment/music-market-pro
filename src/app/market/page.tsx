'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { useRouter, useSearchParams } from 'next/navigation';
import AudioPlayer, { type DemoFeatureKey } from '@/components/AudioPlayer';
import TrialSignupModal from '@/components/TrialSignupModal';
import { supabase as _supabase } from '@/utils/supabase';

type ShowcaseSlide = 'player' | 'stores' | 'flow';

const SLIDES: Array<{ id: ShowcaseSlide; label: string; shortLabel: string }> = [
  { id: 'player', label: '1. Preview', shortLabel: 'Preview' },
  { id: 'stores', label: '2. Demos', shortLabel: 'Demos' },
  { id: 'flow', label: '3. How It Works', shortLabel: 'Flow' },
];

const FEATURE_GUIDE: Record<
  DemoFeatureKey,
  { badge: string; title: string; summary: string }
> = {
  overview: {
    badge: 'Storefront Display Mode',
    title: 'Tap a Song to Play or Tap Any Button to Preview',
    summary:
      'Tap tracks to hear audio play live, and tap any button on the player to see what that feature does on a live store.',
  },
  search: {
    badge: 'Catalog Search',
    title: 'Search Tracks, Artists & Genres',
    summary:
      'Lets visitors search through a creator’s songs by title, artist handle, or genre right inside the player.',
  },
  fan_signup: {
    badge: 'Fan Capture',
    title: 'Become a Fan Email Box',
    summary:
      'Opens an inline email signup so fans can join an artist or label’s list directly from the storefront.',
  },
  stream_links: {
    badge: 'Streaming Links',
    title: 'Stream Now DSP Drawer',
    summary:
      'Opens a drawer with the creator’s streaming links (Apple Music, Spotify, Tidal, YouTube, Pandora) and logs stream clicks.',
  },
  buy_checkout: {
    badge: 'Direct Sales',
    title: 'Buy Track / Project Checkout',
    summary:
      'Starts checkout so fans can buy singles & albums directly. Fans who purchase get access to song download(s), stream links & song ringtones.',
  },
  albums_view: {
    badge: 'Projects & Albums',
    title: 'Browse Artist Projects & Albums',
    summary:
      'Once an artist handle is selected, if that artist has albums/projects, listeners can open their project list to play a full release in order.',
  },
  share_track: {
    badge: 'Share Link',
    title: 'Copy Direct Track Link',
    summary:
      'Copies a shareable link for that specific song so fans can send it in messages or post it.',
  },
  playback_controls: {
    badge: 'Playback Controls',
    title: 'Shuffle, Skip, Play/Pause & Repeat',
    summary:
      'Controls queue order, track skipping, play/pause, and repeat while syncing lock-screen / control-center media controls.',
  },
};

const FLOW_STEPS = [
  {
    step: '01',
    tag: 'ENTRY POINT',
    title: 'One Link is All You Need',
    detail:
      ' Stop juggling 50 links & platforms, send all traffic from social media, ads, qr cards, etc. straight to your music market & let our systems handle the rest.',
    output: 'Zero-friction · Max results',
  },
  {
    step: '02',
    tag: 'FAN Routing',
    title: 'Listeners Pick Their own Path',
    detail:
      'Visitors can play & enjoy your music, migrate your songs to their favorite platforms, join your fan list, & buy music directly.',
    output: 'DSP routing · Email capture · Direct Sales',
  },
  {
    step: '03',
    tag: 'Automated',
    title: 'Put Your Music On Autopilot',
    detail:
      'Buyers instantly receive song downloads, streaming links, and ringtones from their purchase while payouts route directly to your connected payout account. Earn & collect in your sleep',
    output: 'Automated digital delivery and direct payouts',
  },
  {
    step: '04',
    tag: 'COMPOUNDING LEVERAGE',
    title: 'Control Your Momentum',
    detail:
      'Every fan signup and click builds real leverage for future singles, projects, and music/merch drops. Scale your career with real visible results.',
    output: 'Organization + Tracking = Steady Growth',
  },
];

function FlowStepVisual({ step }: { step: string }) {
  if (step === '01') {
    return (
      <div className="bg-[#141414] border border-[#242424] rounded-xl px-3 py-2 flex items-center justify-center">
        <svg viewBox="0 0 260 44" className="w-full max-w-[260px] h-10" fill="none" aria-hidden="true">
          <path d="M16 9 L126 22" stroke="#525252" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M16 22 L126 22" stroke="#737373" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M16 35 L126 22" stroke="#525252" strokeWidth="1.75" strokeLinecap="round" />
          <circle cx="16" cy="9" r="3" fill="#737373" />
          <circle cx="16" cy="22" r="3" fill="#a3a3a3" />
          <circle cx="16" cy="35" r="3" fill="#737373" />
          <path d="M118 18.5 L127 22 L118 25.5" stroke="#ff8c00" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="130" y="7" width="114" height="30" rx="8" fill="#24190d" stroke="#ff8c00" strokeWidth="1.5" />
          <text x="187" y="25.5" textAnchor="middle" fill="#ff8c00" fontSize="10.5" fontWeight="800" letterSpacing="0.5">
            MUSIC MARKET
          </text>
        </svg>
      </div>
    );
  }

  if (step === '02') {
    return (
      <div className="bg-[#141414] border border-[#242424] rounded-xl px-3 py-2 flex items-center justify-center">
        <svg viewBox="0 0 260 52" className="w-full max-w-[260px] h-12" fill="none" aria-hidden="true">
          <rect x="12" y="12" width="76" height="28" rx="8" fill="#24190d" stroke="#ff8c00" strokeWidth="1.5" />
          <text x="50" y="29.5" textAnchor="middle" fill="#ff8c00" fontSize="9.5" fontWeight="800">
            MM HUB
          </text>
          <path d="M88 26 L168 10" stroke="#525252" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M88 26 L168 26" stroke="#737373" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M88 26 L168 42" stroke="#525252" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="171" y="3" width="77" height="14" rx="4" fill="#1b1b1b" stroke="#333" />
          <text x="209.5" y="13" textAnchor="middle" fill="#e5e5e5" fontSize="8" fontWeight="700">
            STREAMING
          </text>
          <rect x="171" y="19" width="77" height="14" rx="4" fill="#1b1b1b" stroke="#333" />
          <text x="209.5" y="29" textAnchor="middle" fill="#e5e5e5" fontSize="8" fontWeight="700">
            VIDEOS
          </text>
          <rect x="171" y="35" width="77" height="14" rx="4" fill="#1b1b1b" stroke="#333" />
          <text x="209.5" y="45" textAnchor="middle" fill="#ff8c00" fontSize="8" fontWeight="700">
            DIRECT BUY
          </text>
        </svg>
      </div>
    );
  }

  if (step === '03') {
    return (
      <div className="bg-[#141414] border border-[#242424] rounded-xl px-3 py-2 flex items-center justify-center">
        <svg viewBox="0 0 260 50" className="w-full max-w-[260px] h-12" fill="none" aria-hidden="true">
          <rect x="12" y="12" width="66" height="26" rx="7" fill="#1c1c1c" stroke="#3a3a3a" />
          <text x="45" y="28" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="800">
            SALE
          </text>
          <path d="M78 25 L134 12 L144 12" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M78 25 L134 38 L144 38" stroke="#34d399" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="147" y="4" width="101" height="16" rx="5" fill="#0c2230" stroke="#0284c7" />
          <text x="197.5" y="15" textAnchor="middle" fill="#7dd3fc" fontSize="8" fontWeight="700">
            INSTANT DELIVERY ♫
          </text>
          <rect x="147" y="30" width="101" height="16" rx="5" fill="#0d261c" stroke="#059669" />
          <text x="197.5" y="41" textAnchor="middle" fill="#6ee7b7" fontSize="8" fontWeight="700">
            DIRECT PAYOUT $
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="bg-[#141414] border border-[#242424] rounded-xl px-3.5 py-2.5">
      <div className="h-11 flex items-end justify-between gap-2.5 px-1 border-b border-[#2c2c2c]">
        <div className="w-full h-3 rounded-t bg-[#222222]" />
        <div className="w-full h-5 rounded-t bg-[#292219]" />
        <div className="w-full h-10 rounded-t bg-[#ff8c00]/25 border-t-2 border-[#ff8c00]" />
      </div>
      <div className="flex items-center justify-between text-[9px] font-bold text-neutral-400 mt-1.5 px-0.5">
        <span>0 MOTION</span>
        <span>STEADY FLOW</span>
        <span className="inline-flex items-center gap-1 text-[#ff8c00]">
          <span>UPWARD MOMENTUM</span>
          <svg
            viewBox="0 0 12 12"
            className="w-2.5 h-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2.5 9.5 L9.5 2.5" />
            <path d="M4.5 2.5 H9.5 V7.5" />
          </svg>
        </span>
      </div>
    </div>
  );
}

function MarketContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const artistHandle = searchParams.get('artist') || undefined;

  const requestedSlide = searchParams.get('slide') as ShowcaseSlide | null;
  const initialSlide: ShowcaseSlide =
    requestedSlide && SLIDES.some((s) => s.id === requestedSlide)
      ? requestedSlide
      : 'player';

  const [tracks, setTracks] = useState<any[]>([]);
  const [activeSlide, setActiveSlide] = useState<ShowcaseSlide>(initialSlide);
  const [activeFeature, setActiveFeature] = useState<DemoFeatureKey>('overview');
  const [pulseKey, setPulseKey] = useState<number>(0);

  const [showSignupModal, setShowSignupModal] = useState(false);
  const [signupDefaultTier, setSignupDefaultTier] = useState<'artist' | 'label'>('artist');
  const [selectedTourTier, setSelectedTourTier] = useState<'free' | 'artist' | 'label'>('free');
  const [armedDemoCard, setArmedDemoCard] = useState<'label' | 'artist' | 'drop' | null>(null);

  const handleIconDemoTap = (card: 'label' | 'artist' | 'drop', route: string) => {
    if (armedDemoCard === card) {
      router.push(route);
      return;
    }
    setArmedDemoCard(card);
  };

  const touchStartX = useRef<number | null>(null);
  const tourVideoRef = useRef<HTMLVideoElement | null>(null);

  const TOUR_VIDEOS = {
    free: {
      src: 'https://square.online/uploads/b/27593217-482041110881488807/music_market_free_tier-_tour_876.mp4',
      title: 'Free Tier Tour & Walkthrough',
      badge: 'Free Tier',
    },
    artist: {
      src: 'https://square.online/uploads/b/27593217-482041110881488807/music_market_artist_tier_tour_short_291.mp4',
      title: 'Artist Tier Tour & Walkthrough',
      badge: 'Artist Tier',
    },
    label: {
      src: 'https://square.online/uploads/b/27593217-482041110881488807/music_market_label_tier_tour_short_189.mp4',
      title: 'Label Tier Tour & Walkthrough',
      badge: 'Label Tier',
    },
  } as const;

  const handleSelectTourTier = (tier: 'free' | 'artist' | 'label') => {
    setSelectedTourTier(tier);
    requestAnimationFrame(() => {
      const el = tourVideoRef.current;
      if (!el) return;
      el.load();
      el.play()?.catch(() => {});
    });
  };

  const currentSlideIndex = SLIDES.findIndex((s) => s.id === activeSlide);

  const selectSlide = (nextSlide: ShowcaseSlide) => {
    setActiveSlide(nextSlide);
    try {
      window.sessionStorage.setItem('market_active_slide', nextSlide);
    } catch {}
    const params = new URLSearchParams(searchParams.toString());
    params.set('slide', nextSlide);
    router.replace(`/market?${params.toString()}`, { scroll: false });
  };

  useEffect(() => {
    const paramSlide = searchParams.get('slide') as ShowcaseSlide | null;
    if (paramSlide && SLIDES.some((s) => s.id === paramSlide)) {
      setActiveSlide(paramSlide);
      return;
    }
    try {
      const savedSlide = window.sessionStorage.getItem('market_active_slide') as ShowcaseSlide | null;
      if (savedSlide && SLIDES.some((s) => s.id === savedSlide)) {
        setActiveSlide(savedSlide);
      }
    } catch {}
  }, [searchParams]);

  const goToSlideByIndex = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, nextIndex));
    selectSlide(SLIDES[clamped].id);
  };

  const handleFeatureSelect = (feature: DemoFeatureKey) => {
    setActiveFeature(feature);
    setPulseKey((prev) => prev + 1);
  };

  const handleGoBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      try {
        const ref = document.referrer;
        if (!ref || new URL(ref).origin === window.location.origin) {
          router.back();
          return;
        }
      } catch {
        router.back();
        return;
      }
    }
    router.push('/create');
  };

  const openSignup = (tier: 'artist' | 'label' = 'artist') => {
    setSignupDefaultTier(tier);
    setShowSignupModal(true);
  };

  useEffect(() => {
    let cancelled = false;

    async function loadPreviewTracks() {
      let query = _supabase
        .from('tracks_pro')
        .select('*')
        .eq('is_archived', false)
        .is('deleted_at', null)
        .order('track_order', { ascending: true, nullsFirst: false });

      if (artistHandle?.trim()) {
        query = query.ilike('artist_handle', artistHandle.trim());
      }

      const { data, error } = await query.limit(25);
      if (cancelled) return;
      if (error) {
        console.error('Error loading market preview tracks:', error);
        return;
      }

      const v2Only = (data || []).filter(
        (t) => t.audio_file_path && !String(t.audio_file_path).includes('v1-legacy')
      );
      setTracks(v2Only);
    }

    loadPreviewTracks();
    return () => {
      cancelled = true;
    };
  }, [artistHandle]);

  const guide = FEATURE_GUIDE[activeFeature];

  const tutorialFooter = (
    <div
      key={pulseKey}
      className="market-guide-pop bg-[#1b140c] border border-[#ff8c00]/55 rounded-xl px-3 py-2 text-left space-y-0.5 shadow-[0_0_20px_rgba(255,140,0,0.16)]"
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

  const handleHeaderTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleHeaderTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(diff) > 45) {
      if (diff < 0) {
        goToSlideByIndex(currentSlideIndex + 1);
      } else {
        goToSlideByIndex(currentSlideIndex - 1);
      }
    }
  };

  return (
    <main className="h-[100dvh] w-full bg-neutral-950 text-white flex flex-col items-center justify-between px-3 py-1.5 sm:px-6 sm:py-2 overflow-hidden touch-manipulation selection:bg-[#ff8c00] selection:text-black">
      <style jsx>{`
        @keyframes guidePop {
          0% {
            opacity: 0.35;
            transform: translateY(6px) scale(0.985);
          }
          60% {
            opacity: 1;
            transform: translateY(-1px) scale(1.008);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .market-guide-pop {
          animation: guidePop 0.32s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes demoCtaSweep {
          0%, 72% {
            transform: translateX(-140%) skewX(-20deg);
          }
          100% {
            transform: translateX(260%) skewX(-20deg);
          }
        }
        .demo-cta-shine {
          position: relative;
          overflow: hidden;
        }
        .demo-cta-shine::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 42%;
          height: 100%;
          background: linear-gradient(
            90deg,
            rgba(255, 255, 255, 0) 0%,
            rgba(255, 255, 255, 0.45) 50%,
            rgba(255, 255, 255, 0) 100%
          );
          animation: demoCtaSweep 3.2s ease-in-out infinite;
          pointer-events: none;
        }
      `}</style>

      {/* Top Navigation & Slide Switcher */}
      <div
        onTouchStart={handleHeaderTouchStart}
        onTouchEnd={handleHeaderTouchEnd}
        className="w-full max-w-[520px] flex flex-col gap-2 flex-shrink-0 mb-2"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleGoBack}
            className="relative z-20 flex-shrink-0 inline-flex items-center gap-1 text-xs font-extrabold text-[#ff8c00] hover:text-[#ffa733] py-1 transition-colors cursor-pointer"
          >
            <span aria-hidden="true">←</span>
            <span>Back</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToSlideByIndex(currentSlideIndex - 1)}
              disabled={currentSlideIndex === 0}
              className="px-2 py-1 rounded-md bg-[#161616] border border-[#2a2a2a] disabled:opacity-35 text-xs font-bold text-neutral-200 hover:border-[#ff8c00]/60 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Previous slide"
            >
              ‹
            </button>
            <span className="text-[11px] font-bold text-neutral-400 px-1">
              {currentSlideIndex + 1} / {SLIDES.length}
            </span>
            <button
              type="button"
              onClick={() => goToSlideByIndex(currentSlideIndex + 1)}
              disabled={currentSlideIndex === SLIDES.length - 1}
              className="px-2 py-1 rounded-md bg-[#161616] border border-[#2a2a2a] disabled:opacity-35 text-xs font-bold text-neutral-200 hover:border-[#ff8c00]/60 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Next slide"
            >
              ›
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-[#121212] border border-[#242424] p-1 rounded-xl">
          {SLIDES.map((slide) => {
            const isActive = slide.id === activeSlide;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => selectSlide(slide.id)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer truncate ${
                  isActive
                    ? 'bg-[#ff8c00] text-black shadow-[0_0_12px_rgba(255,140,0,0.28)]'
                    : 'text-neutral-400 hover:text-white hover:bg-[#1a1a1a]'
                }`}
              >
                <span className="hidden sm:inline">{slide.label}</span>
                <span className="sm:hidden">{slide.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Slide Stage */}
      <div className="w-full flex-1 min-h-0 flex justify-center items-center overflow-hidden">
        {activeSlide === 'player' && (
          <div className="w-full max-w-[520px] max-h-[68dvh] overflow-y-auto bg-[#141414] border border-[#282828] rounded-[20px] p-4 sm:p-5 space-y-4 text-left shadow-2xl">
            <div className="space-y-1">
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-[#ff8c00] bg-[#2a1f12] border border-[#ff8c00]/30 px-2.5 py-0.5 rounded-full">
                Music Market Showcase
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                Explore In Demo Mode
              </h2>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Take a quick video tour of Music Market & it's features.
              </p>
            </div>

            {/* Tier Tour & Tutorial Video Switcher */}
            <div className="bg-[#0d0d0d] border border-[#2a2a2a] rounded-2xl overflow-hidden shadow-lg">
              <div className="px-3 pt-2.5 pb-2 border-b border-[#1e1e1e] flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  Select Video Tour
                </span>
                <div className="grid grid-cols-3 gap-1 bg-[#141414] border border-[#262626] p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => handleSelectTourTier('free')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      selectedTourTier === 'free'
                        ? 'bg-[#ff8c00] text-black shadow-[0_0_10px_rgba(255,140,0,0.25)]'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Free Tier
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTourTier('artist')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      selectedTourTier === 'artist'
                        ? 'bg-[#ff8c00] text-black shadow-[0_0_10px_rgba(255,140,0,0.25)]'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Artist Tier
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTourTier('label')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      selectedTourTier === 'label'
                        ? 'bg-[#ff8c00] text-black shadow-[0_0_10px_rgba(255,140,0,0.25)]'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Label Tier
                  </button>
                </div>
              </div>

              <video
                ref={tourVideoRef}
                key={selectedTourTier}
                src={TOUR_VIDEOS[selectedTourTier].src}
                poster="https://27593217-482041110881488807.preview.editmysite.com/uploads/2/7/5/9/27593217/youtube-banner-music-market-01-artboard-2_orig.jpg"
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-[240px] bg-black object-contain"
              />

              <div className="px-3 py-2 border-t border-[#1e1e1e] flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-white truncate">
                  {TOUR_VIDEOS[selectedTourTier].title}
                </span>
                <span className="text-[10px] font-bold text-[#ff8c00] flex-shrink-0">
                  {TOUR_VIDEOS[selectedTourTier].badge}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => selectSlide('stores')}
              className="demo-cta-shine w-full bg-[#ff8c00] hover:bg-[#e07b00] text-black font-extrabold text-xs py-3 px-4 rounded-xl transition-colors cursor-pointer text-center shadow-[0_0_16px_rgba(255,140,0,0.22)]"
            >
              Browse Our Demo Tools →
            </button>
          </div>
        )}

        {activeSlide === 'stores' && (
          <div className="w-full max-w-[520px] max-h-[68dvh] overflow-y-auto bg-[#141414] border border-[#282828] rounded-[20px] p-4 sm:p-5 space-y-4 text-left shadow-2xl">
            <div>
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-[#ff8c00] bg-[#2a1f12] border border-[#ff8c00]/30 px-2.5 py-0.5 rounded-full mb-1.5">
                Storefront/Player Options
              </span>
              <h2 className="text-lg font-extrabold text-white">
                Tools for Every Release Strategy
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                Test each of our marketing tools.
              </p>
            </div>

            {/* Preview 1: Label Storefront */}
            <div className="bg-[#0e0e0e] border border-[#252525] rounded-2xl p-3.5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleIconDemoTap('label', '/market/preview/label')}
                aria-label="Preview or launch Label Storefront Demo"
                className={`group w-full rounded-xl py-2.5 px-3 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                  armedDemoCard === 'label'
                    ? 'bg-[#1f160c] border border-[#ff8c00] shadow-[0_0_20px_rgba(255,140,0,0.22)]'
                    : 'bg-[#151515] hover:bg-[#1c150d] border border-[#242424] hover:border-[#ff8c00]/60 active:scale-[0.99] shadow-sm hover:shadow-[0_0_18px_rgba(255,140,0,0.16)]'
                }`}
              >
                <svg
                  viewBox="0 0 88 88"
                  className={`w-16 h-16 transition-transform duration-200 group-active:scale-95 ${
                    armedDemoCard === 'label' ? 'scale-110' : 'group-hover:scale-105'
                  }`}
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="44" cy="44" r="38" fill="#181818" stroke="#343434" strokeWidth="2" />
                  <circle cx="44" cy="44" r="29" stroke="#2c2c2c" strokeWidth="1.5" />
                  <circle cx="44" cy="44" r="20" stroke="#262626" strokeWidth="1.5" />
                  <path
                    d="M20 26 A30 30 0 0 1 62 18"
                    stroke="#ff8c00"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    opacity="0.7"
                  />
                  <circle cx="44" cy="44" r="13" fill="#ff8c00" />
                  <circle cx="44" cy="44" r="4" fill="#0e0e0e" />
                </svg>
                {armedDemoCard === 'label' && (
                  <span className="market-guide-pop text-[9px] font-extrabold uppercase tracking-wider text-[#ff8c00]">
                    Tap to Launch Demo →
                  </span>
                )}
              </button>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-white">
                  1. Label Storefront
                </span>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-700/40 px-2 py-0.5 rounded-full">
                  Label Tier
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Represent your full roster, drive streams &amp; upsell albums.
              </p>
              <div className="bg-[#161616] border border-[#222] rounded-xl p-3 space-y-2.5">
                <div>
                  <span className="text-xs font-bold text-[#ff8c00] block">LABEL STOREFRONT</span>
                  <span className="text-[10px] text-neutral-400">Manage up to 4 artists simultaneously</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Full Roster Analytics
                  </span>
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Full Catalog Control
                  </span>
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Direct Sales
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/market/preview/label')}
                  className="demo-cta-shine w-full text-xs font-extrabold bg-[#ff8c00] hover:bg-[#e07b00] text-black py-2.5 px-4 rounded-xl cursor-pointer transition-colors text-center shadow-[0_0_16px_rgba(255,140,0,0.22)]"
                >
                  See Label Demo →
                </button>
              </div>
            </div>

            {/* Preview 2: Artist Audio Player */}
            <div className="bg-[#0e0e0e] border border-[#252525] rounded-2xl p-3.5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleIconDemoTap('artist', '/market/preview/artist')}
                aria-label="Preview or launch Artist Audio Player Demo"
                className={`group w-full rounded-xl py-2.5 px-3 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                  armedDemoCard === 'artist'
                    ? 'bg-[#1f160c] border border-[#ff8c00] shadow-[0_0_20px_rgba(255,140,0,0.22)]'
                    : 'bg-[#151515] hover:bg-[#1c150d] border border-[#242424] hover:border-[#ff8c00]/60 active:scale-[0.99] shadow-sm hover:shadow-[0_0_18px_rgba(255,140,0,0.16)]'
                }`}
              >
                <svg
                  viewBox="0 0 88 88"
                  className={`w-16 h-16 transition-transform duration-200 group-active:scale-95 ${
                    armedDemoCard === 'artist' ? 'scale-110' : 'group-hover:scale-105'
                  }`}
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="44" cy="44" r="36" fill="#24190d" stroke="#ff8c00" strokeOpacity="0.35" strokeWidth="1.5" />
                  <rect x="34" y="16" width="20" height="34" rx="10" fill="#ff8c00" />
                  <line x1="38" y1="26" x2="50" y2="26" stroke="#141414" strokeWidth="2" strokeLinecap="round" />
                  <line x1="38" y1="32" x2="50" y2="32" stroke="#141414" strokeWidth="2" strokeLinecap="round" />
                  <path
                    d="M25 42 C25 53.5 33.5 61 44 61 C54.5 61 63 53.5 63 42"
                    stroke="#ff8c00"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <line x1="44" y1="61" x2="44" y2="73" stroke="#ff8c00" strokeWidth="3.2" strokeLinecap="round" />
                  <line x1="33" y1="73" x2="55" y2="73" stroke="#ff8c00" strokeWidth="3.2" strokeLinecap="round" />
                </svg>
                {armedDemoCard === 'artist' && (
                  <span className="market-guide-pop text-[9px] font-extrabold uppercase tracking-wider text-[#ff8c00]">
                    Tap to Launch Demo →
                  </span>
                )}
              </button>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-white">
                  2. Artist Audio Player
                </span>
                <span className="text-[10px] font-bold text-[#ff8c00] bg-[#2a1f12] border border-[#ff8c00]/30 px-2 py-0.5 rounded-full">
                  Artist Tier
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Instant DSP routing, Direct music sales &amp; fanbase building all in one place.
              </p>
              <div className="bg-[#161616] border border-[#222] rounded-xl p-3 space-y-2.5">
                <div>
                  <span className="text-xs font-bold text-[#ff8c00] block">ARTIST AUDIO PLAYER</span>
                  <span className="text-[10px] text-neutral-400">Dedicated high conversion Artist Hub</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    DSP Links
                  </span>
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Fan Capture
                  </span>
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Direct Sales
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/market/preview/artist')}
                  className="demo-cta-shine w-full text-xs font-extrabold bg-[#ff8c00] hover:bg-[#e07b00] text-black py-2.5 px-4 rounded-xl cursor-pointer transition-colors text-center shadow-[0_0_16px_rgba(255,140,0,0.22)]"
                >
                  See Artist Demo →
                </button>
              </div>
            </div>

            {/* Preview 3: Single Drop / Impulse Player */}
            <div className="bg-[#0e0e0e] border border-[#252525] rounded-2xl p-3.5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleIconDemoTap('drop', '/market/preview/drop')}
                aria-label="Preview or launch Single Drop Player Demo"
                className={`group w-full rounded-xl py-2.5 px-3 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                  armedDemoCard === 'drop'
                    ? 'bg-[#0f1c26] border border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.22)]'
                    : 'bg-[#151515] hover:bg-[#0f1c26] border border-[#242424] hover:border-sky-400/60 active:scale-[0.99] shadow-sm hover:shadow-[0_0_18px_rgba(56,189,248,0.16)]'
                }`}
              >
                <svg
                  viewBox="0 0 88 88"
                  className={`w-16 h-16 transition-transform duration-200 group-active:scale-95 ${
                    armedDemoCard === 'drop' ? 'scale-110' : 'group-hover:scale-105'
                  }`}
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="44" cy="44" r="36" fill="#0d1e2b" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.5" />
                  <path
                    d="M34 56 V24 L56 19 V50"
                    stroke="#ff8c00"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <ellipse cx="28" cy="56" rx="7" ry="5.5" fill="#ff8c00" />
                  <ellipse cx="50" cy="50" rx="7" ry="5.5" fill="#ff8c00" />
                  <polygon
                    points="58,34 48,50 56,50 52,66 66,46 57,46"
                    fill="#38bdf8"
                    stroke="#0d1e2b"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                {armedDemoCard === 'drop' && (
                  <span className="market-guide-pop text-[9px] font-extrabold uppercase tracking-wider text-sky-400">
                    Tap to Launch Demo →
                  </span>
                )}
              </button>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-white">
                  3. Single Drop Player
                </span>
                <span className="text-[10px] font-bold text-sky-400 bg-sky-950/60 border border-sky-700/40 px-2 py-0.5 rounded-full">
                  Artists &amp; Labels
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Zero-distraction, single focused player built for quick impulse plays/purchases. (Reels,TikTok,etc.)
              </p>
              <div className="bg-[#161616] border border-[#222] rounded-xl p-3 space-y-2.5">
                <div>
                  <span className="text-xs font-bold text-[#ff8c00] block">SINGLE DROP PLAYER</span>
                  <span className="text-[10px] text-neutral-400">Make every single a power house!</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Single Focused
                  </span>
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Quick Routing
                  </span>
                  <span className="text-[10px] bg-[#222] border border-[#333] px-2 py-1 rounded-md text-neutral-200">
                    Easy to Use
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/market/preview/drop')}
                  className="demo-cta-shine w-full text-xs font-extrabold bg-[#ff8c00] hover:bg-[#e07b00] text-black py-2.5 px-4 rounded-xl cursor-pointer transition-colors text-center shadow-[0_0_16px_rgba(255,140,0,0.22)]"
                >
                  See Drop Demo →
                </button>
              </div>
            </div>
          </div>
        )}

        {activeSlide === 'flow' && (
          <div className="w-full max-w-[520px] max-h-[68dvh] overflow-y-auto bg-[#141414] border border-[#282828] rounded-[20px] p-4 sm:p-5 space-y-3 text-left shadow-2xl">
            <div>
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-emerald-400 bg-emerald-950/60 border border-emerald-700/40 px-2.5 py-0.5 rounded-full mb-1.5">
                How IT WORKS?
              </span>
              <h2 className="text-lg font-extrabold text-white">
                Turn Traffic into Fans,Streams & Revenue
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Here's how music market levels up your marketing
              </p>
            </div>

            <div className="space-y-1.5">
              {FLOW_STEPS.map((item, idx) => (
                <React.Fragment key={item.step}>
                  <div className="bg-[#0e0e0e] border border-[#252525] rounded-2xl p-3.5 space-y-2.5">
                    <FlowStepVisual step={item.step} />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-[#2a1f12] border border-[#ff8c00]/40 text-[#ff8c00] font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                          {item.step}
                        </div>
                        <h3 className="text-xs font-extrabold text-white truncate">{item.title}</h3>
                      </div>
                      <span className="text-[9px] font-extrabold uppercase tracking-wider text-neutral-300 bg-[#181818] border border-[#2c2c2c] px-2 py-0.5 rounded-full flex-shrink-0">
                        {item.tag}
                      </span>
                    </div>

                    <p className="text-[11px] text-neutral-400 leading-relaxed pl-9">
                      {item.detail}
                    </p>

                    <div className="pl-9 pt-0.5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#ff8c00] bg-[#ff8c00]/10 border border-[#ff8c00]/25 px-2.5 py-0.5 rounded-md">
                        <span>→</span>
                        <span>{item.output}</span>
                      </span>
                    </div>
                  </div>

                  {idx < FLOW_STEPS.length - 1 && (
                    <div className="flex justify-center py-0.5 select-none" aria-hidden="true">
                      <div className="w-6 h-5 rounded-full bg-[#191919] border border-[#2c2c2c] text-[#ff8c00] text-xs font-extrabold flex items-center justify-center">
                        ↓
                      </div>
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}


      </div>

      {/* Persistent Direct Signup Bar */}
      <div className="w-full max-w-[520px] flex-shrink-0 mt-1 bg-[#141414] border border-[#2a2a2a] rounded-2xl px-3.5 py-2 flex items-center justify-between gap-3 shadow-xl">
        <div className="min-w-0 text-left">
          <p className="text-xs font-extrabold text-white truncate">
            Ready to start your account?
          </p>
          <p className="text-[10px] text-emerald-400 font-semibold truncate">
            30-Day Free Trial
          </p>
        </div>
        <button
          type="button"
          onClick={() => openSignup('artist')}
          className="flex-shrink-0 bg-[#ff8c00] hover:bg-[#e07b00] text-black font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-[0_0_16px_rgba(255,140,0,0.28)]"
        >
          Click Here →
        </button>
      </div>

      {/* Direct Trial Signup Modal */}
      <TrialSignupModal
        isOpen={showSignupModal}
        onClose={() => setShowSignupModal(false)}
        defaultTier={signupDefaultTier}
      />
    </main>
  );
}

export default function MarketPage() {
  return (
    <>
      <Suspense
        fallback={
          <div className="h-[100dvh] w-full bg-neutral-950 text-neutral-400 flex items-center justify-center text-sm">
            Loading Market...
          </div>
        }
      >
        <MarketContent />
      </Suspense>

      <Script
        src="//code.tidio.co/eociixek6ty4gkxgazvgsz9kaiidyyxw.js"
        strategy="afterInteractive"
        onLoad={() => {
          const hideWidget = () => {
            (window as any).tidioChatApi?.hide();
          };
          if ((window as any).tidioChatApi) {
            hideWidget();
          } else {
            document.addEventListener('tidioChat-ready', hideWidget, { once: true });
          }
        }}
      />
    </>
  );
}
