'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

// For handymen: shows commission waiting to be paid to Boafoɔ.
export default function CommissionBanner() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    supabase.from('bookings').select('id,commission_amount,commission_due_at').eq('commission_status', 'due')
      .order('commission_due_at', { ascending: true }).then(({ data }) => setRows(data || []));
  }, []);
  if (!rows.length) return null;
  const total = rows.reduce((s, r) => s + Number(r.commission_amount || 0), 0);
  const overdue = rows.some((r) => new Date(r.commission_due_at) < new Date());
  return (
    <Link href={`/bookings/${rows[0].id}`} className="card link" style={overdue ? { borderColor: '#d93025' } : null}>
      {overdue ? '⚠️ Overdue commission' : '₵ Commission due'}: GH₵ {total.toFixed(2).replace(/\.00$/, '')} · {rows.length} job{rows.length > 1 ? 's' : ''}
      <div className="mu">{overdue ? 'You are hidden from customers until this is paid.' : 'Pay on time to stay listed.'} Tap to pay →</div>
    </Link>
  );
}
