// app/api/connect/onboard/route.ts
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, stageName, fullName, handleName, profileId, userId, handle } = body;

    const targetProfileId = profileId || userId || null;
    const origin =
      process.env.NEXT_PUBLIC_BASE_URL ||
      req.headers.get('origin') ||
      new URL(req.url).origin;

    const account = await stripe.v2.core.accounts.create({
      contact_email: email,
      display_name: stageName || handleName || fullName || email,
      identity: {
        country: 'us',
        entity_type: 'individual',
      },
      dashboard: 'full',
      defaults: {
        responsibilities: {
          fees_collector: 'stripe',
          losses_collector: 'stripe',
        },
      },
      metadata: {
        ...(targetProfileId ? { supabaseUserId: String(targetProfileId) } : {}),
        ...(handle ? { handle: String(handle).trim().toLowerCase() } : {}),
      },
      configuration: {
        merchant: {
          capabilities: {
            card_payments: { requested: true },
          },
        },
        recipient: {
          capabilities: {
            stripe_balance: {
              stripe_transfers: { requested: true },
            },
          },
        },
      },
    });

    // Save the connected account ID right away so it is tied to the profile
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && serviceRoleKey) {
      const supabase = createClient(supabaseUrl, serviceRoleKey);
      if (targetProfileId) {
        await supabase
          .from('profiles')
          .update({
            stripe_account_id: account.id,
            updated_at: new Date().toISOString(),
          })
          .eq('id', targetProfileId);
      } else if (handle) {
        await supabase
          .from('profiles')
          .update({
            stripe_account_id: account.id,
            updated_at: new Date().toISOString(),
          })
          .ilike('handle', String(handle).trim());
      }
    }

    const returnParams = new URLSearchParams({
      connect: 'verify',
      pending_account: account.id,
    });
    if (targetProfileId) {
      returnParams.set('profile_id', String(targetProfileId));
    }

    const accountLink = await stripe.v2.core.accountLinks.create({
      account: account.id,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          refresh_url: `${origin}/onboard/refresh`,
          return_url: `${origin}/dashboard?${returnParams.toString()}`,
        },
      },
    });

    return NextResponse.json({ url: accountLink.url, accountId: account.id });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
