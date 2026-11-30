'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const toKey = (s) => {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), ms))]);

export default function PushToggle({ isAdmin = false, hideWhenOn = false }) {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [state, setState] = useState('loading'); // loading | nokey | unsupported | denied | off | on
  const [msg, setMsg] = useState('');
  const [ios, setIos] = useState(false);
  const [diag, setDiag] = useState('');

  useEffect(() => {
    (async () => {
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);
      const sw = 'serviceWorker' in navigator, push = 'PushManager' in window, note = 'Notification' in window;
      setDiag(`key ${key ? 'set' : 'MISSING'} · service worker ${sw ? 'yes' : 'no'} · push ${push ? 'yes' : 'no'} · permission ${note ? Notification.permission : 'n/a'} · https ${window.isSecureContext ? 'yes' : 'no'}`);
      if (!key) return setState('nokey');
      if (!sw || !push || !note) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      try {
        const reg = await withTimeout(navigator.serviceWorker.ready, 6000);
        const sub = await reg.pushManager.getSubscription();
        setState(sub && Notification.permission === 'granted' ? 'on' : 'off');
      } catch (e) { setState('off'); setMsg('The app is still starting up. Reload the page, then try again.'); }
    })();
  }, [key]);

  async function authed(method, body, path = '/api/push/subscribe') {
    const { data: s } = await supabase.auth.getSession();
    return fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(body) })
      .then((r) => r.json()).catch(() => ({ ok: false, error: 'No response from the server' }));
  }
  async function enable() {
    setMsg('');
    let perm;
    try { perm = await Notification.requestPermission(); } catch (e) { return setMsg('Could not ask for permission: ' + e.message); }
    if (perm !== 'granted') return setState(perm === 'denied' ? 'denied' : 'off');
    try {
      const reg = await withTimeout(navigator.serviceWorker.ready, 8000);
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) });
      const r = await authed('POST', { subscription: sub.toJSON() });
      if (!r.ok) return setMsg('Could not save notification settings: ' + (r.error || 'server error. Did you run patch_05?'));
      setState('on');
    } catch (e) { setMsg(`Could not turn on notifications: ${e.name || 'Error'}: ${e.message}`); }
  }
  async function disable() {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await authed('DELETE', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    } catch (e) {}
    setState('off');
  }
  async function test() {
    setMsg('Sending…');
    const r = await authed('POST', { type: 'test' }, '/api/push/notify');
    setMsg(r.ok ? 'Test sent. It should appear in a few seconds.' : `No notification was delivered: ${r.error || 'unknown reason'}`);
  }

  if (state === 'loading') return null;
  if (state === 'on' && hideWhenOn) return null;
  if (state === 'nokey') return isAdmin ? (
    <div className="card"><b>🔔 Notifications not set up</b>
      <div className="mu">Add the three VAPID keys in Vercel (Admin portal → Setup generates them), then redeploy. {diag}</div></div>
  ) : null;
  return (
    <div className="card">
      <b>🔔 Phone notifications</b>
      {ios && <div className="mu" style={{ margin: '6px 0' }}>On iPhone: tap Share → <b>Add to Home Screen</b>, open Boafoɔ from the Home Screen, then turn this on.</div>}
      {state === 'unsupported' && <div className="mu">This browser can’t show notifications. Use Chrome on Android, or Safari on iPhone with the app added to the Home Screen. (Brave blocks push messages unless “Use Google Services for push messaging” is switched on in its settings.)</div>}
      {state === 'denied' && <div className="mu">Notifications are blocked. Allow them for this site in your browser or phone settings, then reload.</div>}
      {state === 'off' && (<>
        <div className="mu">Get an alert for new job requests, messages, price offers and booking updates, even when the app is closed.</div>
        <button className="btn" onClick={enable}>Turn on notifications</button></>)}
      {state === 'on' && (<>
        <div className="mu">✅ Notifications are on for this device.</div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn alt" style={{ padding: 10 }} onClick={test}>Send test</button>
          <button className="btn alt" style={{ padding: 10 }} onClick={disable}>Turn off</button>
        </div></>)}
      {msg && <div className="msg">{msg}</div>}
      {isAdmin && <div className="mu" style={{ marginTop: 8, fontSize: 11 }}>{diag}</div>}
    </div>
  );
}
