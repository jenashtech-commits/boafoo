'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import { supabase } from '@/lib/supabase';

const TABS = ['Overview', 'Activity', 'Users', 'ID checks', 'Payments', 'Payouts', 'Complaints', 'Categories', 'Bookings', 'Audit log', 'Setup'];

function Overview() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    (async () => {
      const head = { count: 'exact', head: true };
      const c = async (q) => { const r = await q; if (r.error) throw r.error; return r.count ?? 0; };
      try {
        const [customers, handymen, unverified, bookings, pending, completed, complaints, disputes, payouts, kyc, receipts] = await Promise.all([
          c(supabase.from('profiles').select('id', head).eq('role', 'customer')),
          c(supabase.from('profiles').select('id', head).eq('role', 'handyman')),
          c(supabase.from('profiles').select('id', head).eq('role', 'handyman').eq('is_verified', false)),
          c(supabase.from('bookings').select('id', head)),
          c(supabase.from('bookings').select('id', head).eq('status', 'requested')),
          c(supabase.from('bookings').select('id', head).eq('status', 'completed')),
          c(supabase.from('complaints').select('id', head).in('status', ['open', 'under_review'])),
          c(supabase.from('bookings').select('id', head).eq('payment_disputed', true)),
          c(supabase.from('provider_payout_requests').select('id', head).in('status', ['pending', 'processing'])),
          c(supabase.from('kyc_submissions').select('id', head).eq('status', 'pending')),
          supabase.from('bookings').select('payment_amount,provider_amount,commission_amount,commission_status').not('provider_received_at','is',null).order('provider_received_at',{ascending:false}).limit(2000)
        ]);
        if (!live) return;
        if (receipts.error) throw receipts.error;
        const rows = receipts.data || [];
        setS({ customers, handymen, unverified, bookings, pending, completed, complaints, disputes, payouts, kyc,
          confirmedValue: rows.reduce((a,r)=>a+Math.max(Number(r.payment_amount)||0,Number(r.provider_amount)||0),0),
          commissionPaid: rows.filter(r=>r.commission_status==='paid').reduce((a,r)=>a+(Number(r.commission_amount)||0),0) });
      } catch (e) { if (live) setError(e.message || 'Could not load overview.'); }
    })();
    return () => { live = false; };
  }, []);
  if (error) return <div className="msg">Overview could not load: {error}. Check that the required SQL migrations have been applied and admin access is configured.</div>;
  if (!s) return <div className="mu">Loading platform overview…</div>;
  const money = n => `GH₵ ${Number(n||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const items = [['Customers', s.customers], ['Handymen', s.handymen], ['Awaiting ID verification', s.unverified], ['Total bookings', s.bookings], ['New booking requests', s.pending], ['Completed jobs', s.completed], ['Open complaints', s.complaints], ['Cash payment disputes', s.disputes], ['Payouts needing action', s.payouts], ['Pending ID reviews', s.kyc]];
  return <>
    <h3>Platform activity</h3><div className="stats">{items.map(([k,v])=><div className="stat" key={k}><b>{v}</b>{k}</div>)}</div>
    <h3 style={{marginTop:20}}>Financial snapshot</h3><div className="stats"><div className="stat"><b>{money(s.confirmedValue)}</b>Confirmed cash job value</div><div className="stat"><b>{money(s.commissionPaid)}</b>Commission confirmed received</div></div>
    <div className="mu" style={{marginTop:10}}>Financial snapshot uses up to 2,000 most recent handyman-confirmed cash receipts. It is not a bank balance or audited accounting report.</div>
  </>;
}

function Users({ me }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const load = useCallback(async () => {
    let r = supabase.from('profiles').select('id,full_name,phone,role,area,is_verified,is_active,kyc_status').order('created_at', { ascending: false }).limit(100);
    if (role) r = r.eq('role', role);
    const { data } = await r; setRows(data || []);
  }, [role]);
  useEffect(() => { load(); }, [load]);
  async function patch(u, v) { await supabase.from('profiles').update(v).eq('id', u.id); load(); }
  const shown = (rows || []).filter((u) => !q || `${u.full_name} ${u.phone || ''}`.toLowerCase().includes(q.toLowerCase()));
  return (<>
    <div className="row" style={{ marginBottom: 10 }}>
      <input placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
      <select style={{ width: 'auto' }} value={role} onChange={(e) => setRole(e.target.value)}>
        <option value="">All</option><option value="handyman">Handymen</option><option value="customer">Customers</option>
      </select>
    </div>
    <div className="card">
      {!rows && <div className="mu">Loading…</div>}
      {rows && shown.length === 0 && <div className="mu">No users found.</div>}
      {shown.map((u) => (
        <div className="urow" key={u.id}>
          <div>
            <b>{u.full_name || 'No name'}</b>
            {u.role === 'handyman' && u.is_verified && <span className="badge">Verified</span>}
            {!u.is_active && <span className="badge" style={{ background: '#d93025' }}>Suspended</span>}
            <div className="mu">{u.role} · {u.phone || 'no phone'}{u.area ? ` · ${u.area}` : ''}{u.role === 'handyman' ? ` · ID: ${u.kyc_status}` : ''}</div>
          </div>
          <div className="acts">
            {u.role === 'handyman' && u.is_verified && <button className="btn alt sm" onClick={() => patch(u, { is_verified: false, kyc_status: 'none' })}>Revoke ID</button>}
            {u.id !== me && u.role !== 'admin' && <button className="btn alt sm" onClick={() => patch(u, { is_active: !u.is_active })}>{u.is_active ? 'Suspend' : 'Restore'}</button>}
          </div>
        </div>
      ))}
      {rows?.length === 100 && <div className="mu">Showing the latest 100 users.</div>}
    </div>
  </>);
}

function Categories() {
  const [rows, setRows] = useState([]);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => { const { data } = await supabase.from('categories').select('*').order('id'); setRows(data || []); }, []);
  useEffect(() => { load(); }, [load]);
  async function add(e) {
    e.preventDefault(); if (!name.trim()) return;
    const { error } = await supabase.from('categories').insert({ name: name.trim() });
    setMsg(error ? error.message : ''); setName(''); load();
  }
  async function toggle(c) { await supabase.from('categories').update({ active: !c.active }).eq('id', c.id); load(); }
  return (<>
    <form className="row" onSubmit={add}><input placeholder="New category (e.g. Welding)" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn">Add</button></form>
    {msg && <div className="msg">{msg}</div>}
    <div className="card" style={{ marginTop: 12 }}>
      {rows.map((c) => (
        <div className="urow" key={c.id}>
          <span style={{ opacity: c.active ? 1 : 0.5 }}>{c.name}</span>
          <button className="btn alt sm" onClick={() => toggle(c)}>{c.active ? 'Hide' : 'Show'}</button>
        </div>
      ))}
    </div>
  </>);
}

function Bookings() {
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState('');
  useEffect(() => {
    let r = supabase.from('bookings')
      .select('id,status,description,created_at,agreed_price,dispatched_at,customer:profiles!customer_id(full_name),provider:profiles!provider_id(full_name),category:categories(name)')
      .order('created_at', { ascending: false }).limit(100);
    if (status) r = r.eq('status', status);
    r.then(({ data }) => setRows(data || []));
  }, [status]);
  return (<>
    <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ marginBottom: 10 }}>
      <option value="">All statuses</option>
      {['requested', 'accepted', 'in_progress', 'completed', 'declined', 'cancelled'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
    </select>
    {!rows && <div className="mu">Loading…</div>}
    {rows?.length === 0 && <div className="mu">No bookings.</div>}
    {rows?.map((b) => (
      <Link key={b.id} href={`/bookings/${b.id}`} className="card link">
        {b.category?.name || 'Job'}<span className="badge">{b.status.replace('_', ' ')}</span>{['requested', 'accepted', 'in_progress'].includes(b.status) && !b.dispatched_at && <span className="badge" style={{ background: '#d93025' }}>share contacts</span>}
        <div className="mu">{b.customer?.full_name} → {b.provider?.full_name}{b.agreed_price != null ? ` · GH₵ ${b.agreed_price}` : ''}</div>
        <div className="mu">{b.description}</div>
      </Link>
    ))}
  </>);
}

function CommissionReports() {
  const [data, setData] = useState(null);
  const [range, setRange] = useState('30');
  const [group, setGroup] = useState('week');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    (async () => {
      const { data: rows, error: err } = await supabase.from('bookings')
        .select('id,provider_received_at,payment_amount,provider_amount,commission_amount,commission_status')
        .not('provider_received_at', 'is', null)
        .order('provider_received_at', { ascending: false }).limit(2000);
      if (!live) return;
      if (err) setError(err.message);
      setData(rows || []);
    })();
    return () => { live = false; };
  }, []);
  const now = new Date();
  const cutoff = range === 'all' ? null : new Date(now.getTime() - Number(range) * 86400000);
  const rows = (data || []).filter(r => !cutoff || new Date(r.provider_received_at) >= cutoff);
  const sum = (fn) => rows.reduce((a, r) => a + (Number(fn(r)) || 0), 0);
  const gross = sum(r => Math.max(Number(r.payment_amount) || 0, Number(r.provider_amount) || 0));
  const earned = sum(r => r.commission_status !== 'waived' ? r.commission_amount : 0);
  const collected = sum(r => r.commission_status === 'paid' ? r.commission_amount : 0);
  const outstanding = sum(r => ['due', 'submitted'].includes(r.commission_status) ? r.commission_amount : 0);
  const money = n => `GH₵ ${Number(n || 0).toFixed(2)}`;
  function periodKey(dateValue) {
    const d = new Date(dateValue); const pad = n => String(n).padStart(2, '0');
    if (group === 'day') return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
    if (group === 'month') return `${d.getFullYear()}-${pad(d.getMonth()+1)}`;
    const monday = new Date(d); monday.setHours(0,0,0,0); monday.setDate(monday.getDate() - ((monday.getDay()+6)%7));
    return `Week of ${monday.getFullYear()}-${pad(monday.getMonth()+1)}-${pad(monday.getDate())}`;
  }
  const groups = Object.values(rows.reduce((acc, r) => {
    const key = periodKey(r.provider_received_at); const x = acc[key] || (acc[key] = { key, jobs: 0, gross: 0, earned: 0, collected: 0, outstanding: 0 });
    x.jobs++; x.gross += Math.max(Number(r.payment_amount)||0, Number(r.provider_amount)||0);
    if (r.commission_status !== 'waived') x.earned += Number(r.commission_amount)||0;
    if (r.commission_status === 'paid') x.collected += Number(r.commission_amount)||0;
    if (['due','submitted'].includes(r.commission_status)) x.outstanding += Number(r.commission_amount)||0;
    return acc;
  }, {})).sort((a,b) => b.key.localeCompare(a.key));
  return <section className="card" style={{ marginTop: 16 }}>
    <h2>Commission & revenue reports</h2>
    <div className="row" style={{ marginBottom: 12 }}>
      <select value={range} onChange={e=>setRange(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All recorded time</option></select>
      <select value={group} onChange={e=>setGroup(e.target.value)}><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option></select>
    </div>
    {error && <div className="msg">Could not load report: {error}</div>}
    {!data && <div className="mu">Loading financial report…</div>}
    {data && <>
      <div className="stats">
        {[['Confirmed job value', gross], ['Commission earned', earned], ['Commission collected', collected], ['Commission outstanding', outstanding]].map(([label,value])=><div className="stat" key={label}><b>{money(value)}</b>{label}</div>)}
      </div>
      <div className="mu" style={{ margin: '10px 0' }}>Based on handyman-confirmed cash receipts. Commission collected includes only records administrators marked Paid. Waived commission is excluded from earned and outstanding totals.</div>
      <div style={{ overflowX: 'auto' }}><table style={{ width:'100%', borderCollapse:'collapse', minWidth:620 }}><thead><tr>{['Period','Jobs','Confirmed job value','Commission earned','Collected','Outstanding'].map(h=><th key={h} style={{textAlign:'left',padding:8,borderBottom:'1px solid var(--line,#ddd)'}}>{h}</th>)}</tr></thead><tbody>
        {groups.map(g=><tr key={g.key}>{[g.key,g.jobs,money(g.gross),money(g.earned),money(g.collected),money(g.outstanding)].map((v,i)=><td key={i} style={{padding:8,borderBottom:'1px solid var(--line,#ddd)'}}>{v}</td>)}</tr>)}
        {groups.length===0 && <tr><td colSpan="6" className="mu" style={{padding:10}}>No confirmed cash receipts in this period.</td></tr>}
      </tbody></table></div>
      <div className="mu" style={{ marginTop: 8 }}>Showing up to 2,000 most recent confirmed receipts. For statutory accounting, reconcile these figures against actual cash/bank receipts and refunds.</div>
    </>}
  </section>;
}

function Payments() {
  const [cfg, setCfg] = useState({ commission_percent: '10', commission_grace_days: '7', commission_instructions: '' });
  const [saved, setSaved] = useState('');
  const [rows, setRows] = useState(null);
  const [cashRows, setCashRows] = useState(null);
  const [note, setNote] = useState({});
  const [cashNote, setCashNote] = useState({});
  const load = useCallback(async () => {
    const { data: s } = await supabase.from('app_settings').select('key,value');
    if (s) setCfg((c) => ({ ...c, ...Object.fromEntries(s.map((r) => [r.key, r.value])) }));
    const { data } = await supabase.from('bookings')
      .select('id,commission_amount,commission_status,commission_ref,commission_note,commission_due_at,payment_amount,provider_amount,payment_disputed,category:categories(name),provider:profiles!provider_id(full_name,phone),customer:profiles!customer_id(full_name)')
      .in('commission_status', ['submitted', 'due']).order('commission_due_at', { ascending: true });
    setRows((data || []).sort((a, b) => (a.commission_status === 'submitted' ? 0 : 1) - (b.commission_status === 'submitted' ? 0 : 1)));
    const { data: cash } = await supabase.from('bookings')
      .select('id,status,created_at,payment_amount,provider_amount,payment_method,customer_paid_at,provider_received_at,payment_disputed,cash_resolution,cash_resolution_note,cash_resolved_at,category:categories(name),provider:profiles!provider_id(full_name),customer:profiles!customer_id(full_name)')
      .not('customer_paid_at', 'is', null).order('customer_paid_at', { ascending: false }).limit(50);
    setCashRows(cash || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  async function saveCfg() {
    const pct = Number(cfg.commission_percent); const days = Number(cfg.commission_grace_days);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return setSaved('Commission percentage must be between 0 and 100.');
    if (!Number.isInteger(days) || days < 1 || days > 365) return setSaved('Grace period must be between 1 and 365 days.');
    const { error } = await supabase.from('app_settings').upsert(Object.entries(cfg).map(([key, value]) => ({ key, value: String(value) })));
    setSaved(error ? error.message : 'Saved ✓');
  }
  async function resolve(r, action) {
    const { error } = await supabase.rpc('admin_resolve_commission', { bid: r.id, action, note: note[r.id] || null });
    if (error) return setSaved(error.message);
    const { data: ses } = await supabase.auth.getSession();
    fetch('/api/push/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ses.session.access_token}` }, body: JSON.stringify({ bookingId: r.id, type: 'commission_result' }) }).catch(() => {});
    load();
  }
  async function resolveCash(r, resolution) {
    const { error } = await supabase.rpc('admin_resolve_cash_payment', { bid: r.id, resolution, note: cashNote[r.id] || null });
    if (error) return setSaved(error.message);
    setSaved('Cash payment dispute resolved ✓');
    load();
  }
  const money = (n) => `GH₵ ${Number(n).toFixed(2).replace(/\.00$/, '')}`;
  return (<>
    <CommissionReports />
    <div className="card">
      <h2>Commission settings</h2>
      <label>Commission % charged to handymen</label>
      <input type="number" min="0" max="100" value={cfg.commission_percent} onChange={(e) => setCfg({ ...cfg, commission_percent: e.target.value })} />
      <label>Days handymen have to pay before they are hidden</label>
      <input type="number" min="1" value={cfg.commission_grace_days} onChange={(e) => setCfg({ ...cfg, commission_grace_days: e.target.value })} />
      <label>How handymen pay you (shown on the job page)</label>
      <textarea rows={3} value={cfg.commission_instructions} onChange={(e) => setCfg({ ...cfg, commission_instructions: e.target.value })} />
      <button className="btn" onClick={saveCfg}>Save settings</button>
      {saved && <div className="msg">{saved}</div>}
    </div>
    <h2>Commissions to follow up</h2>
    {!rows && <div className="mu">Loading…</div>}
    {rows?.length === 0 && <div className="mu">Nothing waiting.</div>}
    {rows?.map((r) => (
      <div className="card" key={r.id}>
        <a href={`/bookings/${r.id}`} style={{ color: 'inherit' }}><b>{r.category?.name || 'Job'}</b></a>
        <span className="badge">{r.commission_status === 'submitted' ? 'to confirm' : 'unpaid'}</span>
        {r.payment_disputed && <span className="badge" style={{ background: '#d93025' }}>amounts differ</span>}
        <div>{r.provider?.full_name} · {r.provider?.phone}</div>
        <div className="mu">Customer {r.customer?.full_name} said {money(r.payment_amount)} · handyman said {money(r.provider_amount)}</div>
        <div><b>Commission {money(r.commission_amount)}</b> · due {new Date(r.commission_due_at).toLocaleDateString()}</div>
        {r.commission_ref && <div>Reference: <b>{r.commission_ref}</b></div>}
        {r.commission_note && <div className="mu">Last note: {r.commission_note}</div>}
        <input placeholder="Note to handyman if rejecting (optional)" value={note[r.id] || ''} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} style={{ marginTop: 8 }} />
        <div className="row" style={{ marginTop: 8 }}>
          {r.commission_status === 'submitted' && <button className="btn" style={{ padding: 10 }} onClick={() => resolve(r, 'paid')}>Mark received</button>}
          {r.commission_status === 'submitted' && <button className="btn alt" style={{ padding: 10 }} onClick={() => resolve(r, 'rejected')}>Reject</button>}
          <button className="btn alt" style={{ padding: 10 }} onClick={() => resolve(r, 'waived')}>Waive</button>
        </div>
      </div>
    ))}
    <h2 style={{ marginTop: 24 }}>Cash payment activity</h2>
    <div className="mu">Latest 50 cash payments recorded by customers. Both customer and handyman confirmations are shown; amount differences require admin follow-up.</div>
    {!cashRows && <div className="mu">Loading cash payments…</div>}
    {cashRows?.length === 0 && <div className="mu">No cash payments have been recorded yet.</div>}
    {cashRows?.map((r) => (
      <div className="card" key={`cash-${r.id}`}>
        <a href={`/bookings/${r.id}`} style={{ color: 'inherit' }}><b>{r.category?.name || 'Job'}</b></a>
        <span className="badge">{r.payment_disputed ? 'Disputed amount' : r.provider_received_at ? 'Both confirmed' : 'Awaiting handyman'}</span>
        <div>{r.customer?.full_name || 'Customer'} → {r.provider?.full_name || 'Handyman'}</div>
        <div className="mu">Customer declared: {money(r.payment_amount)} · Handyman received: {r.provider_amount == null ? 'Not confirmed' : money(r.provider_amount)}</div>
        <div className="mu">Customer confirmed: {new Date(r.customer_paid_at).toLocaleString()} · Handyman confirmed: {r.provider_received_at ? new Date(r.provider_received_at).toLocaleString() : 'Pending'}</div>
        {r.payment_disputed && <div className="msg">Amount mismatch — review this booking with both parties.</div>}
        {r.payment_disputed && <><input placeholder="Resolution note (optional)" value={cashNote[r.id] || ''} onChange={(e) => setCashNote({ ...cashNote, [r.id]: e.target.value })} style={{ marginTop: 8 }} /><div className="row" style={{ marginTop: 8 }}><button className="btn" style={{ padding: 10 }} onClick={() => resolveCash(r, 'accept_customer')}>Accept customer amount</button><button className="btn alt" style={{ padding: 10 }} onClick={() => resolveCash(r, 'accept_provider')}>Accept handyman amount</button></div></>}
        {r.cash_resolved_at && <div className="mu" style={{ marginTop: 8 }}>Resolved: {r.cash_resolution === 'accept_customer' ? 'customer amount accepted' : 'handyman amount accepted'} · {new Date(r.cash_resolved_at).toLocaleString()}{r.cash_resolution_note ? ` · ${r.cash_resolution_note}` : ''}</div>}
      </div>
    ))}
  </>);
}

