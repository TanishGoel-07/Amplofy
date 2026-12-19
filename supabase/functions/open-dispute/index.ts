import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

interface OpenDisputePayload {
  orderId: string;
  reason: string;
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

    const body: OpenDisputePayload = await req.json();
    if (!body.orderId || !body.reason || body.reason.trim().length < 10) {
      return jsonResponse({ error: 'orderId and a detailed reason (min 10 chars) are required' }, 400);
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('is_super_admin')
      .eq('id', user.id)
      .maybeSingle();

    const { data: rows, error: rpcErr } = await adminClient.rpc('open_order_dispute', {
      p_order_id: body.orderId,
      p_actor_id: user.id,
      p_reason: body.reason.trim(),
      p_is_super_admin: Boolean(callerProfile?.is_super_admin),
    });

    if (rpcErr || !rows || rows.length === 0) {
      const msg = rpcErr?.message || 'Unable to open dispute';
      const status = msg.includes('Forbidden') ? 403 : 400;
      return jsonResponse({ error: msg }, status);
    }

    return jsonResponse({
      ok: true,
      disputeId: rows[0].dispute_id,
      orderId: rows[0].order_id,
    });
  } catch (err) {
    console.error('open-dispute error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500,
    );
  }
});
