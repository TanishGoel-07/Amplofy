import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

interface DelayOrderPayload {
  orderId: string;
  newDeliveryAt: string; // ISO timestamp
  reason: string;
}

function formatDelayApology(newDeliveryAtIso: string, reason: string): string {
  const formattedDate = new Date(newDeliveryAtIso).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
  return (
    `Formal Delivery Update & Apology: We sincerely apologize for the inconvenience, ` +
    `but your order delivery has been rescheduled to ${formattedDate}. ` +
    `Reason: ${reason.trim()}. Thank you for your patience and understanding.`
  );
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

    const body: DelayOrderPayload = await req.json();
    if (!body.orderId || !body.newDeliveryAt || !body.reason) {
      return jsonResponse({ error: 'orderId, newDeliveryAt, and reason are required' }, 400);
    }

    const parsedDate = new Date(body.newDeliveryAt);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      return jsonResponse({ error: 'Revised delivery date must be a valid future timestamp' }, 400);
    }

    const cleanReason = body.reason.trim();
    if (cleanReason.length < 10) {
      return jsonResponse({ error: 'Please provide a professional reason (at least 10 characters)' }, 400);
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('is_super_admin')
      .eq('id', user.id)
      .maybeSingle();

    const apologyNote = formatDelayApology(parsedDate.toISOString(), cleanReason);

    const { data: rows, error: rpcErr } = await adminClient.rpc('seller_delay_order', {
      p_order_id: body.orderId,
      p_seller_id: user.id,
      p_new_delivery_at: parsedDate.toISOString(),
      p_reason: cleanReason,
      p_apology_note: apologyNote,
      p_is_super_admin: Boolean(callerProfile?.is_super_admin),
    });

    if (rpcErr || !rows || rows.length === 0) {
      const msg = rpcErr?.message || 'Unable to delay order';
      const status = msg.includes('Forbidden') ? 403 : msg.includes('expired') ? 409 : 400;
      return jsonResponse({ error: msg }, status);
    }

    return jsonResponse({
      ok: true,
      orderId: rows[0].order_id,
      delayedUntil: rows[0].delayed_until,
      delayCount: rows[0].delay_count,
      apologyNote,
    });
  } catch (err) {
    console.error('delay-order error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500,
    );
  }
});