const FILES = [['front_path', 'Card front'], ['back_path', 'Card back'], ['selfie_path', 'Selfie 1'], ['selfie2_path', 'Selfie 2']];
const REASONS = ['Photo is unclear or cut off', 'Name does not match the card', 'Selfie does not match the card photo', 'Card looks invalid or expired', 'Selfie 2 did not follow the instruction'];

function KycDetail({ s, onBack }) {
  const [urls, setUrls] = useState({});
  const [reason, setReason] = useState(REASONS[0]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      const out = {};
      for (const [k] of FILES) if (s[k]) { const { data } = await supabase.storage.from('kyc').createSignedUrl(s[k], 300); out[k] = data?.signedUrl; }
      setUrls(out);
    })();
  }, [s]);
  const nameMatch = (s.card_name || '').trim().toLowerCase() === (s.user?.full_name || '').trim().toLowerCase();
  async function notify(approved) {
    const { data: ses } = await supabase.auth.getSession();
    fetch('/api/kyc/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ses.session.access_token}` }, body: JSON.stringify({ userId: s.user_id, approved }) }).catch(() => {});
  }
  async function decide(ok) {
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc('kyc_review', { sub_id: s.id, approve: ok, reason: ok ? null : reason });
    setBusy(false);
    if (error) return setMsg(error.message);
    notify(ok); onBack();
  }
  async function wipe() {
    const paths = FILES.map(([k]) => s[k]).filter(Boolean);
    const { error } = await supabase.storage.from('kyc').remove(paths);
    if (error) return setMsg(error.message);
    await supabase.from('kyc_submissions').update({ front_path: null, back_path: null, selfie_path: null, selfie2_path: null, files_deleted_at: new Date().toISOString() }).eq('id', s.id);
    onBack();
  }
  return (<>
    <button className="mu" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={onBack}>← Back to list</button>
    <div className="card" style={{ marginTop: 8 }}>
      <b>{s.user?.full_name}</b> <span className="mu">· {s.user?.phone}</span>
      <div style={{ fontSize: 20, fontWeight: 800, margin: '6px 0' }}>{s.card_number}</div>
      <div>Name on card: <b>{s.card_name}</b> {nameMatch ? <span className="badge" style={{ background: '#14804a' }}>matches profile</span> : <span className="badge" style={{ background: '#d93025' }}>differs from profile</span>}</div>
      <div className="mu">Selfie 2 instruction: {s.selfie_challenge}</div>
      <div className="mu">Status: {s.status}{s.reject_reason ? ` (${s.reject_reason})` : ''}</div>
    </div>
    {s.files_deleted_at ? <div className="mu">Images were deleted on {new Date(s.files_deleted_at).toLocaleDateString()}.</div> : (
      <div className="kycgrid">{FILES.map(([k, label]) => (
        <div key={k}><div className="mu">{label}</div>{urls[k] ? <a href={urls[k]} target="_blank" rel="noreferrer"><img src={urls[k]} alt={label} /></a> : <div className="mu">Loading…</div>}</div>
      ))}</div>
    )}
    <div className="card mu" style={{ marginTop: 10 }}>Check: the face in both selfies matches the card photo · the number and name match the card · the card is not expired · selfie 2 follows the instruction.</div>
    {s.status === 'pending' && (<div className="card">
      <button className="btn" disabled={busy} onClick={() => decide(true)}>Approve</button>
      <label>If rejecting, the reason shown to the handyman</label>
      <select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
      <button className="btn alt" disabled={busy} onClick={() => decide(false)}>Reject</button>
    </div>)}
    {s.status !== 'pending' && !s.files_deleted_at && <button className="btn alt" onClick={wipe}>Delete ID images now</button>}
    {msg && <div className="msg">{msg}</div>}
  </>);
}

