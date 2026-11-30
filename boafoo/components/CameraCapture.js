'use client';
import { useEffect, useRef, useState } from 'react';

// Live camera only (no gallery uploads), so the photo is taken right now.
export default function CameraCapture({ facing = 'environment', overlay = 'card', tip, onCapture, onCancel }) {
  const v = useRef(null);
  const stream = useRef(null);
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
        if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        v.current.srcObject = s; await v.current.play(); setReady(true);
      } catch (e) { setErr('We couldn’t open your camera. Allow camera access for this site in your browser settings, then try again.'); }
    })();
    return () => { dead = true; stream.current?.getTracks().forEach((t) => t.stop()); };
  }, [facing]);

  function snap() {
    const el = v.current;
    const s = Math.min(1, 1280 / Math.max(el.videoWidth, el.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(el.videoWidth * s); c.height = Math.round(el.videoHeight * s);
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    c.toBlob((b) => b && onCapture(b, c.toDataURL('image/jpeg', 0.6)), 'image/jpeg', 0.85);
  }
  return (
    <div className="cam">
      <video ref={v} playsInline muted style={{ transform: facing === 'user' ? 'scaleX(-1)' : 'none' }} />
      {ready && <div className={`frame ${overlay}`} />}
      <div className="tip">{err || tip}</div>
      <div className="ctl">
        <button className="btn alt" style={{ margin: 0, color: '#fff' }} onClick={onCancel}>Cancel</button>
        <button className="btn" style={{ margin: 0 }} disabled={!ready} onClick={snap}>Take photo</button>
      </div>
    </div>
  );
}
