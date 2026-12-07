'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase as _supabase } from '@/utils/supabase';

function WelcomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tierParam = (searchParams.get('tier') || 'free').toLowerCase();
  const isTrial = searchParams.get('trial') === 'true';
  const profileIdParam = searchParams.get('profile_id');

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [resolvedProfileId, setResolvedProfileId] = useState<string | null>(profileIdParam);
  const [resolvedTier, setResolvedTier] = useState<string>(tierParam);
  const [platformHint, setPlatformHint] = useState<'ios' | 'android' | 'desktop'>('desktop');
  const [isSocialBrowser, setIsSocialBrowser] = useState(false);
  const [markedSeen, setMarkedSeen] = useState(false);

  const pixelFiredRef = useRef(false);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const ua = navigator.userAgent.toLowerCase();
    setIsSocialBrowser(
      /fban|fbav|fb_iab|fb4a|instagram|threads|tiktok|musical_ly|line\/|snapchat|twitter|linkedinapp/.test(
        ua
      )
    );
    if (/iphone|ipad|ipod/.test(ua)) {
      setPlatformHint('ios');
    } else if (/android/.test(ua)) {
      setPlatformHint('android');
    } else {
      setPlatformHint('desktop');
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadUserAndGuard() {
      try {
        const {
          data: { session },
        } = await _supabase.auth.getSession();

        const uid = session?.user?.id || profileIdParam || null;
        if (session?.user?.email && active) {
          setUserEmail(session.user.email);
        }

        if (uid && active) {
          setResolvedProfileId(uid);

          const seenKey = `mm_welcome_seen_${uid}`;
          if (typeof window !== 'undefined' && localStorage.getItem(seenKey) === 'true') {
            router.replace('/dashboard');
            return;
          }

          const { data: profile } = await _supabase
            .from('profiles')
            .select('tier, email')
            .eq('id', uid)
            .maybeSingle();

          if (profile?.tier && active) {
            setResolvedTier(profile.tier.toLowerCase());
          }
          if (profile?.email && !session?.user?.email && active) {
            setUserEmail(profile.email);
          }

          if (typeof window !== 'undefined') {
            localStorage.setItem(seenKey, 'true');
            setMarkedSeen(true);
          }
        } else if (typeof window !== 'undefined') {
          const fallbackKey = 'mm_welcome_seen_guest';
          if (localStorage.getItem(fallbackKey) === 'true') {
            router.replace('/dashboard');
            return;
          }
          localStorage.setItem(fallbackKey, 'true');
          setMarkedSeen(true);
        }
      } catch (err) {
        console.error('Welcome page session check error:', err);
      }
    }

    loadUserAndGuard();

    return () => {
      active = false;
    };
  }, [profileIdParam, router]);

  // Initialize Meta Pixel 1183811471265815 if not already present and fire conversion once
  useEffect(() => {
    if (!markedSeen || pixelFiredRef.current) return;
    if (typeof window === 'undefined') return;

    type FbqFn = ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue: unknown[][];
      loaded: boolean;
      version: string;
    };

    const w = window as unknown as {
      fbq?: FbqFn;
      _fbq?: FbqFn;
    };

    let fbqFn = w.fbq;

    if (!fbqFn) {
      const n = function (...args: unknown[]) {
        if (n.callMethod) {
          n.callMethod.apply(n, args);
        } else {
          n.queue.push(args);
        }
      } as unknown as FbqFn;

      n.queue = [];
      n.loaded = true;
      n.version = '2.0';
      w.fbq = n;
      if (!w._fbq) w._fbq = n;
      fbqFn = n;

      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);

      fbqFn('init', '1183811471265815');
      fbqFn('track', 'PageView');
    }

    pixelFiredRef.current = true;
    const eventName = isTrial ? 'StartTrial' : 'CompleteRegistration';
    fbqFn('track', eventName, {
      tier: resolvedTier,
      status: 'confirmed',
    });
  }, [markedSeen, isTrial, resolvedTier]);

  const handleContinueToDashboard = () => {
    if (typeof window !== 'undefined') {
      if (resolvedProfileId) {
        localStorage.setItem(`mm_welcome_seen_${resolvedProfileId}`, 'true');
      }
      localStorage.setItem('mm_welcome_seen_guest', 'true');
    }
    router.push('/dashboard');
  };

  const tierLabel =
    resolvedTier === 'label'
      ? isTrial
        ? 'Label Executive · 30-Day Free Trial'
        : 'Label Executive Tier'
      : resolvedTier === 'artist'
      ? isTrial
        ? 'Independent Artist · 30-Day Free Trial'
        : 'Independent Artist Tier'
      : 'Free Hub';

  return (
    <div className="w-full max-w-2xl mx-auto my-auto space-y-6 text-left">
      <div className="bg-[#161616] border border-[#2a2a2a] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="space-y-2 border-b border-[#242424] pb-5">
          <div className="inline-flex items-center gap-2 bg-[#1b3a2b] border border-[#27ae60]/40 text-[#2ecc71] text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
            <span>● Account Confirmed</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Welcome to <span className="text-[#ff8c00]">Music Market</span>
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
            Your <span className="text-white font-semibold">{tierLabel}</span> workspace is ready. Complete these two quick steps before heading into your dashboard.
          </p>
        </div>

        {/* Step 1: Welcome Email Prompt */}
        <div className="bg-[#111] border border-[#262626] rounded-2xl p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#ff8c00]">
              01 · Open Your Welcome Email
            </span>
          </div>
          <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
            We sent a welcome email{userEmail ? ` to ${userEmail}` : ''} with your direct dashboard sign-in link. Open it now (check Spam or Promotions if needed) so future release and payout updates land in your primary inbox.
          </p>
        </div>

        {/* Step 2: Add to Home Screen Web App */}
        <div className="bg-[#111] border border-[#262626] rounded-2xl p-4 sm:p-5 space-y-2.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#2ecc71] block">
            02 · Add Music Market to Your Home Screen
          </span>
          <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
            Pin Music Market to your device for instant, one-tap workspace access:
          </p>
          {isSocialBrowser ? (
            <p className="text-xs text-neutral-400 leading-relaxed bg-[#161616] border border-[#222] rounded-xl p-3">
              <span className="text-white font-semibold">In-App Browser Detected:</span> Social app browsers cannot add web apps to your Home Screen. Tap your browser menu (<span className="text-white font-semibold">...</span> or <span className="text-white font-semibold">Share</span>) and choose <span className="text-[#ff8c00] font-semibold">Open in Browser / Safari</span> first, or use the sign-in link in your welcome email.
            </p>
          ) : platformHint === 'ios' ? (
            <p className="text-xs text-neutral-400 leading-relaxed bg-[#161616] border border-[#222] rounded-xl p-3">
              <span className="text-white font-semibold">iPhone / iPad (Safari):</span> Tap the <span className="text-white font-semibold">Share</span> icon at the bottom or top of Safari, scroll down, and tap <span className="text-[#ff8c00] font-semibold">Add to Home Screen</span>.
            </p>
          ) : platformHint === 'android' ? (
            <p className="text-xs text-neutral-400 leading-relaxed bg-[#161616] border border-[#222] rounded-xl p-3">
              <span className="text-white font-semibold">Android (Chrome):</span> Tap the <span className="text-white font-semibold">three-dot menu</span> in the corner and select <span className="text-[#ff8c00] font-semibold">Add to Home screen</span> or <span className="text-[#ff8c00] font-semibold">Install app</span> (or use the install button inside your dashboard).
            </p>
          ) : (
            <p className="text-xs text-neutral-400 leading-relaxed bg-[#161616] border border-[#222] rounded-xl p-3">
              <span className="text-white font-semibold">Desktop or Mobile:</span> In <span className="text-white font-semibold">Chrome/Edge</span>, click the <span className="text-[#ff8c00] font-semibold">Install</span> icon in the address bar; in <span className="text-white font-semibold">Mac Safari</span>, click <span className="text-white font-semibold">Share</span> &rarr; <span className="text-[#ff8c00] font-semibold">Add to Dock</span> (or open on your phone to add to your Home Screen).
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleContinueToDashboard}
          className="w-full bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 font-extrabold py-3.5 px-6 rounded-xl text-sm transition-all cursor-pointer shadow-lg shadow-[#ff8c00]/15"
        >
          Continue to Dashboard &rarr;
        </button>
      </div>
    </div>
  );
}

export default function WelcomePage() {
  return (
    <div className="min-h-[100dvh] bg-[#121212] text-white flex flex-col items-center justify-center p-4 sm:p-6 touch-manipulation selection:bg-[#ff8c00] selection:text-black">
      <Suspense fallback={<div className="text-neutral-400 text-sm">Loading confirmation...</div>}>
        <WelcomeContent />
      </Suspense>
    </div>
  );
}
