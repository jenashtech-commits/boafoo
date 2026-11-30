'use client';
import { useEffect, useState, useCallback } from 'react';
import { supabase } from './supabase';

export function useAuth() {
  const [user, setUser] = useState(undefined); // undefined = loading, null = signed out
  const [profile, setProfile] = useState(null);
  const [perror, setPerror] = useState(null);
  const [ploaded, setPloaded] = useState(false); // true once a profile lookup has finished
  const load = useCallback(async (u) => {
    if (!u) { setProfile(null); setPloaded(false); return; }
    setPloaded(false);
    const { data, error } = await supabase.from('profiles').select('*').eq('id', u.id).single();
    setPerror(error ? `${error.message}${error.code ? ' [' + error.code + ']' : ''}` : null);
    setProfile(data); setPloaded(true);
  }, []);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user ?? null; setUser(u); load(u);
    });
    const { data: l } = supabase.auth.onAuthStateChange((_e, s) => {
      const u = s?.user ?? null; setUser(u); load(u);
    });
    return () => l.subscription.unsubscribe();
  }, [load]);
  return { user, profile, ploaded, perror, reload: () => load(user) };
}
