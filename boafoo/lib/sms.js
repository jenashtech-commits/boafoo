// Server-only SMS helper. To switch provider (Hubtel etc.), change only the fetch() below.
export function toGh(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('233')) return d;
  if (d.startsWith('0')) return '233' + d.slice(1);
  return d;
}

// Returns { ok, error }. The reason is also written to the server log (Vercel > Logs).
export async function sendSms(phone, message) {
  const to = toGh(phone);
  if (!to) return { ok: false, error: 'No valid phone number' };
  if (!process.env.ARKESEL_API_KEY) return { ok: false, error: 'ARKESEL_API_KEY is not set on the server' };
  try {
    const r = await fetch('https://sms.arkesel.com/api/v2/sms/send', {
      method: 'POST',
      headers: { 'api-key': process.env.ARKESEL_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: process.env.ARKESEL_SENDER_ID || 'Boafoo', message, recipients: [to] }),
    });
    const body = await r.json().catch(() => ({}));
    const ok = r.ok && body.status !== 'error';
    if (!ok) console.error('Arkesel SMS failed', r.status, JSON.stringify(body));
    return { ok, error: ok ? null : `Arkesel ${r.status}: ${body.message || JSON.stringify(body)}`.slice(0, 200) };
  } catch (e) {
    console.error('Arkesel SMS request error', e);
    return { ok: false, error: 'Could not reach Arkesel' };
  }
}
