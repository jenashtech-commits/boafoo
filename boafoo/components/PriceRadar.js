'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { pushNotify } from '@/lib/clientPush';

// Structured price negotiation: offers and counter-offers shown on a visual price line,
// instead of haggling inside the chat.
export default function PriceRadar({ booking, user, otherName, readOnly = false }) {
  const id = booking.id;
  const [offers, setOffers] = useState([]);
  const [listed, setListed] = useState(null);
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase.from('price_offers').select('*').eq('booking_id', id).order('created_at');
    setOffers(data || []);
  }, [id]);
  useEffect(() => {
    load();
    if (booking.category_id) {
      supabase.from('provider_services').select('fee,fee_unit').eq('provider_id', booking.provider_id)
        .eq('category_id', booking.category_id).maybeSingle().then(({ data }) => setListed(data));
    }
    const ch = supabase.channel('offers-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'price_offers', filter: `booking_id=eq.${id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, load, booking.provider_id, booking.category_id]);

  const open = ['requested', 'accepted'].includes(booking.status) && !readOnly;
  const agreed = booking.agreed_price;
  const vals = [...offers.map((o) => +o.amount), ...(listed ? [+listed.fee] : [])];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const pos = (v) => (hi === lo ? 50 : 8 + ((v - lo) / (hi - lo)) * 84);
  const last = offers[offers.length - 1];
  const who = (o) => (o.offered_by === user.id ? 'You' : otherName);

  async function send() {
    const v = +amount;
    if (!(v > 0)) return setMsg('Enter an amount.');
    const pending = offers.filter((o) => o.status === 'pending').map((o) => o.id);
    if (pending.length) await supabase.from('price_offers').update({ status: 'countered' }).in('id', pending);
    const { error } = await supabase.from('price_offers').insert({ booking_id: id, offered_by: user.id, amount: v });
    if (error) setMsg(error.message); else { setAmount(''); setMsg(''); pushNotify(id, 'offer'); }
  }
  async function respond(o, status) {
    const { error } = await supabase.from('price_offers').update({ status }).eq('id', o.id);
    if (error) setMsg(error.message); else pushNotify(id, 'offer_reply');
  }

  return (
    <div className="card">
      <h2>Price radar</h2>
      {listed && <div className="mu">Listed fee: GH₵ {listed.fee} {listed.fee_unit}</div>}
      {agreed != null && <div style={{ margin: '6px 0' }}><b>✓ Price agreed: GH₵ {agreed}</b></div>}
      {vals.length > 0 && (<>
        <div className="track">
          {listed && <div className="pin listed" style={{ left: pos(+listed.fee) + '%' }} />}
          {offers.map((o) => (
            <div key={o.id} className={`pin ${o.offered_by === user.id ? 'mine' : 'theirs'} ${o.status === 'accepted' ? 'ok' : ''} ${o === last && o.status === 'pending' ? 'ping' : ''}`}
              style={{ left: pos(+o.amount) + '%' }} />
          ))}
        </div>
        <div className="key"><span>🟠 You</span><span>⚫ {otherName}</span><span>◆ Listed fee</span></div>
      </>)}
      {offers.map((o) => (
        <div className="offer" key={o.id}>
          <span>{who(o)}: <b>GH₵ {o.amount}</b></span>
          <span className="badge">{o.status}</span>
        </div>
      ))}
      {open && agreed == null && last?.status === 'pending' && last.offered_by !== user.id && (
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" style={{ padding: 12 }} onClick={() => respond(last, 'accepted')}>Accept GH₵ {last.amount}</button>
          <button className="btn alt" style={{ padding: 12 }} onClick={() => respond(last, 'rejected')}>Reject</button>
        </div>
      )}
      {open && agreed == null && !(last?.status === 'pending' && last.offered_by === user.id) && (<>
        <label>{last?.status === 'pending' ? 'Or make a counter-offer (GH₵)' : 'Make an offer (GH₵)'}</label>
        <div className="row">
          <input type="number" min="1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" />
          <button className="btn" onClick={send}>Send</button>
        </div>
      </>)}
      {open && agreed == null && last?.status === 'pending' && last.offered_by === user.id && (
        <div className="mu" style={{ marginTop: 8 }}>Waiting for {otherName} to respond…</div>
      )}
      {msg && <div className="msg">{msg}</div>}
    </div>
  );
}
