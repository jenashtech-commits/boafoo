'use client';
import { useState } from 'react';
import Avatar from '@/components/Avatar';
import { supabase } from '@/lib/supabase';

// Shrinks the photo in the browser first, so uploads are fast on mobile data.
function resize(file, max = 480) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? res(b) : rej(new Error('Could not process the photo'))), 'image/jpeg', 0.85);
    };
    img.onerror = () => rej(new Error('Could not read that photo'));
    img.src = url;
  });
}

export default function AvatarUpload({ user, profile, reload }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function pick(e) {
    const file = e.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/')) return setMsg('Please choose a photo.');
    setBusy(true); setMsg('');
    try {
      const blob = await resize(file);
      const path = `${user.id}/avatar.jpg`;
      const { error } = await supabase.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
      if (error) throw error;
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      const { error: e2 } = await supabase.from('profiles').update({ avatar_url: `${data.publicUrl}?v=${Date.now()}` }).eq('id', user.id);
      if (e2) throw e2;
      reload();
    } catch (err) { setMsg(err.message || 'Upload failed'); }
    setBusy(false);
  }
  return (
    <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
      <Avatar url={profile.avatar_url} name={profile.full_name} size={72} />
      <div style={{ flex: 1 }}>
        <b>{profile.role === 'handyman' ? 'Your photo' : 'Profile photo'}</b>
        <div className="mu">{profile.role === 'handyman' ? 'A clear face photo builds trust and gets more requests.' : 'Optional.'}</div>
        <label className="btn alt sm" style={{ display: 'inline-block', marginTop: 8, cursor: 'pointer' }}>
          {busy ? 'Uploading…' : profile.avatar_url ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/*" onChange={pick} disabled={busy} style={{ display: 'none' }} />
        </label>
        {msg && <div className="msg">{msg}</div>}
      </div>
    </div>
  );
}
