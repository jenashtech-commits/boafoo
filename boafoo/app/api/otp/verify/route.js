import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const hashCode = (code, uid) => crypto.createHash('sha256').update(`${code}:${uid}`).digest('hex');

export async function POST(req) {
  try {
    const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
    const { code } = await req.json();
    const a = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data: { user } } = await a.auth.getUser(token);
    if (!user) return Response.json({ ok: false, error: 'Please log in again.' }, { status: 401 });

    const { data: p } = await a.from('profiles').select('phone').eq('id', user.id).single();
    const { data: o } = await a.from('phone_otps').select('*')
      .eq('user_id', user.id).eq('phone', p?.phone || '').eq('used', false)
      .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!o) return Response.json({ ok: false, error: 'Code expired. Request a new one.' }, { status: 400 });
    if (o.attempts >= 5) return Response.json({ ok: false, error: 'Too many wrong attempts. Request a new code.' }, { status: 429 });

    if (hashCode(String(code || '').trim(), user.id) !== o.code_hash) {
      await a.from('phone_otps').update({ attempts: o.attempts + 1 }).eq('id', o.id);
      return Response.json({ ok: false, error: 'Incorrect code.' }, { status: 400 });
    }
    await a.from('phone_otps').update({ used: true }).eq('id', o.id);
    await a.from('profiles').update({ phone_verified: true }).eq('id', user.id);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ ok: false, error: 'Something went wrong.' }, { status: 500 });
  }
}
