import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Camera,
  CheckCircle2,
  Download,
  FileDown,
  FileUp,
  Link2,
  LogOut,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/pwaContextStore';
import { Avatar } from './Avatar';
import { ConfirmModal } from './ConfirmModal';
import { FeaturedHighlightsEditor } from './FeaturedHighlightsSection';
import { loadDemoDb, resetDemoDb, saveDemoDb } from '../services/demoStore';
import { buildBackupFilename, parseDemoBackup, serializeDemoBackup } from '../lib/backup';
import { compressPhoto } from '../lib/imageCompression';
import {
  getPushStatus,
  sendTestPushNotification,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  type WebPushStatus,
} from '../lib/pushNotifications';
import { useTheme, type ThemePreference } from '../lib/theme';
import type { AvatarMonogramToken } from '../types';

interface ProfileSettingsSectionProps {
  onSessionsChanged?: () => void;
}

const MONOGRAM_CHOICES: {
  token: AvatarMonogramToken;
  label: string;
  dotClass: string;
}[] = [
  {
    token: 'monogram:ink',
    label: 'Ardoise',
    dotClass: 'bg-surface-elevated border-hairline-strong',
  },
  {
    token: 'monogram:copper',
    label: 'Cuivre',
    dotClass: 'bg-copper border-copper/50',
  },
  {
    token: 'monogram:sage',
    label: 'Sauge',
    dotClass: 'bg-sage border-sage/50',
  },
  {
    token: 'monogram:steel',
    label: 'Acier',
    dotClass: 'bg-steel border-steel/50',
  },
  {
    token: 'monogram:coral',
    label: 'Corail',
    dotClass: 'bg-coral border-coral/50',
  },
];

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Moon;
}[] = [
  { value: 'dark', label: 'Nocturne', icon: Moon },
  { value: 'light', label: 'Plein Soleil', icon: Sun },
  { value: 'system', label: 'Système', icon: Monitor },
];

