import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { SessionPreset } from '../lib/presets';
import { getFrequentSessionDurations } from '../lib/stats';
import { sessionBundleToDraft } from '../lib/templates';
import { computeBuilderWorkloadSummary } from '../lib/challengeLibrary';
import { CANONICAL_EXERCISES, getMostUsedExercises } from '../lib/exercises';
import type {
  CreateChallengeDraft,
  ExerciseDefinition,
  Friendship,
  SessionBundle,
  SessionMode,
  SessionRankingRule,
} from '../types';
import type { WizardStep } from '../components/create-session/wizardTypes';

export function useCreateSessionWizard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromSessionId = searchParams.get('from');
  const inviteFriendId = searchParams.get('invite');

  const [step, setStep] = useState<WizardStep>(1);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<SessionMode>('coop');
  const [rankingRule, setRankingRule] = useState<SessionRankingRule>('points');
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(0);
  const [challenges, setChallenges] = useState<CreateChallengeDraft[]>([]);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);

  // Panneau démarrage rapide (Presets & Modèles) sur l'étape 1 — fermé par défaut
  const [quickStartOpen, setQuickStartOpen] = useState(false);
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
            setRankingRule(draft.ranking_rule);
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

  const isTimeRace = mode === 'competitive_solo' && rankingRule === 'time';

  const handleModeChange = (nextMode: SessionMode) => {
    setMode(nextMode);
    if (nextMode !== 'competitive_solo') {
      setRankingRule('points');
      if (hours === 0 && minutes === 0) {
        setHours(1);
        setMinutes(0);
      }
    }
    if (error) setError(null);
  };

  const handleRankingRuleChange = (nextRule: SessionRankingRule) => {
    setRankingRule(nextRule);
    if (nextRule === 'time') {
      setHours(0);
      setMinutes(0);
    } else if (hours === 0 && minutes === 0) {
      setHours(1);
      setMinutes(0);
    }
    if (error) setError(null);
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (error) setError(null);
  };

  const handleHoursChange = (value: number) => {
    setHours(Math.max(0, Math.min(72, value)));
    if (error) setError(null);
  };

  const handleMinutesChange = (value: number) => {
    setMinutes(Math.max(0, Math.min(59, value)));
    if (error) setError(null);
  };

  const handleSelectDurationChip = (chipHours: number, chipMinutes: number) => {
    setHours(chipHours);
    setMinutes(chipMinutes);
    if (error) setError(null);
  };

  const applyPreset = (preset: SessionPreset) => {
    setTitle(preset.name);
    setDescription('');
    setMode(preset.mode);
    setRankingRule('points');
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
    setRankingRule(draft.ranking_rule);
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
        ranking_rule: 'points',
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
      const isTplRace = draft.mode === 'competitive_solo' && draft.ranking_rule === 'time';
      const tplDuration =
        isTplRace && draft.duration_seconds <= 0
          ? 0
          : Math.max(60, draft.hours * 3600 + draft.minutes * 60);
      const mergedFriends = Array.from(new Set([...draft.invitedFriendIds, ...selectedFriendIds]));
      const created = await dataService.createSession(profile.id, {
        title: draft.title,
        description: draft.description.trim() || undefined,
        mode: draft.mode,
        ranking_rule: draft.ranking_rule,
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

  const handleTeamChange = (userId: string, teamName: string) => {
    setTeamAssignments((prev) => ({ ...prev, [userId]: teamName }));
  };

  const addChallenge = (draft: CreateChallengeDraft) => {
    const normalized =
      isTimeRace && draft.type !== 'photo_periodic'
        ? { ...draft, scope: 'individual' as const, points: 0 }
        : draft;
    setChallenges((prev) => [...prev, normalized]);
    setError(null);
  };

  const updateChallengeAt = (index: number, updatedDraft: CreateChallengeDraft) => {
    const normalized =
      isTimeRace && updatedDraft.type !== 'photo_periodic'
        ? { ...updatedDraft, scope: 'individual' as const, points: 0 }
        : updatedDraft;
    setChallenges((prev) => prev.map((item, idx) => (idx === index ? normalized : item)));
    setEditingIndex(null);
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

  const hasValidDuration = isTimeRace ? durationSeconds === 0 || durationSeconds >= 60 : durationSeconds >= 60;

  const handleNextStep = () => {
    if (step === 1) {
      if (!title.trim()) {
        setError('Donne un titre à ta session avant de continuer.');
        return;
      }
      if (!hasValidDuration) {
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
    if (!hasValidDuration) {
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
      const normalizedChallenges = isTimeRace
        ? challenges.map((c) =>
            c.type === 'photo_periodic'
              ? c
              : { ...c, scope: 'individual' as const, points: 0 },
          )
        : challenges;

      const created = await dataService.createSession(profile.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        mode,
        ranking_rule: isTimeRace ? 'time' : 'points',
        duration_seconds: durationSeconds,
        invited_friend_ids: selectedFriendIds,
        team_assignments: {
          [profile.id]: teamAssignments[profile.id] || 'Équipe A',
          ...teamAssignments,
        },
        challenges: normalizedChallenges,
        is_template: saveAsTemplate,
      });
      navigate(`/sessions/${created.id}`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
            ? err.message
            : 'Erreur lors de la création.';
      setError(msg);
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

  const teamOptions = Array.from(
    new Set([
      'Équipe A',
      'Équipe B',
      'Équipe C',
      ...Object.values(teamAssignments).filter(Boolean),
    ]),
  );

  const isCoopMode = mode === 'coop';
  const isStep1Complete = title.trim().length > 0 && hasValidDuration;
  const isStep2Complete = challenges.length > 0;
  const isReadyToLaunch = isStep1Complete && isStep2Complete;
  const isBusy = submitting || expressLaunchingId !== null;

  return {
    profile,
    navigate,
    step,
    title,
    description,
    setDescription,
    mode,
    rankingRule,
    isTimeRace,
    hours,
    minutes,
    challenges,
    saveAsTemplate,
    setSaveAsTemplate,
    quickStartOpen,
    setQuickStartOpen,
    expressLaunchingId,
    libraryOpen,
    setLibraryOpen,
    editingIndex,
    setEditingIndex,
    customTemplates,
    templatesLoading,
    removingTemplateId,
    activeSourceLabel,
    prefillError,
    friends,
    selectedFriendIds,
    teamAssignments,
    exercises,
    mostUsedExercises,
    suggestedDurations,
    durationSeconds,
    workloadSummary,
    teamOptions,
    isCoopMode,
    isStep1Complete,
    isStep2Complete,
    isReadyToLaunch,
    isBusy,
    submitting,
    error,
    goToStep,
    handleModeChange,
    handleRankingRuleChange,
    handleTitleChange,
    handleHoursChange,
    handleMinutesChange,
    handleSelectDurationChip,
    applyPreset,
    applyCustomTemplate,
    handleExpressLaunchPreset,
    handleExpressLaunchTemplate,
    handleRemoveTemplate,
    toggleFriend,
    handleTeamChange,
    addChallenge,
    updateChallengeAt,
    removeChallenge,
    moveChallenge,
    handleNextStep,
    submitSession,
    handleFormSubmit,
  };
}
