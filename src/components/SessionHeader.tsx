import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Camera,
  Flag,
  MoreHorizontal,
  Pause,
  Play,
  Settings,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Swords,
  Trash2,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { Session } from '../types';
import type { SessionStatusAction } from '../services/dataService';
import type { NextPhotoSlotCountdown, SessionGlobalPace } from '../lib/stats';
import type { SessionPresenceMember } from '../lib/presence';
import {
  isNotificationSupported,
  isVibrationSupported,
  type AlertPreferences,
} from '../lib/alerts';
import { formatClock, formatHumanDuration } from '../lib/format';
import { parseInviteCode } from '../lib/inviteCode';
import { SessionPresenceBar } from './SessionPresenceBar';
import { SessionTemplateBookmarkButton } from './SessionTemplateActions';

export interface SessionUtilityControlsProps {
  session: Session;
  isHost: boolean;
  isWaiting: boolean;
  isCompleted: boolean;
  manageMode: boolean;
  alertPrefs: AlertPreferences;
  alertsPanelOpen?: boolean;
  onToggleAlertsPanel?: () => void;
  onCloseAlertsPanel?: () => void;
  onOpenInvite: () => void;
  onToggleManageMode: () => void;
  onStatusChange: (action: SessionStatusAction) => Promise<void>;
  onOpenSettings: () => void;
  onDeleteSession: () => void;
  onTemplateChange: () => void;
  onNotify: (message: string) => void;
}

export function SessionUtilityControls({
  session,
  isHost,
  isWaiting,
  isCompleted,
  manageMode,
  alertPrefs,
  alertsPanelOpen = false,
  onToggleAlertsPanel,
  onCloseAlertsPanel,
  onOpenInvite,
  onToggleManageMode,
  onStatusChange,
  onOpenSettings,
  onDeleteSession,
  onTemplateChange,
  onNotify,
}: SessionUtilityControlsProps) {
  const [hostMenuOpen, setHostMenuOpen] = useState(false);
  const hostMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hostMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (hostMenuRef.current && !hostMenuRef.current.contains(event.target as Node)) {
        setHostMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHostMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [hostMenuOpen]);

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {!isCompleted && !isWaiting && onToggleAlertsPanel && (
        <button
          type="button"
          onClick={() => {
            setHostMenuOpen(false);
            onToggleAlertsPanel();
          }}
          aria-expanded={alertsPanelOpen}
          aria-label="Réglages d’alertes (sons, vibrations, notifications)"
          title="Réglages d’alertes"
          className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
            alertsPanelOpen
              ? 'border-hairline-strong bg-surface-elevated text-ink'
              : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
          }`}
        >
          {alertPrefs.soundEnabled || alertPrefs.vibrationEnabled ? (
            <Bell className="h-4 w-4" />
          ) : (
            <BellOff className="h-4 w-4" />
          )}
          {(alertPrefs.soundEnabled || alertPrefs.vibrationEnabled) && !alertsPanelOpen && (
            <span
              aria-hidden="true"
              className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-sage"
            />
          )}
        </button>
      )}

      <button
        type="button"
        onClick={onOpenInvite}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-2.5 sm:px-3 font-mono-num text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
      >
        <Share2 className="h-3.5 w-3.5 text-ink-secondary" />
        <span>{parseInviteCode(session.invite_code) || session.invite_code}</span>
      </button>

      {isHost && !isWaiting && (
        <SessionTemplateBookmarkButton
          session={session}
          onTemplateChange={onTemplateChange}
          onNotify={onNotify}
        />
      )}

      {isHost && (
        <div ref={hostMenuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              onCloseAlertsPanel?.();
              setHostMenuOpen((v) => !v);
            }}
            aria-expanded={hostMenuOpen}
            aria-haspopup="menu"
            aria-label="Actions de la session"
            title="Actions de la session (gérer, pause, terminer, paramètres)"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              hostMenuOpen || manageMode
                ? 'border-hairline-strong bg-surface-elevated text-ink'
                : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {hostMenuOpen && (
            <div
              role="menu"
              aria-label="Actions de l’hôte"
              className="animate-home-enter absolute right-0 top-full z-30 mt-1.5 w-56 rounded-xl border border-hairline-strong bg-surface-elevated p-1.5 shadow-2xl"
            >
              {!isCompleted && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    onToggleManageMode();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-surface-hover cursor-pointer ${
                    manageMode ? 'text-steel' : 'text-ink'
                  }`}
                >
                  <SlidersHorizontal
                    className={`h-3.5 w-3.5 ${manageMode ? 'text-steel' : 'text-ink-secondary'}`}
                  />
                  {manageMode ? 'Quitter le mode gestion' : 'Gérer les défis'}
                </button>
              )}

              {!isCompleted && !isWaiting && session.status === 'active' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    void onStatusChange('pause');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Pause className="h-3.5 w-3.5 text-ink-secondary" />
                  Mettre en pause
                </button>
              )}

              {!isCompleted && !isWaiting && session.status === 'paused' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    void onStatusChange('resume');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-sage fill-current" />
                  Reprendre le chrono
                </button>
              )}

              {!isCompleted && !isWaiting && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    void onStatusChange('complete');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5 text-ink-secondary" />
                  Terminer la session
                </button>
              )}

              {!isCompleted && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5 text-ink-secondary" />
                  Paramètres (titre, durée)
                </button>
              )}

              <div className="my-1 h-px bg-hairline" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHostMenuOpen(false);
                  onDeleteSession();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-coral transition-colors hover:bg-coral-soft cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Supprimer la session
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface SessionHeaderProps {
  session: Session;
  currentUserId: string;
  isHost: boolean;
  isCompleted: boolean;
  isTimeUp: boolean;
  elapsed: number;
  remaining: number;
  timePct: number;
  overallCompletionPct: number;
  completedChallengesCount: number;
  totalChallengeInstances: number;
  globalPace: SessionGlobalPace;
  photoCountdown: NextPhotoSlotCountdown | null;
  manageMode: boolean;
  alertPrefs: AlertPreferences;
  notifPermission: NotificationPermission | 'unsupported';
  presenceMembers: ReadonlyArray<SessionPresenceMember>;
  pendingOfflineCount: number;
  nowMs: number;
  onUpdateAlertPrefs: (patch: Partial<AlertPreferences>) => void;
  onToggleNotifications: () => Promise<void>;
  onOpenInvite: () => void;
  onToggleManageMode: () => void;
  onStatusChange: (action: SessionStatusAction) => Promise<void>;
  onOpenSettings: () => void;
  onDeleteSession: () => void;
  onTemplateChange: () => void;
  onNotify: (message: string) => void;
}

