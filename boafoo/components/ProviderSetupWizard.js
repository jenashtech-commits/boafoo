'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import PortfolioPhotos from '@/components/PortfolioPhotos';
import PayoutMethods from '@/components/PayoutMethods';
import { AREAS, findArea } from '@/lib/areas';
import { supabase } from '@/lib/supabase';

const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const UNITS = ['per job','per hour','per visit'];
const TITLES = ['Personal details','Choose your trades','List your services','Work location','Experience & work preferences','Weekly availability','Work portfolio','Payout destination','Review & verification'];

export default function ProviderSetupWizard({ user, profile, reload }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [cats, setCats] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [f, setF] = useState({
    full_name: profile.full_name || '', phone: profile.phone || '', area: profile.area || '',
    town: profile.town || '', community: profile.community || '', bio: profile.bio || '',
    experience_years: profile.experience_years ?? '', service_radius_km: profile.service_radius_km ?? 5,
    emergency_jobs: !!profile.emergency_jobs
  });
  const [selected, setSelected] = useState([]);
  const [services, setServices] = useState([]);
  const [availability, setAvailability] = useState(profile.availability || {});
  const [loc, setLoc] = useState(null);
  const [hasLocation, setHasLocation] = useState(!!profile.location);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: c }, { data: sc }, { data: ps }, { data: pi }] = await Promise.all([
        supabase.from('categories').select('id,name').eq('active', true).order('name'),
        supabase.from('service_catalog').select('id,category_id,name').eq('active', true).order('name'),
        supabase.from('provider_services').select('category_id,fee,fee_unit').eq('provider_id', user.id),
        supabase.from('provider_service_items').select('category_id,service_name,price_min,price_max,price_unit').eq('provider_id', user.id)
      ]);
      if (!alive) return;
      setCats(c || []); setCatalog(sc || []);
      setSelected((ps || []).map(x => String(x.category_id)));
      setServices((pi || []).map(x => ({ ...x, category_id: String(x.category_id) })));
    })();
    return () => { alive = false; };
  }, [user.id]);

  const setField = (key, value) => setF(old => ({ ...old, [key]: value }));
  const toggleTrade = (id) => {
    const key = String(id);
    setSelected(old => old.includes(key) ? old.filter(x => x !== key) : [...old, key]);
  };
  const updateService = (index, key, value) => setServices(old => old.map((s,i) => i === index ? { ...s, [key]: value } : s));
  const next = () => {
    setMsg('');
    if (step === 0 && (!f.full_name.trim() || f.phone.replace(/\D/g,'').length < 9)) return setMsg('Enter your full name and a valid phone number.');
    if (step === 1 && selected.length === 0) return setMsg('Choose at least one trade.');
    if (step === 2 && services.some(s => s.category_id && s.service_name && (s.price_min === '' || s.price_max === '' || Number(s.price_min) < 0 || Number(s.price_max) < Number(s.price_min)))) return setMsg('Check each service price. Maximum price must be at least the minimum.');
    if (step === 3 && !f.area.trim()) return setMsg('Enter or select your work area.');
    setStep(s => Math.min(8, s + 1));
  };

  async function saveAndFinish() {
    if (!f.full_name.trim() || f.phone.replace(/\D/g,'').length < 9 || selected.length === 0 || !f.area.trim()) {
      setMsg('Complete your name, phone, at least one trade and work area before saving.'); setStep(0); return;
    }
    const validServices = services.filter(s => s.category_id && s.service_name && s.price_min !== '' && s.price_max !== '');
    if (validServices.some(s => Number(s.price_min) < 0 || Number(s.price_max) < Number(s.price_min))) {
      setMsg('Review service prices: maximum must be equal to or greater than minimum.'); setStep(2); return;
    }
    setBusy(true); setMsg('Saving your handyman profile…');
    const profileUpdate = {
      full_name: f.full_name.trim(), phone: f.phone.replace(/[\s-]/g,''), area: f.area.trim(),
      town: f.town.trim() || null, community: f.community.trim() || null, bio: f.bio.trim() || null,
      experience_years: Number(f.experience_years || 0), service_radius_km: Number(f.service_radius_km || 5),
      emergency_jobs: !!f.emergency_jobs, availability
    };
    if (loc) profileUpdate.location = loc;
    const { error: pErr } = await supabase.from('profiles').update(profileUpdate).eq('id', user.id);
    if (pErr) { setBusy(false); setMsg(pErr.message); return; }

    const { error: dErr } = await supabase.from('provider_services').delete().eq('provider_id', user.id);
    if (dErr) { setBusy(false); setMsg(dErr.message); return; }
    const feeByCat = new Map();
    validServices.forEach(s => {
      const id = Number(s.category_id), min = Number(s.price_min), unit = s.price_unit || 'per job';
      if (!feeByCat.has(id) || min < feeByCat.get(id).fee) feeByCat.set(id, { fee: min, fee_unit: unit });
    });
    const legacyRows = selected.map(id => ({ provider_id: user.id, category_id: Number(id), fee: feeByCat.get(Number(id))?.fee ?? 0, fee_unit: feeByCat.get(Number(id))?.fee_unit ?? 'per job' }));
    if (legacyRows.length) {
      const { error } = await supabase.from('provider_services').insert(legacyRows);
      if (error) { setBusy(false); setMsg(error.message); return; }
    }
    const { error: delItemsErr } = await supabase.from('provider_service_items').delete().eq('provider_id', user.id);
    if (delItemsErr) { setBusy(false); setMsg(delItemsErr.message); return; }
    if (validServices.length) {
      const rows = validServices.map(s => ({ provider_id: user.id, category_id: Number(s.category_id), service_name: s.service_name, price_min: Number(s.price_min), price_max: Number(s.price_max), price_unit: s.price_unit || 'per job' }));
      const { error } = await supabase.from('provider_service_items').insert(rows);
      if (error) { setBusy(false); setMsg(error.message); return; }
    }
    await reload(); setBusy(false); setMsg('Your profile details have been saved. Identity verification is still required before your listing can go live.');
  }

  const progress = Math.round(((step + 1) / TITLES.length) * 100);
  return <div className="card provider-wizard">
    <div className="wizard-head">
      <div className="mu">HANDYMAN REGISTRATION · STEP {step + 1} OF 9</div>
      <h2>{TITLES[step]}</h2>
      <div className="wizard-progress"><span style={{ width: `${progress}%` }} /></div>
    </div>

    {step === 0 && <>
      <p className="mu">Add the contact details customers will use to identify and reach you.</p>
      <label>Full name</label><input value={f.full_name} onChange={e=>setField('full_name',e.target.value)} />
      <label>Phone number</label><input type="tel" placeholder="024 123 4567" value={f.phone} onChange={e=>setField('phone',e.target.value)} />
    </>}

    {step === 1 && <>
      <p className="mu">Select every trade you can confidently provide. You can update this later.</p>
      <div className="wizard-options">{cats.map(c=><label className="setting-row" key={c.id}><span>{c.name}</span><input type="checkbox" checked={selected.includes(String(c.id))} onChange={()=>toggleTrade(c.id)} /></label>)}</div>
    </>}

    {step === 2 && <>
      <p className="mu">Add specific jobs under the trades you selected and set a price range in Ghana cedis.</p>
      {services.map((s,i)=><div className="service-item card" key={i}>
        <label>Trade</label><select value={s.category_id||''} onChange={e=>updateService(i,'category_id',e.target.value)}><option value="">Choose trade</option>{cats.filter(c=>selected.includes(String(c.id))).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <label>Specific service</label><select value={s.service_name||''} onChange={e=>updateService(i,'service_name',e.target.value)}><option value="">Choose service</option>{catalog.filter(c=>String(c.category_id)===String(s.category_id)).map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select>
        <div className="row"><div><label>Minimum (GH₵)</label><input type="number" min="0" value={s.price_min??''} onChange={e=>updateService(i,'price_min',e.target.value)} /></div><div><label>Maximum (GH₵)</label><input type="number" min="0" value={s.price_max??''} onChange={e=>updateService(i,'price_max',e.target.value)} /></div></div>
        <label>Price basis</label><select value={s.price_unit||'per job'} onChange={e=>updateService(i,'price_unit',e.target.value)}>{UNITS.map(u=><option key={u}>{u}</option>)}</select>
        <button type="button" className="btn alt sm" onClick={()=>setServices(old=>old.filter((_,j)=>j!==i))}>Remove service</button>
      </div>)}
      <button type="button" className="btn alt" onClick={()=>setServices(old=>[...old,{category_id:selected[0]||'',service_name:'',price_min:'',price_max:'',price_unit:'per job'}])}>+ Add a specific service</button>
      <p className="mu">You may continue without adding detailed services, but a clear service list and price range help customers understand your offer.</p>
    </>}

    {step === 3 && <>
      <p className="mu">Tell customers where you work. Your exact GPS coordinates are used for nearby search and are not displayed as a public street address.</p>
      <label>Work area / address</label><input value={f.area} onChange={e=>setField('area',e.target.value)} placeholder="e.g. Ablekuma, Accra" />
      <label>Choose a suggested area</label><select value="" onChange={e=>{const a=findArea(e.target.value);if(a){setField('area',a.name);setLoc(`SRID=4326;POINT(${a.lng} ${a.lat})`);setHasLocation(true);}}}><option value="">Select area…</option>{AREAS.map(a=><option key={a.name} value={a.name}>{a.name}</option>)}</select>
      <label>Town / city</label><input value={f.town} onChange={e=>setField('town',e.target.value)} placeholder="Accra" />
      <label>Community</label><input value={f.community} onChange={e=>setField('community',e.target.value)} placeholder="Ablekuma" />
      <button type="button" className="btn alt" onClick={()=>navigator.geolocation?.getCurrentPosition(p=>{setLoc(`SRID=4326;POINT(${p.coords.longitude} ${p.coords.latitude})`);setHasLocation(true);setMsg('GPS location captured.');},()=>setMsg('Location permission was denied or unavailable.'))}>📍 Use my current GPS location</button>
      <div className="mu">{hasLocation ? 'A location is available for your profile.' : 'GPS location is optional, but improves nearby search.'}</div>
    </>}

    {step === 4 && <>
      <p className="mu">Describe your experience and the jobs you are prepared to accept.</p>
      <label>Years of experience</label><input type="number" min="0" max="60" value={f.experience_years} onChange={e=>setField('experience_years',e.target.value)} />
      <label>Maximum service distance (km)</label><input type="number" min="1" max="100" value={f.service_radius_km} onChange={e=>setField('service_radius_km',e.target.value)} />
      <label>About your work and experience</label><textarea rows={5} value={f.bio} onChange={e=>setField('bio',e.target.value)} placeholder="Briefly describe your skills, experience and the quality of work customers can expect." />
      <label className="setting-row"><span>Available for emergency jobs</span><input type="checkbox" checked={f.emergency_jobs} onChange={e=>setField('emergency_jobs',e.target.checked)} /></label>
    </>}

    {step === 5 && <>
      <p className="mu">Choose the days you normally accept bookings. You can adjust your schedule later.</p>
      {DAYS.map(day=><label className="setting-row" key={day}><span>{day}</span><input type="checkbox" checked={!!availability[day]} onChange={e=>setAvailability(old=>({...old,[day]:e.target.checked}))} /></label>)}
    </>}

    {step === 6 && <>
      <p className="mu">Upload examples of completed work. These photos are public on your handyman profile, so only upload images you have permission to share.</p>
      <PortfolioPhotos user={user} role="handyman" />
      <p className="mu">You can add or remove portfolio photos later from your profile.</p>
    </>}

    {step === 7 && <>
      <p className="mu">Add the Mobile Money or bank account where you want to receive payments. These details are private and are not shown to customers.</p>
      <PayoutMethods user={user} role="handyman" />
      <p className="mu">Adding an account does not activate automatic payouts. Boafoɔ does not transfer funds through this form.</p>
    </>}

    {step === 8 && <>
      <h3>Registration summary</h3>
      <div className="wizard-summary">
        <p><b>Name:</b> {f.full_name || 'Not entered'}</p><p><b>Phone:</b> {f.phone || 'Not entered'}</p>
        <p><b>Trades:</b> {cats.filter(c=>selected.includes(String(c.id))).map(c=>c.name).join(', ') || 'None selected'}</p>
        <p><b>Specific services:</b> {services.filter(s=>s.category_id&&s.service_name).length}</p>
        <p><b>Work area:</b> {f.area || 'Not entered'}</p><p><b>Experience:</b> {f.experience_years || 0} years</p>
        <p><b>Service radius:</b> {f.service_radius_km || 5} km</p>
      </div>
      <div className="card"><b>Identity verification is a separate required step.</b><p className="mu">Your handyman listing will not be made visible to customers until your Ghana Card verification has been reviewed and approved.</p><Link className="btn alt" href="/verify-identity">Continue to identity verification</Link></div>
      <p className="mu">Save your profile details below. You can complete identity verification now or return to it later from your profile.</p>
    </>}

    {msg && <div className="msg" role="status">{msg}</div>}
    <div className="wizard-actions">
      <button type="button" className="btn alt" disabled={step===0||busy} onClick={()=>{setMsg('');setStep(s=>Math.max(0,s-1));}}>Back</button>
      {step < 8 ? <button type="button" className="btn" onClick={next}>Continue</button> : <button type="button" className="btn" disabled={busy} onClick={saveAndFinish}>{busy ? 'Saving…' : 'Save handyman profile'}</button>}
    </div>
    <div className="mu" style={{marginTop:12}}>You can leave this page and continue later. Portfolio and payout entries save separately when you add them.</div>
    <div style={{marginTop:14}}><Link href="/profile" className="mu">← Return to profile</Link></div>
  </div>;
}
