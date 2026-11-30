'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const EMPTY = { method_type: 'mobile_money', provider: 'MTN MoMo', account_name: '', account_number: '', bank_branch: '' };

export default function PayoutMethods({ user, role }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [show, setShow] = useState(false);

  async function load() {
    const { data, error } = await supabase.from('provider_payout_methods')
      .select('id,method_type,provider,account_name,account_number,bank_branch,is_default,created_at')
      .eq('provider_id', user.id).order('created_at', { ascending: true });
    if (error) setMessage(error.message); else setRows(data || []);
  }
  useEffect(() => { if (role === 'handyman') load(); }, [user.id, role]);

  function startEdit(row) {
    setEditing(row.id);
    setForm({ method_type: row.method_type, provider: row.provider, account_name: row.account_name,
      account_number: row.account_number, bank_branch: row.bank_branch || '' });
    setShow(true); setMessage('');
  }
  function reset() { setForm(EMPTY); setEditing(null); setShow(false); }

  async function save(e) {
    e.preventDefault(); setMessage('');
    if (!form.account_name.trim() || !form.account_number.trim() || !form.provider.trim()) {
      setMessage('Complete the account name, provider and account number.'); return;
    }
    setBusy(true);
    const payload = { provider_id: user.id, method_type: form.method_type, provider: form.provider.trim(),
      account_name: form.account_name.trim(), account_number: form.account_number.trim(),
      bank_branch: form.method_type === 'bank' ? form.bank_branch.trim() || null : null };
    const result = editing
      ? await supabase.from('provider_payout_methods').update(payload).eq('id', editing).eq('provider_id', user.id)
      : await supabase.from('provider_payout_methods').insert(payload);
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    reset(); await load(); setMessage('Payout method saved.');
  }
  async function remove(id) {
    if (!window.confirm('Remove this payout method?')) return;
    const { error } = await supabase.from('provider_payout_methods').delete().eq('id', id).eq('provider_id', user.id);
    setMessage(error ? error.message : 'Payout method removed.'); if (!error) load();
  }

  if (role !== 'handyman') return null;
  return <section className="card">
    <h2>Payout details</h2>
    <p className="mu">Add where Boafoɔ should send your earnings when payout services are enabled. Only you and authorised administrators can view these details.</p>
    {rows.map(row => <div className="payout-row" key={row.id}>
      <div><b>{row.provider}</b><div className="mu">{row.method_type === 'bank' ? 'Bank account' : 'Mobile Money'} · {row.account_name}</div>
      <div className="mu">••••{row.account_number.slice(-4)}</div></div>
      <div className="payout-actions"><button type="button" className="btn alt sm" onClick={() => startEdit(row)}>Edit</button><button type="button" className="btn alt sm" onClick={() => remove(row.id)}>Remove</button></div>
    </div>)}
    {!show && <button type="button" className="btn alt" onClick={() => { setForm(EMPTY); setEditing(null); setShow(true); }}>+ Add payout method</button>}
    {show && <form onSubmit={save}>
      <label>Payment method</label><select value={form.method_type} onChange={e => setForm(f => ({ ...f, method_type: e.target.value, provider: e.target.value === 'bank' ? 'Ghana bank' : 'MTN MoMo' }))}><option value="mobile_money">Mobile Money</option><option value="bank">Bank account</option></select>
      <label>{form.method_type === 'bank' ? 'Bank' : 'Mobile Money network'}</label>
      {form.method_type === 'bank' ? <select value={form.provider} onChange={e => setForm(f => ({ ...f, provider: e.target.value }))}><option>Ghana bank</option><option>GCB Bank</option><option>Ecobank</option><option>Absa Bank Ghana</option><option>Stanbic Bank Ghana</option><option>Fidelity Bank Ghana</option><option>CalBank</option><option>Other bank</option></select> : <select value={form.provider} onChange={e => setForm(f => ({ ...f, provider: e.target.value }))}><option>MTN MoMo</option><option>Telecel Cash</option><option>AT Money</option></select>}
      <label>Account holder name</label><input value={form.account_name} onChange={e => setForm(f => ({ ...f, account_name: e.target.value }))} autoComplete="name" />
      <label>{form.method_type === 'bank' ? 'Account number' : 'Mobile Money number'}</label><input value={form.account_number} onChange={e => setForm(f => ({ ...f, account_number: e.target.value }))} inputMode="numeric" autoComplete="off" />
      {form.method_type === 'bank' && <><label>Branch (optional)</label><input value={form.bank_branch} onChange={e => setForm(f => ({ ...f, bank_branch: e.target.value }))}/></>}
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save payout method'}</button><button type="button" className="btn alt" onClick={reset}>Cancel</button>
    </form>}
    {message && <div className="msg" role="status">{message}</div>}
    <p className="mu">Never share your MoMo PIN, bank password, card PIN or one-time password. Boafoɔ does not request these.</p>
  </section>;
}