function Kyc() {
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState(null);
  const [sel, setSel] = useState(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('kyc_submissions').select('*, user:profiles!user_id(full_name,phone)').eq('status', status).order('created_at', { ascending: true }).limit(50);
    setRows(data || []);
  }, [status]);
  useEffect(() => { load(); }, [load]);
  if (sel) return <KycDetail s={sel} onBack={() => { setSel(null); load(); }} />;
  return (<>
    <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ marginBottom: 10 }}>
      <option value="pending">Waiting for review</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
    </select>
    {!rows && <div className="mu">Loading…</div>}
    {rows?.length === 0 && <div className="mu">Nothing here.</div>}
    {rows?.map((r) => (
      <div className="card link" key={r.id} style={{ cursor: 'pointer' }} onClick={() => setSel(r)}>
        {r.user?.full_name}<span className="badge">{r.status}</span>
        <div className="mu">{r.user?.phone} · submitted {new Date(r.created_at).toLocaleString()}</div>
      </div>
    ))}
  </>);
}

function AdminComplaints() {
  const [status, setStatus] = useState('open');
  const [rows, setRows] = useState(null);
  const [notes, setNotes] = useState({});
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    let q = supabase.from('complaints')
      .select('id,booking_id,customer_id,provider_id,complaint,provider_response,status,created_at,customer:profiles!customer_id(full_name,phone),provider:profiles!provider_id(full_name,phone)')
      .order('created_at', { ascending: false }).limit(100);
    if (status !== 'all') q = q.eq('status', status);
    const { data, error } = await q;
    if (error) setMessage(error.message); else setRows(data || []);
  }, [status]);
  useEffect(() => { load(); }, [load]);
  async function update(r, nextStatus) {
    setMessage('');
    const { error } = await supabase.from('complaints').update({ status: nextStatus }).eq('id', r.id);
    if (error) setMessage(error.message); else { setMessage('Complaint status updated.'); load(); }
  }
  return <>
    <h2>Customer complaints</h2>
    <p className="mu">Review complaints linked to completed jobs, read the handyman's response and record the administrative outcome.</p>
    <select value={status} onChange={e => setStatus(e.target.value)} style={{ marginBottom: 10 }}>
      <option value="open">Open</option><option value="under_review">Under review</option><option value="resolved">Resolved</option><option value="closed">Closed</option><option value="all">All complaints</option>
    </select>
    {message && <div className="msg">{message}</div>}
    {!rows && <div className="mu">Loading complaints…</div>}
    {rows?.length === 0 && <div className="card mu">No complaints in this category.</div>}
    {rows?.map(r => <div className="card" key={r.id}>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>Booking #{r.booking_id.slice(0,8)}</b><span className="badge">{r.status.replace('_',' ')}</span></div>
      <div className="mu">{new Date(r.created_at).toLocaleString()}</div>
      <div style={{ marginTop: 8 }}><b>Customer:</b> {r.customer?.full_name || 'Unknown'} · {r.customer?.phone || 'No phone'}</div>
      <div><b>Handyman:</b> {r.provider?.full_name || 'Unknown'} · {r.provider?.phone || 'No phone'}</div>
      <p><b>Complaint</b><br />{r.complaint}</p>
      <div className="notice"><b>Handyman response</b><p>{r.provider_response || 'No response submitted yet.'}</p></div>
      <div className="row" style={{ marginTop: 10 }}>
        {r.status !== 'under_review' && r.status !== 'resolved' && <button className="btn alt sm" onClick={() => update(r,'under_review')}>Investigate</button>}
        {r.status !== 'resolved' && <button className="btn sm" onClick={() => update(r,'resolved')}>Mark resolved</button>}
        {r.status !== 'closed' && <button className="btn alt sm" onClick={() => update(r,'closed')}>Close</button>}
        {r.status !== 'open' && <button className="btn alt sm" onClick={() => update(r,'open')}>Reopen</button>}
      </div>
    </div>)}
    {rows?.length === 100 && <div className="mu">Showing the latest 100 complaints.</div>}
  </>;
}

