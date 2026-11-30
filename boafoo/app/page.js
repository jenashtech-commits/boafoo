'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import HomeView, { PublicNav } from '@/components/HomeView';
import { supabase } from '@/lib/supabase';

// Public home: anyone can browse services. Signing in is needed to request or offer one.
export default function Home() {
  const router = useRouter();
  useEffect(() => { supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace('/dashboard'); }); }, [router]);
  return (
    <div className="wrap" style={{ paddingBottom: 96 }}>
      <HomeView profile={null} />
      <PublicNav />
    </div>
  );
}
