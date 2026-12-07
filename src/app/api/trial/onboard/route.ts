import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { syncCreatorToAweber } from '@/lib/aweber';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(req: Request) {
  try {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Server configuration error: missing service role key.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const {
      tier,
      email,
      handle,
      handleName,
      fullName,
      userId,
      trialEndsAt,
    } = body || {};

    const normalizedTier = typeof tier === 'string' ? tier.toLowerCase() : '';
    if (!['artist', 'label'].includes(normalizedTier)) {
      return NextResponse.json(
        { error: 'Trial tier must be "artist" or "label".' },
        { status: 400 }
      );
    }

    const resolvedHandle = (handle || handleName || '').trim().toLowerCase() || undefined;
    const computedTrialEndsAt =
      typeof trialEndsAt === 'string' && !Number.isNaN(Date.parse(trialEndsAt))
        ? new Date(trialEndsAt).toISOString()
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    let effectiveTier: 'artist' | 'label' | 'free' = normalizedTier as 'artist' | 'label';
    let effectiveTrialEndsAt: string | null = computedTrialEndsAt;

    if (userId) {
      const { data: existingProfile } = await supabaseAdmin
        .from('profiles')
        .select('id, tier, trial_ends_at, handle, full_name, name, email')
        .eq('id', userId)
        .maybeSingle();

      const now = Date.now();
      const existingTrialMs = existingProfile?.trial_ends_at
        ? Date.parse(existingProfile.trial_ends_at)
        : NaN;

      // If an existing trial has already expired, roll back to free
      if (!Number.isNaN(existingTrialMs) && existingTrialMs <= now) {
        effectiveTier = 'free';
        effectiveTrialEndsAt = null;
      }

      const { error: updateError } = await supabaseAdmin
        .from('profiles')
        .update({
          tier: effectiveTier,
          trial_ends_at: effectiveTrialEndsAt,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      if (updateError) {
        console.error('Trial onboard profile update error:', updateError);
      }
    }

    if (email) {
      try {
        await syncCreatorToAweber({
          email,
          name: fullName || handleName || resolvedHandle || '',
          tier: effectiveTier,
          handle: resolvedHandle,
          tags: ['30-day-trial'],
        });
      } catch (aweberErr) {
        console.error('AWeber sync warning (trial onboard):', aweberErr);
      }
    }

    return NextResponse.json({
      ok: true,
      tier: effectiveTier,
      trialEndsAt: effectiveTrialEndsAt,
    });
  } catch (err: any) {
    console.error('Trial onboard route error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to finalize trial onboarding.' },
      { status: 500 }
    );
  }
}
