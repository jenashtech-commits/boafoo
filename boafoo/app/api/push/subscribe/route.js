import { adminClient } from '@/lib/push';

async function who(req, a) {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const { data: { user } } = await a.auth.getUser(token);
  return user;
}

// Save this device's push subscription for the logged-in user.
export async function POST(req) {
  try {
    const a = adminClient();
    const user = await who(req, a);
    if (!user) return Response.json({ ok: false }, { status: 401 });
    const { subscription: s } = await req.json();
    if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth) return Response.json({ ok: false }, { status: 400 });
    const { error } = await a.from('push_subscriptions').upsert(
      { user_id: user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth }, { onConflict: 'endpoint' });
    return Response.json({ ok: !error, error: error?.message }, { status: error ? 500 : 200 });
  } catch (e) { return Response.json({ ok: false }, { status: 500 }); }
}

// Remove this device's subscription.
export async function DELETE(req) {
  try {
    const a = adminClient();
    const user = await who(req, a);
    if (!user) return Response.json({ ok: false }, { status: 401 });
    const { endpoint } = await req.json();
    await a.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', endpoint);
    return Response.json({ ok: true });
  } catch (e) { return Response.json({ ok: false }, { status: 500 }); }
}
