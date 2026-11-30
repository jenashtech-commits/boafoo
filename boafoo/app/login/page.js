'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard');
const GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_LOGIN === 'true';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('customer');
  const [f, setF] = useState({ full_name: '', phone: '', email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [next, setNext] = useState('/dashboard');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const n = safeNext(p.get('next'));
    setNext(n);
    if (p.get('mode') === 'signup') setMode('signup');
    if (p.get('role') === 'handyman') setRole('handyman');
    supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace(n); });
  }, [router]);

  const remember = () => { try { localStorage.setItem('bf_role', role); } catch (e) {} };

  async function submit(e) {
    e.preventDefault(); setMsg(''); setBusy(true);
    const email = f.email.trim(), password = f.password, phone = f.phone.replace(/[\s-]/g, '');
    let r;
    if (mode === 'signup') {
      if (!f.full_name.trim()) { setMsg('Enter your name.'); return setBusy(false); }
      if (!agree) { setMsg('Please accept the Terms and Privacy Policy.'); return setBusy(false); }
      if (phone.length < 9) { setMsg('Enter your phone number.'); return setBusy(false); }
      r = await supabase.auth.signUp({ email, password, options: { data: { role, full_name: f.full_name.trim(), phone } } });
      if (!r.error && !r.data.session) { setMsg('Account created. Check your email to confirm, then log in.'); return setBusy(false); }
    } else {
      r = await supabase.auth.signInWithPassword({ email, password });
    }
    setBusy(false);
    if (r.error) setMsg(r.error.message); else router.replace(next);
  }
  async function google() {
    remember();
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + next } });
    if (error) setMsg(error.message);
  }
  async function magic() {
    if (!f.email.trim()) return setMsg('Enter your email first.');
    remember(); setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: f.email.trim(), options: { emailRedirectTo: window.location.origin + next } });
    setBusy(false);
    setMsg(error ? error.message : 'Check your email for a sign-in link.');
  }

  return (
    <div className="wrap">
      <header className="top">
        <Link href="/" className="brand"><img src="/icons/icon-192.png" alt="" width="36" height="36" />Boafoɔ</Link>
        <Link href="/" className="mu">← Browse services</Link>
      </header>
      <div className="hero"><b>{mode === 'signup' ? 'Join Boafoɔ' : 'Welcome back'}</b>
        {next !== '/dashboard' ? 'Sign in to continue to the service you picked.' : 'We connect, you relax, they fix.'}</div>
      <div className="card">
        <div className="seg">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Log in</button>
          <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Sign up</button>
        </div>
        {mode === 'signup' && (<>
          <label>I am a</label>
          <div className="seg">
            <button type="button" className={role === 'customer' ? 'on' : ''} onClick={() => setRole('customer')}>Customer</button>
            <button type="button" className={role === 'handyman' ? 'on' : ''} onClick={() => setRole('handyman')}>Handyman</button>
          </div>
        </>)}
        {GOOGLE && <button type="button" className="btn g" onClick={google}>Continue with Google</button>}
        <form onSubmit={submit}>
          {mode === 'signup' && (<>
            <label>Full name</label><input value={f.full_name} onChange={set('full_name')} />
            <label>Phone number</label><input type="tel" placeholder="024 123 4567" value={f.phone} onChange={set('phone')} />
          </>)}
          <label>Email</label><input type="email" value={f.email} onChange={set('email')} required />
          <label>Password</label><input type="password" minLength={6} value={f.password} onChange={set('password')} required={true} />
          {mode === 'signup' && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0 0' }}>
              <input type="checkbox" style={{ width: 'auto', marginTop: 3 }} checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>I agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</span>
            </label>
          )}
          <button className="btn" disabled={busy}>{mode === 'signup' ? 'Create account' : 'Log in'}</button>
        </form>
        <div className="or">or</div>
        <button type="button" className="btn alt" style={{ marginTop: 0 }} disabled={busy} onClick={magic}>✉️ Email me a sign-in link</button>
        <div className="mu" style={{ marginTop: 8 }}>No password needed. New here? We’ll set you up after you click the link. By continuing you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</div>
        {msg && <div className="msg">{msg}</div>}
      </div>
    </div>
  );
}