export function ProfileSettingsSection({ onSessionsChanged }: ProfileSettingsSectionProps) {
  const {
    profile,
    isDemoMode,
    isGuest,
    updateDisplayName,
    updateAvatar,
    updateFeaturedHighlights,
    linkGoogleAccount,
    signOut,
    refreshProfile,
  } = useAuth();
  const { canInstall, isStandalone, isIosSafari, isOnline, promptInstall } = usePwa();
  const { preference, resolved, setPreference } = useTheme();

  const [name, setName] = useState(profile?.display_name || '');
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState<WebPushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTesting, setPushTesting] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(profile?.display_name || '');
  }, [profile?.display_name]);

  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    void getPushStatus(profile.id).then((status) => {
      if (active) setPushStatus(status);
    });
    return () => {
      active = false;
    };
  }, [profile?.id]);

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

  const handleLinkGoogle = async () => {
    setLinkingGoogle(true);
    setFeedback(null);
    try {
      await linkGoogleAccount();
      if (isDemoMode) {
        showFeedback('ok', 'Compte Google lié ! Tes stats sont maintenant sécurisées.');
      }
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Impossible de lier ton compte Google.',
      );
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarBusy(true);
    setFeedback(null);
    try {
      const compressed = await compressPhoto(file, 512, 0.82);
      await updateAvatar(compressed);
      showFeedback('ok', `Photo d’avatar mise à jour (${compressed.sizeKb} Ko) !`);
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Impossible de mettre à jour l’avatar.',
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSelectMonogram = async (token: AvatarMonogramToken) => {
    if (avatarBusy) return;
    setAvatarBusy(true);
    setFeedback(null);
    try {
      await updateAvatar(token);
      showFeedback('ok', 'Monogramme mis à jour !');
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Impossible de modifier le monogramme.',
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleResetAvatar = async () => {
    if (avatarBusy) return;
    setAvatarBusy(true);
    setFeedback(null);
    try {
      await updateAvatar(null);
      showFeedback('ok', 'Avatar réinitialisé.');
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Impossible de réinitialiser l’avatar.',
      );
    } finally {
      setAvatarBusy(false);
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
      showFeedback('err', err instanceof Error ? err.message : 'Fichier de sauvegarde invalide.');
    }
  };

  const handleResetDemo = () => {
    resetDemoDb();
    void refreshProfile();
    onSessionsChanged?.();
    setResetConfirmOpen(false);
    showFeedback('ok', 'Données de démo réinitialisées !');
  };

  const showPushFeedback = (type: 'ok' | 'err', text: string) => {
    setPushFeedback({ type, text });
    setTimeout(() => {
      setPushFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const handleToggleWebPush = async () => {
    if (pushBusy || !pushStatus) return;
    setPushBusy(true);
    setPushFeedback(null);
    try {
      if (pushStatus.subscribed) {
        const next = await unsubscribeFromWebPush(profile.id);
        setPushStatus(next);
        showPushFeedback('ok', 'Notifications push désactivées.');
      } else {
        const next = await subscribeToWebPush(profile.id);
        setPushStatus(next);
        showPushFeedback(
          'ok',
          isDemoMode
            ? 'Notifications push activées en Mode Démo local.'
            : 'Notifications push activées sur cet appareil !',
        );
      }
    } catch (err) {
      const refreshed = await getPushStatus(profile.id);
      setPushStatus(refreshed);
      showPushFeedback(
        'err',
        err instanceof Error
          ? err.message
          : 'Impossible de modifier l’abonnement aux notifications push.',
      );
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestWebPush = async () => {
    if (pushTesting) return;
    setPushTesting(true);
    setPushFeedback(null);
    try {
      const outcome = await sendTestPushNotification();
      if (outcome === 'shown') {
        showPushFeedback('ok', 'Notification de test envoyée !');
      } else {
        showPushFeedback(
          'ok',
          isDemoMode
            ? 'Test simulé en Mode Démo local (autorise les notifications navigateur pour un aperçu système).'
            : 'Test enregistré. Autorise les notifications dans ton navigateur pour afficher la bannière système.',
        );
      }
    } catch {
      showPushFeedback('err', 'Impossible d’envoyer la notification de test.');
    } finally {
      setPushTesting(false);
    }
  };

  const pushStateMeta = (() => {
    if (!pushStatus) {
      return {
        label: 'Vérification...',
        toneClass: 'border-hairline bg-canvas text-ink-muted',
        canToggle: false,
      };
    }
    if (isDemoMode) {
      return pushStatus.subscribed
        ? {
            label: 'Activées',
            toneClass: 'border-sage/35 bg-sage-soft text-sage',
            canToggle: true,
          }
        : {
            label: 'Mode Démo local',
            toneClass: 'border-copper/35 bg-copper-soft text-copper',
            canToggle: true,
          };
    }
    if (!pushStatus.supported) {
      return {
        label: 'Non supporté sur ce navigateur',
        toneClass: 'border-hairline bg-canvas text-ink-muted',
        canToggle: false,
      };
    }
    if (!pushStatus.configured) {
      return {
        label: 'Non configuré (clé VAPID manquante)',
        toneClass: 'border-copper/35 bg-copper-soft text-copper',
        canToggle: false,
      };
    }
    if (pushStatus.permission === 'denied') {
      return {
        label: 'Permission bloquée',
        toneClass: 'border-coral/35 bg-coral-soft text-coral',
        canToggle: false,
      };
    }
    if (pushStatus.subscribed) {
      return {
        label: 'Activées',
        toneClass: 'border-sage/35 bg-sage-soft text-sage',
        canToggle: true,
      };
    }
    return {
      label: 'Désactivées',
      toneClass: 'border-hairline bg-canvas text-ink-muted',
      canToggle: true,
    };
  })();

  const previewName = name.trim() || profile.display_name;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Encart Compte Invité -> Upgrade vers Google */}
      {isGuest && (
        <div className="rounded-xl border border-copper/45 bg-copper-soft p-5 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-md border border-copper/35 bg-canvas/50 px-2 py-0.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-copper">
                Session invité active
              </div>
              <h2 className="font-display text-base font-bold text-ink">
                Compte invité — Lie ton compte Google
              </h2>
              <p className="text-xs leading-relaxed text-ink-secondary">
                Sécurise tes sessions, ton palmarès et tes trophées en associant un compte Google
                sans rien perdre de ta progression actuelle.
              </p>
            </div>

            <button
              type="button"
              disabled={linkingGoogle}
              onClick={() => void handleLinkGoogle()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 font-display text-xs font-bold text-canvas transition-colors hover:bg-white disabled:opacity-60 cursor-pointer"
            >
              <Link2 className="h-4 w-4 shrink-0" />
              {linkingGoogle ? 'Redirection...' : 'Lier mon compte Google'}
            </button>
          </div>
        </div>
      )}

      {/* Identité : Pseudo + Avatar */}
      <div className="rounded-xl border border-hairline bg-surface p-5 space-y-5">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-ink">Identité</h2>
            <p className="text-xs text-ink-secondary">
              Ce pseudo et cet avatar sont affichés dans les classements, le fil d’activité et les
              bilans partagés.
            </p>
          </div>

          <label
            htmlFor="settings-display-name"
            className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted"
          >
            Pseudo affiché dans les sessions
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="settings-display-name"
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
        </form>

        {/* Avatar */}
        <div className="border-t border-hairline pt-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Avatar
            </span>
            {profile.avatar_url && (
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => void handleResetAvatar()}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary transition-colors hover:text-coral disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Réinitialiser
              </button>
            )}
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <Avatar name={previewName} src={profile.avatar_url} size="lg" />
              <div className="space-y-1">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/webp,image/jpeg,image/png"
                  onChange={(e) => void handleAvatarFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-copper" />
                  {avatarBusy ? 'Mise à jour...' : 'Choisir une photo'}
                </button>
                <p className="text-[11px] text-ink-muted">
                  Compressée automatiquement (WebP / JPEG).
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-ink-secondary">Ou choisis un monogramme couleur :</p>
            <div className="flex flex-wrap gap-2">
              {MONOGRAM_CHOICES.map((opt) => {
                const selected = profile.avatar_url === opt.token;
                return (
                  <button
                    key={opt.token}
                    type="button"
                    disabled={avatarBusy}
                    aria-pressed={selected}
                    onClick={() => void handleSelectMonogram(opt.token)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                      selected
                        ? 'border-ink bg-surface-elevated text-ink'
                        : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
                    }`}
                  >
                    <span
                      className={`h-3 w-3 rounded-full border ${opt.dotClass}`}
                      aria-hidden="true"
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {feedback && (
          <p
            role="status"
            className={`text-xs ${feedback.type === 'ok' ? 'text-sage' : 'text-coral'}`}
          >
            {feedback.text}
          </p>
        )}
      </div>

      {/* Apparence (Thème) */}
      <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-ink">Apparence</h3>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Adapte le contraste pour tes soirées Nocturne ou en plein soleil.
            </p>
          </div>
          {preference === 'system' && (
            <span className="shrink-0 rounded-md border border-hairline bg-canvas px-2 py-0.5 font-mono-num text-[10px] text-ink-muted">
              Actif : {resolved === 'dark' ? 'Nocturne' : 'Plein Soleil'}
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="Choix du thème d’apparence"
          className="grid grid-cols-3 gap-1 rounded-lg border border-hairline bg-canvas p-1"
        >
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = preference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setPreference(opt.value)}
                className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md px-1.5 sm:px-2.5 py-2 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-ink text-canvas'
                    : 'text-ink-secondary hover:bg-surface-elevated hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Vitrine sur ton profil ami */}
      <FeaturedHighlightsEditor profile={profile} onSaveHighlights={updateFeaturedHighlights} />

      {/* PWA Install & Connectivity Status */}
      <div className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-bold text-ink">
                Application installable (PWA)
              </h3>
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
                Mode{' '}
                <strong className="text-copper">{isGuest ? 'Démo invité' : 'Démo locale'}</strong>
              </span>
            ) : isGuest ? (
              <span>Compte invité (Supabase)</span>
            ) : (
              <span>Supabase + Google OAuth</span>
            )}
          </div>
        </div>

        {isDemoMode && (
          <p className="text-[11px] text-ink-muted">
            Renseigne <code className="font-mono-num text-ink-secondary">VITE_SUPABASE_URL</code> et{' '}
            <code className="font-mono-num text-ink-secondary">VITE_SUPABASE_ANON_KEY</code> pour
            synchroniser en temps réel entre plusieurs téléphones.
          </p>
        )}
      </div>

      {/* Notifications Push (arrière-plan) */}
      <div className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-bold text-ink">
                Notifications Push (arrière-plan)
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${pushStateMeta.toneClass}`}
              >
                {pushStatus?.subscribed ? (
                  <BellRing className="h-3 w-3 shrink-0" />
                ) : pushStatus?.permission === 'denied' && !isDemoMode ? (
                  <BellOff className="h-3 w-3 shrink-0" />
                ) : (
                  <Bell className="h-3 w-3 shrink-0" />
                )}
                {pushStateMeta.label}
              </span>
              {isDemoMode && pushStatus?.subscribed && (
                <span className="inline-flex items-center rounded-md border border-copper/35 bg-copper-soft px-2 py-0.5 text-[10px] font-semibold text-copper">
                  Mode Démo local
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Reçois une alerte même quand l’application est fermée : invitations de session,
              créneaux photo et avancées décisives de tes amis.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(pushStatus?.subscribed)}
            aria-label={
              pushStatus?.subscribed
                ? 'Désactiver les notifications push en arrière-plan'
                : 'Activer les notifications push en arrière-plan'
            }
            disabled={!pushStateMeta.canToggle || pushBusy}
            onClick={() => void handleToggleWebPush()}
            className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border px-3.5 py-2 font-display text-xs font-bold transition-colors disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed ${
              pushStatus?.subscribed
                ? 'border-hairline-strong bg-canvas text-ink hover:bg-surface-elevated'
                : 'border-transparent bg-ink text-canvas hover:bg-white'
            }`}
          >
            {pushStatus?.subscribed ? (
              <>
                <BellOff className="h-3.5 w-3.5 shrink-0" />
                {pushBusy ? 'Mise à jour...' : 'Désactiver'}
              </>
            ) : (
              <>
                <Bell className="h-3.5 w-3.5 shrink-0" />
                {pushBusy ? 'Activation...' : 'Activer'}
              </>
            )}
          </button>
        </div>

        {!isDemoMode && pushStatus && !pushStatus.configured && pushStatus.supported && (
          <p className="rounded-lg border border-copper/30 bg-copper-soft px-3 py-2 text-[11px] text-ink-secondary">
            Renseigne <code className="font-mono-num text-ink">VITE_VAPID_PUBLIC_KEY</code> et
            déploie l’Edge Function <code className="font-mono-num text-ink">send-push</code> pour
            activer les notifications push en production.
          </p>
        )}

        {!isDemoMode && pushStatus?.permission === 'denied' && (
          <p className="rounded-lg border border-coral/30 bg-coral-soft px-3 py-2 text-[11px] text-coral">
            Les notifications sont bloquées par ton navigateur. Réautorise-les dans les paramètres
            du site puis recharge la page.
          </p>
        )}

        {pushStatus?.subscribed && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-hairline pt-3.5">
            <span className="text-[11px] text-ink-muted">
              Vérifie le rendu instantanément sur cet appareil.
            </span>
            <button
              type="button"
              disabled={pushTesting}
              onClick={() => void handleTestWebPush()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5 text-sage" />
              {pushTesting ? 'Envoi...' : 'Tester une notification'}
            </button>
          </div>
        )}

        {pushFeedback && (
          <p
            role="status"
            className={`text-xs ${pushFeedback.type === 'ok' ? 'text-sage' : 'text-coral'}`}
          >
            {pushFeedback.text}
          </p>
        )}
      </div>

      {/* Sauvegarde locale (Mode Démo) */}
      {isDemoMode && (
        <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3.5">
          <div>
            <h3 className="font-display text-sm font-bold text-ink">
              Sauvegarde locale (Mode Démo)
            </h3>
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
