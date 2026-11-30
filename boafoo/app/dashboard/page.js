'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import HomeView from '@/components/HomeView';
import PushToggle from '@/components/PushToggle';
import CommissionBanner from '@/components/CommissionBanner';
import { supabase } from '@/lib/supabase';


function ProviderFinancials({ rows, loading, range, setRange }) {
  const money = (n) => `GH₵ ${Number(n || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const now = new Date();
  const cutoff = range === 'all' ? null : new Date(now.getTime() - Number(range) * 86400000);
  const confirmed = rows.filter(r => r.provider_received_at && (!cutoff || new Date(r.provider_received_at) >= cutoff));
  const settled = confirmed.filter(r => !r.payment_disputed);
  const disputed = confirmed.filter(r => r.payment_disputed);
  const gross = settled.reduce((n,r) => n + Number(r.provider_amount ?? r.payment_amount ?? 0), 0);
  const paid = settled.filter(r => r.commission_status === 'paid').reduce((n,r) => n + Number(r.commission_amount || 0), 0);
  const outstandingRows = settled.filter(r => ['due','submitted'].includes(r.commission_status));
  const outstanding = outstandingRows.reduce((n,r) => n + Number(r.commission_amount || 0), 0);
  const waived = settled.filter(r => r.commission_status === 'waived').reduce((n,r) => n + Number(r.commission_amount || 0), 0);
  const monthly = {};
  settled.forEach(r => {
    const d = new Date(r.provider_received_at);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    const m = monthly[key] || (monthly[key] = { key, jobs: 0, gross: 0, commission: 0 });
    m.jobs += 1; m.gross += Number(r.provider_amount ?? r.payment_amount ?? 0); m.commission += Number(r.commission_amount || 0);
  });
  const months = Object.values(monthly).sort((a,b) => b.key.localeCompare(a.key)).slice(0, 6);
  const history = [...confirmed].sort((a,b) => new Date(b.provider_received_at)-new Date(a.provider_received_at)).slice(0, 10);
  return <section className="provider-financials">
    <div className="row-between" style={{ margin: '18px 0 8px' }}><div><h3 style={{ margin: 0 }}>My finances</h3><div className="mu">Based on cash confirmed as received by you</div></div><span className="badge">Handyman</span></div>
    <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
      {[['7','7 days'],['30','30 days'],['90','90 days'],['all','All time']].map(([v,label]) => <button key={v} className={`btn ${range === v ? '' : 'alt'}`} style={{ padding: '7px 11px', fontSize: 12 }} onClick={() => setRange(v)}>{label}</button>)}
    </div>
    {loading ? <div className="card mu">Loading financial records…</div> : <>
      <div className="stats financial-stats">
        <div className="stat"><b>{money(gross)}</b><span className="mu">Confirmed cash received</span></div>
        <div className="stat"><b>{money(outstanding)}</b><span className="mu">Commission outstanding</span></div>
        <div className="stat"><b>{money(paid)}</b><span className="mu">Commission paid</span></div>
        <div className="stat"><b>{settled.length}</b><span className="mu">Settled cash jobs</span></div>
      </div>
      {disputed.length > 0 && <div className="msg" style={{ marginBottom: 10 }}>⚠ {disputed.length} payment record(s) are under review and excluded from settled earnings and commission totals.</div>}
      <div className="card" style={{ marginBottom: 12 }}>
        <b>Commission position</b>
        <div className="row-between" style={{ marginTop: 8 }}><span className="mu">Awaiting payment / admin confirmation</span><b>{money(outstanding)}</b></div>
        <div className="row-between"><span className="mu">Waived by Boafoɔ</span><b>{money(waived)}</b></div>
        <div className="mu" style={{ marginTop: 8 }}>Commission is separate from the cash you receive from customers. A submitted MoMo reference is not counted as paid until an administrator confirms it.</div>
        {outstandingRows.length > 0 && <Link href={`/bookings/${outstandingRows[0].id}`} className="btn" style={{ display: 'inline-block', marginTop: 10 }}>Review commission due →</Link>}
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <b>Monthly earnings</b>
        {months.length === 0 ? <div className="mu" style={{ marginTop: 8 }}>No confirmed cash earnings in this period.</div> : <div style={{ overflowX: 'auto', marginTop: 8 }}><table className="financial-table"><thead><tr><th>Month</th><th>Jobs</th><th>Cash received</th><th>Commission</th></tr></thead><tbody>{months.map(m => <tr key={m.key}><td>{new Date(`${m.key}-01T12:00:00`).toLocaleDateString('en-GH',{month:'short',year:'numeric'})}</td><td>{m.jobs}</td><td>{money(m.gross)}</td><td>{money(m.commission)}</td></tr>)}</tbody></table></div>}
      </div>
      <div className="card">
        <b>Recent payment history</b>
        {history.length === 0 ? <div className="mu" style={{ marginTop: 8 }}>No confirmed payments yet.</div> : history.map(r => <Link href={`/bookings/${r.id}`} key={r.id} className="financial-history-row">
          <span><b>{r.category?.name || 'Service job'}</b><small>{new Date(r.provider_received_at).toLocaleDateString('en-GH')} · Job #{r.id.slice(0,8).toUpperCase()}</small>{r.commission_ref && <small>MoMo ref: {r.commission_ref}</small>}</span>
          <span className="financial-history-amount"><b>{money(r.provider_amount ?? r.payment_amount)}</b><small>{r.commission_status === 'paid' ? 'Commission paid' : r.commission_status === 'waived' ? 'Commission waived' : r.commission_status === 'submitted' ? 'Awaiting confirmation' : r.commission_status === 'due' ? 'Commission due' : 'No commission record'}</small></span>
        </Link>)}
        <div className="mu" style={{ marginTop: 8, fontSize: 12 }}>Showing up to 1,000 of your latest booking records and 10 recent confirmed payments. This is a record of reported cash receipts, not a bank or MoMo statement.</div>
      </div>
    </>}
  </section>;
}

function PayoutRequests({ user }) {
  const [methods, setMethods] = useState([]); const [requests, setRequests] = useState([]);
  const [method, setMethod] = useState(''); const [amount, setAmount] = useState('');
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  async function load() {
    const [m, r] = await Promise.all([
      supabase.from('provider_payout_methods').select('id,provider,method_type,account_name,account_number,is_default').eq('provider_id',user.id).order('created_at'),
      supabase.from('provider_payout_requests').select('id,amount,status,provider_note,admin_note,payment_reference,created_at,processed_at,payout_method:provider_payout_methods(provider,method_type,account_name,account_number)').eq('provider_id',user.id).order('created_at',{ascending:false}).limit(30)
    ]);
    if (m.error) setMessage(m.error.message); else { setMethods(m.data||[]); if (!method && m.data?.length) setMethod((m.data.find(x=>x.is_default)||m.data[0]).id); }
    if (r.error && !String(r.error.message).includes('does not exist')) setMessage(r.error.message); else setRequests(r.data||[]);
  }
  useEffect(()=>{load();},[user.id]);
  async function submit(e) {
    e.preventDefault(); setMessage(''); const n=Number(amount);
    if (!Number.isFinite(n)||n<=0) return setMessage('Enter a valid amount greater than zero.');
    if (!method) return setMessage('Add a payout destination in Profile first.');
    setBusy(true);
    const {error}=await supabase.from('provider_payout_requests').insert({provider_id:user.id,payout_method_id:method,amount:Number(n.toFixed(2)),provider_note:note.trim()||null});
    setBusy(false); if(error){setMessage(error.message);return;} setAmount('');setNote('');setMessage('Payout request submitted for admin review.');load();
  }
  const money=n=>`GH₵ ${Number(n||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  return <section className="card" style={{marginTop:12}}><h3>Withdrawal / payout requests</h3>
    <div className="msg">Important: Customers pay you directly for cash jobs. Those earnings are not held by Boafoɔ and cannot be withdrawn through this form. Submit a request only for funds already held by Boafoɔ and confirmed as payable to you. Requests are reviewed and paid manually; this is not an automatic transfer service.</div>
    {methods.length===0 ? <div className="mu">Add a Mobile Money or bank destination under Profile → Payout details before requesting a payout.</div> : <form onSubmit={submit}>
      <label>Payout destination</label><select value={method} onChange={e=>setMethod(e.target.value)}>{methods.map(m=><option key={m.id} value={m.id}>{m.provider} · {m.account_name} · ••••{m.account_number.slice(-4)}</option>)}</select>
      <label>Amount (GH₵)</label><input type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" />
      <label>Note (optional)</label><textarea rows={2} maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Additional information for the admin" />
      <button className="btn" disabled={busy}>{busy?'Submitting…':'Submit payout request'}</button>
    </form>}
    {message&&<div className="msg" role="status">{message}</div>}
    <h4 style={{marginBottom:6}}>Your requests</h4>{requests.length===0?<div className="mu">No payout requests yet.</div>:requests.map(r=><div key={r.id} className="financial-history-row"><span><b>{money(r.amount)} · {r.payout_method?.provider||'Payout destination'}</b><small>{new Date(r.created_at).toLocaleString('en-GH')} · {r.payout_method?.account_name||''}</small>{r.payment_reference&&<small>Payment reference: {r.payment_reference}</small>}{r.admin_note&&<small>Admin note: {r.admin_note}</small>}</span><span className="badge">{r.status}</span></div>)}
  </section>;
}

function ProviderPanel({ user, profile }) {
  const [online, setOnline] = useState(!!profile.is_available);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({ jobs: 0, earnings: 0 });
  const [financialRows, setFinancialRows] = useState([]);
  const [financialRange, setFinancialRange] = useState('all');
  const [financialLoading, setFinancialLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    (async () => {
      const { data } = await supabase.from('bookings').select('id,status,description,created_at,provider_amount,payment_amount,provider_received_at,payment_disputed,cash_resolution,commission_amount,commission_status,commission_ref,commission_submitted_at,commission_paid_at,commission_due_at,category:categories(name)').eq('provider_id', user.id).order('provider_received_at', { ascending: false, nullsFirst: false }).limit(1000);
      if (!live) return;
      const rows = data || [];
      setFinancialRows(rows);
      const settled = rows.filter(x => x.provider_received_at && !x.payment_disputed);
      setStats({ jobs: rows.filter(x => x.status === 'completed').length,
        earnings: settled.reduce((n,x) => n + Number(x.provider_amount ?? x.payment_amount ?? 0), 0) });
      setFinancialLoading(false);
    })();
    return () => { live = false; };
  }, [user.id]);
  async function toggle() {
    setBusy(true); setNotice('');
    const next = !online;
    const { error } = await supabase.from('profiles').update({ is_available: next }).eq('id', user.id);
    setBusy(false);
    if (error) { setNotice(error.message); return; }
    setOnline(next);
  }
  return <>
    <div className="provider-head">
      <div><div className="mu">Good day,</div><h2>{(profile.full_name || 'Handyman').split(' ')[0]} 👋</h2></div>
      <div className="head-actions"><Link href="/bookings" aria-label="Notifications and job requests" className="round-action">🔔</Link><button className="round-action" onClick={() => setMenu(!menu)} aria-label="Open menu">☰</button></div>
    </div>
    {menu && <div className="card menu-panel"><Link href="/profile">👤 Profile</Link><Link href="/settings">⚙️ Settings</Link><Link href="/complaints">📝 Complaints</Link><button onClick={async()=>{await supabase.auth.signOut();location.href='/';}}>↪ Log out</button></div>}
    <div className="availability-card">
      <div><b>{online ? 'You’re Online' : 'You’re Offline'}</b><div className="mu">{online ? 'You’re available for new job requests' : 'You will not receive new job requests'}</div></div>
      <button className={`switch ${online ? 'active' : ''}`} onClick={toggle} disabled={busy} aria-pressed={online}><span /></button>
    </div>
    {notice && <div className="msg">{notice}</div>}
    <div className="stats">
      <div className="stat"><b>{stats.jobs}</b><span className="mu">Completed jobs</span></div>
      <div className="stat"><b>{Number(profile.rating_avg || 0).toFixed(1)} ★</b><span className="mu">Rating ({profile.rating_count || 0})</span></div>
      <div className="stat"><b>GH₵ {stats.earnings.toLocaleString('en-GH',{maximumFractionDigits:2})}</b><span className="mu">Recorded earnings</span></div>
      <div className="stat"><b>{profile.kyc_status === 'approved' ? 'Verified' : 'In review'}</b><span className="mu">Identity status</span></div>
    </div>
    <div className="quick-links"><Link className="card link" href="/bookings">📥 Manage job requests and bookings →</Link><Link className="card link" href="/profile">🧰 Update services and prices →</Link><Link className="card link" href="/complaints">📝 Customer complaints →</Link></div>
    <ProviderFinancials rows={financialRows} loading={financialLoading} range={financialRange} setRange={setFinancialRange} />
    <PayoutRequests user={user} />
    <CommissionBanner />
    <PushToggle hideWhenOn />
  </>;
}

function CustomerPanel({ user, profile }) {
  const [rows, setRows] = useState(null);
  const [complaints, setComplaints] = useState(0);
  const [reviews, setReviews] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    setRefreshing(true);
    const [{ data: bookings }, { count: complaintCount }, { count: reviewCount }] = await Promise.all([
      supabase.from('bookings').select('id,status,description,created_at,agreed_price,payment_method,payment_amount,customer_paid_at,provider_amount,provider_received_at,payment_disputed,provider_id,category:categories(name)').eq('customer_id', user.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('complaints').select('id', { count: 'exact', head: true }).eq('customer_id', user.id),
      supabase.from('reviews').select('id', { count: 'exact', head: true }).eq('customer_id', user.id)
    ]);
    const list = bookings || [];
    const providerIds = [...new Set(list.map(b => b.provider_id).filter(Boolean))];
    let providers = {};
    if (providerIds.length) {
      const { data: ps } = await supabase.from('public_profiles').select('id,full_name,avatar_url').in('id', providerIds);
      providers = Object.fromEntries((ps || []).map(p => [p.id, p]));
    }
    setRows(list.map(b => ({ ...b, provider: providers[b.provider_id] || null })));
    setComplaints(complaintCount || 0);
    setReviews(reviewCount || 0);
    setRefreshing(false);
  }
  useEffect(() => { load(); }, [user.id]);

  if (!rows) return <div className="wrap mu">Loading your dashboard…</div>;
  const active = rows.filter(b => ['requested','accepted','in_progress'].includes(b.status));
  const completed = rows.filter(b => b.status === 'completed');
  const cash = rows.filter(b => b.payment_method === 'cash' && b.customer_paid_at);
  const pendingCash = cash.filter(b => !b.provider_received_at && !b.payment_disputed);
  const disputed = cash.filter(b => b.payment_disputed);
  const money = (n) => `GH₵ ${Number(n || 0).toFixed(2).replace(/\.00$/, '')}`;
  const paymentState = (b) => {
    if (!b.payment_method) return 'Payment pending';
    if (b.payment_disputed) return 'Payment under review';
    if (b.provider_received_at) return 'Cash confirmed';
    if (b.customer_paid_at) return 'Awaiting handyman';
    return 'Cash payment pending';
  };
  return <div className="customer-dashboard">
    <div className="provider-head">
      <div><div className="mu">Good day,</div><h2>{(profile.full_name || 'Customer').split(' ')[0]} 👋</h2></div>
      <div className="head-actions"><Link href="/find" aria-label="Find a handyman" className="round-action">🔎</Link><Link href="/settings" aria-label="Settings" className="round-action">⚙️</Link></div>
    </div>
    <div className="stats">
      <div className="stat"><b>{active.length}</b><span className="mu">Active bookings</span></div>
      <div className="stat"><b>{completed.length}</b><span className="mu">Completed jobs</span></div>
      <div className="stat"><b>{cash.length}</b><span className="mu">Cash payments</span></div>
      <div className="stat"><b>{disputed.length}</b><span className="mu">Payments under review</span></div>
    </div>

    <div className="quick-links">
      <Link className="card link" href="/find">🔎 Find a handyman and request a service →</Link>
      <Link className="card link" href="/bookings">📋 View all my bookings →</Link>
      <Link className="card link" href="/profile">👤 Manage my profile →</Link>
    </div>

    {active.length > 0 && <>
      <h3>Active bookings</h3>
      {active.slice(0, 3).map(b => <Link key={b.id} href={`/bookings/${b.id}`} className="card link">
        <b>{b.category?.name || 'Job'}</b><span className="badge">{b.status.replace('_',' ')}</span>
        <div className="mu">Handyman: {b.provider?.full_name || 'Handyman'} · {b.description}</div>
        {b.agreed_price != null && <div className="mu">Agreed price: {money(b.agreed_price)}</div>}
      </Link>)}
    </>}

    <h3>Cash payment history</h3>
    {cash.length === 0 ? <div className="card mu">No cash payments recorded yet.</div> : cash.slice(0, 5).map(b => <Link key={`cash-${b.id}`} href={`/bookings/${b.id}`} className="card link">
      <b>{b.category?.name || 'Job'}</b><span className="badge">{paymentState(b)}</span>
      <div className="mu">Paid: {money(b.payment_amount)}{b.provider_amount != null ? ` · Received: ${money(b.provider_amount)}` : ''}</div>
      {b.payment_disputed && <div className="msg">The two reported amounts differ. Boafoɔ is reviewing this payment.</div>}
    </Link>)}

    <div className="card">
      <b>Account activity</b>
      <div className="mu" style={{ marginTop: 6 }}>📝 Complaints submitted: {complaints}</div>
      <div className="mu">⭐ Reviews submitted: {reviews}</div>
      {pendingCash.length > 0 && <div className="mu">💵 {pendingCash.length} cash payment{pendingCash.length === 1 ? '' : 's'} awaiting handyman confirmation.</div>}
      <div className="row" style={{ marginTop: 10 }}>
        <Link className="btn alt" href="/complaints">View complaints</Link>
        <button className="btn alt" onClick={load} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
      </div>
    </div>
    <PushToggle hideWhenOn />
  </div>;
}

export default function Dashboard() {
  return <Shell bare>{({ user, profile }) => profile.role === 'handyman' ? <div className="provider-dashboard"><ProviderPanel user={user} profile={profile}/></div> : <CustomerPanel user={user} profile={profile} />}</Shell>;
}
