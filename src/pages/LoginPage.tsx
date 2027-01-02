import { useState, type FormEvent } from 'react';
import { BarChart3, Camera, Clock, ShieldCheck, UserRound, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { signInWithGoogle, signInAsGuest, isDemoMode } = useAuth();
  const [busyMode, setBusyMode] = useState<'google' | 'guest' | null>(null);
  const [guestName, setGuestName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const isBusy = busyMode !== null;

  const handleLogin = async () => {
    setBusyMode('google');
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleGuestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = guestName.trim();
    if (!clean) {
      setError('Entre un pseudo pour continuer en invité.');
      return;
    }
    setBusyMode('guest');
    setError(null);
    try {
      await signInAsGuest(clean);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de démarrer en mode invité.');
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-canvas px-4 py-10 text-ink">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-ink font-display text-xl font-extrabold tracking-tighter text-canvas">
            R
          </div>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink">
            RushDéfis<span className="text-copper">.</span>
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-secondary">
            Un chrono, une liste de défis sport & gaming, tes amis en direct et toutes vos stats sauvegardées.
          </p>
        </div>

        {/* Card */}
        <div className="mt-8 rounded-xl border border-hairline bg-surface p-6">
          <div className="divide-y divide-hairline border-y border-hairline text-xs text-ink">
            <div className="flex items-center gap-3 py-2.5">
              <Clock className="h-4 w-4 text-sage shrink-0" />
              <span>Chrono & séries live</span>
            </div>
            <div className="flex items-center gap-3 py-2.5">
              <Users className="h-4 w-4 text-steel shrink-0" />
              <span>Coop & Compétitif</span>
            </div>
            <div className="flex items-center gap-3 py-2.5">
              <Camera className="h-4 w-4 text-copper shrink-0" />
              <span>1 photo/h & galerie</span>
            </div>
            <div className="flex items-center gap-3 py-2.5">
              <BarChart3 className="h-4 w-4 text-ink-secondary shrink-0" />
              <span>Stats & records</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-coral/35 bg-coral-soft px-3.5 py-2.5 text-xs text-coral"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleLogin()}
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg bg-ink px-4 py-3 font-display text-sm font-bold text-canvas hover:bg-white active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            {busyMode === 'google'
              ? 'Connexion en cours...'
              : isDemoMode
                ? 'Entrer en mode Démo (compte Alex)'
                : 'Continuer avec Google'}
          </button>

          {/* Séparateur discret */}
          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-hairline" />
            <span className="font-mono-num text-[11px] uppercase tracking-[0.12em] text-ink-muted">
              ou sans compte
            </span>
            <div className="h-px flex-1 bg-hairline" />
          </div>

          {/* Mini-formulaire Mode Invité */}
          <form onSubmit={(e) => void handleGuestSubmit(e)} className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="guest-display-name"
                className="font-display text-xs font-bold text-ink"
              >
                Continuer en invité (2 sec)
              </label>
              <span className="text-[11px] text-ink-muted">Évolutif vers Google</span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="guest-display-name"
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={32}
                placeholder="Ton pseudo (ex: Lucas)"
                autoComplete="nickname"
                disabled={isBusy}
                className="min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isBusy || !guestName.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-surface-elevated px-4 py-2.5 font-display text-sm font-bold text-ink transition-colors hover:bg-surface-hover active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                <UserRound className="h-4 w-4 text-copper shrink-0" />
                {busyMode === 'guest' ? 'Entrée...' : 'Entrer'}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Rejoins une session immédiatement sans inscription. Tu pourras lier ton compte Google
              plus tard dans les paramètres.
            </p>
          </form>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-sage shrink-0" />
            <span>
              {isDemoMode
                ? 'Supabase non configuré : données stockées localement pour tester.'
                : 'Accès sécurisé via Google OAuth 2.0 ou session invité'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
