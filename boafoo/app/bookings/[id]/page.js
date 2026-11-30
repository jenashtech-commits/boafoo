'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Shell from '@/components/Shell';
import Chat from '@/components/Chat';
import PriceRadar from '@/components/PriceRadar';
import ReviewForm from '@/components/ReviewForm';
import PaymentPanel from '@/components/PaymentPanel';
import { supabase } from '@/lib/supabase';
import { pushNotify } from '@/lib/clientPush';
import { stage } from '@/lib/stage';

function Detail({ user, profile }) {
  const { id } = useParams();
  const isAdmin = profile.role === 'admin';
  const [b, setB] = useState(undefined);
  const [msg, setMsg] = useState('');
  const [review, setReview] = useState(undefined);
  const [complaintText, setComplaintText] = useState('');
  const [existingComplaint, setExistingComplaint] = useState(undefined);

  const load = useCallback(async () => {
    const { data } = await supabase.from('bookings').select('*,category:categories(name)').eq('id', id).maybeSingle();
    if (!data) return setB(null);
    // Phone numbers are only readable by admins. Everyone else gets names only.
    const { data: ps } = await supabase.from(isAdmin ? 'profiles' : 'public_profiles')
      .select(isAdmin ? 'id,full_name,phone' : 'id,full_name').in('id', [data.customer_id, data.provider_id]);
    const by = Object.fromEntries((ps || []).map((p) => [p.id, p]));
    setB({ ...data, customer: by[data.customer_id] || null, provider: by[data.provider_id] || null });
  }, [id, isAdmin]);
  useEffect(() => {
    load();
    const ch = supabase.channel('booking-' + id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${id}` }, load).subscribe();
    const t = setInterval(load, 10000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [id, load]);
  useEffect(() => { supabase.from('reviews').select('*').eq('booking_id', id).maybeSingle().then(({ data }) => setReview(data || null)); supabase.from('complaints').select('id,complaint,status').eq('booking_id',id).maybeSingle().then(({data})=>setExistingComplaint(data||null)); }, [id]);

  async function submitComplaint(){
    if(complaintText.trim().length<10){setMsg('Please describe the issue in at least 10 characters.');return;}
    const {error}=await supabase.from('complaints').insert({booking_id:b.id,customer_id:user.id,provider_id:b.provider_id,complaint:complaintText.trim()});
    if(error)setMsg(error.message);else{setComplaintText('');setExistingComplaint({complaint:complaintText.trim(),status:'open'});setMsg('Your complaint has been submitted for review.');}
  }

  async function setStatus(status) {
    const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
    if (error) setMsg(error.message); else { load(); pushNotify(id, 'status'); }
  }
  if (b === undefined) return <div className="mu">Loading…</div>;
  if (b === null) return <div><Link href="/bookings" className="mu">← Back</Link><div className="card">Booking not found.</div></div>;

  const isProvider = b.provider_id === user.id, isCustomer = b.customer_id === user.id;
  const participant = isProvider || isCustomer;
  const other = isProvider ? b.customer : b.provider;
  const otherName = other?.full_name || (isProvider ? 'Customer' : 'Handyman');
  const code = b.id.slice(0, 8).toUpperCase();

  const handyText = [`Boafoɔ job ${code}`, `Service: ${b.category?.name || 'Job'}`, `Customer: ${b.customer?.full_name}`, `Phone: ${b.customer?.phone || ''}`,
    `Address: ${b.address || 'ask the customer'}`, `Job: ${b.description}`, b.agreed_price != null ? `Agreed price: GH₵ ${b.agreed_price}` : ''].filter(Boolean).join('\n');
  async function markShared() {
    const { error } = await supabase.from('bookings').update({ dispatched_at: new Date().toISOString() }).eq('id', id);
    if (error) setMsg(error.message); else { load(); pushNotify(id, 'dispatched'); }
  }

  return (<>
    <Link href="/bookings" className="mu">← Back</Link>
    <div className="card">
      <h2>{b.category?.name || 'Job'}<span className="badge">{stage(b, isCustomer ? 'customer' : profile.role)}</span></h2>
      {participant
        ? <div><b>{isProvider ? 'Customer' : 'Handyman'}:</b> {otherName}</div>
        : <div><b>Customer:</b> {b.customer?.full_name} · <b>Handyman:</b> {b.provider?.full_name}</div>}
      <div style={{ margin: '8px 0' }}>{b.description}</div>
      {b.address && <div className="mu">📍 {b.address}</div>}
      <div className="mu">Job code: {code}</div>
      {isProvider && b.status === 'requested' && (<>
        <button className="btn" onClick={() => setStatus('accepted')}>Accept job</button>
        <button className="btn alt" onClick={() => setStatus('declined')}>Decline</button></>)}
      {isProvider && b.status === 'accepted' && <button className="btn" onClick={() => setStatus('in_progress')}>Start job</button>}
      {isProvider && b.status === 'in_progress' && <button className="btn" onClick={() => setStatus('completed')}>Mark job as done</button>}
      {isCustomer && ['requested', 'accepted'].includes(b.status) && <button className="btn alt" onClick={() => setStatus('cancelled')}>Cancel booking</button>}
      {isAdmin && !participant && ['requested', 'accepted', 'in_progress'].includes(b.status) && <button className="btn alt" onClick={() => setStatus('cancelled')}>Cancel booking (admin)</button>}
      {msg && <div className="msg">{msg}</div>}
    </div>

    {isAdmin && (
      <div className="card">
        <b>🔒 Contact details (admin only)</b>
        <div style={{ marginTop: 6 }}>Customer: <b>{b.customer?.full_name}</b> · {b.customer?.phone || 'no phone'}</div>
        <div>Handyman: <b>{b.provider?.full_name}</b> · {b.provider?.phone || 'no phone'}</div>
        <button className="btn alt" onClick={() => navigator.clipboard?.writeText(handyText).then(() => setMsg('Copied. Paste it to the handyman.'))}>📋 Copy job message for the handyman</button>
        {b.dispatched_at
          ? <div className="mu" style={{ marginTop: 8 }}>✔ Marked as shared with the handyman on {new Date(b.dispatched_at).toLocaleString()}</div>
          : <button className="btn" onClick={markShared}>Mark details as shared with the handyman</button>}
      </div>
    )}
    {!isAdmin && ['requested', 'accepted', 'in_progress'].includes(b.status) && (
      <div className="card mu">📞 For everyone’s safety, phone numbers aren’t shown in the app. Boafoɔ will contact you to arrange the visit
        {isProvider ? ' and share the customer’s details.' : ' and share the handyman’s details.'}
        {isProvider && b.dispatched_at && <b> ✔ The customer’s details have been shared with you.</b>}</div>
    )}

    {isCustomer && b.status === 'completed' && <div className="card"><h2>Report a problem</h2>{existingComplaint ? <><span className="badge">{existingComplaint.status}</span><p>{existingComplaint.complaint}</p><div className="mu">Your complaint has been recorded. It cannot be edited after submission.</div><Link href="/complaints">View complaint updates →</Link></> : <><div className="mu">If something went wrong with this completed job, describe the issue below.</div><textarea rows="4" value={complaintText} onChange={e=>setComplaintText(e.target.value)} placeholder="Describe what happened…"/><button className="btn" onClick={submitComplaint}>Submit complaint</button></>}</div>}
    <PaymentPanel b={b} isProvider={isProvider} isCustomer={isCustomer} reload={load} />
    <Chat bookingId={b.id} user={user} canSend={participant && !['declined', 'cancelled'].includes(b.status)} />
    {b.customer_confirmed_at && isCustomer && review === null && <ReviewForm booking={b} user={user} onDone={setReview} />}
    {b.status === 'completed' && review && (
      <div className="card"><b>{isCustomer ? 'Your review' : 'Customer review'}</b>
        <div><span className="rate">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span></div>
        {review.comment && <div style={{ marginTop: 4 }}>{review.comment}</div>}</div>
    )}
    <PriceRadar booking={b} user={user} otherName={otherName} readOnly={!participant} />
  </>);
}
export default function BookingPage() { return <Shell>{(p) => <Detail {...p} />}</Shell>; }
