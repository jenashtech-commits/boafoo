'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/lib/useAuth';
import { supabase } from '@/lib/supabase';
import Onboarding from '@/components/Onboarding';
import { latestMessages } from '@/lib/unread';

// Wraps signed-in pages: sends visitors to /login (and back afterwards), handles first-login setup,
// passes {user, profile, reload} to children. `bare` hides the top bar (the home screen has its own).
export default function Shell({ children, bare = false }) {
  const { user, profile, ploaded, perror, reload } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const logout = async () => { await supabase.auth.signOut(); router.replace('/'); };
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    let dead = false;
    const run = async () => { const m = await latestMessages(user.id); if (!dead) setUnread(Object.values(m).filter((x) => x.unread).length); };
    run();
    const t = setInterval(run, 10000);
    return () => { dead = true; clearInterval(t); };
  }, [user, path]);
  useEffect(() => {
    if (user === null) router.replace('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search));
  }, [user, router]);
  // Handymen must complete ID verification before anything else.
  const needKyc = !!profile && profile.role === 'handyman' && (profile.kyc_status === 'none' || profile.kyc_status === 'rejected') && !['/verify-identity', '/profile', '/settings', '/provider-setup'].includes(path);
  useEffect(() => { if (needKyc) router.replace('/verify-identity'); }, [needKyc, router]);

  if (user && ploaded && !profile) return (
    <div className="wrap"><div className="card"><h2>We couldn’t load your profile</h2>
      <div className="mu">You’re logged in, but your profile couldn’t be found. Try again, or log out and back in.</div>
      {perror && <div className="msg">Details: {perror}</div>}
      <button className="btn" onClick={reload}>Try again</button>
      <button className="btn alt" onClick={logout}>Log out</button></div></div>
  );
  if (!user || !profile) return <div className="wrap mu">Loading…</div>;
  if (profile.is_active === false) return (
    <div className="wrap"><div className="card"><h2>Account suspended</h2><div className="mu">Please contact Boafoɔ support.</div>
      <button className="btn alt" onClick={logout}>Log out</button></div></div>
  );
  if (profile.role_set === false) return <Onboarding profile={profile} reload={reload} />;
  if (needKyc) return <div className="wrap mu">Loading…</div>;

  const tabs = [['/dashboard', '🏠', 'Home'], ['/bookings', '📋', 'Bookings'], ...(profile.role === 'admin' ? [['/admin', '🛠', 'Admin']] : []), ['/profile', '👤', 'Profile']];
  return (
    <div className="wrap" style={{ paddingBottom: 96 }}>
      {!bare && (
        <header className="top">
          <Link href="/dashboard" className="brand"><img src="/icons/icon-192.png" alt="" width="36" height="36" />Boafoɔ</Link>
          <button className="btn alt sm" onClick={logout}>Log out</button>
        </header>
      )}
      {children({ user, profile, reload })}
      <nav className="nav">
        {tabs.map(([href, ic, label]) => (
          <Link key={href} href={href} className={path === href || (href !== '/dashboard' && path.startsWith(href)) ? 'on' : ''}><span>{ic}</span>{label}{href === '/bookings' && unread > 0 && <i className="dot">{unread}</i>}</Link>
        ))}
      </nav>
    </div>
  );
}
