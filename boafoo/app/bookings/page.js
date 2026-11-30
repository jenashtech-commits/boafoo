'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import { supabase } from '@/lib/supabase';
import { latestMessages } from '@/lib/unread';
import { stage } from '@/lib/stage';

function List({ user, profile }) {
  const isAdmin = profile.role === 'admin';
  const [rows, setRows] = useState(null);
  const [names, setNames] = useState({});
  const [last, setLast] = useState({});
  const load = useCallback(async () => {
    const { data } = await supabase.from('bookings')
      .select('id,status,description,created_at,customer_id,provider_id,customer_confirmed_at,payment_method,payment_amount,customer_paid_at,provider_amount,provider_received_at,payment_disputed,commission_status,category:categories(name)')
      .order('created_at', { ascending: false });
    const list = data || [];
    const ids = [...new Set(list.flatMap((r) => [r.customer_id, r.provider_id]))];
    if (ids.length) {
      const { data: ps } = await supabase.from(isAdmin ? 'profiles' : 'public_profiles').select('id,full_name').in('id', ids);
      setNames(Object.fromEntries((ps || []).map((p) => [p.id, p.full_name])));
    }
    setRows(list);
    setLast(await latestMessages(user.id));
  }, [user.id, isAdmin]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  if (!rows) return <div className="mu">Loading…</div>;
  return (<>
    <h2>{profile.role === 'handyman' ? 'Job requests' : 'My bookings'}</h2>
    {rows.length === 0 && <div className="mu">Nothing here yet.</div>}
    {rows.map((b) => {
      const m = last[b.id];
      const who = isAdmin ? `${names[b.customer_id] || '?'} → ${names[b.provider_id] || '?'}` : names[profile.role === 'handyman' ? b.customer_id : b.provider_id];
      return (
        <Link key={b.id} href={`/bookings/${b.id}`} className="card link">
          {b.category?.name || 'Job'} · {who}
          <span className="badge">{stage(b, profile.role)}</span>
          {b.payment_method === 'cash' && <span className="badge" style={b.payment_disputed ? { background: '#d93025' } : null}>{b.payment_disputed ? 'Payment disputed' : b.provider_received_at ? 'Cash confirmed' : b.customer_paid_at ? 'Awaiting handyman' : 'Cash payment pending'}</span>}
          {b.payment_amount != null && <div className="mu">Cash declared: GH₵ {Number(b.payment_amount).toFixed(2)}{b.provider_amount != null ? ` · Received: GH₵ ${Number(b.provider_amount).toFixed(2)}` : ''}</div>}
          {m?.unread && <span className="badge" style={{ background: '#d93025' }}>New message</span>}
          <div className="mu">{b.description}</div>
          {m && <div className="mu" style={m.unread ? { color: 'var(--tx)', fontWeight: 700 } : null}>💬 {m.sender_id === user.id ? 'You: ' : ''}{m.body.slice(0, 70)}</div>}
        </Link>
      );
    })}
  </>);
}
export default function Bookings() { return <Shell>{(p) => <List {...p} />}</Shell>; }
