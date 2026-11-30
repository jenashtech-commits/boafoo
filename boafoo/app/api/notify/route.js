import { createClient } from '@supabase/supabase-js';
import { sendSms } from '@/lib/sms';
import { pushToUser } from '@/lib/push';

// New booking: text + notify the handyman, and notify admins so they can share contact details.
export async function POST(req) {
  try {
    const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
    const { bookingId } = await req.json();
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 });

    const { data: b } = await admin.from('bookings')
      .select('customer_id,provider_id,provider:profiles!provider_id(phone,full_name),customer:profiles!customer_id(full_name),category:categories(name)')
      .eq('id', bookingId).single();
    if (!b || b.customer_id !== user.id) return Response.json({ error: 'forbidden' }, { status: 403 });

    const who = b.customer?.full_name || 'a customer';
    const cat = b.category?.name || 'a handyman';
    // Plain "Boafoo" (no special letters) keeps the SMS in the cheaper 160-character format.
    const message = `Boafoo: New job request (${cat}). Open the app to respond.`;
    const { data: admins } = await admin.from('profiles').select('id').eq('role', 'admin');
    const [sms] = await Promise.all([
      sendSms(b.provider?.phone, message),
      pushToUser(b.provider_id, { title: 'New job request', body: `A customer needs ${cat}. Open the app to respond.`, url: `/bookings/${bookingId}`, tag: `booking-${bookingId}` }),
      ...(admins || []).map((a) => pushToUser(a.id, { title: 'New booking', body: `${who} requested ${b.provider?.full_name} (${cat}). Share contact details once accepted.`, url: `/bookings/${bookingId}`, tag: `admin-${bookingId}` })),
    ]);
    return Response.json({ ok: sms.ok });
  } catch (e) {
    return Response.json({ ok: false }, { status: 500 });
  }
}
