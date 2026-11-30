import { supabase } from './supabase';
// Fire-and-forget: tell the other person on a booking about an event.
export async function pushNotify(bookingId, type) {
  try {
    const { data: s } = await supabase.auth.getSession();
    await fetch('/api/push/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` },
      body: JSON.stringify({ bookingId, type }),
    });
  } catch (e) { /* notifications are best-effort */ }
}
