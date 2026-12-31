import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  FileUp,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/pwaContextStore';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { FeaturedHighlightsEditor } from '../components/FeaturedHighlightsSection';
import { loadDemoDb, resetDemoDb, saveDemoDb } from '../services/demoStore';
import { buildBackupFilename, parseDemoBackup, serializeDemoBackup } from '../lib/backup';

export function ProfilePage() {
  const {
    profile,
    isDemoMode,
    updateDisplayName,
    updateFeaturedHighlights,
    signOut,
    refreshProfile,
  } = useAuth();
  const { canInstall, isStandalone, isIosSafari, isOnline, promptInstall } = usePwa();

  const [name, setName] = useState(profile?.display_name || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(profile?.display_name || '');
  }, [profile?.display_name]);

  if (!profile) return null;

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateDisplayName(name);
      showFeedback('ok', 'Pseudo mis à jour !');
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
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
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      showFeedback('ok', 'RushDéfis est en cours d’installation !');
    }
  };

  const handleExportDemoBackup = () => {
    try {
      const db = loadDemoDb();
      const json = serializeDemoBackup(db);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = buildBackupFilename();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showFeedback('ok', 'Sauvegarde JSON téléchargée !');
    } catch {
      showFeedback('err', 'Impossible d’exporter la sauvegarde locale.');
    }
  };

  const handleImportDemoBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const imported = parseDemoBackup(raw);
      saveDemoDb(imported);
      await refreshProfile();
      showFeedback(
        'ok',
        `Sauvegarde restaurée (${imported.sessions.length} session${imported.sessions.length > 1 ? 's' : ''}) !`,
      );
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Fichier de sauvegarde invalide.',
      );
    }
  };

  const handleResetDemo = () => {
    resetDemoDb();
    void refreshProfile();
    setResetConfirmOpen(false);
    showFeedback('ok', 'Données de démo réinitialisées !');
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-zinc-100">Mon Profil</h1>
        <p className="text-sm text-zinc-400">
          Gère ton identité RushDéfis, l’installation PWA et tes sauvegardes locales.
        </p>
      </div>

      {/* Identity Card */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-4">
          <Avatar name={profile.display_name} src={profile.avatar_url} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-bold text-zinc-100">
              {profile.display_name}
            </h2>
            {profile.email && <p className="truncate text-xs text-zinc-400">{profile.email}</p>}
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1 text-xs font-mono-num text-emerald-400 hover:border-zinc-700 cursor-pointer"
            >
              {profile.friend_code}
              {copied ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-500" />
              )}
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSave(e)}
          className="mt-5 space-y-3 border-t border-zinc-800/80 pt-5"
        >
          <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Pseudo affiché dans les sessions
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || !name.trim() || name.trim() === profile.display_name}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              Enregistrer
            </button>
          </div>
          {feedback && (
            <p
              className={`text-xs ${
                feedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </form>
      </div>

      {/* Vitrine sur ton profil ami */}
      <FeaturedHighlightsEditor
        profile={profile}
        onSaveHighlights={updateFeaturedHighlights}
      />

      {/* PWA Install & Connectivity Status */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-zinc-100">Application installable (PWA)</h3>
              {isStandalone && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Installée
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              Installe RushDéfis sur ton écran d’accueil pour un lancement plein écran ultra-rapide
              pendant vos marathons.
            </p>
          </div>
          {canInstall && (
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

        {!isStandalone && !canInstall && isIosSafari && (
          <div className="flex items-start gap-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-200">
            <Smartphone className="h-4 w-4 shrink-0 text-indigo-300 mt-0.5" />
            <span>
              Sur iPhone / iPad : touche <strong>Partager</strong> dans Safari puis{' '}
              <strong>« Sur l’écran d’accueil »</strong> pour installer l’application.
            </span>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs text-zinc-400">
            {isOnline ? (
              <Wifi className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
            )}
            <span>
              Réseau :{' '}
              <strong className={isOnline ? 'text-emerald-300' : 'text-amber-300'}>
                {isOnline ? 'En ligne' : 'Hors ligne'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs text-zinc-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            {isDemoMode ? (
              <span>
                Mode <strong className="text-amber-300">Démo locale</strong>
              </span>
            ) : (
              <span>Supabase + Google OAuth</span>
            )}
          </div>
        </div>

        {isDemoMode && (
          <p className="text-[11px] text-zinc-500">
            Renseigne <code className="text-zinc-300">VITE_SUPABASE_URL</code> et{' '}
            <code className="text-zinc-300">VITE_SUPABASE_ANON_KEY</code> pour synchroniser en
            temps réel entre plusieurs téléphones.
          </p>
        )}
      </div>

      {/* Sauvegarde locale (Mode Démo) */}
      {isDemoMode && (
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-3.5">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Sauvegarde locale (Mode Démo)</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Exporte tes sessions, défis, modèles et photos en fichier JSON ou restaure une
              sauvegarde précédente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportDemoBackup}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
            >
              <FileDown className="h-4 w-4 text-emerald-400" />
              Exporter (.json)
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportDemoBackup(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-indigo-500/40 hover:text-indigo-300 cursor-pointer"
            >
              <FileUp className="h-4 w-4 text-indigo-400" />
              Importer une sauvegarde
            </button>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isDemoMode && (
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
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

      <ConfirmModal
        open={resetConfirmOpen}
        title="Réinitialiser les données démo ?"
        description="Toutes les sessions, progressions et modèles créés en local seront remplacés par les données d’exemple initiales."
        confirmLabel="Réinitialiser"
        variant="danger"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
      />
    </div>
  );
}