function Setup() {
  const [k, setK] = useState(null);
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function gen() {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = await crypto.subtle.exportKey('raw', kp.publicKey);
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    setK({ pub: b64u(pub), priv: jwk.d });
  }
  return (
    <div className="card">
      <h2>Phone notifications setup</h2>
      <div className="mu">Status: {process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ? 'public key is set ✓' : 'not set yet'}</div>
      <div className="mu" style={{ margin: '8px 0' }}>Generate a key pair once, add the three values below in Vercel → Settings → Environment Variables, then redeploy. The keys are created in your browser only. Never share the private key or put it in GitHub.</div>
      <button className="btn" onClick={gen}>Generate keys</button>
      {k && (<>
        <label>NEXT_PUBLIC_VAPID_PUBLIC_KEY</label><input readOnly value={k.pub} onFocus={(e) => e.target.select()} />
        <label>VAPID_PRIVATE_KEY (secret)</label><input readOnly value={k.priv} onFocus={(e) => e.target.select()} />
        <label>VAPID_SUBJECT</label><input readOnly value="mailto:your-email@example.com" onFocus={(e) => e.target.select()} />
        <div className="msg">Copy these now. The private key is not stored anywhere and won’t be shown again. Replace the email in VAPID_SUBJECT with yours.</div>
      </>)}
    </div>
  );
}

