'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import CameraCapture from '@/components/CameraCapture';
import { supabase } from '@/lib/supabase';

const CHALLENGES = ['Smile and look at the camera', 'Turn your head slightly to the left', 'Turn your head slightly to the right', 'Raise your eyebrows', 'Blink twice, then look at the camera'];
// Accepts "GHA-123456789-0", "gha123456789 0", etc. and returns the standard form (or null).
const norm = (s) => { const m = String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^GHA(\d{9})(\d)$/); return m ? `GHA-${m[1]}-${m[2]}` : null; };

function Wizard({ user, profile, reload }) {
  const [step, setStep] = useState(0); // 0 details, 1 front, 2 back, 3 selfie, 4 selfie 2, 5 review
  const [d, setD] = useState({ card_number: '', card_name: profile.full_name || '', consent: false });
  const [imgs, setImgs] = useState({});
  const [cam, setCam] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [rejected, setRejected] = useState(null);
  const challenge = useMemo(() => CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)], []);

  useEffect(() => {
    if (profile.kyc_status !== 'rejected') return;
    supabase.from('kyc_submissions').select('reject_reason').eq('user_id', user.id).eq('status', 'rejected')
      .order('created_at', { ascending: false }).limit(1).maybeSingle().then(({ data }) => setRejected(data?.reject_reason || 'Please resubmit.'));
  }, [profile.kyc_status, user.id]);

  const STEPS = [
    null,
    { key: 'front', title: 'Front of your Ghana Card', facing: 'environment', overlay: 'card', tip: 'Fit the whole card inside the frame. Avoid glare and shadows.' },
    { key: 'back', title: 'Back of your Ghana Card', facing: 'environment', overlay: 'card', tip: 'Fit the whole back of the card inside the frame.' },
    { key: 'selfie', title: 'Selfie 1: look straight at the camera', facing: 'user', overlay: 'face', tip: 'Good light. No hat, mask or sunglasses.' },
    { key: 'selfie2', title: 'Selfie 2: follow the instruction', facing: 'user', overlay: 'face', tip: challenge },
  ];

  if (profile.kyc_status === 'pending') return (
    <div className="card"><h2>🕒 Under review</h2>
      <div className="mu">We’re checking your Ghana Card and selfies. You’ll get a notification when it’s done. You can set up your services in the meantime.</div>
      <Link className="btn" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }} href="/profile">Set up my profile</Link></div>
  );
  if (profile.kyc_status === 'approved') return (
    <div className="card"><h2>✔ Identity verified</h2>
      <div className="mu">You now have the ID verified badge, and customers can find you.</div>
      <Link className="btn" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }} href="/dashboard">Go to home</Link></div>
  );

  const cur = STEPS[step];
  const cardNo = norm(d.card_number);

  async function submit() {
    setBusy('Uploading…'); setMsg('');
    try {
      const sid = crypto.randomUUID(); const base = `${user.id}/${sid}`;
      const paths = {};
      for (const k of ['front', 'back', 'selfie', 'selfie2']) {
        const path = `${base}/${k}.jpg`;
        const { error } = await supabase.storage.from('kyc').upload(path, imgs[k].blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        paths[k] = path;
      }
      const { error } = await supabase.from('kyc_submissions').insert({
        id: sid, user_id: user.id, card_number: cardNo, card_name: d.card_name.trim(), selfie_challenge: challenge,
        front_path: paths.front, back_path: paths.back, selfie_path: paths.selfie, selfie2_path: paths.selfie2,
        consent_at: new Date().toISOString(),
      });
      if (error) throw error;
      reload();
    } catch (e) {
      setMsg(/duplicate|unique/i.test(e.message || '') ? 'This Ghana Card number is already registered on Boafoɔ. If this is a mistake, contact support.' : (e.message || 'Something went wrong. Please try again.'));
    }
    setBusy('');
  }

  return (<>
    {cam && cur && <CameraCapture facing={cur.facing} overlay={cur.overlay} tip={cur.tip}
      onCancel={() => setCam(false)}
      onCapture={(blob, preview) => { setImgs({ ...imgs, [cur.key]: { blob, preview } }); setCam(false); }} />}
    <div className="hero"><b>Verify your identity</b>Customers trust handymen who are ID verified. It takes about 2 minutes.</div>
    <div className="mu" style={{ marginBottom: 8 }}>Step {step + 1} of 6</div>
    {rejected && step === 0 && <div className="card"><b>Your last submission wasn’t approved</b><div className="msg">{rejected}</div></div>}

    {step === 0 && (
      <div className="card">
        <h2>Your Ghana Card</h2>
        <label>Ghana Card number</label>
        <input value={d.card_number} onChange={(e) => setD({ ...d, card_number: e.target.value })} placeholder="GHA-123456789-0" autoCapitalize="characters" />
        {d.card_number && !cardNo && <div className="msg">Use the format GHA-123456789-0.</div>}
        <label>Full name exactly as on the card</label>
        <input value={d.card_name} onChange={(e) => setD({ ...d, card_name: e.target.value })} />
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '14px 0 0' }}>
          <input type="checkbox" style={{ width: 'auto', marginTop: 3 }} checked={d.consent} onChange={(e) => setD({ ...d, consent: e.target.checked })} />
          <span>I agree that Boafoɔ may collect and check my Ghana Card details and photos to verify my identity, as explained in the <Link href="/privacy" target="_blank">Privacy Policy</Link>.</span>
        </label>
        <button className="btn" disabled={!cardNo || d.card_name.trim().length < 3 || !d.consent} onClick={() => setStep(1)}>Continue</button>
      </div>
    )}

    {cur && (
      <div className="card">
        <h2>{cur.title}</h2>
        <div className="mu">{cur.key === 'selfie2' ? <b>{challenge}</b> : cur.tip}</div>
        {imgs[cur.key] && <img className="shot" src={imgs[cur.key].preview} alt="" />}
        <button className={imgs[cur.key] ? 'btn alt' : 'btn'} onClick={() => setCam(true)}>{imgs[cur.key] ? 'Retake' : '📷 Open camera'}</button>
        {imgs[cur.key] && <button className="btn" onClick={() => setStep(step + 1)}>Next</button>}
        <button className="btn alt" onClick={() => setStep(step - 1)}>Back</button>
      </div>
    )}

    {step === 5 && (
      <div className="card">
        <h2>Check and submit</h2>
        <div><b>{cardNo}</b></div><div className="mu">{d.card_name}</div>
        <div className="kycgrid" style={{ marginTop: 10 }}>
          {['front', 'back', 'selfie', 'selfie2'].map((k) => <img key={k} src={imgs[k]?.preview} alt="" />)}
        </div>
        <button className="btn" disabled={!!busy} onClick={submit}>{busy || 'Submit for verification'}</button>
        <button className="btn alt" disabled={!!busy} onClick={() => setStep(4)}>Back</button>
        {msg && <div className="msg">{msg}</div>}
      </div>
    )}
  </>);
}
export default function VerifyIdentity() {
  return <Shell>{(p) => (p.profile.role === 'handyman' ? <Wizard {...p} /> : <div className="mu">ID verification is only for handymen.</div>)}</Shell>;
}
