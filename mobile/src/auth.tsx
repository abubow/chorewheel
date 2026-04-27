import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getToken, setToken } from './api';

export type Me = {
  user: { id: number; name: string; rotation_idx: number; push_token?: string | null };
  vacations: { id: number; start: string; end: string }[];
};

type AuthCtx = {
  me: Me | null;
  loading: boolean;
  needsSetup: boolean;
  refresh: () => Promise<void>;
  signIn: (userId: number, pin: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const status = await api<{ initialised: boolean }>('/admin/status', { authed: false });
      if (!status.initialised) {
        setNeedsSetup(true);
        setMe(null);
        return;
      }
      setNeedsSetup(false);
      const t = await getToken();
      if (!t) { setMe(null); return; }
      try {
        const m = await api<Me>('/auth/me');
        setMe(m);
      } catch {
        await setToken(null);
        setMe(null);
      }
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const signIn = useCallback(async (userId: number, pin: string) => {
    const r = await api<{ token: string }>('/auth/login', {
      method: 'POST', body: { userId, pin }, authed: false,
    });
    await setToken(r.token);
    await refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    await setToken(null);
    setMe(null);
  }, []);

  return (
    <Ctx.Provider value={{ me, loading, needsSetup, refresh, signIn, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used within AuthProvider');
  return v;
}
