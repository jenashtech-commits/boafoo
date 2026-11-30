'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import PushToggle from '@/components/PushToggle';
function SettingsView() {
  const [prefs,setPrefs] = useState({sound:true,theme:'system',language:'English'});
  const [saved,setSaved] = useState(false);
  useEffect(()=>{try{const v=JSON.parse(localStorage.getItem('boafoo_preferences')||'{}');setPrefs(p=>({...p,...v}));if(v.theme&&v.theme!=='system')document.documentElement.dataset.theme=v.theme;}catch{ }},[]);
  function update(k,v){setPrefs(p=>({...p,[k]:v}));setSaved(false);}
  function save(){try{localStorage.setItem('boafoo_preferences',JSON.stringify(prefs));setSaved(true);if(prefs.theme!=='system')document.documentElement.dataset.theme=prefs.theme;else delete document.documentElement.dataset.theme;}catch{setSaved(false);}}
  return <><div className="top"><Link href="/dashboard" className="mu">← Dashboard</Link><h2>Settings</h2></div><div className="card"><h2>App preferences</h2><PushToggle /><label className="setting-row"><span>Sound alerts</span><input type="checkbox" checked={prefs.sound} onChange={e=>update('sound',e.target.checked)}/></label><label>Appearance</label><select value={prefs.theme} onChange={e=>update('theme',e.target.value)}><option value="system">Use device setting</option><option value="light">Light</option><option value="dark">Dark</option></select><label>Language</label><select value={prefs.language} onChange={e=>update('language',e.target.value)}><option>English</option></select><button className="btn" onClick={save}>Save settings</button>{saved&&<div className="msg">Preferences saved on this device.</div>}</div><div className="card"><h2>Account</h2><Link href="/profile">Manage profile and payment details →</Link></div></>;
}
export default function Settings(){return <Shell>{p=><SettingsView {...p}/>}</Shell>}
