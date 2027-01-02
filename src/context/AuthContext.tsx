import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CompressedImage } from '../lib/imageCompression';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { dataService } from '../services/dataService';
import type { FeaturedHighlight, Profile } from '../types';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  isDemoMode: boolean;
  isGuest: boolean;
  signInWithGoogle: () => Promise<void>;
  signInAsGuest: (displayName: string) => Promise<void>;
  linkGoogleAccount: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  updateAvatar: (avatar: CompressedImage | string | null) => Promise<void>;
  updateFeaturedHighlights: (highlights: FeaturedHighlight[]) => Promise<void>;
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

  const signInAsGuest = useCallback(async (displayName: string) => {
    const guestProfile = await dataService.signInAsGuest(displayName);
    setProfile(guestProfile);
    setLoading(false);
  }, []);

  const linkGoogleAccount = useCallback(async () => {
    await dataService.linkGoogleAccount();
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
      setProfile({
        ...updated,
        email: updated.email ?? profile.email,
        is_guest: updated.is_guest ?? profile.is_guest,
      });
    },
    [profile],
  );

  const updateAvatar = useCallback(
    async (avatar: CompressedImage | string | null) => {
      if (!profile) return;
      const updated = await dataService.updateAvatar(profile.id, avatar);
      setProfile({
        ...updated,
        email: updated.email ?? profile.email,
        is_guest: updated.is_guest ?? profile.is_guest,
      });
    },
    [profile],
  );

  const updateFeaturedHighlights = useCallback(
    async (highlights: FeaturedHighlight[]) => {
      if (!profile) return;
      const updated = await dataService.updateFeaturedHighlights(profile.id, highlights);
      setProfile({
        ...updated,
        email: updated.email ?? profile.email,
        is_guest: updated.is_guest ?? profile.is_guest,
      });
    },
    [profile],
  );

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        isDemoMode: !isSupabaseConfigured,
        isGuest: Boolean(profile?.is_guest),
        signInWithGoogle,
        signInAsGuest,
        linkGoogleAccount,
        signOut,
        refreshProfile,
        updateDisplayName,
        updateAvatar,
        updateFeaturedHighlights,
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
