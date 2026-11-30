'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import { VerifiedBadge, Rating } from '@/components/Badges';
import { supabase } from '@/lib/supabase';

// Public handyman profile: anyone can look; signing in is needed to request.
export default function Pro() {
  const { id } = useParams();
  const router = useRouter();
  const [p, setP] = useState(undefined);
  const [revs, setRevs] = useState([]);
  const [serviceItems,setServiceItems]=useState([]);
  const [portfolio,setPortfolio]=useState([]);
  const [session, setSession] = useState(null);
  const [me, setMe] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category_id: '', description: '', address: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc('provider_public', { pid: id }); setP(data?.[0] || null);
      const { data: r } = await supabase.rpc('provider_reviews', { pid: id, lim: 20 }); setRevs(r || []);
      const {data: detailed}=await supabase.from('provider_service_items').select('category_id,service_name,price_min,price_max,price_unit').eq('provider_id',id).order('category_id');setServiceItems(detailed||[]);
      const {data: photos}=await supabase.from('provider_portfolio_photos').select('id,storage_path,caption').eq('provider_id',id).order('created_at',{ascending:false});
      setPortfolio((photos||[]).map(x=>({...x,url:supabase.storage.from('portfolio').getPublicUrl(x.storage_path).data.publicUrl})));
      const { data: s } = await supabase.auth.getSession(); setSession(s.session);
      if (s.session) {
        const { data: m } = await supabase.from('profiles').select('role,phone_verified,area').eq('id', s.session.user.id).single();
        setMe(m); if (m?.area) setForm((f) => ({ ...f, address: m.area }));
      }
    })();
  }, [id]);

  function start() {
    setMsg('');
    if (!session) return router.push('/login?next=' + encodeURIComponent('/pro/' + id));
    if (me?.role !== 'customer') return setMsg('Only customers can request handymen.');
    setOpen(true);
  }
  async function send() {
    setBusy(true); setMsg('');
    const category_id = form.category_id ? +form.category_id : p.services[0]?.category_id ?? null;
    const { data, error } = await supabase.from('bookings').insert({
      customer_id: session.user.id, provider_id: id, category_id, description: form.description, address: form.address,
    }).select('id').single();
    if (error) { setBusy(false); return setMsg(error.message); }
    fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ bookingId: data.id }) }).catch(() => {});
    router.push(`/bookings/${data.id}`);
  }

  if (p === undefined) return <div className="wrap mu">Loading…</div>;
  if (p === null) return <div className="wrap"><Link href="/" className="mu">← Home</Link><div className="card">This handyman isn’t available.</div></div>;
  const first = p.full_name.split(' ')[0];
  return (
    <div className="wrap" style={{ paddingBottom: 110 }}>
      <button className="mu" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => (history.length > 1 ? router.back() : router.push('/'))}>← Back</button>
      <div className="card" style={{ textAlign: 'center', marginTop: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><Avatar url={p.avatar_url} name={p.full_name} size={104} /></div>
        <h2 style={{ marginTop: 10 }}>{p.full_name}</h2>
        <div>{p.is_verified && <VerifiedBadge />}</div>
        {p.is_verified && <div className="mu" style={{ marginTop: 6 }}>Identity checked with a Ghana Card and live selfie</div>}
        <div style={{ margin: '8px 0' }}><Rating avg={p.rating_avg} count={p.rating_count} /></div>
        <div className="mu">{p.area ? `📍 ${p.area} · ` : ''}Member since {new Date(p.member_since).getFullYear()}</div>
      </div>
      {p.bio && <div className="card"><b>About</b><div style={{ marginTop: 4 }}>{p.bio}</div></div>}
      {portfolio.length > 0 && <div className="card"><b>Photos of completed work</b><div className="portfolio-grid">{portfolio.map(photo=><div className="portfolio-photo" key={photo.id}><img src={photo.url} alt={photo.caption || 'Handyman work example'}/></div>)}</div></div>}
      <div className="card">
        <b>Services and fees</b>
        {p.services.map((s) => <div className="urow" key={s.category_id}><span>{s.name}</span><b>GH₵ {s.fee} <span className="mu">{s.unit}</span></b></div>)}
      </div>
      {serviceItems.length>0&&<div className="card"><b>Specific services and price ranges</b>{serviceItems.map((x,i)=><div className="urow" key={i}><span>{x.service_name}<small className="mu" style={{display:'block'}}>{p.services.find(s=>String(s.category_id)===String(x.category_id))?.name||'Service'}</small></span><b>GH₵ {x.price_min}–{x.price_max}<span className="mu"> {x.price_unit}</span></b></div>)}</div>}
      <div className="card">
        <b>Reviews</b>
        {revs.length === 0 && <div className="mu" style={{ marginTop: 4 }}>No reviews yet.</div>}
        {revs.map((r, i) => (
          <div className="urow" key={i} style={{ display: 'block' }}>
            <div><span className="rate">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span> <span className="mu">{r.reviewer} · {new Date(r.created_at).toLocaleDateString()}</span></div>
            {r.comment && <div>{r.comment}</div>}
          </div>
        ))}
      </div>
      {open && (
        <div className="card">
          <h2>Request {first}</h2>
          <label>Service</label>
          <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            <option value="">Choose…</option>{p.services.map((s) => <option key={s.category_id} value={s.category_id}>{s.name}</option>)}
          </select>
          <label>Describe the job</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <label>Address / landmark</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <button className="btn" disabled={busy || !form.description.trim()} onClick={send}>Send request</button>
        </div>
      )}
      {msg && <div className="msg">{msg} {msg.includes('verify') && <Link href="/profile">Go to profile</Link>}</div>}
      {!open && <div className="bar"><button className="btn" style={{ margin: 0 }} onClick={start}>{session ? `Request ${first}` : `Log in to request ${first}`}</button></div>}
    </div>
  );
}