export function SessionHeader({
  session,
  currentUserId,
  isHost,
  isCompleted,
  isTimeUp,
  elapsed,
  remaining,
  timePct,
  overallCompletionPct,
  completedChallengesCount,
  totalChallengeInstances,
  globalPace,
  photoCountdown,
  manageMode,
  alertPrefs,
  notifPermission,
  presenceMembers,
  pendingOfflineCount,
  nowMs,
  onUpdateAlertPrefs,
  onToggleNotifications,
  onOpenInvite,
  onToggleManageMode,
  onStatusChange,
  onOpenSettings,
  onDeleteSession,
  onTemplateChange,
  onNotify,
}: SessionHeaderProps) {
  const [alertsPanelOpen, setAlertsPanelOpen] = useState(false);

  return (
    <section className="space-y-3.5 border-b border-hairline pb-4">
      {/* Ligne compacte : statut à gauche, utilitaires discrets à droite */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em]">
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
              session.status === 'active'
                ? 'text-ink-secondary'
                : session.status === 'paused'
                  ? 'text-ink-muted'
                  : 'text-sage'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                session.status === 'active'
                  ? 'bg-sage'
                  : session.status === 'paused'
                    ? 'bg-ink-muted'
                    : 'bg-sage'
              }`}
            />
            {session.status === 'active'
              ? 'En direct'
              : session.status === 'paused'
                ? 'En pause'
                : 'Terminée'}
          </span>

          <span className="hidden sm:inline text-ink-muted" aria-hidden="true">
            ·
          </span>

          <span className="inline-flex items-center gap-1 whitespace-nowrap text-ink-muted">
            {session.mode === 'coop' ? (
              <Users className="h-3 w-3" />
            ) : (
              <Swords className="h-3 w-3" />
            )}
            {session.mode === 'coop'
              ? 'Coopératif'
              : session.mode === 'competitive_teams'
                ? 'Équipes'
                : 'Solo'}
          </span>

          {pendingOfflineCount > 0 && (
            <span
              role="status"
              title="Actions enregistrées hors ligne en attente de synchronisation"
              className="inline-flex items-center gap-1 rounded-full border border-copper/40 bg-copper-soft px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-copper whitespace-nowrap"
            >
              <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {pendingOfflineCount} en attente
              </span>
            </span>
          )}
        </div>

        <SessionUtilityControls
          session={session}
          isHost={isHost}
          isWaiting={false}
          isCompleted={isCompleted}
          manageMode={manageMode}
          alertPrefs={alertPrefs}
          alertsPanelOpen={alertsPanelOpen}
          onToggleAlertsPanel={() => setAlertsPanelOpen((v) => !v)}
          onCloseAlertsPanel={() => setAlertsPanelOpen(false)}
          onOpenInvite={onOpenInvite}
          onToggleManageMode={onToggleManageMode}
          onStatusChange={onStatusChange}
          onOpenSettings={onOpenSettings}
          onDeleteSession={onDeleteSession}
          onTemplateChange={onTemplateChange}
          onNotify={onNotify}
        />
      </div>

      {/* Tiroir d'alertes repliable */}
      {alertsPanelOpen && !isCompleted && (
        <div className="animate-home-enter flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface px-3.5 py-2.5">
          <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Alertes de session
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateAlertPrefs({ soundEnabled: !alertPrefs.soundEnabled })}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                alertPrefs.soundEnabled
                  ? 'border-sage/45 bg-sage-soft text-sage'
                  : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              {alertPrefs.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              Sons {alertPrefs.soundEnabled ? 'actifs' : 'coupés'}
            </button>

            {isVibrationSupported() && (
              <button
                type="button"
                onClick={() =>
                  onUpdateAlertPrefs({ vibrationEnabled: !alertPrefs.vibrationEnabled })
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  alertPrefs.vibrationEnabled
                    ? 'border-sage/45 bg-sage-soft text-sage'
                    : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Vibrations
              </button>
            )}

            {isNotificationSupported() && (
              <button
                type="button"
                onClick={() => void onToggleNotifications()}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  alertPrefs.notificationsEnabled && notifPermission === 'granted'
                    ? 'border-sage/45 bg-sage-soft text-sage'
                    : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                }`}
              >
                {alertPrefs.notificationsEnabled && notifPermission === 'granted' ? (
                  <Bell className="h-3.5 w-3.5" />
                ) : (
                  <BellOff className="h-3.5 w-3.5" />
                )}
                Notifications PWA
              </button>
            )}
          </div>
        </div>
      )}

      {/* Titre + Chrono de précision */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            {session.title}
          </h1>
          {session.description && (
            <p className="max-w-xl text-xs leading-relaxed text-ink-secondary">
              {session.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 sm:justify-end shrink-0">
          <div className="sm:text-right">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              {isCompleted ? 'Durée finale' : isTimeUp ? 'Temps écoulé' : 'Temps restant'}
            </p>
            <p
              className={`mt-0.5 font-mono-num text-4xl sm:text-5xl font-bold tracking-tight leading-none ${
                isTimeUp ? 'text-copper' : 'text-ink'
              }`}
            >
              {formatClock(isCompleted ? elapsed : remaining)}
            </p>
          </div>

          {/* Visible uniquement quand la session est en pause pour reprendre en 1 tap */}
          {isHost && session.status === 'paused' && (
            <button
              type="button"
              onClick={() => void onStatusChange('resume')}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink px-3.5 font-display text-xs font-bold text-canvas transition-colors hover:bg-white cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Reprendre
            </button>
          )}
        </div>
      </div>

      {/* Jauge unifiée : Avancement global vs Repère de temps écoulé */}
      <div className="space-y-2 pt-0.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-mono-num font-bold text-sage">{overallCompletionPct}%</span>
            <span className="text-ink-secondary">
              ({completedChallengesCount}/{totalChallengeInstances} défis)
            </span>
            {!isCompleted && (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  globalPace.status === 'ahead' || globalPace.status === 'completed'
                    ? 'text-sage'
                    : globalPace.status === 'behind'
                      ? 'text-copper'
                      : 'text-ink-secondary'
                }`}
              >
                <TrendingUp className="h-3 w-3" />
                {globalPace.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 font-mono-num text-[11px] text-ink-muted">
            <span>Temps {timePct}%</span>
            {!isCompleted &&
              photoCountdown &&
              photoCountdown.currentSlotFilled &&
              photoCountdown.nextSlot !== null &&
              photoCountdown.secondsUntilNextSlot !== null && (
                <span className="inline-flex items-center gap-1 text-ink-secondary">
                  <Camera className="h-3 w-3 text-ink-muted" />
                  H{photoCountdown.nextSlot} dans{' '}
                  {formatHumanDuration(Math.max(60, photoCountdown.secondsUntilNextSlot))}
                </span>
              )}
          </div>
        </div>

        <div className="relative h-2 w-full rounded-full bg-surface-elevated">
          <div
            className="h-full rounded-full bg-sage transition-all duration-500"
            style={{ width: `${overallCompletionPct}%` }}
          />
          {!isCompleted && (
            <span
              title={`Repère temps écoulé : ${timePct}%`}
              aria-hidden="true"
              className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-ink"
              style={{ left: `calc(${timePct}% - 1px)` }}
            />
          )}
        </div>
      </div>

      {/* Présence en direct & chronos actifs des participants */}
      <SessionPresenceBar
        members={presenceMembers}
        currentUserId={currentUserId}
        nowMs={nowMs}
      />
    </section>
  );
}
