import { useEffect, useState } from 'react';
import { Check, Copy, Download, LogOut, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { resetDemoDb } from '../services/demoStore';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function ProfilePage() {
  const { profile, isDemoMode, updateDisplayName, signOut, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.display_name || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    setName(profile?.display_name || '');
  }, [profile?.display_name]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await updateDisplayName(name);
      setSavedMsg('Pseudo mis à jour !');
      setTimeout(() => setSavedMsg(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.friend_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const handleResetDemo = () => {
    resetDemoDb();
    void refreshProfile();
    setSavedMsg('Données de démo réinitialisées !');
    setTimeout(() => setSavedMsg(null), 2500);
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-zinc-100">Mon Profil</h1>
        <p className="text-sm text-zinc-400">Gère ton identité RushDéfis et l’installation PWA.</p>
      </div>

      {/* Identity Card */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-4">
          <Avatar name={profile.display_name} src={profile.avatar_url} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-bold text-zinc-100">{profile.display_name}</h2>
            {profile.email && <p className="truncate text-xs text-zinc-400">{profile.email}</p>}
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1 text-xs font-mono-num text-emerald-400 hover:border-zinc-700 cursor-pointer"
            >
              {profile.friend_code}
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 text-zinc-500" />}
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-3 border-t border-zinc-800/80 pt-5">
          <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Pseudo affiché dans les sessions
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || !name.trim() || name.trim() === profile.display_name}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              Enregistrer
            </button>
          </div>
          {savedMsg && <p className="text-xs text-emerald-400">{savedMsg}</p>}
        </form>
      </div>

      {/* PWA Install & Status */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Application installable (PWA)</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Installe RushDéfis sur ton écran d’accueil pour un lancement plein écran ultra-rapide pendant vos 10h.
            </p>
          </div>
          {installPrompt && (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400 shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Installer
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs text-zinc-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          {isDemoMode ? (
            <span>
              Mode <strong className="text-amber-300">Démo locale</strong> actif. Renseigne{' '}
              <code className="text-zinc-200">VITE_SUPABASE_URL</code> et{' '}
              <code className="text-zinc-200">VITE_SUPABASE_ANON_KEY</code> pour passer en production Google Auth.
            </span>
          ) : (
            <span>Connecté en production sur Supabase + Google OAuth 2.0.</span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isDemoMode && (
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Réinitialiser les données démo
          </button>
        )}

        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
