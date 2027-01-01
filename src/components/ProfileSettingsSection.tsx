import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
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
import { ConfirmModal } from './ConfirmModal';
import { FeaturedHighlightsEditor } from './FeaturedHighlightsSection';
import { loadDemoDb, resetDemoDb, saveDemoDb } from '../services/demoStore';
import { buildBackupFilename, parseDemoBackup, serializeDemoBackup } from '../lib/backup';

interface ProfileSettingsSectionProps {
  onSessionsChanged?: () => void;
}

export function ProfileSettingsSection({ onSessionsChanged }: ProfileSettingsSectionProps) {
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
      onSessionsChanged?.();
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
    onSessionsChanged?.();
    setResetConfirmOpen(false);
    showFeedback('ok', 'Données de démo réinitialisées !');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Pseudo */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-xl border border-hairline bg-surface p-5 space-y-3"
      >
        <div>
          <h2 className="font-display text-base font-bold text-ink">Identité</h2>
          <p className="text-xs text-ink-secondary">
            Ce pseudo est affiché dans les classements, le fil d’activité et les bilans partagés.
          </p>
        </div>

        <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Pseudo affiché dans les sessions
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={32}
            className="min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-ink/45 focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving || !name.trim() || name.trim() === profile.display_name}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-4 py-2.5 font-display text-sm font-bold text-canvas transition-colors hover:bg-white disabled:opacity-40 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Enregistrer
          </button>
        </div>

        {feedback && (
          <p
            className={`text-xs ${
              feedback.type === 'ok' ? 'text-sage' : 'text-coral'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>

      {/* Vitrine sur ton profil ami */}
      <FeaturedHighlightsEditor
        profile={profile}
        onSaveHighlights={updateFeaturedHighlights}
      />

      {/* PWA Install & Connectivity Status */}
      <div className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-bold text-ink">Application installable (PWA)</h3>
              {isStandalone && (
                <span className="inline-flex items-center gap-1 rounded-md border border-sage/35 bg-sage-soft px-2 py-0.5 text-[10px] font-semibold text-sage">
                  <CheckCircle2 className="h-3 w-3" />
                  Installée
                </span>
              )}
            </div>
            <p className="text-xs text-ink-secondary">
              Installe RushDéfis sur ton écran d’accueil pour un lancement plein écran ultra-rapide
              pendant vos marathons.
            </p>
          </div>
          {canInstall && (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 font-display text-xs font-bold text-canvas transition-colors hover:bg-white shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Installer
            </button>
          )}
        </div>

        {!isStandalone && !canInstall && isIosSafari && (
          <div className="flex items-start gap-2.5 rounded-lg border border-steel/35 bg-steel-soft px-3.5 py-2.5 text-xs text-ink">
            <Smartphone className="h-4 w-4 shrink-0 text-steel mt-0.5" />
            <span>
              Sur iPhone / iPad : touche <strong>Partager</strong> dans Safari puis{' '}
              <strong>« Sur l’écran d’accueil »</strong> pour installer l’application.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-2">
          <div className="flex items-center gap-2 bg-canvas px-3.5 py-2.5 text-xs text-ink-secondary">
            {isOnline ? (
              <Wifi className="h-4 w-4 text-sage shrink-0" />
            ) : (
              <WifiOff className="h-4 w-4 text-copper shrink-0" />
            )}
            <span>
              Réseau :{' '}
              <strong className={isOnline ? 'text-sage' : 'text-copper'}>
                {isOnline ? 'En ligne' : 'Hors ligne'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2 bg-canvas px-3.5 py-2.5 text-xs text-ink-secondary">
            <ShieldCheck className="h-4 w-4 text-sage shrink-0" />
            {isDemoMode ? (
              <span>
                Mode <strong className="text-copper">Démo locale</strong>
              </span>
            ) : (
              <span>Supabase + Google OAuth</span>
            )}
          </div>
        </div>

        {isDemoMode && (
          <p className="text-[11px] text-ink-muted">
            Renseigne <code className="font-mono-num text-ink-secondary">VITE_SUPABASE_URL</code> et{' '}
            <code className="font-mono-num text-ink-secondary">VITE_SUPABASE_ANON_KEY</code> pour synchroniser en
            temps réel entre plusieurs téléphones.
          </p>
        )}
      </div>

      {/* Sauvegarde locale (Mode Démo) */}
      {isDemoMode && (
        <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3.5">
          <div>
            <h3 className="font-display text-sm font-bold text-ink">Sauvegarde locale (Mode Démo)</h3>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Exporte tes sessions, défis, modèles et photos en fichier JSON ou restaure une
              sauvegarde précédente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportDemoBackup}
              className="inline-flex items-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            >
              <FileDown className="h-4 w-4 text-sage" />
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
              className="inline-flex items-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            >
              <FileUp className="h-4 w-4 text-steel" />
              Importer une sauvegarde
            </button>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {isDemoMode && (
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Réinitialiser les données démo
          </button>
        )}

        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 rounded-lg border border-coral/35 bg-coral-soft px-4 py-2.5 text-sm font-medium text-coral transition-colors hover:bg-coral/20 cursor-pointer"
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
