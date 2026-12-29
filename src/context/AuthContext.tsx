import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { dataService } from '../services/dataService';
import type { Profile } from '../types';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  isDemoMode: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const current = await dataService.getCurrentProfile();
      setProfile(current);
    } catch (err) {
      console.error('Erreur chargement profil:', err);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();

    if (!isSupabaseConfigured || !supabase) {
      const onDemoChange = () => void refreshProfile();
      window.addEventListener('rush-defis-demo-update', onDemoChange);
      return () => window.removeEventListener('rush-defis-demo-update', onDemoChange);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setProfile(null);
        setLoading(false);
      } else {
        void refreshProfile();
      }
    });

    return () => subscription.unsubscribe();
  }, [refreshProfile]);

  const signInWithGoogle = useCallback(async () => {
    await dataService.signInWithGoogle();
    if (!isSupabaseConfigured) {
      await refreshProfile();
    }
  }, [refreshProfile]);

  const signOut = useCallback(async () => {
    await dataService.signOut();
    setProfile(null);
  }, []);

  const updateDisplayName = useCallback(
    async (name: string) => {
      if (!profile) return;
      const updated = await dataService.updateProfile(profile.id, name);
      setProfile(updated);
    },
    [profile],
  );

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        isDemoMode: !isSupabaseConfigured,
        signInWithGoogle,
        signOut,
        refreshProfile,
        updateDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider.');
  return ctx;
}
