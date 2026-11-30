import { adminClient, pushToUser } from '@/lib/push';

export const runtime = 'nodejs';

// Tells the right person that something happened on a booking.
// Text is built here on the server from real data, so callers can't send arbitrary messages.
export async function POST(req) {
  try {
    const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
    const { bookingId, type } = await req.json();
    const a = adminClient();
    const { data: { user } } = await a.auth.getUser(token);
    if (!user) return Response.json({ ok: false }, { status: 401 });

    if (type === 'test') {
      const r = await pushToUser(user.id, { title: 'Boafoɔ notifications are on ✅', body: 'You’ll get alerts for requests and updates.', url: '/dashboard', tag: 'test' });
      return Response.json({ ok: r.sent > 0, ...r });
    }

    const { data: me } = await a.from('profiles').select('role').eq('id', user.id).single();
    const isAdmin = me?.role === 'admin';
    const { data: b } = await a.from('bookings')
      .select('id,customer_id,provider_id,status,commission_amount,commission_ref,commission_status,commission_note,customer:profiles!customer_id(full_name),provider:profiles!provider_id(full_name)')
      .eq('id', bookingId).single();
    if (!b) return Response.json({ ok: false }, { status: 404 });
    const isCustomer = user.id === b.customer_id, isProvider = user.id === b.provider_id;
    const url = `/bookings/${b.id}`;
    const money = (n) => `GH₵ ${Number(n).toFixed(2).replace(/\.00$/, '')}`;

    // admin -> handyman
    if (type === 'dispatched' || type === 'commission_result') {
      if (!isAdmin) return Response.json({ ok: false }, { status: 403 });
      const msg = type === 'dispatched'
        ? { title: 'Job details ready', body: 'Boafoɔ has shared the customer’s details with you. Check your phone.' }
        : b.commission_status === 'paid' ? { title: 'Commission received ✅', body: 'Thank you. Your commission payment was confirmed.' }
        : b.commission_status === 'due' ? { title: 'Commission not confirmed', body: b.commission_note || 'Please check the reference and resubmit.' }
        : { title: 'Commission waived', body: 'No commission is due on this job.' };
      const r = await pushToUser(b.provider_id, { ...msg, url, tag: `${type}-${b.id}` });
      return Response.json({ ok: true, ...r });
    }
    // handyman -> admins
    if (type === 'commission_submitted') {
      if (!isProvider) return Response.json({ ok: false }, { status: 403 });
      const { data: admins } = await a.from('profiles').select('id').eq('role', 'admin');
      await Promise.all((admins || []).map((x) => pushToUser(x.id, {
        title: 'Commission submitted', body: `${b.provider?.full_name} paid ${money(b.commission_amount)} (ref ${b.commission_ref}). Please confirm.`, url: '/admin', tag: `comm-${b.id}` })));
      return Response.json({ ok: true });
    }

    if (!isCustomer && !isProvider) return Response.json({ ok: false }, { status: 403 });
    const to = isCustomer ? b.provider_id : b.customer_id;
    const myName = (isCustomer ? b.customer : b.provider)?.full_name || 'Someone';
    let title, body;
    if (type === 'status' && b.status === 'completed') { title = 'Job marked as done'; body = `${myName} finished the job. Please inspect the work and confirm.`; }
    else if (type === 'status') { title = 'Booking update'; body = `${myName} updated your booking: ${b.status.replace('_', ' ')}`; }
    else if (type === 'confirmed') { title = 'Job confirmed'; body = `${myName} confirmed the work is done.`; }
    else if (type === 'paid') { title = 'Customer says they paid'; body = `${myName} says they paid in cash. Please confirm you received it.`; }
    else if (type === 'received') { title = 'Service completed'; body = `${myName} confirmed your payment. Thank you for using Boafoɔ!`; }
    else if (type === 'message') { title = `New message from ${myName}`; body = 'Open Boafoɔ to read it.'; }
    else if (type === 'offer') { title = `New price offer from ${myName}`; body = 'Open the price radar to respond.'; }
    else if (type === 'offer_reply') {
      const { data: o } = await a.from('price_offers').select('status,amount').eq('booking_id', b.id)
        .in('status', ['accepted', 'rejected']).order('created_at', { ascending: false }).limit(1).maybeSingle();
      title = 'Price offer'; body = o ? `${myName} ${o.status} your offer of ${money(o.amount)}` : `${myName} replied to your offer`;
    } else return Response.json({ ok: false }, { status: 400 });

    const r = await pushToUser(to, { title, body, url, tag: `${type}-${b.id}` });
    return Response.json({ ok: true, ...r });
  } catch (e) { return Response.json({ ok: false }, { status: 500 }); }
}
