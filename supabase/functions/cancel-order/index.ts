import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getPaymentGateway } from '../_shared/gateway/index.ts';

interface CancelOrderPayload {
  orderId: string;
  reason: string;
}

function formatCancellationApology(
  actorRole: 'buyer' | 'seller',
  reason: string,
  refundProcessed: boolean,
): string {
  if (actorRole === 'seller') {
    const refundClause = refundProcessed
      ? 'A full refund has been initiated to your original payment method and will reflect within 5–7 business days.'
      : 'No charges were captured for this order.';
    return (
      `Formal Order Cancellation & Apology: We sincerely apologize for the inconvenience, ` +
      `but the seller is unable to fulfill this order and has had to cancel it. ` +
      `Reason: ${reason.trim()}. ${refundClause}`
    );
  }
  const refundClause = refundProcessed
    ? 'A full refund has been initiated to the buyer.'
    : 'No payment had been captured.';
  return `Order Cancelled by Buyer (within 5-minute window). Reason: ${reason.trim()}. ${refundClause}`;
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
      return jsonResponse({ error: 'Server environment not configured' }, 500);
    }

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

    const body: CancelOrderPayload = await req.json();
    if (!body.orderId || !body.reason || body.reason.trim().length < 5) {
      return jsonResponse({ error: 'orderId and a cancellation reason (min 5 chars) are required' }, 400);
    }

    const cleanReason = body.reason.trim();
    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('is_super_admin')
      .eq('id', user.id)
      .maybeSingle();

    // 1. Validate time window (5 min buyer / 5 hr seller) and lock order + payment rows
    const { data: prepRows, error: prepErr } = await adminClient.rpc('prepare_order_cancellation', {
      p_order_id: body.orderId,
      p_actor_id: user.id,
      p_reason: cleanReason,
      p_is_super_admin: Boolean(callerProfile?.is_super_admin),
    });

    if (prepErr || !prepRows || prepRows.length === 0) {
      const msg = prepErr?.message || 'Unable to cancel order';
      const status = msg.includes('Forbidden') ? 403 : msg.includes('expired') ? 409 : 400;
      return jsonResponse({ error: msg }, status);
    }

    const prep = prepRows[0] as {
      order_id: string;
      actor_role: 'buyer' | 'seller';
      buyer_id: string;
      seller_id: string;
      needs_refund: boolean;
      gateway_provider: string | null;
      gateway_payment_id: string | null;
      amount_paise: number;
    };

    // 2. If payment was captured, initiate full refund via the pluggable payment gateway
    let refundId: string | null = null;
    let refundStatus: 'none' | 'refunded' | 'refund_pending' = 'none';

    if (prep.needs_refund && prep.gateway_payment_id) {
      const gateway = getPaymentGateway(prep.gateway_provider || undefined);
      const refundResult = await gateway.refundPayment({
        gatewayPaymentId: prep.gateway_payment_id,
        amountPaise: Number(prep.amount_paise),
        reason: cleanReason,
        notes: {
          order_id: prep.order_id,
          cancelled_by: prep.actor_role,
        },
      });
      refundId = refundResult.refundId;
      refundStatus = 'refunded';
    }

    // 3. Commit cancellation, restore inventory, mark refunded & dispatch formal apology
    const apologyNote = formatCancellationApology(
      prep.actor_role,
      cleanReason,
      refundStatus === 'refunded',
    );

    const { error: commitErr } = await adminClient.rpc('commit_order_cancellation', {
      p_order_id: prep.order_id,
      p_actor_role: prep.actor_role,
      p_reason: cleanReason,
      p_apology_note: apologyNote,
      p_refund_id: refundId,
      p_refund_status: refundStatus,
    });

    if (commitErr) {
      return jsonResponse({ error: commitErr.message }, 500);
    }

    return jsonResponse({
      ok: true,
      orderId: prep.order_id,
      cancelledBy: prep.actor_role,
      refundStatus,
      refundId,
      apologyNote,
    });
  } catch (err) {
    console.error('cancel-order error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500,
    );
  }
});
