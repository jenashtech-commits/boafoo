'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Rating } from '@/components/Badges';
import { AREAS, findArea } from '@/lib/areas';
import { supabase } from '@/lib/supabase';

const PHOTOS = { Plumbing: '/services/plumbing.jpg', Electrical: '/services/electrical.jpg', Carpentry: '/services/carpentry.jpg', Painting: '/services/painting.jpg' };
// Drawn as a shape because some phone fonts have no ₵ glyph.
function CediIcon() {
  return (<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#ff5a00" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <path d="M16.98 7.82A6.5 6.5 0 1 0 16.98 16.18" /><path d="M12 3.5v17" /></svg>);
}
const ICONS = { Plumbing: '🔧', Electrical: '⚡', Carpentry: '🔨', Repairs: '🛠️', Painting: '🎨', 'AC & Appliances': '❄️', Other: '➕' };
// Only claim online payments once they really exist: set NEXT_PUBLIC_PAYMENTS_ENABLED=true then.
const PAYMENTS = process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true';
const TRUST = [
  ['🛡️', 'Trusted Handymen'],
  PAYMENTS ? ['💳', 'Secured Online Payment'] : ['CEDI', 'Prices Agreed In-App'],
  ['✅', 'Professional Service Done'],
];

export function PublicNav() {
  return (
    <nav className="nav">
      <Link href="/" className="on"><span>🏠</span>Home</Link>
      <Link href="/login"><span>🔑</span>Log in</Link>
      <Link href="/login?mode=signup"><span>✨</span>Sign up</Link>
    </nav>
  );
}

// Shared home screen: visitors see it without an account; logged-in users see it as their dashboard.
export default function HomeView({ profile, extra }) {
  const router = useRouter();
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [areaKey, setAreaKey] = useState('');
  const [pros, setPros] = useState(null);
  useEffect(() => { try { const a = localStorage.getItem('bf_area'); if (a) setAreaKey(a); } catch (e) {} }, []);
  useEffect(() => {
    let dead = false;
    const load = async (lat, lng) => {
      const { data } = await supabase.rpc('featured_providers', { lat, lng, radius_m: 15000, lim: 12 });
      if (!dead) setPros(data || []);
    };
    if (areaKey === 'me') {
      if (!navigator.geolocation) load(null, null);
      else navigator.geolocation.getCurrentPosition((p) => load(p.coords.latitude, p.coords.longitude), () => load(null, null));
    } else { const a = findArea(areaKey); a ? load(a.lat, a.lng) : load(null, null); }
    return () => { dead = true; };
  }, [areaKey]);
  const pickArea = (v) => { setAreaKey(v); try { localStorage.setItem('bf_area', v); } catch (e) {} };
  useEffect(() => { supabase.from('categories').select('*').eq('active', true).order('id').then(({ data }) => setCats(data || [])); }, []);

  const role = profile?.role;
  const href = (c) => (role === 'handyman' ? `/profile?add=${c.id}` : `/find?cat=${c.id}${areaKey ? `&area=${encodeURIComponent(areaKey)}` : ''}`);
  const shown = cats.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  const searching = q.trim().length > 0;
  const first = (profile?.full_name || '').split(' ')[0];
  const hint = role === 'handyman' ? 'Tap a service to add it to your profile' : 'Tap a service to find handymen near you';

  return (<>
    <div className="hdr fade">
      <div className="hrow">
        <div className="brand light"><img src="/icons/icon-192.png" alt="" width="36" height="36" />Boafoɔ</div>
        {profile
          ? <Link className="avatar" href="/profile" aria-label="Profile">{(profile.full_name || '?')[0].toUpperCase()}</Link>
          : <Link className="btn sm" href="/login">Log in</Link>}
      </div>
      <div className="tag">{first ? <>Hi {first} 👋 <br /></> : null}We connect, <em>you relax</em>, they fix.</div>
      <form className="srow" onSubmit={(e) => { e.preventDefault(); if (shown.length === 1) router.push(href(shown[0])); }}>
        <select className="loc" value={areaKey} onChange={(e) => pickArea(e.target.value)} aria-label="Location">
          <option value="">📍 All areas</option><option value="me">📍 Near me</option>
          {AREAS.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}
        </select>
        <div className="sbar">
          <input placeholder="I am looking for…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search services" />
          <span>🔍</span>
        </div>
      </form>
    </div>

    {searching ? (<>
      <div className="sec"><h2>Results</h2></div>
      <div className="grid4">
        {shown.map((c, i) => <Link key={c.id} className="tile" href={href(c)}><span className={`ic t${i % 6}`}>{ICONS[c.name] || '🧰'}</span>{c.name}</Link>)}
      </div>
      {shown.length === 0 && <div className="mu">No matching service yet. Try another word.</div>}
    </>) : (<>
      <div className="promo fade">
        <div><b>Trusted handymen, ready when you are</b><span>Plumbers, electricians, carpenters and more.</span></div>
        {!profile && <Link className="btn sm light" href="/login?mode=signup">Get started</Link>}
      </div>
      {extra}
      <div className="trust">
        {TRUST.map(([ic, t], i) => (
          <div className="ti" key={t} style={{ animationDelay: `${i * 0.2}s` }}><span className="tic" style={{ animationDelay: `${i * 0.4}s` }}>{ic === 'CEDI' ? <CediIcon /> : ic}</span><b>{t}</b></div>
        ))}
      </div>

      {pros && pros.length > 0 && (<>
        <div className="sec"><h2>Recommended handymen</h2><span className="mu">{areaKey === 'me' ? 'Near you' : areaKey ? `Near ${areaKey}` : 'Top rated'}</span></div>
        <div className="hscroll">
          {pros.map((x) => (
            <Link key={x.id} href={`/pro/${x.id}`} className="hcard">
              <div className="ph">{x.avatar_url ? <img src={x.avatar_url} alt="" /> : (x.full_name || '?')[0].toUpperCase()}</div>
              <div className="bd">
                <b>{x.full_name}{x.is_verified && <span className="vtick" title="Verified">✔</span>}</b>
                <div><Rating avg={x.rating_avg} count={x.rating_count} /></div>
                <div className="mu">{x.area || 'Ghana'}</div>
                {x.min_fee != null && <div className="fee">{x.service_name} from GH₵ {x.min_fee}</div>}
              </div>
            </Link>
          ))}
        </div>
      </>)}
      {pros && pros.length === 0 && areaKey && <div className="mu" style={{ marginBottom: 8 }}>No handymen listed {areaKey === 'me' ? 'near you' : `near ${areaKey}`} yet.</div>}

      {cats.length > 0 && (<>
        <div className="sec"><h2>Popular services</h2></div>
        <div className="hscroll">
          {[...cats].sort((a, b) => !!PHOTOS[b.name] - !!PHOTOS[a.name]).slice(0, 6).map((c, i) => PHOTOS[c.name] ? (
            <Link key={c.id} href={href(c)} className="pcard photo"
              style={{ backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.02) 30%, rgba(0,0,0,.8)), url(${PHOTOS[c.name]})` }}>
              <span />
              <span><b>{c.name}</b><br /><small>{role === 'handyman' ? 'Add to my services →' : 'Find a pro →'}</small></span>
            </Link>
          ) : (
            <Link key={c.id} href={href(c)} className={`pcard g${i % 6}`}>
              <span className="em">{ICONS[c.name] || '🧰'}</span>
              <span><b>{c.name}</b><br /><small>{role === 'handyman' ? 'Add to my services →' : 'Find a pro →'}</small></span>
            </Link>
          ))}
        </div>
      </>)}

      <div className="sec"><h2>All services</h2><span className="mu">{hint}</span></div>
      <div className="grid4">
        {cats.map((c, i) => <Link key={c.id} className="tile" href={href(c)}><span className={`ic t${i % 6}`}>{ICONS[c.name] || '🧰'}</span>{c.name}</Link>)}
      </div>

      {!profile && (
        <div className="cta">
          <b style={{ fontSize: 18 }}>Are you a handyman?</b>
          <div style={{ opacity: 0.85, margin: '6px 0 12px' }}>List your services and fees, and get job requests from customers near you.</div>
          <Link className="btn sm" href="/login?mode=signup&role=handyman">Join Boafoɔ</Link>
        </div>
      )}
      {!profile && <div className="mu" style={{ textAlign: 'center', marginBottom: 8 }}><Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link></div>}
    </>)}
  </>);
}
