'use client';

import React, { useState, useEffect } from 'react';
import { supabase as _supabase } from '@/utils/supabase';

interface TrialSignupModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTier?: 'artist' | 'label';
}

const TIER_DETAILS = {
  artist: {
    title: 'Artist Workspace',
    badge: '30-Days Free',
    description:
      'Unlock unlimited catalog uploads, custom storefront branding, direct sales, and fan email capture.',
    features: [
      '30 days of Artist workspace access to try everything',
      'Unlimited catalog uploads & custom player branding',
      'Direct single & album sales with direct payouts',
      'Built-in audience capture & subscriber fan lists',
    ],
  },
  label: {
    title: 'Label Workspace',
    badge: '30-Days Free',
    description:
      'Manage your artist roster, shared pipelines, and direct payouts from one central label hub.',
    features: [
      '30 days of Label workspace access to test everything',
      'Centralized management for multi-artist rosters',
      'Direct sales & payouts across catalog releases',
      'Unified roster & release performance tracking',
    ],
  },
};

export default function TrialSignupModal({
  isOpen,
  onClose,
  defaultTier = 'artist',
}: TrialSignupModalProps) {
  const [selectedTier, setSelectedTier] = useState<'artist' | 'label'>(defaultTier);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [handleName, setHandleName] = useState('');
  const [formError, setFormError] = useState('');
  const [submittingSignup, setSubmittingSignup] = useState(false);

  useEffect(() => {
    setSelectedTier(defaultTier);
    setFormError('');
  }, [defaultTier, isOpen]);

  if (!isOpen) return null;

  const generateSlug = (text: string) => {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  };

  const checkNameAvailability = async (rawName: string, slug: string) => {
    const trimmed = rawName.trim().toLowerCase();
    if (!slug && !trimmed) return { available: true };

    const { data: existingHandles } = await _supabase
      .from('profiles')
      .select('id, handle, artist_handle, stage_name, label_name')
      .or(`handle.eq.${slug},artist_handle.eq.${slug}`)
      .limit(1);

    if (existingHandles && existingHandles.length > 0) {
      return {
        available: false,
        message: `The handle "${slug}" is already taken. Try a slightly different stage or label name.`,
      };
    }

    const { data: existingNames } = await _supabase
      .from('profiles')
      .select('id, stage_name, label_name')
      .or(`stage_name.ilike.${trimmed},label_name.ilike.${trimmed}`)
      .limit(1);

    if (existingNames && existingNames.length > 0) {
      return {
        available: false,
        message: `"${rawName.trim()}" is already registered as an artist stage name or label name.`,
      };
    }

    return { available: true };
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!email || !password || !confirmPassword || !fullName || !phoneNumber || !handleName) {
      setFormError('Please fill out all required fields.');
      return;
    }

    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setFormError('Passwords do not match. Please double-check both password boxes.');
      return;
    }

    setSubmittingSignup(true);
    try {
      const cleanHandle = generateSlug(handleName);
      if (!cleanHandle) {
        setFormError('Please enter a valid artist stage name or label name.');
        setSubmittingSignup(false);
        return;
      }

      const availability = await checkNameAvailability(handleName, cleanHandle);
      if (!availability.available) {
        setFormError(availability.message || 'That name or handle is already taken.');
        setSubmittingSignup(false);
        return;
      }

      const { data: authData, error: authError } = await _supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            stage_name: handleName,
            phone: phoneNumber,
          },
        },
      });

      if (authError) {
        setFormError(authError.message);
        setSubmittingSignup(false);
        return;
      }

      const trialEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      if (authData?.user) {
        const { error: dbError } = await _supabase.from('profiles').upsert({
          id: authData.user.id,
          email: email,
          handle: cleanHandle,
          artist_handle: cleanHandle,
          stage_name: selectedTier !== 'label' ? handleName.trim() : null,
          name: selectedTier !== 'label' ? handleName.trim() : null,
          label_name: selectedTier === 'label' ? handleName.trim() : null,
          full_name: handleName.trim(),
          full_legal_name: fullName.trim(),
          phone_number: phoneNumber.trim(),
          tier: selectedTier,
          trial_ends_at: trialEndsAt,
          updated_at: new Date().toISOString(),
        });

        if (dbError) {
          console.error('Profile Upsert Error:', dbError.message);
          if (dbError.code === '23505') {
            setFormError('That stage name, label name, or handle is already in use.');
            setSubmittingSignup(false);
            return;
          }
        }
      }

      const userId = authData?.user?.id;

      try {
        await fetch('/api/trial/onboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tier: selectedTier,
            email,
            handle: cleanHandle,
            handleName,
            fullName,
            phoneNumber,
            userId,
            trialEndsAt,
          }),
        });
      } catch (onboardErr) {
        console.warn('Trial onboard sync skipped:', onboardErr);
      }

      if (!authData?.session) {
        await _supabase.auth.signInWithPassword({ email, password });
      }

      const welcomeUrl = `/welcome?success=true&trial=true&tier=${selectedTier}${
        userId ? `&profile_id=${encodeURIComponent(userId)}` : ''
      }`;
      window.location.href = welcomeUrl;
      return;
    } catch (err: any) {
      console.error('Trial signup error:', err);
      setFormError(err.message || 'An unexpected error occurred.');
    } finally {
      setSubmittingSignup(false);
    }
  };

  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-manipulation">
      <div className="bg-[#161616] border border-[#2e2e2e] w-full max-w-[540px] rounded-[22px] p-5 sm:p-8 pb-10 scroll-pb-10 relative shadow-2xl max-h-[85dvh] overflow-y-auto touch-manipulation text-left text-white">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[#888] hover:text-white text-[18px] font-bold cursor-pointer"
        >
          ✕
        </button>

        <div className="inline-block bg-[#1b3a2b] border border-[#27ae60]/40 text-[#2ecc71] text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-2">
          Limited Time
        </div>
        <h3 className="text-[22px] font-bold mb-1">Choose Your Workspace</h3>
        <p className="text-[#888] text-[13px] mb-4">
          Select Artist or Label to get started
        </p>

        <div className="grid grid-cols-2 gap-2.5 mb-4">
          {(['artist', 'label'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => {
                setFormError('');
                setSelectedTier(tier);
              }}
              className={`py-2.5 px-3 rounded-[10px] text-[12px] font-bold border transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                selectedTier === tier
                  ? 'bg-[#222] border-[#ff8c00] text-[#ff8c00] shadow-[0_0_12px_rgba(255,140,0,0.15)]'
                  : 'bg-[#111] border-[#222] text-[#888] hover:border-[#444]'
              }`}
            >
              <span>{tier === 'artist' ? 'Artist' : 'Label'}</span>
              <span className="text-[9px] font-semibold">30-Day Trial</span>
            </button>
          ))}
        </div>

        <div className="bg-[#111] border border-[#262626] rounded-[14px] p-3.5 mb-4">
          <div className="flex justify-between items-center gap-2 mb-1">
            <h4 className="text-[14px] font-bold text-white">{TIER_DETAILS[selectedTier].title}</h4>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border text-[#2ecc71] bg-[#1b3a2b] border-[#27ae60]/40">
              {TIER_DETAILS[selectedTier].badge}
            </span>
          </div>
          <p className="text-[12px] text-[#888] mb-2.5 leading-relaxed">
            {TIER_DETAILS[selectedTier].description}
          </p>
          <div className="space-y-1 border-t border-[#1e1e1e] pt-2.5">
            {TIER_DETAILS[selectedTier].features.map((feature, idx) => (
              <div key={idx} className="flex items-center gap-2 text-[12px] text-[#ccc]">
                <span className="text-[#2ecc71] font-bold text-[13px]">✓</span>
                <span>{feature}</span>
              </div>
            ))}
          </div>
        </div>

        {formError && (
          <div className="p-3 mb-3 bg-red-500/10 border border-red-500 text-red-400 text-xs rounded-lg text-left">
            {formError}
          </div>
        )}

        <form onSubmit={handleSignupSubmit} className="flex flex-col gap-2.5">
          <div>
            <label className="block text-[12px] text-[#aaa] font-bold mb-1">Full Legal Name</label>
            <input
              type="text"
              name="fullName"
              autoComplete="name"
              placeholder="e.g. Johnathan Michael Doe"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-[#111] border border-[#2e2e2e] focus:border-[#ff8c00] px-4 py-2.5 rounded-[10px] text-[16px] text-white outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] text-[#aaa] font-bold mb-1">
              {selectedTier === 'label' ? 'Label Name' : 'Artist Stage Name'}
            </label>
            <input
              type="text"
              name="handleName"
              autoComplete="nickname"
              placeholder={selectedTier === 'label' ? 'Enter Record Label Name' : 'Enter Artist Stage Name'}
              value={handleName}
              onChange={(e) => setHandleName(e.target.value)}
              className="w-full bg-[#111] border border-[#2e2e2e] focus:border-[#ff8c00] px-4 py-2.5 rounded-[10px] text-[16px] text-white outline-none"
              required
            />
            {handleName.trim() && (
              <p className="text-[11px] text-[#888] mt-1 truncate">
                Storefront Link: <span className="text-[#ff8c00] font-semibold">/artist/{generateSlug(handleName)}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] text-[#aaa] font-bold mb-1">Email Address</label>
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="artist@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#111] border border-[#2e2e2e] focus:border-[#ff8c00] px-4 py-2.5 rounded-[10px] text-[16px] text-white outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#aaa] font-bold mb-1">Phone Number</label>
              <input
                type="tel"
                name="phone"
                autoComplete="tel"
                placeholder="(555) 000-0000"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full bg-[#111] border border-[#2e2e2e] focus:border-[#ff8c00] px-4 py-2.5 rounded-[10px] text-[16px] text-white outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] text-[#aaa] font-bold mb-1">Create Password</label>
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#111] border border-[#2e2e2e] focus:border-[#ff8c00] px-4 py-2.5 rounded-[10px] text-[16px] text-white outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#aaa] font-bold mb-1">Verify Password</label>
              <input
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={`w-full bg-[#111] border px-4 py-2.5 rounded-[10px] text-[16px] text-white outline-none ${
                  passwordsMismatch ? 'border-red-500 focus:border-red-500' : 'border-[#2e2e2e] focus:border-[#ff8c00]'
                }`}
                required
              />
            </div>
          </div>
          {passwordsMismatch && (
            <p className="text-[11px] text-red-400">Passwords do not match yet.</p>
          )}

          <button
            type="submit"
            disabled={submittingSignup}
            className="w-full bg-[#ff8c00] hover:bg-[#e07b00] disabled:opacity-50 text-black font-bold py-3.5 rounded-[10px] text-[14px] transition-all cursor-pointer mt-1.5"
          >
            {submittingSignup
              ? 'Setting Up Your Workspace...'
              : `Create ${selectedTier === 'artist' ? 'Artist' : 'Label'} Workspace →`}
          </button>
        </form>
      </div>
    </div>
  );
}
