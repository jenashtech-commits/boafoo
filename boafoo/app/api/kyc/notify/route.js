import { adminClient, pushToUser } from '@/lib/push';
import { sendSms } from '@/lib/sms';

export const runtime = 'nodejs';

// Admin only: tell a handyman the result of their ID check (phone notification + SMS).
export async function POST(req) {
  try {
    const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
    const { userId, approved } = await req.json();
    const a = adminClient();
    const { data: { user } } = await a.auth.getUser(token);
    if (!user) return Response.json({ ok: false }, { status: 401 });
    const { data: me } = await a.from('profiles').select('role').eq('id', user.id).single();
    if (me?.role !== 'admin') return Response.json({ ok: false }, { status: 403 });
    const { data: t } = await a.from('profiles').select('phone').eq('id', userId).single();
    await Promise.all([
      pushToUser(userId, {
        title: approved ? 'Identity verified ✅' : 'Verification needs attention',
        body: approved ? 'You can now receive job requests on Boafoɔ.' : 'Open Boafoɔ to see what to fix and resubmit.',
        url: '/dashboard', tag: 'kyc',
      }),
      sendSms(t?.phone, approved ? 'Boafoo: Your identity is verified. You can now receive job requests.' : 'Boafoo: Your ID verification needs attention. Open the app to resubmit.'),
    ]);
    return Response.json({ ok: true });
  } catch (e) { return Response.json({ ok: false }, { status: 500 }); }
}
