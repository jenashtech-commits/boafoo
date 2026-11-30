'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function ReviewForm({ booking, user, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!rating) return setMsg('Tap a star rating.');
    setBusy(true); setMsg('');
    const { data, error } = await supabase.from('reviews')
      .insert({ booking_id: booking.id, reviewer_id: user.id, provider_id: booking.provider_id, rating, comment: comment.trim() || null })
      .select().single();
    setBusy(false);
    if (error) setMsg(error.message); else onDone(data);
  }
  return (
    <div className="card">
      <h2>Rate this handyman</h2>
      <div className="stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className={n <= rating ? 'on' : ''} onClick={() => setRating(n)} aria-label={`${n} stars`}>★</button>
        ))}
      </div>
      <label>Tell others how it went (optional)</label>
      <textarea rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
      <button className="btn" disabled={busy} onClick={submit}>Submit review</button>
      {msg && <div className="msg">{msg}</div>}
    </div>
  );
}
