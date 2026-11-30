import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { sendSms } from '@/lib/sms';

const hashCode = (code, uid) => crypto.createHash('sha256').update(`${code}:${uid}`).digest('hex');

export async function POST(req) {
  try {
    const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
    const a = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data: { user } } = await a.auth.getUser(token);
    if (!user) return Response.json({ ok: false, error: 'Please log in again.' }, { status: 401 });

    const { data: p } = await a.from('profiles').select('phone').eq('id', user.id).single();
    if (!p?.phone) return Response.json({ ok: false, error: 'Save your phone number first.' }, { status: 400 });

    // Max 3 codes per 10 minutes per user
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count } = await a.from('phone_otps').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if ((count ?? 0) >= 3) return Response.json({ ok: false, error: 'Too many codes requested. Try again in 10 minutes.' }, { status: 429 });

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await a.from('phone_otps').insert({
      user_id: user.id, phone: p.phone, code_hash: hashCode(code, user.id),
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    const r = await sendSms(p.phone, `Boafoo: your verification code is ${code}. It expires in 10 minutes.`);
    return Response.json(r.ok ? { ok: true } : { ok: false, error: 'Could not send the SMS. Please try again.', detail: r.error }, { status: r.ok ? 200 : 502 });
  } catch (e) {
    return Response.json({ ok: false, error: 'Something went wrong.' }, { status: 500 });
  }
}
