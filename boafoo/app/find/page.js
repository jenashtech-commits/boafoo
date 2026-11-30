'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Shell from '@/components/Shell';
import Avatar from '@/components/Avatar';
import { VerifiedBadge, Rating } from '@/components/Badges';
import { AREAS, findArea } from '@/lib/areas';
import { supabase } from '@/lib/supabase';

function Finder({ user, profile }) {
  const router = useRouter();
  const [cats, setCats] = useState([]);
  const [cat, setCat] = useState('');
  const [areaKey, setAreaKey] = useState('');
  const [pos, setPos] = useState(null);
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({ description: '', address: profile.area || '', category_id: '' });

  useEffect(() => { supabase.from('categories').select('*').eq('active', true).order('id').then(({ data }) => setCats(data || [])); }, []);
  // From the home screen: ?cat=ID&area=NAME. Always show the list straight away.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const c = p.get('cat') || '', a = p.get('area') || '';
    setCat(c); setAreaKey(a); load(c, a);
  }, []);
  const catName = (id) => cats.find((c) => c.id === id)?.name || 'Service';

  async function run(c, q) {
    setPos(q);
    const { data, error } = await supabase.rpc('providers_by_service', { cat_id: c ? +c : null, lat: q?.lat ?? null, lng: q?.lng ?? null });
    if (error) setMsg(error.message); setList(data || []);
  }
  // No location is needed to see handymen. A location or area only sorts nearest first.
  function load(c = cat, a = areaKey) {
    setMsg('');
    const area = a && a !== 'me' ? findArea(a) : null;
    if (area) return run(c, { lat: area.lat, lng: area.lng });
    if (a === 'me') {
      if (!navigator.geolocation) return run(c, null);
      setMsg('Getting your location…');
      return navigator.geolocation.getCurrentPosition(
        (p) => { setMsg(''); run(c, { lat: p.coords.latitude, lng: p.coords.longitude }); },
        () => { setMsg('Location not allowed, so showing all handymen.'); run(c, null); });
    }
    run(c, null);
  }
  async function request(p) {
    setMsg('Sending request…');
    const category_id = form.category_id ? +form.category_id : (cat && p.services.some((s) => String(s.category_id) === cat) ? +cat : p.services[0]?.category_id ?? null);
    const { data, error } = await supabase.from('bookings').insert({
      customer_id: user.id, provider_id: p.id, category_id, description: form.description, address: form.address,
      location: pos ? `SRID=4326;POINT(${pos.lng} ${pos.lat})` : null,
    }).select('id').single();
    if (error) return setMsg(error.message);
    const { data: s } = await supabase.auth.getSession();
    fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify({ bookingId: data.id }) }).catch(() => {});
    router.push(`/bookings/${data.id}`);
  }
  return (<>
    <div className="card">
      <h2>{cat ? `${catName(+cat)} handymen` : 'All handymen'}</h2>
      <label>Service</label>
      <select value={cat} onChange={(e) => { setCat(e.target.value); load(e.target.value, areaKey); }}>
        <option value="">Any service</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <label>Sort nearest to</label>
      <select value={areaKey} onChange={(e) => { setAreaKey(e.target.value); load(cat, e.target.value); }}>
        <option value="">🌍 Anywhere in Ghana</option><option value="me">📍 Near me (use my location)</option>
        {AREAS.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}
      </select>
      {msg && <div className="msg">{msg}</div>}
    </div>
    {list && list.length === 0 && <div className="mu">No registered handymen for this service yet. Check back soon.</div>}
    {list?.map((p) => (
      <div className="card" key={p.id}>
        <Link href={`/pro/${p.id}`} style={{ display: 'flex', gap: 12, alignItems: 'center', color: 'inherit', textDecoration: 'none' }}>
          <Avatar url={p.avatar_url} name={p.full_name} size={56} />
          <div style={{ minWidth: 0 }}>
            <b>{p.full_name}</b> {p.is_verified && <VerifiedBadge />}
            <div><Rating avg={p.rating_avg} count={p.rating_count} /></div>
            <div className="mu">{p.area || 'Ghana'}{p.distance_m != null ? ` · ${(p.distance_m / 1000).toFixed(1)} km away` : ''}</div>
          </div>
        </Link>
        {p.bio && <div style={{ margin: '8px 0' }}>{p.bio}</div>}
        {[...p.services].sort((a, b) => (String(b.category_id) === cat) - (String(a.category_id) === cat)).map((s) => (
          <div key={s.category_id} className="mu" style={String(s.category_id) === cat ? { color: 'var(--o)', fontWeight: 700 } : null}>• {catName(s.category_id)}: GH₵ {s.fee} {s.unit}</div>
        ))}
        {open === p.id ? (<>
          <label>Service</label>
          <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            <option value="">Choose…</option>{p.services.map((s) => <option key={s.category_id} value={s.category_id}>{catName(s.category_id)}</option>)}
          </select>
          <label>Describe the job</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <label>Address / landmark</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <button className="btn" disabled={!form.description.trim()} onClick={() => request(p)}>Send request</button>
        </>) : <button className="btn" onClick={() => setOpen(p.id)}>Request this handyman</button>}
      </div>
    ))}
  </>);
}
export default function Find() {
  return <Shell>{(p) => (p.profile.role === 'customer' ? <Finder {...p} /> : <div className="mu">Only customers can request handymen.</div>)}</Shell>;
}
