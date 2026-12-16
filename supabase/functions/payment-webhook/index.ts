import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getPaymentGateway } from '../_shared/gateway/index.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return jsonResponse({ error: 'Webhook environment not configured' }, 500);
    }

    const rawBody = await req.text();

    // Optional ?provider= query parameter allows running multiple gateways concurrently
    const url = new URL(req.url);
    const providerParam = url.searchParams.get('provider') || undefined;
    const gateway = getPaymentGateway(providerParam);

    // 1. Verify signature and normalize provider webhook event
    let event;
    try {
      event = await gateway.verifyAndParseWebhook(req, rawBody);
    } catch (verifyErr) {
      const msg = verifyErr instanceof Error ? verifyErr.message : 'Invalid webhook signature';
      return jsonResponse({ error: msg }, msg.startsWith('UNAUTHORIZED') ? 401 : 400);
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    // 2. Deduplicate atomically via UNIQUE(event_id)
    const { error: dedupErr } = await adminClient.from('payment_webhook_events').insert({
      gateway_provider: event.provider,
      event_id: event.eventId,
      event_type: event.rawEventType,
      gateway_order_id: event.gatewayOrderId,
      gateway_payment_id: event.gatewayPaymentId,
      payload: event.rawPayload,
    });

    if (dedupErr) {
      if (dedupErr.code === '23505') {
        return jsonResponse({ ok: true, deduplicated: true, eventId: event.eventId });
      }
      return jsonResponse({ error: dedupErr.message }, 500);
    }

    if (!event.gatewayOrderId || event.eventType === 'ignored') {
      return jsonResponse({ ok: true, ignored: event.rawEventType });
    }

    // 3. Apply concurrency-safe state transitions via row-locked RPCs
    if (event.eventType === 'payment.authorized') {
      await adminClient
        .from('payment_records')
        .update({
          ...(event.gatewayPaymentId ? { gateway_payment_id: event.gatewayPaymentId } : {}),
          status: 'authorized',
          ...(event.method ? { method: event.method } : {}),
          ...(event.methodDetails ? { method_details: event.methodDetails } : {}),
        })
        .eq('gateway_order_id', event.gatewayOrderId)
        .not('status', 'in', '("captured","refunded")');
    } else if (event.eventType === 'payment.captured') {
      const { error: capErr } = await adminClient.rpc('finalize_payment_capture', {
        p_gateway_order_id: event.gatewayOrderId,
        p_gateway_payment_id: event.gatewayPaymentId,
        p_gateway_signature: null,
        p_method: event.method,
        p_method_details: event.methodDetails ?? {},
        p_webhook_event_id: event.eventId,
      });
      if (capErr) {
        return jsonResponse({ error: capErr.message }, 500);
      }
    } else if (event.eventType === 'payment.failed') {
      await adminClient.rpc('release_payment_failure', {
        p_gateway_order_id: event.gatewayOrderId,
        p_gateway_payment_id: event.gatewayPaymentId,
        p_failure_reason: event.failureReason || 'Payment failed',
        p_method: event.method,
        p_method_details: event.methodDetails ?? {},
        p_webhook_event_id: event.eventId,
      });
    } else if (event.eventType === 'payment.refunded') {
      const { data: rec } = await adminClient
        .from('payment_records')
        .select('id, order_id')
        .eq('gateway_order_id', event.gatewayOrderId)
        .maybeSingle();

      if (rec) {
        await adminClient
          .from('payment_records')
          .update({ status: 'refunded', webhook_event_id: event.eventId })
          .eq('id', rec.id);

        await adminClient
          .from('orders')
          .update({ payment_status: 'refunded' })
          .eq('id', rec.order_id);
      }
    }

    return jsonResponse({
      ok: true,
      provider: event.provider,
      eventId: event.eventId,
      eventType: event.eventType,
    });
  } catch (err) {
    console.error('payment-webhook error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500,
    );
  }
});
