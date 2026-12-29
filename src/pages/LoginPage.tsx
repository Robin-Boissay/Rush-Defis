import { useState } from 'react';
import { BarChart3, Camera, Clock, ShieldCheck, Users, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { signInWithGoogle, isDemoMode } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shadow-lg shadow-emerald-500/10">
            <Zap className="h-7 w-7 fill-emerald-400/20" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-zinc-100">
            Rush<span className="text-emerald-400">Défis</span>
          </h1>
          <p className="mt-2 text-sm text-zinc-400 max-w-sm">
            Un chrono, une liste de défis sport & gaming, tes amis en direct et toutes vos stats sauvegardées.
          </p>
        </div>

        {/* Card */}
        <div className="mt-7 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-6 backdrop-blur-sm">
          <div className="grid grid-cols-2 gap-3 text-xs text-zinc-300">
            <div className="flex items-center gap-2 rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
              <Clock className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Chrono & séries live</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
              <Users className="h-4 w-4 text-indigo-400 shrink-0" />
              <span>Coop & Compétitif</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
              <Camera className="h-4 w-4 text-amber-400 shrink-0" />
              <span>1 photo/h & galerie</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
              <BarChart3 className="h-4 w-4 text-sky-400 shrink-0" />
              <span>Stats & records</span>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleLogin()}
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-zinc-100 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-white active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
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
            {busy
              ? 'Connexion en cours...'
              : isDemoMode
                ? 'Entrer en mode Démo (sans compte)'
                : 'Continuer avec Google'}
          </button>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              {isDemoMode
                ? 'Supabase non configuré : données stockées localement pour tester.'
                : 'Accès sécurisé via Google OAuth 2.0'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