function PayoutRequestsAdmin() {
  const [rows,setRows]=useState(null); const [notes,setNotes]=useState({}); const [refs,setRefs]=useState({}); const [message,setMessage]=useState('');
  const load=useCallback(async()=>{const {data,error}=await supabase.from('provider_payout_requests').select('id,provider_id,amount,status,provider_note,admin_note,payment_reference,created_at,payout_method:provider_payout_methods(provider,method_type,account_name,account_number),provider:profiles!provider_id(full_name,phone)').order('created_at',{ascending:false}).limit(200);if(error)setMessage(error.message);else setRows(data||[]);},[]);
  useEffect(()=>{load();},[load]);
  async function update(r,status){setMessage('');const patch={status,admin_note:notes[r.id]?.trim()||null,processed_at:['paid','rejected'].includes(status)?new Date().toISOString():null,payment_reference:refs[r.id]?.trim()||null};if(status==='paid'&&!patch.payment_reference)return setMessage('Enter the MoMo or bank transaction reference before marking paid.');const {error}=await supabase.from('provider_payout_requests').update(patch).eq('id',r.id);if(error){setMessage(error.message);return;}setMessage('Payout request updated.');load();}
  const money=n=>`GH₵ ${Number(n||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  return <section><h2>Payout requests</h2><div className="msg">Review only funds Boafoɔ actually holds and owes to the handyman. Cash collected directly by handymen is not platform-held money. Mark a request Paid only after the transfer has actually been completed.</div>{message&&<div className="msg">{message}</div>}{!rows?<div className="mu">Loading payout requests…</div>:rows.length===0?<div className="mu">No payout requests yet.</div>:rows.map(r=><div className="card" key={r.id}><div className="row-between"><b>{money(r.amount)}</b><span className="badge">{r.status}</span></div><div>{r.provider?.full_name||'Handyman'} · {r.provider?.phone||''}</div><div className="mu">{r.payout_method?.provider} · {r.payout_method?.account_name} · ••••{r.payout_method?.account_number?.slice(-4)} · {r.payout_method?.method_type==='bank'?'Bank':'Mobile Money'}</div><div className="mu">Requested {new Date(r.created_at).toLocaleString('en-GH')}</div>{r.provider_note&&<div className="mu">Handyman note: {r.provider_note}</div>}{r.payment_reference&&<div className="mu">Payment reference: {r.payment_reference}</div>}{r.status!=='paid'&&r.status!=='rejected'&&r.status!=='cancelled'&&<><label>Transfer reference (required to mark paid)</label><input value={refs[r.id]??r.payment_reference??''} onChange={e=>setRefs(v=>({...v,[r.id]:e.target.value}))} placeholder="MoMo / bank transaction reference"/><label>Admin note</label><input value={notes[r.id]??r.admin_note??''} onChange={e=>setNotes(v=>({...v,[r.id]:e.target.value}))}/><div className="row" style={{marginTop:8}}><button className="btn" onClick={()=>update(r,'paid')}>Mark paid</button><button className="btn alt" onClick={()=>update(r,'processing')}>Processing</button><button className="btn alt" onClick={()=>update(r,'rejected')}>Reject</button></div></>}</div>)}</section>;
}

function Activity() {
  const [rows,setRows]=useState(null); const [kind,setKind]=useState('all'); const [error,setError]=useState('');
  const load=useCallback(async()=>{
    setError('');
    const specs=[
      ['booking',()=>supabase.from('bookings').select('id,status,created_at,updated_at,category:categories(name),customer:profiles!customer_id(full_name),provider:profiles!provider_id(full_name)').order('created_at',{ascending:false}).limit(40)],
      ['complaint',()=>supabase.from('complaints').select('id,status,created_at,complaint,customer:profiles!customer_id(full_name),provider:profiles!provider_id(full_name)').order('created_at',{ascending:false}).limit(30)],
      ['payout',()=>supabase.from('provider_payout_requests').select('id,status,amount,created_at,provider:profiles!provider_id(full_name)').order('created_at',{ascending:false}).limit(30)],
      ['kyc',()=>supabase.from('kyc_submissions').select('id,status,created_at,user:profiles!user_id(full_name)').order('created_at',{ascending:false}).limit(30)]
    ];
    const results=await Promise.all(specs.map(async([type,fn])=>{const {data,error}=await fn();return {type,data:data||[],error};}));
    const failed=results.filter(x=>x.error);
    if(failed.length)setError(`Some activity sources could not be loaded: ${failed.map(x=>x.type).join(', ')}. Apply the relevant migrations and check admin RLS policies.`);
    const merged=results.filter(x=>!x.error).flatMap(x=>x.data.map(r=>({type:x.type,row:r,at:r.created_at}))).sort((a,b)=>new Date(b.at)-new Date(a.at));
    setRows(merged);
  },[]);
  useEffect(()=>{load();},[load]);
  const visible=(rows||[]).filter(x=>kind==='all'||x.type===kind);
  function describe(x){const r=x.row; if(x.type==='booking')return `${r.category?.name||'Job'} · ${r.customer?.full_name||'Customer'} → ${r.provider?.full_name||'Handyman'} · ${String(r.status||'').replaceAll('_',' ')}`;if(x.type==='complaint')return `Complaint · ${r.customer?.full_name||'Customer'} / ${r.provider?.full_name||'Handyman'} · ${r.status}`;if(x.type==='payout')return `Payout request · ${r.provider?.full_name||'Handyman'} · GH₵ ${Number(r.amount||0).toFixed(2)} · ${r.status}`;return `ID verification · ${r.user?.full_name||'Handyman'} · ${r.status}`;}
  return <section><div className="row" style={{justifyContent:'space-between',marginBottom:10}}><div><h2>Platform activity</h2><div className="mu">Recent bookings, complaints, payout requests and ID checks.</div></div><button className="btn alt sm" onClick={load}>Refresh</button></div>
    <select value={kind} onChange={e=>setKind(e.target.value)} style={{marginBottom:10}}><option value="all">All activity</option><option value="booking">Bookings</option><option value="complaint">Complaints</option><option value="payout">Payout requests</option><option value="kyc">ID checks</option></select>
    {error&&<div className="msg">{error}</div>}{!rows?<div className="mu">Loading activity…</div>:visible.length===0?<div className="card mu">No activity found for this filter.</div>:visible.map((x,i)=><div className="card" key={`${x.type}-${x.row.id}`}><div className="row-between"><b>{x.type.toUpperCase()}</b><span className="badge">{String(x.row.status||'').replaceAll('_',' ')}</span></div><div>{describe(x)}</div><div className="mu">{new Date(x.at).toLocaleString('en-GH')}</div>{x.type==='booking'&&<Link href={`/bookings/${x.row.id}`} className="mu">Open booking →</Link>}</div>)}
    <div className="mu">Activity feed shows up to 40 recent bookings and 30 records from each other source. It is an operational view, not a complete immutable audit log.</div>
  </section>;
}


function AuditLog() {
  const [rows,setRows]=useState(null); const [error,setError]=useState(''); const [filter,setFilter]=useState('');
  const load=useCallback(async()=>{setError('');let q=supabase.from('admin_audit_log').select('id,actor_id,action,entity_table,entity_id,changed_fields,created_at,actor:profiles!actor_id(full_name)').order('created_at',{ascending:false}).limit(250);if(filter)q=q.eq('entity_table',filter);const {data,error}=await q;if(error)setError(error.message);else setRows(data||[]);},[filter]);
  useEffect(()=>{load();},[load]);
  return <section><div className="row-between"><div><h2>Administrator audit log</h2><div className="mu">Records admin changes to key operational tables. Values and private documents are deliberately not copied into the log.</div></div><button className="btn alt sm" onClick={load}>Refresh</button></div>
    <select value={filter} onChange={e=>setFilter(e.target.value)} style={{margin:'10px 0'}}><option value="">All records</option>{['profiles','bookings','complaints','provider_payout_requests','kyc_submissions','categories','app_settings'].map(x=><option key={x} value={x}>{x.replaceAll('_',' ')}</option>)}</select>
    {error&&<div className="msg">Audit log unavailable: {error}. Apply patch 18 and confirm admin access.</div>}
    {!rows?<div className="mu">Loading audit log…</div>:rows.length===0?<div className="card mu">No recorded admin actions yet.</div>:rows.map(r=><div className="card" key={r.id}><div className="row-between"><b>{r.action} · {r.entity_table}</b><span className="badge">#{r.id}</span></div><div>{r.actor?.full_name||'Admin account'} · {r.entity_id||'Record'}</div><div className="mu">Fields: {(r.changed_fields||[]).join(', ')||'—'}</div><div className="mu">{new Date(r.created_at).toLocaleString('en-GH')}</div></div>)}
    <div className="mu">The audit log is append-only for app users. Database owners and Supabase project administrators remain trusted authorities and can alter database objects or records.</div>
  </section>;
}

function Admin({ user, profile }) {
  const [tab, setTab] = useState('Overview');
  if (profile.role !== 'admin') return <div className="mu">This area is for admins only.</div>;
  return (<>
    <h2>Admin portal</h2>
    <div className="seg tabs">{TABS.map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div style={{ marginTop: 12 }}>
      {tab === 'Overview' && <Overview />}
      {tab === 'Activity' && <Activity />}
      {tab === 'Users' && <Users me={user.id} />}
      {tab === 'ID checks' && <Kyc />}
      {tab === 'Payments' && <Payments />}
      {tab === 'Payouts' && <PayoutRequestsAdmin />}
      {tab === 'Complaints' && <AdminComplaints />}
      {tab === 'Categories' && <Categories />}
      {tab === 'Bookings' && <Bookings />}
      {tab === 'Audit log' && <AuditLog />}
      {tab === 'Setup' && <Setup />}
    </div>
  </>);
}
export default function AdminPage() { return <Shell>{(p) => <Admin {...p} />}</Shell>; }
