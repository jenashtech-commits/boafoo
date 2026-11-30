'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { pushNotify } from '@/lib/clientPush';

const money = (n) => `GH₵ ${Number(n).toFixed(2).replace(/\.00$/, '')}`;

// Cash-only flow: customer confirms the work and declares the cash paid; handyman
// independently confirms the cash received. Any amount mismatch is flagged for admin review.
export default function PaymentPanel({ b, isProvider, isCustomer, reload }) {
  const [cfg, setCfg] = useState({ percent: '10', instructions: '' });
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('app_settings').select('key,value').then(({ data }) => {
      const m = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
      setCfg({ percent: m.commission_percent || '10', instructions: m.commission_instructions || '' });
    });
  }, []);
  useEffect(() => { setAmount(b.payment_amount ?? b.agreed_price ?? ''); }, [b.id, b.payment_amount, b.agreed_price]);

  async function call(fn, args, evt) {
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) return setMsg(error.message);
    if (evt) pushNotify(b.id, evt);
    reload();
  }
  if (b.status !== 'completed' || (!isProvider && !isCustomer)) return null;
  const code = b.id.slice(0, 8).toUpperCase();
  const err = msg && <div className="msg">{msg}</div>;

  // 1. customer inspects the work
  if (!b.customer_confirmed_at) return (
    <div className="card"><h2>🔍 Inspect the work</h2>
      {isCustomer ? (<>
        <div className="mu">The handyman says the job is done. Please check the work. If anything is wrong, tell them in the chat before confirming.</div>
        <button className="btn" disabled={busy} onClick={() => call('customer_confirm_completion', { bid: b.id }, 'confirmed')}>✅ The work is done. Confirm.</button>
      </>) : <div className="mu">Waiting for the customer to inspect the work and confirm.</div>}
      {err}</div>
  );

  // 2. customer pays
  if (!b.customer_paid_at) return (
    <div className="card"><h2>💵 Payment</h2>
      {isCustomer ? (<>
        <div className="mu">How will you pay?</div>
        <div className="seg"><button className="on">💵 Cash</button><button disabled style={{ opacity: 0.5 }}>📱 Online (soon)</button></div>
        <label>Amount you are paying (GH₵)</label>
        <input type="number" min="1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button className="btn" disabled={busy || !(+amount > 0)} onClick={() => call('customer_declare_payment', { bid: b.id, amount: +amount, method: 'cash' }, 'paid')}>I paid {+amount > 0 ? money(amount) : ''} in cash</button>
      </>) : <div className="mu">Job confirmed ✔. Waiting for the customer to pay.</div>}
      {err}</div>
  );

  // 3. handyman confirms the cash
  if (!b.provider_received_at) return (
    <div className="card"><h2>💵 Confirm payment</h2>
      {isProvider ? (<>
        <div className="mu">The customer says they paid <b>{money(b.payment_amount)}</b> in cash. Enter what you actually received.</div>
        <input type="number" min="1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {+amount > 0 && +amount !== +b.payment_amount && <div className="mu">This differs from the customer’s amount, so Boafoɔ will review it.</div>}
        <button className="btn" disabled={busy || !(+amount > 0)} onClick={() => call('provider_confirm_payment', { bid: b.id, amount: +amount }, 'received')}>I received {+amount > 0 ? money(amount) : ''}</button>
      </>) : <div className="mu">You said you paid {money(b.payment_amount)} in cash. Waiting for the handyman to confirm.</div>}
      {err}</div>
  );

  // 4. both parties have responded; a mismatch remains disputed, not settled.
  return (
    <div className="card"><h2>{b.payment_disputed ? '⚠ Payment under review' : (isCustomer ? '✔ Service completed' : '✔ Payment confirmed')}</h2>
      <div className="mu">{b.payment_disputed
        ? 'Both parties have submitted their amounts, but they do not match. This payment is disputed and must be reviewed by Boafoɔ.'
        : (isCustomer ? `${money(b.payment_amount)} recorded as paid in cash.` : `${money(b.provider_amount ?? b.payment_amount)} recorded as received in cash.`)}</div>
      <div className="mu" style={{ marginTop: 6 }}>Customer confirmation: ✔ {b.customer_paid_at ? new Date(b.customer_paid_at).toLocaleString() : 'Pending'}<br />Handyman receipt confirmation: ✔ {b.provider_received_at ? new Date(b.provider_received_at).toLocaleString() : 'Pending'}</div>
      {b.payment_disputed && <div className="msg" style={{ marginTop: 8 }}>Amount mismatch: customer reported {money(b.payment_amount)}; handyman reported {money(b.provider_amount)}. Do not treat this transaction as settled until Boafoɔ resolves the dispute.</div>}
      {isProvider && b.commission_status === 'due' && (<>
        <div style={{ marginTop: 10 }}><b>Commission due: {money(b.commission_amount)}</b> <span className="mu">({cfg.percent}% of the job)</span></div>
        {b.commission_due_at && <div className="mu">Pay by {new Date(b.commission_due_at).toLocaleDateString()} to stay listed.</div>}
        {b.commission_note && <div className="msg">{b.commission_note}</div>}
        <div className="mu" style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{cfg.instructions}</div>
        <div>Job code (use as the payment reference): <b>{code}</b></div>
        <label>Mobile money transaction reference</label>
        <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. 1234567890" />
        <button className="btn" disabled={busy || ref.trim().length < 4} onClick={() => call('provider_submit_commission', { bid: b.id, ref }, 'commission_submitted')}>I have paid the commission</button>
      </>)}
      {isProvider && b.commission_status === 'submitted' && <div style={{ marginTop: 8 }}>🕒 Commission payment sent (ref {b.commission_ref}). Boafoɔ will confirm it.</div>}
      {isProvider && b.commission_status === 'paid' && <div style={{ marginTop: 8 }}>✔ Commission paid. Thank you!</div>}
      {isProvider && b.commission_status === 'waived' && <div style={{ marginTop: 8 }}>✔ No commission is due on this job.</div>}
      {isCustomer && <div className="mu" style={{ marginTop: 6 }}>Thank you! You can leave a review below.</div>}
      {err}</div>
  );
}
