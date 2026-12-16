import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getPaymentGateway } from '../_shared/gateway/index.ts';

interface VerifyPaymentPayload {
  orderId: string;
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature: string;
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

    // 1. Identify caller strictly from verified Auth JWT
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

    const body: VerifyPaymentPayload = await req.json();
    const { orderId, gatewayOrderId, gatewayPaymentId, gatewaySignature } = body;

    if (!orderId || !gatewayOrderId || !gatewayPaymentId || !gatewaySignature) {
      return jsonResponse({ error: 'Missing required payment verification parameters' }, 400);
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    // 2. Verify payment record exists and belongs to caller (or super_admin)
    const { data: record, error: recErr } = await adminClient
      .from('payment_records')
      .select('id, order_id, buyer_id, gateway_provider, status')
      .eq('gateway_order_id', gatewayOrderId)
      .eq('order_id', orderId)
      .single();

    if (recErr || !record) {
      return jsonResponse({ error: 'Payment record not found' }, 404);
    }

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('is_super_admin')
      .eq('id', user.id)
      .maybeSingle();

    if (record.buyer_id !== user.id && !callerProfile?.is_super_admin) {
      return jsonResponse({ error: 'Forbidden' }, 403);
    }

    if (record.status === 'captured') {
      return jsonResponse({
        verified: true,
        orderId,
        gatewayPaymentId,
        gatewayProvider: record.gateway_provider,
        alreadyVerified: true,
      });
    }

    // 3. Delegate signature verification to the active gateway adapter
    const gateway = getPaymentGateway(record.gateway_provider);
    const isValid = await gateway.verifyClientSignature({
      gatewayOrderId,
      gatewayPaymentId,
      gatewaySignature,
    });

    if (!isValid) {
      await adminClient.rpc('release_payment_failure', {
        p_gateway_order_id: gatewayOrderId,
        p_gateway_payment_id: gatewayPaymentId,
        p_failure_reason: 'Gateway signature verification failed',
      });
      return jsonResponse({ error: 'Invalid payment signature' }, 400);
    }

    // 4. Fetch safe payment metadata from gateway (method, bank name, card network/last4)
    const details = await gateway.fetchPaymentDetails(gatewayPaymentId);

    // 5. Atomically finalize payment + commit inventory (race-safe with async webhook)
    const { data: capRows, error: capErr } = await adminClient.rpc('finalize_payment_capture', {
      p_gateway_order_id: gatewayOrderId,
      p_gateway_payment_id: gatewayPaymentId,
      p_gateway_signature: gatewaySignature,
      p_method: details?.method ?? null,
      p_method_details: details?.methodDetails ?? {},
      p_webhook_event_id: null,
    });

    if (capErr) {
      return jsonResponse({ error: capErr.message }, 500);
    }

    return jsonResponse({
      verified: true,
      orderId,
      gatewayProvider: gateway.provider,
      gatewayPaymentId,
      method: details?.method ?? null,
      methodDetails: details?.methodDetails ?? {},
      alreadyVerified: Boolean(capRows?.[0]?.already_captured),
    });
  } catch (err) {
    console.error('verify-payment error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500,
    );
  }
});
