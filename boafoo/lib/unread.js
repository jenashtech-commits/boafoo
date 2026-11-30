import { supabase } from './supabase';

const seenKey = (id) => `bf_seen_${id}`;
export const markSeen = (id, ts) => { try { localStorage.setItem(seenKey(id), ts || new Date().toISOString()); } catch (e) {} };
const seen = (id) => { try { return localStorage.getItem(seenKey(id)) || ''; } catch (e) { return ''; } };

// Latest message per booking, flagged "unread" if it came from the other person and you haven't opened the chat since.
export async function latestMessages(uid) {
  const { data } = await supabase.from('messages').select('booking_id,sender_id,body,created_at').order('created_at', { ascending: false }).limit(300);
  const map = {};
  for (const m of data || []) {
    if (map[m.booking_id]) continue;
    const s = seen(m.booking_id);
    map[m.booking_id] = { ...m, unread: m.sender_id !== uid && (!s || new Date(m.created_at) > new Date(s)) };
  }
  return map;
}
