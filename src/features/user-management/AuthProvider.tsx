import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { configurationError, supabase } from '../../lib/supabase';

interface AuthState { session: Session | null; ready: boolean; error: string | null }
const AuthContext = createContext<AuthState>({ session: null, ready: false, error: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, ready: !supabase, error: configurationError });
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    let eventVersion = 0;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      eventVersion++;
      if (active) setState({ session, ready: true, error: null });
    });
    const version = eventVersion;
    client.auth.getSession().then(({ data, error }) => {
      if (active && version === eventVersion) setState({ session: error ? null : data.session, ready: true, error: error ? '세션을 복원하지 못했습니다. 다시 로그인해 주세요.' : null });
    }).catch(() => { if (active && version === eventVersion) setState({ session: null, ready: true, error: '세션을 복원하지 못했습니다. 다시 로그인해 주세요.' }); });
    if (Platform.OS !== 'web' && AppState.currentState === 'active') client.auth.startAutoRefresh();
    const appState = Platform.OS !== 'web' ? AppState.addEventListener('change', next => {
      if (next === 'active') client.auth.startAutoRefresh(); else client.auth.stopAutoRefresh();
    }) : null;
    return () => { active = false; subscription.unsubscribe(); appState?.remove(); if (Platform.OS !== 'web') client.auth.stopAutoRefresh(); };
  }, []);
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
