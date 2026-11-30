'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

function compress(file) {
  return new Promise((resolve, reject) => {
    const image = new Image(); const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas'); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height); URL.revokeObjectURL(url);
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not process photo')), 'image/jpeg', .82);
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read photo')); };
    image.src = url;
  });
}

export default function PortfolioPhotos({ user, role }) {
  const [photos, setPhotos] = useState([]); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  async function load() {
    const { data, error } = await supabase.from('provider_portfolio_photos').select('id,storage_path,caption,created_at').eq('provider_id', user.id).order('created_at', { ascending: false });
    if (error) { setMsg(error.message); return; }
    setPhotos((data || []).map(row => ({ ...row, url: supabase.storage.from('portfolio').getPublicUrl(row.storage_path).data.publicUrl })));
  }
  useEffect(() => { if (role === 'handyman') load(); }, [user.id, role]);
  async function upload(e) {
    const files = Array.from(e.target.files || []); e.target.value = '';
    if (!files.length) return;
    if (photos.length + files.length > 8) { setMsg('You can display up to 8 work photos.'); return; }
    setBusy(true); setMsg('');
    try {
      for (const file of files) {
        if (!file.type.startsWith('image/')) throw new Error('Choose image files only.');
        const blob = await compress(file); const id = crypto.randomUUID(); const path = `${user.id}/${id}.jpg`;
        const { error: upErr } = await supabase.storage.from('portfolio').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '3600' });
        if (upErr) throw upErr;
        const { error: rowErr } = await supabase.from('provider_portfolio_photos').insert({ provider_id: user.id, storage_path: path });
        if (rowErr) { await supabase.storage.from('portfolio').remove([path]); throw rowErr; }
      }
      await load(); setMsg('Work photos uploaded.');
    } catch (err) { setMsg(err.message || 'Upload failed.'); }
    setBusy(false);
  }
  async function remove(photo) {
    if (!window.confirm('Remove this work photo?')) return;
    const { error } = await supabase.from('provider_portfolio_photos').delete().eq('id', photo.id).eq('provider_id', user.id);
    if (error) { setMsg(error.message); return; }
    await supabase.storage.from('portfolio').remove([photo.storage_path]); await load();
  }
  if (role !== 'handyman') return null;
  return <section className="card"><h2>Photos of your work</h2><p className="mu">Show customers examples of completed work. Do not upload photos containing private documents or other people without their permission. Up to 8 photos.</p>
    {!!photos.length && <div className="portfolio-grid">{photos.map(photo => <div key={photo.id} className="portfolio-photo"><img src={photo.url} alt="Example of handyman work"/><button type="button" aria-label="Remove photo" onClick={() => remove(photo)}>×</button></div>)}</div>}
    <label className="btn alt" style={{ display: 'inline-block', cursor: 'pointer' }}>{busy ? 'Uploading…' : '+ Add work photos'}<input type="file" accept="image/*" multiple disabled={busy || photos.length >= 8} onChange={upload} style={{ display: 'none' }}/></label>
    {msg && <div className="msg" role="status">{msg}</div>}
  </section>;
}
