'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { pushNotify } from '@/lib/clientPush';
import { markSeen } from '@/lib/unread';

export default function Chat({ bookingId, user, canSend }) {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const box = useRef(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('messages').select('id,sender_id,body,created_at').eq('booking_id', bookingId).order('created_at');
    setMsgs(data || []);
    if (data?.length) markSeen(bookingId, data[data.length - 1].created_at);
  }, [bookingId]);
  useEffect(() => {
    load();
    const ch = supabase.channel('msgs-' + bookingId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `booking_id=eq.${bookingId}` },
        (p) => { setMsgs((m) => (m.some((x) => x.id === p.new.id) ? m : [...m, p.new])); markSeen(bookingId, p.new.created_at); })
      .subscribe();
    // Backup in case live updates are slow or blocked: re-check every 4 seconds while the chat is open.
    const t = setInterval(load, 4000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [bookingId, load]);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs.length]);

  async function send(e) {
    e.preventDefault();
    const body = text.trim(); if (!body) return;
    setText('');
    const { error } = await supabase.from('messages').insert({ booking_id: bookingId, sender_id: user.id, body });
    if (error) { setText(body); setErr(error.message); } else { setErr(''); pushNotify(bookingId, 'message'); }
  }
  return (
    <div className="card">
      <h2>Chat</h2>
      <div className="chat" ref={box}>
        {msgs.length === 0 && <div className="mu">No messages yet. Say hello 👋</div>}
        {msgs.map((m) => (
          <div key={m.id} className={`bub ${m.sender_id === user.id ? 'me' : ''}`}>{m.body}</div>
        ))}
      </div>
      {canSend ? (
        <form className="row" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" maxLength={2000} />
          <button className="btn">Send</button>
        </form>
      ) : <div className="mu">Chat is closed for this booking.</div>}
      {err && <div className="msg">{err}</div>}
    </div>
  );
}
