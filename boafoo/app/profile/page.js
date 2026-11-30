'use client';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import AvatarUpload from '@/components/AvatarUpload';
import PushToggle from '@/components/PushToggle';
import PayoutMethods from '@/components/PayoutMethods';
import PortfolioPhotos from '@/components/PortfolioPhotos';
import Link from 'next/link';
import { AREAS, findArea } from '@/lib/areas';
import { supabase } from '@/lib/supabase';
const UNITS = ['per job', 'per hour', 'per visit'];

function Form({ user, profile, reload }) {
  const hm = profile.role === 'handyman';
  const [f, setF] = useState({ full_name: profile.full_name || '', phone: profile.phone || '', area: profile.area || '', bio: profile.bio || '', experience_years: profile.experience_years ?? 0, service_radius_km: profile.service_radius_km ?? 5, town: profile.town || '', community: profile.community || '', emergency_jobs: !!profile.emergency_jobs });
  const [loc, setLoc] = useState(null);
  const [hasLoc, setHasLoc] = useState(!!profile.location);
  const [cats, setCats] = useState([]);
  const [svcs, setSvcs] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [items, setItems] = useState([]);
  const [availability, setAvailability] = useState(profile.availability || {});
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!hm) return;
    (async () => {
      const { data: c } = await supabase.from('categories').select('*').eq('active', true).order('id'); setCats(c || []);
      const { data: s } = await supabase.from('provider_services').select('category_id,fee,fee_unit').eq('provider_id', user.id); const base = s || [];
      const { data: catItems } = await supabase.from('service_catalog').select('id,category_id,name').eq('active',true).order('name'); setCatalog(catItems || []);
      const { data: savedItems } = await supabase.from('provider_service_items').select('category_id,service_name,price_min,price_max,price_unit').eq('provider_id',user.id); setItems(savedItems || []);
      const add = new URLSearchParams(window.location.search).get('add'); // coming from a service tile on the home screen
      setSvcs(add && !base.some((x) => String(x.category_id) === add) ? [...base, { category_id: +add, fee: '', fee_unit: UNITS[0] }] : base);
    })();
  }, [hm, user.id]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const upd = (i, k, v) => setSvcs(svcs.map((s, j) => (j === i ? { ...s, [k]: v } : s)));

  function locate() {
    navigator.geolocation?.getCurrentPosition(
      (p) => { setLoc(`SRID=4326;POINT(${p.coords.longitude} ${p.coords.latitude})`); setHasLoc(true); },
      () => setMsg('Location permission denied.'));
  }
  async function save() {
    setMsg('Saving…');
    const u = { ...f, phone: f.phone.replace(/[\s-]/g, '') || null };
    if (loc) u.location = loc;
    if (hm) u.availability = availability;
    const { error } = await supabase.from('profiles').update(u).eq('id', user.id);
    if (error) return setMsg(error.message);
    if (hm) {
      await supabase.from('provider_services').delete().eq('provider_id', user.id);
      const rows = svcs.filter((s) => s.category_id && s.fee !== '' && s.fee != null)
        .map((s) => ({ provider_id: user.id, category_id: +s.category_id, fee: +s.fee, fee_unit: s.fee_unit || UNITS[0] }));
      const detailRows = items.filter(x=>x.category_id && x.service_name && x.price_min!=='' && x.price_max!=='').map(x=>({provider_id:user.id,category_id:+x.category_id,service_name:x.service_name,price_min:+x.price_min,price_max:+x.price_max,price_unit:x.price_unit||'per job'}));
      // Keep the existing category-based discovery working: use the lowest detailed-service minimum as its category fee when no legacy fee was entered.
      const fallback = [...new Set(detailRows.map(x=>x.category_id))].filter(cid=>!rows.some(x=>x.category_id===cid)).map(cid=>{const group=detailRows.filter(x=>x.category_id===cid);return {provider_id:user.id,category_id:cid,fee:Math.min(...group.map(x=>x.price_min)),fee_unit:group[0].price_unit};});
      const uniq = [...rows,...fallback];
      if (uniq.length) { const { error: e2 } = await supabase.from('provider_services').insert(uniq); if (e2) return setMsg(e2.message); }
      const { error: delErr } = await supabase.from('provider_service_items').delete().eq('provider_id',user.id);
      if (delErr) return setMsg(delErr.message);
      if(detailRows.length){const {error:e3}=await supabase.from('provider_service_items').insert(detailRows);if(e3)return setMsg(e3.message);}
    }
    setMsg('Saved ✓'); reload();
  }
  return (<>
    <AvatarUpload user={user} profile={profile} reload={reload} />
    {hm && <div className="card"><h3>Guided handyman registration</h3><p className="mu">Complete or review your profile through the nine-step setup, including trades, service prices, location, portfolio and payout destination.</p><Link className="btn alt" href="/provider-setup">Open 9-step setup</Link></div>}
    {hm && profile.kyc_status !== 'approved' && <div className="card"><b>Identity verification</b><p className="mu">Your profile and services can be prepared now, but customers will not see your listing until identity verification is approved.</p><Link className="btn" href="/verify-identity">{profile.kyc_status === 'pending' ? 'View verification status' : 'Verify my identity'}</Link></div>}
    <PortfolioPhotos user={user} role={profile.role} />
    <PushToggle isAdmin={profile.role === 'admin'} />
    <PayoutMethods user={user} role={profile.role} />
    <div className="card">
      <h2>{hm ? 'Your handyman profile' : 'Your profile'}</h2>
      <label>Full name</label><input value={f.full_name} onChange={set('full_name')} />
      <label>Phone number</label><input type="tel" value={f.phone} onChange={set('phone')} />
      <label>Area / address (e.g. East Legon, Accra)</label><input value={f.area} onChange={set('area')} />
      {hm && (<>
        <label>Pick your area (or use GPS below)</label>
        <select value="" onChange={(e) => { const a = findArea(e.target.value); if (a) { setLoc(`SRID=4326;POINT(${a.lng} ${a.lat})`); setHasLoc(true); setF({ ...f, area: a.name }); } }}>
          <option value="">Choose area…</option>{AREAS.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}
        </select>
      </>)}
      {hm && <><label>Town / city</label><input value={f.town} onChange={set('town')} placeholder="e.g. Accra"/><label>Community</label><input value={f.community} onChange={set('community')} placeholder="e.g. Ablekuma"/><label>Years of experience</label><input type="number" min="0" max="60" value={f.experience_years} onChange={set('experience_years')}/><label>Service radius (km)</label><input type="number" min="1" max="100" value={f.service_radius_km} onChange={set('service_radius_km')}/><label>About you</label><textarea rows={3} value={f.bio} onChange={set('bio')} /><label className="setting-row"><span>Accept emergency jobs</span><input type="checkbox" checked={f.emergency_jobs} onChange={e=>setF({...f,emergency_jobs:e.target.checked})}/></label><h3>Weekly availability</h3>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(day=><label className="setting-row" key={day}><span>{day}</span><input type="checkbox" checked={!!availability[day]} onChange={e=>setAvailability(a=>({...a,[day]:e.target.checked}))}/></label>)}</>}
      <button className="btn alt" type="button" onClick={locate}>{hm ? '📍 Set my work location' : '📍 Use my current location'}</button>
      <div className="mu">{hasLoc ? 'Location saved ✓' : 'No location saved yet'}{hm && ' · Customers within 5km can find you.'}</div>
    </div>
    {hm && (
      <div className="card">
        <h2>Services &amp; fees (GH₵)</h2>
        {svcs.map((s, i) => (
          <div className="svc" key={i}>
            <select value={s.category_id || ''} onChange={(e) => upd(i, 'category_id', e.target.value)}>
              <option value="">Service…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="number" min="0" inputMode="decimal" placeholder="Fee" value={s.fee ?? ''} onChange={(e) => upd(i, 'fee', e.target.value)} />
            <select value={s.fee_unit || UNITS[0]} onChange={(e) => upd(i, 'fee_unit', e.target.value)}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
            <button className="btn alt sm" type="button" onClick={() => setSvcs(svcs.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button className="btn alt" type="button" onClick={() => setSvcs([...svcs, { category_id: '', fee: '', fee_unit: UNITS[0] }])}>+ Add trade</button>
        <hr />
        <h3>Individual services and price ranges</h3>
        <div className="mu">Choose the specific work you do and set a separate minimum and maximum price for each one.</div>
        {items.map((it,i)=><div className="card service-item" key={i}>
          <label>Trade</label><select value={it.category_id||''} onChange={e=>setItems(a=>a.map((x,j)=>j===i?{...x,category_id:e.target.value,service_name:''}:x))}><option value="">Choose trade</option>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <label>Specific service</label><select value={it.service_name||''} onChange={e=>setItems(a=>a.map((x,j)=>j===i?{...x,service_name:e.target.value}:x))}><option value="">Choose service</option>{catalog.filter(c=>String(c.category_id)===String(it.category_id)).map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select>
          <div className="row"><div><label>Minimum (GH₵)</label><input type="number" min="0" value={it.price_min??''} onChange={e=>setItems(a=>a.map((x,j)=>j===i?{...x,price_min:e.target.value}:x))}/></div><div><label>Maximum (GH₵)</label><input type="number" min="0" value={it.price_max??''} onChange={e=>setItems(a=>a.map((x,j)=>j===i?{...x,price_max:e.target.value}:x))}/></div></div>
          <label>Price basis</label><select value={it.price_unit||'per job'} onChange={e=>setItems(a=>a.map((x,j)=>j===i?{...x,price_unit:e.target.value}:x))}>{UNITS.map(u=><option key={u}>{u}</option>)}</select>
          <button type="button" className="btn alt sm" onClick={()=>setItems(a=>a.filter((_,j)=>j!==i))}>Remove service</button>
        </div>)}
        <button className="btn alt" type="button" onClick={()=>setItems(a=>[...a,{category_id:'',service_name:'',price_min:'',price_max:'',price_unit:'per job'}])}>+ Add individual service</button>
      </div>
    )}
    <button className="btn" onClick={save}>Save profile</button>
    {msg && <div className="msg">{msg}</div>}
    <button className="btn alt" onClick={async () => { await supabase.auth.signOut(); window.location.href = '/'; }}>Log out</button>
  </>);
}
export default function Profile() { return <Shell>{(p) => <Form {...p} />}</Shell>; }
