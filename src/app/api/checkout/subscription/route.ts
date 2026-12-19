import { NextResponse } from 'next/server';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);


const TIER_PRICES: Record<string, number> = {
  artist: 999, // $9.99 in cents
  label: 2999, // $29.99 in cents
};

export async function POST(request: Request) {
  try {
    const { userId, email, tier, promoCode } = await request.json();

    if (!tier || !TIER_PRICES[tier]) {
      return NextResponse.json({ error: 'Invalid subscription tier selected' }, { status: 400 });
    }

    const priceAmount = TIER_PRICES[tier];
    const tierLabel = tier.charAt(0).toUpperCase() + tier.slice(1);
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');

    const normalizedCode = typeof promoCode === 'string' ? promoCode.trim() : '';
    let matchedPromotionCodeId: string | null = null;

    if (normalizedCode) {
      const promoList = await stripe.promotionCodes.list({
        code: normalizedCode,
        active: true,
        limit: 1,
      });
      matchedPromotionCodeId = promoList.data[0]?.id ?? null;

      if (!matchedPromotionCodeId) {
        return NextResponse.json(
          { error: 'Invalid or expired promo code. Check the flyer code or leave it blank.' },
          { status: 400 }
        );
      }
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: email,
      ...(matchedPromotionCodeId
        ? { discounts: [{ promotion_code: matchedPromotionCodeId }] }
        : { allow_promotion_codes: true }),
      metadata: {
        user_id: userId,
        tier: tier,
        ...(normalizedCode ? { flyer_promo_code: normalizedCode } : {}),
      },
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `Music Market - ${tierLabel} Tier`,
              description: `Monthly subscription to Music Market ${tierLabel} plan.`,
            },
            unit_amount: priceAmount,
            recurring: {
              interval: 'month',
            },
          },
          quantity: 1,
        },
      ],
      success_url: `${appUrl}/dashboard?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/signup`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error: any) {
    console.error('Stripe Subscription Session Error:', error);
    return NextResponse.json({ error: error.message || 'Stripe Session Error' }, { status: 500 });
  }
}
