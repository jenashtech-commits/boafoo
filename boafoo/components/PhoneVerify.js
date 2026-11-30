'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function PhoneVerify({ profile, reload }) {
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function call(path, body) {
    const { data: s } = await supabase.auth.getSession();
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(body || {}) });
    return r.json().catch(() => ({ ok: false, error: 'Request failed.' }));
  }
  async function send() {
    setBusy(true); setMsg('');
    const r = await call('/api/otp/send');
    setBusy(false);
    if (r.ok) { setSent(true); setMsg(`Code sent to ${profile.phone}.`); } else setMsg(r.error + (profile.role === 'admin' && r.detail ? ` (${r.detail})` : ''));
  }
  async function verify() {
    setBusy(true); setMsg('');
    const r = await call('/api/otp/verify', { code });
    setBusy(false);
    if (r.ok) { setMsg(''); reload(); } else setMsg(r.error);
  }

  if (profile.phone_verified) return <div className="card">✅ Phone number verified</div>;
  if (!profile.phone) return <div className="card mu">Save your phone number below, then verify it here.</div>;
  return (
    <div className="card">
      <h2>Verify your phone</h2>
      <div className="mu">{profile.role === 'handyman' ? 'Required to appear in customer searches.' : 'Required to book a handyman.'} We’ll text a 6-digit code to {profile.phone}.</div>
      {!sent
        ? <button className="btn" disabled={busy} onClick={send}>Send code</button>
        : (<>
          <label>Enter the code</label>
          <div className="row">
            <input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" />
            <button className="btn" disabled={busy || code.length !== 6} onClick={verify}>Verify</button>
          </div>
          <button className="btn alt" disabled={busy} onClick={send}>Resend code</button>
        </>)}
      {msg && <div className="msg">{msg}</div>}
    </div>
  );
}
