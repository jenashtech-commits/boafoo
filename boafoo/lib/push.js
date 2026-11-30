// Server-only: send a web push to every device a user has enabled notifications on.
import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

export const adminClient = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

export async function pushToUser(userId, payload) {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return { sent: 0, error: 'Server is missing the VAPID keys (add them in Vercel and redeploy)' };
  let subject = (process.env.VAPID_SUBJECT || 'mailto:admin@example.com').trim();
  if (!/^(mailto:|https:\/\/)/.test(subject)) subject = 'mailto:' + subject;
  try { webpush.setVapidDetails(subject, pub, priv); }
  catch (e) { return { sent: 0, error: 'VAPID keys or subject are invalid: ' + e.message }; }

  const a = adminClient();
  const { data: subs, error: dbErr } = await a.from('push_subscriptions').select('*').eq('user_id', userId);
  if (dbErr) return { sent: 0, error: 'Could not read subscriptions: ' + dbErr.message + ' (did you run patch_05?)' };
  if (!subs?.length) return { sent: 0, error: 'No device is subscribed for this user yet' };

  let sent = 0, lastError = '';
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload));
      sent++;
    } catch (e) {
      // 404/410 = the device unsubscribed or uninstalled: clean it up
      if (e.statusCode === 404 || e.statusCode === 410) await a.from('push_subscriptions').delete().eq('id', s.id);
      lastError = `Push service replied ${e.statusCode || ''} ${e.body || e.message || ''}`.trim().slice(0, 160);
      console.error('Push failed', e.statusCode, e.body);
    }
  }));
  return sent > 0 ? { sent } : { sent, error: lastError };
}
