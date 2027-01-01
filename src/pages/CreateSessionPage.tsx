import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  BookmarkX,
  BookOpen,
  Camera,
  CheckSquare,
  ChevronDown,
  Clock,
  Hash,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  Timer,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { SESSION_PRESETS } from '../lib/presets';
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

export function CreateSessionPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromSessionId = searchParams.get('from');
  const inviteFriendId = searchParams.get('invite');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<SessionMode>('coop');
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(0);
  const [challenges, setChallenges] = useState<CreateChallengeDraft[]>([]);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);

  // Panneau modèles repliable (fermé par défaut)
  const [templatesOpen, setTemplatesOpen] = useState(false);

  // Modales bibliothèque & édition de défi
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  // Modèles personnalisés & pré-remplissage (?from=)
  const [customTemplates, setCustomTemplates] = useState<SessionBundle[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [removingTemplateId, setRemovingTemplateId] = useState<string | null>(null);
  const [activeSourceLabel, setActiveSourceLabel] = useState<string | null>(null);
  const [prefillError, setPrefillError] = useState<string | null>(null);

  // Friends invite
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [teamAssignments, setTeamAssignments] = useState<Record<string, string>>({});

  // Catalogue d'exercices sport & historique utilisateur pour suggestions
  const [exercises, setExercises] = useState<ExerciseDefinition[]>(CANONICAL_EXERCISES);
  const [userSessions, setUserSessions] = useState<SessionBundle[]>([]);

  // New challenge inline form
  const [newExerciseId, setNewExerciseId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'sport' | 'gaming' | 'fun' | 'other'>('sport');
  const [newScope, setNewScope] = useState<ChallengeScope>('individual');
  const [newType, setNewType] = useState<ChallengeType>('counter');
  const [newTarget, setNewTarget] = useState(100);
  const [newUnit, setNewUnit] = useState('pompes');
  const [newQuickSteps, setNewQuickSteps] = useState('5, 10, 20, 50');
  const [newPoints, setNewPoints] = useState(100);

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

  const applyPreset = (presetId: string) => {
    const preset = SESSION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setTitle(preset.name);
    setDescription('');
    setMode(preset.mode);
    setHours(Math.floor(preset.duration_seconds / 3600));
    setMinutes(Math.floor((preset.duration_seconds % 3600) / 60));
    setChallenges(preset.challenges.map((c) => ({ ...c })));
    setActiveSourceLabel(null);
    setPrefillError(null);
    setError(null);
    setTemplatesOpen(false);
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
    setTemplatesOpen(false);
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
          : Math.max(10, Math.round(Number.isFinite(newPoints) ? newPoints : 10)),
      interval_minutes: newType === 'photo_periodic' ? 60 : null,
    };

    setChallenges((prev) => [...prev, draft]);
    setNewTitle('');
    setNewExerciseId(null);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const durationSeconds = hours * 3600 + minutes * 60;
    if (!title.trim()) {
      setError('Donne un titre à ta session.');
      return;
    }
    if (durationSeconds < 60) {
      setError('La durée doit être d’au moins 1 minute.');
      return;
    }
    if (challenges.length === 0) {
      setError('Ajoute au moins un défi à la liste.');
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

  if (!profile) return null;

  const teamOptions = Array.from(
    new Set(['Équipe A', 'Équipe B', 'Équipe C', ...Object.values(teamAssignments).filter(Boolean)]),
  );

  const isSportUnified = newCategory === 'sport' && (newType === 'counter' || newType === 'timer');

  return (
    <>
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 pb-10">
      <header className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Retour"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="truncate font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
            Créer une session
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setTemplatesOpen((prev) => !prev)}
          aria-expanded={templatesOpen}
          aria-controls="session-templates-panel"
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            templatesOpen
              ? 'border-sage/45 bg-sage-soft text-sage'
              : 'border-hairline-strong bg-surface text-ink hover:bg-surface-elevated'
          }`}
        >
          <Sparkles className={`h-3.5 w-3.5 ${templatesOpen ? 'text-sage' : 'text-copper'}`} />
          <span>Modèles</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              templatesOpen ? 'rotate-180 text-sage' : 'text-ink-muted'
            }`}
          />
        </button>
      </header>

      {templatesOpen && (
        <div
          id="session-templates-panel"
          className="rounded-xl border border-hairline-strong bg-surface p-4 space-y-5 animate-home-morph"
        >
          {/* Mes modèles personnalisés */}
          <section className="space-y-3">
            <p className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              <Bookmark className="h-3.5 w-3.5 text-copper" />
              Mes modèles personnalisés
            </p>

            {templatesLoading ? (
              <div className="rounded-xl border border-hairline bg-canvas/60 px-4 py-3 text-xs text-ink-muted">
                Chargement de tes modèles...
              </div>
            ) : customTemplates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-hairline-strong bg-canvas/40 px-4 py-3.5 text-xs text-ink-muted">
                Aucun modèle enregistré pour le moment. Coche « Sauvegarder comme modèle réutilisable » ci-dessous ou marque une session depuis l’historique.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {customTemplates.map((tpl) => {
                  const isRemoving = removingTemplateId === tpl.session.id;
                  return (
                    <div
                      key={tpl.session.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => applyCustomTemplate(tpl)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          applyCustomTemplate(tpl);
                        }
                      }}
                      className="group relative rounded-xl border border-hairline bg-canvas/75 p-4 text-left transition-colors hover:border-copper/45 hover:bg-surface-elevated/70 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-sm font-bold text-ink line-clamp-1">
                          {tpl.session.title}
                        </p>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={(e) => void handleRemoveTemplate(e, tpl.session.id)}
                          className="rounded-md p-1 text-ink-muted hover:bg-coral-soft hover:text-coral transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                          title="Retirer des modèles"
                          aria-label={`Retirer « ${tpl.session.title} » des modèles`}
                        >
                          <BookmarkX className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary line-clamp-2">
                        {tpl.session.description || MODE_LABELS[tpl.session.mode]}
                      </p>
                      <p className="mt-2.5 font-mono-num text-[11px] font-medium text-copper">
                        {tpl.challenges.length} défis · {formatHumanDuration(tpl.session.duration_seconds)} ·{' '}
                        {MODE_LABELS[tpl.session.mode]}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Modèles prêts à jouer */}
          <section className="border-t border-hairline pt-4 space-y-3">
            <p className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 text-sage" />
              Modèles prêts à jouer
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {SESSION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="rounded-xl border border-hairline bg-canvas/75 p-4 text-left transition-colors hover:border-hairline-strong hover:bg-surface-elevated/70 cursor-pointer"
                >
                  <p className="font-display text-sm font-bold text-ink">{preset.name}</p>
                  <p className="mt-1 text-xs text-ink-secondary line-clamp-2">{preset.subtitle}</p>
                  <p className="mt-2.5 font-mono-num text-[11px] font-semibold text-sage">
                    {preset.challenges.length} défis · {formatHumanDuration(preset.duration_seconds)}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeSourceLabel && (
        <div className="flex items-center gap-2.5 rounded-xl border border-sage/35 bg-sage-soft px-4 py-3 text-xs text-ink">
          <RotateCcw className="h-4 w-4 shrink-0 text-sage" />
          <span>
            Pré-rempli depuis <strong className="font-semibold text-sage">« {activeSourceLabel} »</strong> — ajuste les défis, la durée ou les amis avant de lancer.
          </span>
        </div>
      )}

      {prefillError && (
        <div className="rounded-xl border border-copper/45 bg-copper-soft px-4 py-3 text-xs text-ink">
          {prefillError}
        </div>
      )}

      {/* Paramètres principaux */}
      <section className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Nom de la session
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Session 1h — Entre amis"
              className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Description (optionnel)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex : Règles maison, gages..."
              className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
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
                desc: '1 objectif commun + stats individuelles',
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
                title: 'Compétitif Équipes',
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
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-sage/45 bg-sage-soft text-ink'
                      : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:bg-surface-elevated/60'
                  }`}
                >
                  <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${active ? 'text-sage' : 'text-ink-muted'}`} />
                  <div>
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
            {/* Saisie manuelle principale (pré-remplie à 1h 00) */}
            <div className="inline-flex items-center gap-2.5 self-start rounded-xl border border-hairline-strong bg-surface px-3.5 py-2.5">
              <Clock className="h-4 w-4 shrink-0 text-sage" />
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={72}
                  aria-label="Heures"
                  value={hours}
                  onChange={(e) =>
                    setHours(Math.max(0, Math.min(72, Number(e.target.value) || 0)))
                  }
                  className="w-16 rounded-lg border border-hairline-strong bg-canvas px-2.5 py-1.5 text-center font-mono-num text-base font-bold text-ink focus:border-copper/60 focus:outline-none"
                />
                <span className="font-mono-num text-xs font-semibold text-ink-secondary">h</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  aria-label="Minutes"
                  value={minutes}
                  onChange={(e) =>
                    setMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))
                  }
                  className="w-16 rounded-lg border border-hairline-strong bg-canvas px-2.5 py-1.5 text-center font-mono-num text-base font-bold text-ink focus:border-copper/60 focus:outline-none"
                />
                <span className="font-mono-num text-xs font-semibold text-ink-secondary">min</span>
              </div>
            </div>

            {/* 3 suggestions issues des durées les plus fréquentes de l'utilisateur */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-ink-muted">Suggestions :</span>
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
                    }}
                    className={`rounded-lg border px-3 py-2 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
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
          </div>
        </div>
      </section>

      {/* Inviter des amis enregistrés */}
      <section className="border-t border-hairline pt-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold tracking-tight text-ink">
              Ajouter des amis
            </h2>
            <p className="text-xs text-ink-secondary">
              Sélectionne tes amis maintenant ou partage le code/QR code juste après.
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-sage">
            {selectedFriendIds.length + 1} participant{selectedFriendIds.length > 0 ? 's' : ''}
          </span>
        </div>

        {friends.length === 0 ? (
          <p className="text-xs text-ink-muted">
            Tu pourras inviter n’importe qui via le code de session dès qu’elle sera créée.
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
                  onClick={() => toggleFriend(friend.id)}
                  className={`flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors cursor-pointer ${
                    checked
                      ? 'border-sage/45 bg-sage-soft'
                      : 'border-hairline bg-surface hover:border-hairline-strong'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={friend.display_name} src={friend.avatar_url} size="sm" />
                    <span className="truncate text-sm font-medium text-ink">
                      {friend.display_name}
                    </span>
                  </div>
                  {checked && mode === 'competitive_teams' ? (
                    <select
                      value={teamAssignments[friend.id] || 'Équipe A'}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setTeamAssignments((prev) => ({ ...prev, [friend.id]: e.target.value }))
                      }
                      className="rounded-md border border-hairline-strong bg-surface-elevated px-2 py-1 text-xs text-ink focus:border-copper/60 focus:outline-none"
                    >
                      {teamOptions.map((teamName) => (
                        <option key={teamName} value={teamName}>
                          {teamName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`h-5 w-5 rounded-md border flex items-center justify-center text-xs ${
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

      {/* Liste des défis */}
      <section className="border-t border-hairline pt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-sage" />
            Bibliothèque d’idées
          </button>
        </div>

        {/* Aperçu de la charge & du rythme conseillé */}
        {challenges.length > 0 && (() => {
          const durationSec = Math.max(60, hours * 3600 + minutes * 60);
          const summary = computeBuilderWorkloadSummary({
            challenges,
            durationSeconds: durationSec,
            participantsCount: selectedFriendIds.length + 1,
            mode,
          });
          return (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-hairline bg-surface px-3.5 py-2.5 text-[11px] text-ink-secondary">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <TrendingUp className="h-3.5 w-3.5 text-sage" />
                Charge estimée :
              </span>
              {summary.repsPerHourPerPerson > 0 && (
                <span>
                  ~<strong className="font-mono-num text-sage">{summary.repsPerHourPerPerson}</strong> reps/h par pers.
                </span>
              )}
              {summary.timerMinutesPerPerson > 0 && (
                <span>
                  <strong className="font-mono-num text-steel">{summary.timerMinutesPerPerson} min</strong> chrono/pers.
                </span>
              )}
              {summary.totalPhotos > 0 && (
                <span>
                  <strong className="font-mono-num text-copper">{summary.totalPhotos}</strong> photos
                </span>
              )}
              {summary.totalPoints > 0 && (
                <span className="ml-auto font-mono-num text-copper font-semibold">
                  {summary.totalPoints} pts en jeu
                </span>
              )}
            </div>
          );
        })()}

        {challenges.length > 0 && (
          <div className="divide-y divide-hairline border-y border-hairline">
            {challenges.map((c, idx) => {
              const Icon = TYPE_META[c.type].icon;
              return (
                <div
                  key={`${c.title}-${idx}`}
                  className="flex items-center justify-between gap-2 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-surface-elevated border border-hairline text-ink-secondary shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-ink">{c.title}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                        <span
                          className={
                            c.scope === 'collective' ? 'text-steel' : 'text-sage'
                          }
                        >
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
                        {c.type !== 'photo_periodic' && (
                          <>
                            <span className="text-ink-muted">•</span>
                            <span className="font-mono-num text-copper">{c.points} pts</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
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

        {/* Ajouter un nouveau défi */}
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
              className="w-full rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
            />
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
              className="col-span-2 sm:col-span-1 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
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
              className="rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
            >
              <option value="individual">Par personne (× nb joueurs)</option>
              <option value="collective">Collectif (objectif fixe)</option>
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
              className="rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
            >
              <option value="sport">Sport</option>
              <option value="gaming">Gaming</option>
              <option value="fun">Fun / Photo</option>
              <option value="other">Autre</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {newType !== 'boolean' && (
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
                className="rounded-lg border border-hairline-strong bg-canvas px-3 py-2 font-mono-num text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
              />
            )}

            {newType === 'counter' && (
              <>
                <input
                  type="text"
                  value={newUnit}
                  aria-label="Unité"
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder="Unité (pompes, wins...)"
                  className="rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                />
                <input
                  type="text"
                  value={newQuickSteps}
                  aria-label="Boutons rapides"
                  onChange={(e) => setNewQuickSteps(e.target.value)}
                  placeholder="Boutons (5, 10, 25)"
                  className="rounded-lg border border-hairline-strong bg-canvas px-3 py-2 font-mono-num text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                />
              </>
            )}

            {newType !== 'photo_periodic' && (
              <div className="relative">
                <input
                  type="number"
                  min={10}
                  max={10000}
                  step={10}
                  value={newPoints}
                  aria-label="Points attribués"
                  onChange={(e) => setNewPoints(Number(e.target.value))}
                  placeholder="Points"
                  className="w-full rounded-lg border border-hairline-strong bg-canvas py-2 pl-3 pr-10 font-mono-num text-xs text-copper placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono-num text-[11px] text-ink-muted">
                  pts
                </span>
              </div>
            )}
          </div>

          {newType === 'photo_periodic' && (
            <p className="text-[11px] text-ink-muted">
              Les défis photo/heure ne rapportent pas de points et ne bloquent pas la fin de session.
            </p>
          )}

          <button
            type="button"
            onClick={handleAddChallenge}
            disabled={!newTitle.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-hover disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-4 w-4 text-sage" />
            Ajouter à la liste
          </button>
        </div>
      </section>

      <div className="border-t border-hairline pt-6">
        <label className="flex items-start gap-3 rounded-xl border border-hairline bg-surface p-4 hover:border-hairline-strong transition-colors cursor-pointer">
          <input
            type="checkbox"
            checked={saveAsTemplate}
            onChange={(e) => setSaveAsTemplate(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-hairline-strong bg-canvas accent-copper cursor-pointer"
          />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">
              <Bookmark className="h-3.5 w-3.5 text-copper" />
              Sauvegarder comme modèle réutilisable
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Retrouve cette configuration dans « Mes modèles personnalisés » pour la relancer en 1 clic.
            </p>
          </div>
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-coral/35 bg-coral-soft px-4 py-3 text-sm text-coral"
        >
          {error}
        </div>
      )}

      <div className="flex justify-end gap-3 border-t border-hairline pt-5">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="rounded-lg border border-hairline-strong bg-surface px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-ink px-6 py-2.5 font-display text-sm font-bold text-canvas hover:bg-white active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
        >
          {submitting ? 'Création...' : 'Créer la session'}
        </button>
      </div>
    </form>

      <ChallengeLibraryModal
        open={libraryOpen}
        durationSeconds={Math.max(60, hours * 3600 + minutes * 60)}
        existingTitles={challenges.map((c) => c.title)}
        onAdd={(draft) => setChallenges((prev) => [...prev, draft])}
        onClose={() => setLibraryOpen(false)}
      />

      {editingIndex !== null && challenges[editingIndex] && (
        <ChallengeFormModal
          key={`edit-draft-${editingIndex}`}
          open={editingIndex !== null}
          mode={mode}
          sessionDurationSeconds={Math.max(60, hours * 3600 + minutes * 60)}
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
