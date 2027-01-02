import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  BookmarkX,
  BookOpen,
  Camera,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Hash,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  Timer,
  Trash2,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { SESSION_PRESETS, type SessionPreset } from '../lib/presets';
import { formatHumanDuration } from '../lib/format';
import { getFrequentSessionDurations } from '../lib/stats';
import { sessionBundleToDraft } from '../lib/templates';
import { computeBuilderWorkloadSummary } from '../lib/challengeLibrary';
import {
  CANONICAL_EXERCISES,
  getMostUsedExercises,
  resolveCanonicalExercise,
} from '../lib/exercises';
import type {
  ChallengeScope,
  ChallengeType,
  CreateChallengeDraft,
  ExerciseDefinition,
  Friendship,
  SessionBundle,
  SessionMode,
} from '../types';
import { Avatar } from '../components/Avatar';
import { ChallengeFormModal } from '../components/ChallengeFormModal';
import { ChallengeLibraryModal } from '../components/ChallengeLibraryModal';
import { ExercisePicker } from '../components/ExercisePicker';

type WizardStep = 1 | 2 | 3;

function formatDurationChip(totalSeconds: number): string {
  const totalMinutes = Math.max(1, Math.round(totalSeconds / 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

const MODE_LABELS: Record<SessionMode, string> = {
  coop: 'Coopératif',
  competitive_solo: 'Compétitif Solo',
  competitive_teams: 'Équipes',
};

const TYPE_META: Record<ChallengeType, { label: string; icon: typeof CheckSquare }> = {
  boolean: { label: 'Validation', icon: CheckSquare },
  counter: { label: 'Compteur', icon: Hash },
  timer: { label: 'Chrono (durée)', icon: Timer },
  photo_periodic: { label: 'Photo / heure', icon: Camera },
};

const WIZARD_STEPS: { id: WizardStep; shortLabel: string; fullLabel: string }[] = [
  { id: 1, shortLabel: 'Format', fullLabel: 'Format & durée' },
  { id: 2, shortLabel: 'Défis', fullLabel: 'Défis' },
  { id: 3, shortLabel: 'Lancer', fullLabel: 'Amis & lancement' },
];

export function CreateSessionPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromSessionId = searchParams.get('from');
  const inviteFriendId = searchParams.get('invite');

  const [step, setStep] = useState<WizardStep>(1);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<SessionMode>('coop');
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(0);
  const [challenges, setChallenges] = useState<CreateChallengeDraft[]>([]);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);

  // Panneau démarrage rapide (Presets & Modèles) sur l'étape 1
  const [quickStartOpen, setQuickStartOpen] = useState(() => !fromSessionId);
  const [quickStartTab, setQuickStartTab] = useState<'presets' | 'templates'>('presets');
  const [expressLaunchingId, setExpressLaunchingId] = useState<string | null>(null);

  // Modales bibliothèque & édition de défi
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  // Modèles personnalisés & pré-remplissage (?from=)
  const [customTemplates, setCustomTemplates] = useState<SessionBundle[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [removingTemplateId, setRemovingTemplateId] = useState<string | null>(null);
  const [activeSourceLabel, setActiveSourceLabel] = useState<string | null>(null);
  const [prefillError, setPrefillError] = useState<string | null>(null);

  // Amis & équipes
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [teamAssignments, setTeamAssignments] = useState<Record<string, string>>({});

  // Catalogue d'exercices sport & historique utilisateur pour suggestions
  const [exercises, setExercises] = useState<ExerciseDefinition[]>(CANONICAL_EXERCISES);
  const [userSessions, setUserSessions] = useState<SessionBundle[]>([]);

  // Formulaire rapide d'ajout d'un défi (Étape 2)
  const [newExerciseId, setNewExerciseId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'sport' | 'gaming' | 'fun' | 'other'>('sport');
  const [newScope, setNewScope] = useState<ChallengeScope>('individual');
  const [newType, setNewType] = useState<ChallengeType>('counter');
  const [newTarget, setNewTarget] = useState(100);
  const [newUnit, setNewUnit] = useState('pompes');
  const [newQuickSteps, setNewQuickSteps] = useState('5, 10, 20, 50');
  const [newPoints, setNewPoints] = useState(100);
  const [newChallengeAdvancedOpen, setNewChallengeAdvancedOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    setTemplatesLoading(true);
    setPrefillError(null);

    Promise.all([
      dataService.listFriendships(profile.id),
      dataService.listMyTemplates(profile.id),
      fromSessionId ? dataService.getSessionBundle(fromSessionId) : Promise.resolve(null),
      dataService.getExercises(),
      dataService.listMySessions(profile.id),
    ])
      .then(([friendshipsList, templatesList, sourceBundle, exercisesList, mySessions]) => {
        if (!active) return;
        const accepted = friendshipsList.filter((f) => f.status === 'accepted');
        setFriends(accepted);
        setCustomTemplates(templatesList);
        setExercises(exercisesList);
        setUserSessions(mySessions);

        const acceptedIds = new Set(
          accepted.map((f) => f.friend?.id).filter((id): id is string => Boolean(id)),
        );

        if (fromSessionId) {
          if (sourceBundle) {
            const draft = sessionBundleToDraft(sourceBundle, profile.id, acceptedIds);
            setTitle(draft.title);
            setDescription(draft.description);
            setMode(draft.mode);
            setHours(draft.hours);
            setMinutes(draft.minutes);
            setChallenges(draft.challenges);
            setSelectedFriendIds(draft.invitedFriendIds);
            setTeamAssignments(draft.teamAssignments);
            setActiveSourceLabel(sourceBundle.session.title);
            setQuickStartOpen(false);
          } else {
            setPrefillError('Session source introuvable — formulaire par défaut chargé.');
          }
        } else if (inviteFriendId && acceptedIds.has(inviteFriendId)) {
          setSelectedFriendIds((prev) =>
            prev.includes(inviteFriendId) ? prev : [...prev, inviteFriendId],
          );
        }
      })
      .catch(() => {
        if (!active) return;
        if (fromSessionId) {
          setPrefillError('Impossible de charger la session source.');
        }
      })
      .finally(() => {
        if (active) setTemplatesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [profile, fromSessionId, inviteFriendId]);

  const mostUsedExercises = useMemo(() => {
    if (!profile) return [];
    return getMostUsedExercises(profile.id, userSessions, exercises);
  }, [profile, userSessions, exercises]);

  const suggestedDurations = useMemo(
    () => getFrequentSessionDurations(userSessions),
    [userSessions],
  );

  const durationSeconds = hours * 3600 + minutes * 60;
  const workloadSummary = useMemo(
    () =>
      computeBuilderWorkloadSummary({
        challenges,
        durationSeconds: Math.max(60, durationSeconds),
        participantsCount: selectedFriendIds.length + 1,
        mode,
      }),
    [challenges, durationSeconds, selectedFriendIds.length, mode],
  );

  const goToStep = (next: WizardStep) => {
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const applyPreset = (preset: SessionPreset) => {
    setTitle(preset.name);
    setDescription('');
    setMode(preset.mode);
    setHours(Math.floor(preset.duration_seconds / 3600));
    setMinutes(Math.floor((preset.duration_seconds % 3600) / 60));
    setChallenges(preset.challenges.map((c) => ({ ...c })));
    setActiveSourceLabel(preset.name);
    setPrefillError(null);
    setError(null);
    setQuickStartOpen(false);
  };

  const applyCustomTemplate = (template: SessionBundle) => {
    if (!profile) return;
    const acceptedIds = new Set(
      friends.map((f) => f.friend?.id).filter((id): id is string => Boolean(id)),
    );
    const draft = sessionBundleToDraft(template, profile.id, acceptedIds);
    setTitle(draft.title);
    setDescription(draft.description);
    setMode(draft.mode);
    setHours(draft.hours);
    setMinutes(draft.minutes);
    setChallenges(draft.challenges);
    setSelectedFriendIds(draft.invitedFriendIds);
    setTeamAssignments(draft.teamAssignments);
    setActiveSourceLabel(template.session.title);
    setPrefillError(null);
    setError(null);
    setQuickStartOpen(false);
  };

  const handleExpressLaunchPreset = async (preset: SessionPreset) => {
    if (!profile || submitting || expressLaunchingId) return;
    setExpressLaunchingId(preset.id);
    setError(null);
    try {
      const created = await dataService.createSession(profile.id, {
        title: preset.name,
        mode: preset.mode,
        duration_seconds: preset.duration_seconds,
        invited_friend_ids: selectedFriendIds,
        team_assignments: {
          [profile.id]: teamAssignments[profile.id] || 'Équipe A',
          ...teamAssignments,
        },
        challenges: preset.challenges.map((c) => ({ ...c })),
        is_template: false,
      });
      navigate(`/sessions/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du lancement express.');
      setExpressLaunchingId(null);
    }
  };

  const handleExpressLaunchTemplate = async (template: SessionBundle) => {
    if (!profile || submitting || expressLaunchingId) return;
    setExpressLaunchingId(template.session.id);
    setError(null);
    try {
      const acceptedIds = new Set(
        friends.map((f) => f.friend?.id).filter((id): id is string => Boolean(id)),
      );
      const draft = sessionBundleToDraft(template, profile.id, acceptedIds);
      const tplDuration = Math.max(60, draft.hours * 3600 + draft.minutes * 60);
      const mergedFriends = Array.from(new Set([...draft.invitedFriendIds, ...selectedFriendIds]));
      const created = await dataService.createSession(profile.id, {
        title: draft.title,
        description: draft.description.trim() || undefined,
        mode: draft.mode,
        duration_seconds: tplDuration,
        invited_friend_ids: mergedFriends,
        team_assignments: {
          [profile.id]: draft.teamAssignments[profile.id] || 'Équipe A',
          ...draft.teamAssignments,
        },
        challenges: draft.challenges,
        is_template: false,
      });
      navigate(`/sessions/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du lancement express.');
      setExpressLaunchingId(null);
    }
  };

  const handleRemoveTemplate = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    if (removingTemplateId) return;
    setRemovingTemplateId(sessionId);
    try {
      await dataService.setSessionTemplate(sessionId, false);
      setCustomTemplates((prev) => prev.filter((t) => t.session.id !== sessionId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de retirer ce modèle.');
    } finally {
      setRemovingTemplateId(null);
    }
  };

  const toggleFriend = (friendId: string) => {
    setSelectedFriendIds((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId],
    );
  };

  const handleSelectCatalogExercise = (exercise: ExerciseDefinition) => {
    setNewExerciseId(exercise.id);
    setNewTitle(exercise.name);
    setNewType(exercise.default_type);
    setNewUnit(exercise.default_unit);
    setNewQuickSteps(exercise.default_quick_steps.join(', '));
    if (exercise.default_type === 'timer') {
      if (newType !== 'timer') setNewTarget(15);
    } else if (newType !== 'counter') {
      setNewTarget(100);
    }
  };

  const handleAddChallenge = () => {
    if (!newTitle.trim()) return;
    const totalHours = Math.max(1, Math.round((hours * 60 + minutes) / 60));
    const parsedSteps = newQuickSteps
      .split(/[,;\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const cleanUnit =
      newType === 'boolean'
        ? ''
        : newType === 'timer'
          ? 'min'
          : newType === 'photo_periodic'
            ? 'photos'
            : newUnit.trim();

    const resolvedExerciseId =
      newCategory === 'sport' && (newType === 'counter' || newType === 'timer')
        ? newExerciseId ||
          resolveCanonicalExercise(
            {
              title: newTitle.trim(),
              unit: cleanUnit,
              category: newCategory,
              type: newType,
            },
            exercises,
          )?.id ||
          null
        : null;

    const draft: CreateChallengeDraft = {
      exercise_id: resolvedExerciseId,
      title: newTitle.trim(),
      category: newCategory,
      scope: newScope,
      type: newType,
      target_value:
        newType === 'boolean'
          ? 1
          : newType === 'timer'
            ? Math.max(1, newTarget) * 60 // saisie en minutes -> stocké en secondes
            : newType === 'photo_periodic'
              ? Math.max(1, newTarget || totalHours)
              : Math.max(1, newTarget),
      unit: cleanUnit,
      quick_steps:
        newType === 'counter'
          ? parsedSteps.length > 0
            ? parsedSteps
            : [1, 5, 10, 25]
          : newType === 'timer'
            ? parsedSteps.length > 0
              ? parsedSteps
              : [30, 60, 120]
            : [1],
      points:
        newType === 'photo_periodic'
          ? 0
          : Math.max(10, Math.round(Number.isFinite(newPoints) ? newPoints : 100)),
      interval_minutes: newType === 'photo_periodic' ? 60 : null,
    };

    setChallenges((prev) => [...prev, draft]);
    setNewTitle('');
    setNewExerciseId(null);
    setError(null);
  };

  const removeChallenge = (index: number) => {
    setChallenges((prev) => prev.filter((_, idx) => idx !== index));
  };

  const moveChallenge = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= challenges.length) return;
    setChallenges((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!title.trim()) {
        setError('Donne un titre à ta session avant de continuer.');
        return;
      }
      if (durationSeconds < 60) {
        setError('La durée doit être d’au moins 1 minute.');
        return;
      }
      goToStep(2);
      return;
    }

    if (step === 2) {
      if (challenges.length === 0) {
        setError('Ajoute au moins un défi (ou pioche dans la bibliothèque) avant de continuer.');
        return;
      }
      goToStep(3);
    }
  };

  const submitSession = async () => {
    if (!profile || submitting || expressLaunchingId) return;
    if (!title.trim()) {
      setError('Donne un titre à ta session (Étape 1).');
      setStep(1);
      return;
    }
    if (durationSeconds < 60) {
      setError('La durée doit être d’au moins 1 minute (Étape 1).');
      setStep(1);
      return;
    }
    if (challenges.length === 0) {
      setError('Ajoute au moins un défi à la liste (Étape 2).');
      setStep(2);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await dataService.createSession(profile.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        mode,
        duration_seconds: durationSeconds,
        invited_friend_ids: selectedFriendIds,
        team_assignments: {
          [profile.id]: teamAssignments[profile.id] || 'Équipe A',
          ...teamAssignments,
        },
        challenges,
        is_template: saveAsTemplate,
      });
      navigate(`/sessions/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création.');
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNextStep();
      return;
    }
    void submitSession();
  };

  if (!profile) return null;

  const teamOptions = Array.from(
    new Set([
      'Équipe A',
      'Équipe B',
      'Équipe C',
      ...Object.values(teamAssignments).filter(Boolean),
    ]),
  );

  const isCoopMode = mode === 'coop';
  const isSportUnified = newCategory === 'sport' && (newType === 'counter' || newType === 'timer');
  const hasQuickAddAdvanced =
    newType === 'counter' || (!isCoopMode && newType !== 'photo_periodic');
  const isStep1Complete = title.trim().length > 0 && durationSeconds >= 60;
  const isStep2Complete = challenges.length > 0;
  const isReadyToLaunch = isStep1Complete && isStep2Complete;
  const isBusy = submitting || expressLaunchingId !== null;

  return (
    <>
      <form onSubmit={handleFormSubmit} className="min-w-0 max-w-full space-y-5 pb-10">
        {/* En-tête */}
        <header className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Retour"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
                Créer une session
              </h1>
              <p className="font-mono-num text-[11px] text-ink-muted">
                Étape {step} / 3 · {WIZARD_STEPS[step - 1].fullLabel}
              </p>
            </div>
          </div>

          {isReadyToLaunch && step < 3 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void submitSession()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sage px-3 py-2 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5 fill-current" />
              )}
              <span className="hidden sm:inline">Lancer directement</span>
              <span className="sm:hidden">Lancer</span>
            </button>
          )}
        </header>

        {/* Barre de progression cliquable (3 étapes) */}
        <nav aria-label="Étapes de création" className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {WIZARD_STEPS.map((item) => {
              const isActive = step === item.id;
              const isDone =
                (item.id === 1 && isStep1Complete && step > 1) ||
                (item.id === 2 && isStep2Complete && step > 2);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToStep(item.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'border-sage/55 bg-sage-soft text-ink'
                      : isDone
                        ? 'border-sage/30 bg-surface text-sage hover:border-sage/50'
                        : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono-num text-[10px] font-bold ${
                      isActive
                        ? 'bg-sage text-canvas'
                        : isDone
                          ? 'bg-sage-soft text-sage'
                          : 'bg-surface-elevated text-ink-muted'
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3 stroke-[2.75]" /> : item.id}
                  </span>
                  <span className="truncate sm:hidden">{item.shortLabel}</span>
                  <span className="hidden truncate sm:inline">{item.fullLabel}</span>
                  {item.id === 2 && challenges.length > 0 && (
                    <span className="shrink-0 rounded-full bg-surface-elevated px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-ink">
                      {challenges.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-surface-elevated">
            <div
              className="h-full rounded-full bg-sage transition-all duration-300"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </nav>

        {/* Bandeau pré-remplissage (?from= ou preset chargé) */}
        {activeSourceLabel && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-sage/35 bg-sage-soft px-3.5 py-2.5 text-xs text-ink">
            <div className="flex min-w-0 items-center gap-2">
              <RotateCcw className="h-4 w-4 shrink-0 text-sage" />
              <span className="min-w-0 break-words">
                Pré-rempli depuis{' '}
                <strong className="font-semibold text-sage">« {activeSourceLabel} »</strong> —
                ajuste librement ou passe directement au lancement.
              </span>
            </div>
            {isReadyToLaunch && (
              <div className="flex shrink-0 items-center gap-1.5">
                {step !== 3 && (
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="rounded-md border border-sage/40 bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-surface-elevated cursor-pointer"
                  >
                    Étape 3
                  </button>
                )}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void submitSession()}
                  className="inline-flex items-center gap-1 rounded-md bg-sage px-2.5 py-1 font-display text-[11px] font-bold text-canvas hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Zap className="h-3 w-3 fill-current" />
                  Lancer directement
                </button>
              </div>
            )}
          </div>
        )}

        {prefillError && (
          <div className="rounded-xl border border-copper/45 bg-copper-soft px-4 py-3 text-xs text-ink">
            {prefillError}
          </div>
        )}

        {/* ==================== ÉTAPE 1 — FORMAT & DURÉE ==================== */}
        {step === 1 && (
          <div className="space-y-5 animate-home-morph">
            {/* Accès rapide Presets & Modèles + Lancement express */}
            <section className="rounded-xl border border-hairline-strong bg-surface overflow-hidden">
              <button
                type="button"
                onClick={() => setQuickStartOpen((prev) => !prev)}
                aria-expanded={quickStartOpen}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-surface-elevated/50 cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Zap className="h-4 w-4 shrink-0 text-copper" />
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-bold text-ink">
                      Lancement express · Presets & modèles
                    </p>
                    <p className="truncate text-[11px] text-ink-secondary">
                      Lance une session complète en 1 tap ou charge-la pour l’ajuster.
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
                    quickStartOpen ? 'rotate-180 text-copper' : ''
                  }`}
                />
              </button>

              {quickStartOpen && (
                <div className="border-t border-hairline px-4 py-3.5 space-y-3.5">
                  {/* Switcher Prêts à jouer / Mes modèles */}
                  <div className="inline-flex rounded-lg border border-hairline bg-canvas p-0.5">
                    <button
                      type="button"
                      onClick={() => setQuickStartTab('presets')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        quickStartTab === 'presets'
                          ? 'bg-surface-elevated text-ink'
                          : 'text-ink-muted hover:text-ink-secondary'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-sage" />
                      Prêts à jouer ({SESSION_PRESETS.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickStartTab('templates')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        quickStartTab === 'templates'
                          ? 'bg-surface-elevated text-ink'
                          : 'text-ink-muted hover:text-ink-secondary'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5 text-copper" />
                      Mes modèles ({customTemplates.length})
                    </button>
                  </div>

                  {quickStartTab === 'presets' ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {SESSION_PRESETS.map((preset) => {
                        const launching = expressLaunchingId === preset.id;
                        return (
                          <div
                            key={preset.id}
                            className="flex min-w-0 flex-col justify-between rounded-xl border border-hairline bg-canvas/75 p-3.5 space-y-3"
                          >
                            <div className="min-w-0">
                              <p className="font-display text-sm font-bold text-ink leading-snug">
                                {preset.name}
                              </p>
                              <p className="mt-1 text-[11px] text-ink-secondary line-clamp-2">
                                {preset.subtitle}
                              </p>
                              <p className="mt-2 font-mono-num text-[11px] font-semibold text-sage">
                                {preset.challenges.length} défis ·{' '}
                                {formatHumanDuration(preset.duration_seconds)} ·{' '}
                                {MODE_LABELS[preset.mode]}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleExpressLaunchPreset(preset)}
                                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-copper px-2.5 py-1.5 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                              >
                                {launching ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Zap className="h-3.5 w-3.5 fill-current" />
                                )}
                                Lancement express
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => applyPreset(preset)}
                                className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
                              >
                                Ajuster
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : templatesLoading ? (
                    <div className="rounded-xl border border-hairline bg-canvas/60 px-4 py-3 text-xs text-ink-muted">
                      Chargement de tes modèles...
                    </div>
                  ) : customTemplates.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-hairline-strong bg-canvas/40 px-4 py-3.5 text-xs text-ink-muted">
                      Aucun modèle enregistré pour le moment. Coche « Enregistrer comme modèle » à
                      l’étape 3 ou marque une session depuis l’historique.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {customTemplates.map((tpl) => {
                        const isRemoving = removingTemplateId === tpl.session.id;
                        const launching = expressLaunchingId === tpl.session.id;
                        return (
                          <div
                            key={tpl.session.id}
                            className="flex min-w-0 flex-col justify-between rounded-xl border border-hairline bg-canvas/75 p-3.5 space-y-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-display text-sm font-bold text-ink line-clamp-1">
                                  {tpl.session.title}
                                </p>
                                <button
                                  type="button"
                                  disabled={isRemoving || isBusy}
                                  onClick={(e) => void handleRemoveTemplate(e, tpl.session.id)}
                                  className="rounded-md p-1 text-ink-muted hover:bg-coral-soft hover:text-coral transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                                  title="Retirer des modèles"
                                  aria-label={`Retirer « ${tpl.session.title} » des modèles`}
                                >
                                  <BookmarkX className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <p className="mt-1 text-[11px] text-ink-secondary line-clamp-2">
                                {tpl.session.description || MODE_LABELS[tpl.session.mode]}
                              </p>
                              <p className="mt-2 font-mono-num text-[11px] font-medium text-copper">
                                {tpl.challenges.length} défis ·{' '}
                                {formatHumanDuration(tpl.session.duration_seconds)} ·{' '}
                                {MODE_LABELS[tpl.session.mode]}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleExpressLaunchTemplate(tpl)}
                                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-copper px-2.5 py-1.5 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                              >
                                {launching ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Zap className="h-3.5 w-3.5 fill-current" />
                                )}
                                Lancement express
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => applyCustomTemplate(tpl)}
                                className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
                              >
                                Ajuster
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Titre & Description */}
            <section className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="min-w-0">
                  <label
                    htmlFor="session-title-input"
                    className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Nom de la session
                  </label>
                  <input
                    id="session-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Ex : Session 1h — Entre amis"
                    className="mt-1.5 w-full min-w-0 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label
                    htmlFor="session-description-input"
                    className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Description (optionnelle)
                  </label>
                  <input
                    id="session-description-input"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ex : Règles maison, gages..."
                    className="mt-1.5 w-full min-w-0 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                  />
                </div>
              </div>

              {/* Mode de jeu */}
              <div>
                <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Mode de jeu
                </label>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {[
                    {
                      value: 'coop' as SessionMode,
                      title: 'Coopératif',
                      desc: 'Objectif 100 % collectif, sans points',
                      icon: Users,
                    },
                    {
                      value: 'competitive_solo' as SessionMode,
                      title: 'Compétitif Solo',
                      desc: 'Chacun pour soi avec classement points',
                      icon: Swords,
                    },
                    {
                      value: 'competitive_teams' as SessionMode,
                      title: 'Équipes',
                      desc: 'Équipe A vs Équipe B en direct',
                      icon: Swords,
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = mode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setMode(opt.value)}
                        className={`flex min-w-0 items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-sage/45 bg-sage-soft text-ink'
                            : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:bg-surface-elevated/60'
                        }`}
                      >
                        <Icon
                          className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-sage' : 'text-ink-muted'}`}
                        />
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-ink">{opt.title}</p>
                          <p className="text-xs text-ink-secondary">{opt.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Durée */}
              <div>
                <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Durée du chronomètre
                </label>
                <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                  {/* Puces fréquentes */}
                  <div className="flex flex-wrap items-center gap-2">
                    {suggestedDurations.map((durationSec) => {
                      const totalMin = Math.max(1, Math.round(durationSec / 60));
                      const chipHours = Math.floor(totalMin / 60);
                      const chipMinutes = totalMin % 60;
                      const isSelected = hours === chipHours && minutes === chipMinutes;
                      return (
                        <button
                          key={durationSec}
                          type="button"
                          onClick={() => {
                            setHours(chipHours);
                            setMinutes(chipMinutes);
                            if (error) setError(null);
                          }}
                          className={`min-h-10 rounded-lg border px-3 py-2 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-sage/45 bg-sage-soft text-sage'
                              : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                          }`}
                        >
                          {formatDurationChip(durationSec)}
                        </button>
                      );
                    })}
                  </div>

                  {/* Saisie manuelle heures / minutes */}
                  <div className="inline-flex max-w-full items-center gap-2.5 self-start rounded-xl border border-hairline-strong bg-surface px-3 py-2">
                    <Clock className="h-4 w-4 shrink-0 text-sage" />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={72}
                        aria-label="Heures"
                        value={hours}
                        onChange={(e) => {
                          setHours(Math.max(0, Math.min(72, Number(e.target.value) || 0)));
                          if (error) setError(null);
                        }}
                        className="w-14 rounded-lg border border-hairline-strong bg-canvas px-2 py-1.5 text-center font-mono-num text-sm font-bold text-ink focus:border-copper/60 focus:outline-none"
                      />
                      <span className="font-mono-num text-xs font-semibold text-ink-secondary">
                        h
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={59}
                        aria-label="Minutes"
                        value={minutes}
                        onChange={(e) => {
                          setMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)));
                          if (error) setError(null);
                        }}
                        className="w-14 rounded-lg border border-hairline-strong bg-canvas px-2 py-1.5 text-center font-mono-num text-sm font-bold text-ink focus:border-copper/60 focus:outline-none"
                      />
                      <span className="font-mono-num text-xs font-semibold text-ink-secondary">
                        min
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ==================== ÉTAPE 2 — DÉFIS ==================== */}
        {step === 2 && (
          <section className="space-y-4 animate-home-morph">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold tracking-tight text-ink">
                  Liste des défis ({challenges.length})
                </h2>
                <p className="text-xs text-ink-secondary">
                  Réorganise, ajuste les objectifs ou pioche dans la bibliothèque.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLibraryOpen(true)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-sage" />
                Bibliothèque d’idées
              </button>
            </div>

            {/* Aperçu de la charge estimée */}
            {challenges.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-hairline bg-surface px-3.5 py-2.5 text-[11px] text-ink-secondary">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <TrendingUp className="h-3.5 w-3.5 text-sage" />
                  Charge estimée :
                </span>
                {workloadSummary.repsPerHourPerPerson > 0 && (
                  <span>
                    ~
                    <strong className="font-mono-num text-sage">
                      {workloadSummary.repsPerHourPerPerson}
                    </strong>{' '}
                    reps/h par pers.
                  </span>
                )}
                {workloadSummary.timerMinutesPerPerson > 0 && (
                  <span>
                    <strong className="font-mono-num text-steel">
                      {workloadSummary.timerMinutesPerPerson} min
                    </strong>{' '}
                    chrono/pers.
                  </span>
                )}
                {workloadSummary.totalPhotos > 0 && (
                  <span>
                    <strong className="font-mono-num text-copper">
                      {workloadSummary.totalPhotos}
                    </strong>{' '}
                    photos
                  </span>
                )}
                {!isCoopMode && workloadSummary.totalPoints > 0 && (
                  <span className="ml-auto font-mono-num font-semibold text-copper">
                    {workloadSummary.totalPoints} pts en jeu
                  </span>
                )}
              </div>
            )}

            {/* Liste des défis ajoutés */}
            {challenges.length === 0 ? (
              <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/50 px-4 py-5 text-center space-y-2">
                <p className="text-xs text-ink-secondary">
                  Aucun défi dans cette session pour l’instant.
                </p>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sage/40 bg-sage-soft px-3 py-1.5 text-xs font-semibold text-sage hover:bg-sage/20 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Ouvrir la bibliothèque d’idées
                </button>
              </div>
            ) : (
              <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-3">
                {challenges.map((c, idx) => {
                  const Icon = TYPE_META[c.type].icon;
                  return (
                    <div
                      key={`${c.title}-${idx}`}
                      className="flex min-w-0 items-center justify-between gap-2 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface-elevated text-ink-secondary">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-bold text-ink">
                            {c.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-secondary">
                            <span className={c.scope === 'collective' ? 'text-steel' : 'text-sage'}>
                              {c.scope === 'collective' ? 'Collectif' : 'Par personne'}
                            </span>
                            <span className="text-ink-muted">•</span>
                            <span className="font-mono-num">
                              {c.type === 'boolean'
                                ? 'Validation simple'
                                : c.type === 'timer'
                                  ? `${Math.round(c.target_value / 60)} min`
                                  : `${c.target_value} ${c.unit}`.trim()}
                            </span>
                            {!isCoopMode && c.type !== 'photo_periodic' && (
                              <>
                                <span className="text-ink-muted">•</span>
                                <span className="font-mono-num text-copper">{c.points} pts</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveChallenge(idx, -1)}
                          className="rounded-md p-1.5 text-ink-muted hover:bg-surface-elevated hover:text-ink disabled:opacity-25 cursor-pointer"
                          title="Monter"
                          aria-label={`Monter ${c.title}`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === challenges.length - 1}
                          onClick={() => moveChallenge(idx, 1)}
                          className="rounded-md p-1.5 text-ink-muted hover:bg-surface-elevated hover:text-ink disabled:opacity-25 cursor-pointer"
                          title="Descendre"
                          aria-label={`Descendre ${c.title}`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingIndex(idx)}
                          className="rounded-md p-1.5 text-ink-secondary hover:bg-surface-elevated hover:text-ink cursor-pointer"
                          title="Modifier ce défi"
                          aria-label={`Modifier ${c.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeChallenge(idx)}
                          className="rounded-md p-1.5 text-ink-muted hover:bg-coral-soft hover:text-coral cursor-pointer"
                          title="Supprimer ce défi"
                          aria-label={`Supprimer ${c.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Formulaire rapide d'ajout d'un défi */}
            <div className="rounded-xl border border-hairline bg-surface p-4 space-y-3">
              <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Ajouter un défi personnalisé
              </p>

              {isSportUnified ? (
                <ExercisePicker
                  unified
                  exercises={exercises}
                  mostUsed={mostUsedExercises}
                  selectedExerciseId={newExerciseId}
                  value={newTitle}
                  maxLength={120}
                  placeholder="Rechercher un exercice (pompes, gainage, planche...)"
                  onValueChange={setNewTitle}
                  onSelectExercise={handleSelectCatalogExercise}
                  onClearExercise={() => setNewExerciseId(null)}
                  onUseCustomText={(customTitle) => {
                    setNewExerciseId(null);
                    setNewTitle(customTitle);
                  }}
                />
              ) : (
                <input
                  type="text"
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={
                    newType === 'photo_periodic'
                      ? 'Titre (ex : 1 photo / heure)'
                      : newType === 'boolean'
                        ? 'Titre (ex : Finir Minecraft, zéro téléphone...)'
                        : 'Titre (ex : Top 1 Fortnite, 10 wins Bedwars...)'
                  }
                  className="w-full min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                />
              )}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <select
                  value={newType}
                  aria-label="Type de défi"
                  onChange={(e) => {
                    const next = e.target.value as ChallengeType;
                    setNewType(next);
                    if (next === 'boolean' || next === 'photo_periodic') {
                      setNewExerciseId(null);
                    }
                    if (next === 'timer') {
                      setNewTarget(15);
                      setNewUnit('min');
                    } else if (next === 'photo_periodic') {
                      setNewTarget(Math.max(1, Math.round((hours * 60 + minutes) / 60)));
                      setNewUnit('photos');
                    } else if (next === 'counter') {
                      setNewTarget(100);
                      setNewUnit('reps');
                    }
                  }}
                  className="col-span-2 sm:col-span-1 min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
                >
                  <option value="counter">Compteur (pompes, wins...)</option>
                  <option value="timer">Chrono (minutes)</option>
                  <option value="boolean">Validation simple (Oui/Non)</option>
                  <option value="photo_periodic">Photo périodique (1/h)</option>
                </select>

                <select
                  value={newScope}
                  aria-label="Portée du défi"
                  onChange={(e) => setNewScope(e.target.value as ChallengeScope)}
                  className="min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
                >
                  <option value="individual">Par personne</option>
                  <option value="collective">Collectif</option>
                </select>

                <select
                  value={newCategory}
                  aria-label="Catégorie du défi"
                  onChange={(e) => {
                    const next = e.target.value as 'sport' | 'gaming' | 'fun' | 'other';
                    setNewCategory(next);
                    if (next !== 'sport') {
                      setNewExerciseId(null);
                    }
                  }}
                  className="min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
                >
                  <option value="sport">Sport</option>
                  <option value="gaming">Gaming</option>
                  <option value="fun">Fun / Photo</option>
                  <option value="other">Autre</option>
                </select>
              </div>

              {newType !== 'boolean' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={newTarget}
                    aria-label={
                      newType === 'timer'
                        ? 'Objectif en minutes'
                        : newType === 'photo_periodic'
                          ? 'Nombre de photos'
                          : 'Objectif'
                    }
                    onChange={(e) => setNewTarget(Number(e.target.value))}
                    placeholder={
                      newType === 'timer'
                        ? 'Minutes'
                        : newType === 'photo_periodic'
                          ? 'Nb photos'
                          : 'Objectif'
                    }
                    className={`min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 font-mono-num text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none ${
                      newType !== 'counter' ? 'col-span-2 sm:col-span-1' : ''
                    }`}
                  />

                  {newType === 'counter' && (
                    <input
                      type="text"
                      value={newUnit}
                      aria-label="Unité"
                      onChange={(e) => setNewUnit(e.target.value)}
                      placeholder="Unité (pompes, wins...)"
                      className="min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                    />
                  )}
                </div>
              )}

              {/* Options avancées repliées (quick_steps + points hors coop) */}
              {hasQuickAddAdvanced && (
                <div className="rounded-lg border border-hairline bg-canvas/55">
                  <button
                    type="button"
                    onClick={() => setNewChallengeAdvancedOpen((v) => !v)}
                    aria-expanded={newChallengeAdvancedOpen}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <span className="font-semibold">Options avancées</span>
                      <span className="truncate font-mono-num text-[10px] text-ink-muted">
                        {newType === 'counter' && !isCoopMode
                          ? 'Boutons rapides · points'
                          : newType === 'counter'
                            ? 'Boutons rapides'
                            : 'Points'}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 ${
                        newChallengeAdvancedOpen ? 'rotate-180 text-copper' : ''
                      }`}
                    />
                  </button>

                  {newChallengeAdvancedOpen && (
                    <div className="grid grid-cols-1 gap-2.5 border-t border-hairline p-3 sm:grid-cols-2">
                      {newType === 'counter' && (
                        <div className="min-w-0">
                          <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                            Boutons rapides
                          </label>
                          <input
                            type="text"
                            value={newQuickSteps}
                            aria-label="Boutons rapides"
                            onChange={(e) => setNewQuickSteps(e.target.value)}
                            placeholder="5, 10, 20, 50"
                            className="mt-1 w-full min-w-0 rounded-lg border border-hairline-strong bg-surface px-3 py-2 font-mono-num text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                          />
                        </div>
                      )}

                      {!isCoopMode && (
                        <div className="min-w-0">
                          <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                            Points attribués
                          </label>
                          <div className="relative mt-1">
                            <input
                              type="number"
                              min={10}
                              max={10000}
                              step={10}
                              value={newPoints}
                              aria-label="Points attribués"
                              onChange={(e) => setNewPoints(Number(e.target.value))}
                              placeholder="100"
                              className="w-full min-w-0 rounded-lg border border-hairline-strong bg-surface py-2 pl-3 pr-10 font-mono-num text-xs text-copper placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono-num text-[11px] text-ink-muted">
                              pts
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {newType === 'photo_periodic' && (
                <p className="text-[11px] text-ink-muted">
                  Les défis photo/heure ne rapportent pas de points et ne bloquent pas la fin de
                  session.
                </p>
              )}

              <button
                type="button"
                onClick={handleAddChallenge}
                disabled={!newTitle.trim()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-hover disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4 text-sage" />
                Ajouter à la liste
              </button>
            </div>
          </section>
        )}

        {/* ==================== ÉTAPE 3 — AMIS & LANCEMENT ==================== */}
        {step === 3 && (
          <div className="space-y-5 animate-home-morph">
            {/* Récapitulatif compact */}
            <section className="rounded-xl border border-hairline-strong bg-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Récapitulatif
                  </p>
                  <h2 className="mt-0.5 truncate font-display text-base font-bold text-ink">
                    {title.trim() || 'Session sans titre'}
                  </h2>
                </div>
                <span className="shrink-0 rounded-md border border-sage/35 bg-sage-soft px-2 py-0.5 font-mono-num text-[11px] font-semibold text-sage">
                  {MODE_LABELS[mode]}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-hairline bg-canvas/70 px-2.5 py-2">
                  <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
                    Durée
                  </p>
                  <p className="mt-0.5 font-mono-num text-sm font-bold text-ink">
                    {durationSeconds >= 60 ? formatHumanDuration(durationSeconds) : '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-hairline bg-canvas/70 px-2.5 py-2">
                  <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
                    Défis
                  </p>
                  <p className="mt-0.5 font-mono-num text-sm font-bold text-ink">
                    {challenges.length}
                  </p>
                </div>
                <div className="rounded-lg border border-hairline bg-canvas/70 px-2.5 py-2">
                  <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
                    Joueurs
                  </p>
                  <p className="mt-0.5 font-mono-num text-sm font-bold text-sage">
                    {selectedFriendIds.length + 1}
                  </p>
                </div>
              </div>

              {challenges.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline pt-2.5 text-[11px] text-ink-secondary">
                  <span className="inline-flex items-center gap-1 font-semibold text-ink">
                    <TrendingUp className="h-3.5 w-3.5 text-sage" />
                    Charge :
                  </span>
                  {workloadSummary.repsPerHourPerPerson > 0 && (
                    <span>
                      ~
                      <strong className="font-mono-num text-sage">
                        {workloadSummary.repsPerHourPerPerson}
                      </strong>{' '}
                      reps/h/pers.
                    </span>
                  )}
                  {workloadSummary.timerMinutesPerPerson > 0 && (
                    <span>
                      <strong className="font-mono-num text-steel">
                        {workloadSummary.timerMinutesPerPerson} min
                      </strong>{' '}
                      chrono/pers.
                    </span>
                  )}
                  {workloadSummary.totalPhotos > 0 && (
                    <span>
                      <strong className="font-mono-num text-copper">
                        {workloadSummary.totalPhotos}
                      </strong>{' '}
                      photos
                    </span>
                  )}
                  {!isCoopMode && workloadSummary.totalPoints > 0 && (
                    <span className="font-mono-num font-semibold text-copper">
                      {workloadSummary.totalPoints} pts
                    </span>
                  )}
                </div>
              )}

              {(!isStep1Complete || !isStep2Complete) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5 text-xs">
                  {!isStep1Complete && (
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="rounded-md border border-copper/45 bg-copper-soft px-2.5 py-1 text-[11px] font-semibold text-copper cursor-pointer"
                    >
                      Compléter le titre / durée (Étape 1)
                    </button>
                  )}
                  {!isStep2Complete && (
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="rounded-md border border-copper/45 bg-copper-soft px-2.5 py-1 text-[11px] font-semibold text-copper cursor-pointer"
                    >
                      Ajouter au moins 1 défi (Étape 2)
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Sélection des amis & équipes */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold tracking-tight text-ink">
                    Inviter des amis
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Ajoute tes amis maintenant ou partage le code/QR code juste après.
                  </p>
                </div>
                <span className="shrink-0 font-mono-num text-xs font-semibold text-sage">
                  {selectedFriendIds.length + 1} participant
                  {selectedFriendIds.length > 0 ? 's' : ''}
                </span>
              </div>

              {mode === 'competitive_teams' && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-sage/35 bg-sage-soft/50 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={profile.display_name} src={profile.avatar_url} size="sm" />
                    <span className="truncate text-sm font-semibold text-ink">
                      {profile.display_name} (Toi)
                    </span>
                  </div>
                  <select
                    aria-label="Ton équipe"
                    value={teamAssignments[profile.id] || 'Équipe A'}
                    onChange={(e) =>
                      setTeamAssignments((prev) => ({ ...prev, [profile.id]: e.target.value }))
                    }
                    className="shrink-0 rounded-md border border-hairline-strong bg-surface-elevated px-2.5 py-1 text-xs text-ink focus:border-copper/60 focus:outline-none"
                  >
                    {teamOptions.map((teamName) => (
                      <option key={teamName} value={teamName}>
                        {teamName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {friends.length === 0 ? (
                <p className="rounded-lg border border-dashed border-hairline bg-surface/50 px-3.5 py-3 text-xs text-ink-muted">
                  Tu pourras inviter n’importe qui via le code de session ou le QR code dès qu’elle
                  sera créée.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {friends.map((f) => {
                    const friend = f.friend;
                    if (!friend) return null;
                    const checked = selectedFriendIds.includes(friend.id);
                    return (
                      <div
                        key={f.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleFriend(friend.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleFriend(friend.id);
                          }
                        }}
                        className={`flex min-w-0 items-center justify-between gap-3 rounded-lg border p-3 transition-colors cursor-pointer ${
                          checked
                            ? 'border-sage/45 bg-sage-soft'
                            : 'border-hairline bg-surface hover:border-hairline-strong'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={friend.display_name} src={friend.avatar_url} size="sm" />
                          <span className="truncate text-sm font-medium text-ink">
                            {friend.display_name}
                          </span>
                        </div>
                        {checked && mode === 'competitive_teams' ? (
                          <select
                            aria-label={`Équipe de ${friend.display_name}`}
                            value={teamAssignments[friend.id] || 'Équipe A'}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setTeamAssignments((prev) => ({
                                ...prev,
                                [friend.id]: e.target.value,
                              }))
                            }
                            className="shrink-0 rounded-md border border-hairline-strong bg-surface-elevated px-2 py-1 text-xs text-ink focus:border-copper/60 focus:outline-none"
                          >
                            {teamOptions.map((teamName) => (
                              <option key={teamName} value={teamName}>
                                {teamName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                              checked
                                ? 'border-sage bg-sage text-canvas font-bold'
                                : 'border-hairline-strong'
                            }`}
                          >
                            {checked ? '✓' : ''}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Enregistrer comme modèle */}
            <label className="flex items-start gap-3 rounded-xl border border-hairline bg-surface p-4 transition-colors hover:border-hairline-strong cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsTemplate}
                onChange={(e) => setSaveAsTemplate(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-hairline-strong bg-canvas accent-copper cursor-pointer"
              />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">
                  <Bookmark className="h-3.5 w-3.5 shrink-0 text-copper" />
                  Enregistrer comme modèle
                </p>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Retrouve cette configuration dans « Mes modèles » pour la relancer en 1 tap.
                </p>
              </div>
            </label>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-coral/35 bg-coral-soft px-4 py-3 text-sm text-coral"
          >
            {error}
          </div>
        )}

        {/* Navigation claire en bas du wizard */}
        <div className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
          {step === 1 ? (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-11 rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            >
              Annuler
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as WizardStep)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Précédent
            </button>
          )}

          {step < 3 ? (
            <button
              key="wizard-next-step"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                handleNextStep();
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-ink px-5 py-2.5 font-display text-sm font-bold text-canvas transition-opacity hover:opacity-90 active:scale-[0.99] cursor-pointer"
            >
              <span>{step === 1 ? 'Suivant · Défis' : 'Suivant · Amis'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              key="wizard-submit-session"
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-ink px-6 py-2.5 font-display text-sm font-bold text-canvas transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Création...' : 'Créer la session'}
            </button>
          )}
        </div>
      </form>

      <ChallengeLibraryModal
        open={libraryOpen}
        durationSeconds={Math.max(60, durationSeconds)}
        existingTitles={challenges.map((c) => c.title)}
        onAdd={(draft) => {
          setChallenges((prev) => [...prev, draft]);
          setError(null);
        }}
        onClose={() => setLibraryOpen(false)}
      />

      {editingIndex !== null && challenges[editingIndex] && (
        <ChallengeFormModal
          key={`edit-draft-${editingIndex}`}
          open={editingIndex !== null}
          mode={mode}
          sessionMode={mode}
          sessionDurationSeconds={Math.max(60, durationSeconds)}
          initialChallenge={challenges[editingIndex]}
          exercises={exercises}
          mostUsedExercises={mostUsedExercises}
          onClose={() => setEditingIndex(null)}
          onSubmit={async (updatedDraft) => {
            setChallenges((prev) =>
              prev.map((item, idx) => (idx === editingIndex ? updatedDraft : item)),
            );
            setEditingIndex(null);
          }}
        />
      )}
    </>
  );
}
