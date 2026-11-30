'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Shown once to people who signed in with Google or an email link.
export default function Onboarding({ profile, reload }) {
  const [role, setRole] = useState('customer');
  const [name, setName] = useState(profile.full_name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { try { const r = localStorage.getItem('bf_role'); if (r === 'handyman') setRole('handyman'); } catch (e) {} }, []);

  async function go() {
    if (!name.trim()) return setMsg('Enter your name.');
    if (phone.replace(/\D/g, '').length < 9) return setMsg('Enter a valid phone number.');
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc('complete_onboarding', { p_role: role, p_name: name, p_phone: phone });
    setBusy(false);
    if (error) return setMsg(/duplicate|unique/i.test(error.message) ? 'That phone number is already used by another account.' : error.message);
    reload();
  }
  return (
    <div className="wrap">
      <header className="top"><div className="brand"><img src="/icons/icon-192.png" alt="" width="36" height="36" />Boafoɔ</div></header>
      <div className="card">
        <h2>Welcome! One last step</h2>
        <div className="mu">How will you use Boafoɔ?</div>
        <div className="seg">
          <button type="button" className={role === 'customer' ? 'on' : ''} onClick={() => setRole('customer')}>I need a handyman</button>
          <button type="button" className={role === 'handyman' ? 'on' : ''} onClick={() => setRole('handyman')}>I’m a handyman</button>
        </div>
        <label>Full name</label><input value={name} onChange={(e) => setName(e.target.value)} />
        <label>Phone number</label><input type="tel" placeholder="024 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button className="btn" disabled={busy} onClick={go}>Continue</button>
        {msg && <div className="msg">{msg}</div>}
      </div>
    </div>
  );
}
