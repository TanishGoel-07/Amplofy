import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getPaymentGateway } from '../_shared/gateway/index.ts';
import type { PaymentMethodType } from '../_shared/gateway/types.ts';

// client only sends listing/package id + brief, never trust price or user ids from frontend
interface CreatePaymentOrderPayload {
  orderId?: string;
  listingId?: string | null;
  packageId?: string | null;
  quantity?: number;
  inquiryMessage?: string;
  isEncrypted?: boolean;
  preferredMethod?: PaymentMethodType;
  idempotencyKey?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function toValidUuidOrNull(val?: string | null): string | null {
  return val && UUID_RE.test(val) ? val : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      return jsonResponse({ error: 'Supabase environment not configured' }, 500);
    }

    // 1. Identify user strictly from verified Auth JWT — never from request body
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Missing Authorization header' }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('is_super_admin')
      .eq('id', user.id)
      .maybeSingle();
    const isSuperAdmin = Boolean(callerProfile?.is_super_admin);

    const body: CreatePaymentOrderPayload = await req.json();
    const preferredMethod: PaymentMethodType = body.preferredMethod || 'card';
    const quantity = Math.max(1, Math.floor(Number(body.quantity) || 1));

    // locks the listing row in postgres so two buyers cant grab the last slot at the same time (dont touch this)
    const { data: reservedRows, error: rpcErr } = await adminClient.rpc('reserve_and_create_order', {
      p_buyer_id: user.id,
      p_listing_id: toValidUuidOrNull(body.listingId),
      p_package_id: toValidUuidOrNull(body.packageId),
      p_quantity: quantity,
      p_preferred_method: preferredMethod,
      p_inquiry_message: body.inquiryMessage || '',
      p_is_encrypted: Boolean(body.isEncrypted),
      p_idempotency_key: body.idempotencyKey || null,
      p_existing_order_id: toValidUuidOrNull(body.orderId),
      p_is_super_admin: isSuperAdmin,
    });

    if (rpcErr || !reservedRows || reservedRows.length === 0) {
      const msg = rpcErr?.message || 'Unable to reserve item and create order';
      const status = msg.includes('out of stock') || msg.includes('reserved') ? 409 : 400;
      return jsonResponse({ error: msg }, status);
    }

    const reserved = reservedRows[0] as {
      order_id: string;
      seller_id: string;
      amount: number;
      amount_paise: number;
      currency: string;
      already_existed: boolean;
    };

    const gateway = getPaymentGateway();

    // If this was an idempotent replay, return the existing gateway order if still open
    if (reserved.already_existed) {
      const { data: existingPr } = await adminClient
        .from('payment_records')
        .select('gateway_provider, gateway_order_id, amount_paise, currency')
        .eq('order_id', reserved.order_id)
        .eq('status', 'created')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingPr?.gateway_order_id) {
        const activeGw = getPaymentGateway(existingPr.gateway_provider);
        return jsonResponse({
          orderId: reserved.order_id,
          gatewayProvider: existingPr.gateway_provider,
          gatewayOrderId: existingPr.gateway_order_id,
          amountPaise: existingPr.amount_paise,
          amount: Number(existingPr.amount_paise) / 100,
          currency: existingPr.currency,
          keyId: activeGw.getPublicKey(),
          replayed: true,
        });
      }
    }

    // 3. Create order with the active payment gateway adapter
    const receipt = `amp_${reserved.order_id.replace(/-/g, '').slice(0, 32)}`;
    let gwOrder;
    try {
      gwOrder = await gateway.createOrder({
        amountPaise: Number(reserved.amount_paise),
        currency: reserved.currency || 'INR',
        receipt,
        notes: {
          order_id: reserved.order_id,
          buyer_id: user.id,
          seller_id: reserved.seller_id,
        },
      });
    } catch (gwErr) {
      // Roll back order + reserved slot (for both products & capacity-tracked services) if gateway API fails
      const { data: orderRow } = await adminClient
        .from('orders')
        .select('listing_id, quantity')
        .eq('id', reserved.order_id)
        .maybeSingle();

      await adminClient
        .from('orders')
        .update({ payment_status: 'failed', reservation_expires_at: null })
        .eq('id', reserved.order_id);

      if (orderRow?.listing_id) {
        const { data: listRow } = await adminClient
          .from('listings')
          .select('quantity, reserved_quantity, track_capacity, auto_closed_out_of_stock')
          .eq('id', orderRow.listing_id)
          .maybeSingle();

        if (listRow && listRow.track_capacity) {
          const nextReserved = Math.max((listRow.reserved_quantity || 0) - (orderRow.quantity || quantity), 0);
          const shouldReopen = Boolean(listRow.auto_closed_out_of_stock) && (listRow.quantity - nextReserved) > 0;
          await adminClient
            .from('listings')
            .update({
              reserved_quantity: nextReserved,
              ...(shouldReopen
                ? { accepting_orders: true, transaction_status: 'available', auto_closed_out_of_stock: false }
                : {}),
            })
            .eq('id', orderRow.listing_id);
        }
      }

      return jsonResponse(
        { error: gwErr instanceof Error ? gwErr.message : 'Payment gateway order creation failed' },
        502,
      );
    }

    // 4. Insert payment_records row
    const { error: prErr } = await adminClient.from('payment_records').insert({
      order_id: reserved.order_id,
      buyer_id: user.id,
      seller_id: reserved.seller_id,
      gateway_provider: gwOrder.provider,
      gateway_order_id: gwOrder.gatewayOrderId,
      method: preferredMethod,
      amount_paise: Number(reserved.amount_paise),
      currency: reserved.currency || 'INR',
      status: 'created',
    });

    if (prErr) {
      return jsonResponse({ error: `Failed to record payment attempt: ${prErr.message}` }, 500);
    }

    return jsonResponse({
      orderId: reserved.order_id,
      gatewayProvider: gwOrder.provider,
      gatewayOrderId: gwOrder.gatewayOrderId,
      amountPaise: Number(reserved.amount_paise),
      amount: Number(reserved.amount),
      currency: reserved.currency || 'INR',
      keyId: gwOrder.publicKey,
    });
  } catch (err) {
    console.error('create-payment-order error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500,
    );
  }
});
