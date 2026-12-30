import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bookmark,
  Camera,
  Clock,
  Filter,
  History as HistoryIcon,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Profile, SessionBundle, SessionMode } from '../types';
import { computeStandings, getActiveLogs, getSessionElapsedSeconds } from '../lib/stats';
import { formatHumanDuration, formatShortDate } from '../lib/format';
import { Avatar } from '../components/Avatar';
import { SessionTemplateActions } from '../components/SessionTemplateActions';

const MODE_LABELS: Record<SessionMode, string> = {
  coop: 'Coopératif',
  competitive_solo: 'Compétitif Solo',
  competitive_teams: 'Équipes',
};

export function HistoryPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState<'all' | SessionMode>('all');
  const [friendFilter, setFriendFilter] = useState<string>('all');
  const [templatesOnly, setTemplatesOnly] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const list = await dataService.listMySessions(profile.id);
      setBundles(list);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!profile) return null;

  const handleTemplateChange = (sessionId: string, isTemplate: boolean) => {
    setBundles((prev) =>
      prev.map((b) =>
        b.session.id === sessionId ? { ...b, session: { ...b.session, is_template: isTemplate } } : b,
      ),
    );
  };

  // Liste unique de toutes les personnes avec qui on a joué
  const teammateMap = new Map<string, Profile>();
  for (const b of bundles) {
    for (const p of b.participants) {
      if (p.user_id !== profile.id && p.profile) {
        teammateMap.set(p.user_id, p.profile);
      }
    }
  }
  const teammates = Array.from(teammateMap.values());
  const templatesCount = bundles.filter((b) => Boolean(b.session.is_template)).length;

  const filtered = bundles.filter((b) => {
    if (modeFilter !== 'all' && b.session.mode !== modeFilter) return false;
    if (friendFilter !== 'all' && !b.participants.some((p) => p.user_id === friendFilter)) {
      return false;
    }
    if (templatesOnly && !b.session.is_template) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-zinc-100">Historique des sessions</h1>
        <p className="text-sm text-zinc-400">
          Retrouve tous vos anciens défis, les participants présents, les photos souvenirs et les bilans.
        </p>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
          <Filter className="h-3.5 w-3.5" />
          Filtres :
        </div>

        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as 'all' | SessionMode)}
          className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:outline-none"
        >
          <option value="all">Tous les modes</option>
          <option value="coop">Coopératif</option>
          <option value="competitive_solo">Compétitif Solo</option>
          <option value="competitive_teams">Compétitif Équipes</option>
        </select>

        <select
          value={friendFilter}
          onChange={(e) => setFriendFilter(e.target.value)}
          className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:outline-none"
        >
          <option value="all">Avec n’importe quel ami</option>
          {teammates.map((t) => (
            <option key={t.id} value={t.id}>
              Avec {t.display_name}
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-pressed={templatesOnly}
          onClick={() => setTemplatesOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            templatesOnly
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-amber-500/40 hover:text-amber-300'
          }`}
        >
          <Bookmark className={`h-3.5 w-3.5 ${templatesOnly ? 'fill-current' : ''}`} />
          Modèles{templatesCount > 0 ? ` (${templatesCount})` : ''}
        </button>

        <span className="ml-auto font-mono-num text-xs text-zinc-500">
          {filtered.length} session{filtered.length > 1 ? 's' : ''}
        </span>
      </div>

      {/* Liste */}
      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center text-sm text-zinc-500">
          Chargement de l’historique...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center">
          <HistoryIcon className="mx-auto h-8 w-8 text-zinc-600" />
          <p className="mt-2 text-sm text-zinc-300">Aucune session ne correspond à ces filtres.</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((bundle) => {
            const { session, participants, challenges } = bundle;
            const standings = computeStandings(bundle);
            const activeLogs = getActiveLogs(bundle.logs);
            const photosCount = activeLogs.filter((l) => Boolean(l.photo_path)).length;
            const mvp = standings.participants[0];
            const elapsed = getSessionElapsedSeconds(session);
            const isHost = session.host_id === profile.id;

            return (
              <div
                key={session.id}
                onClick={() => navigate(`/sessions/${session.id}`)}
                className="rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-5 hover:border-emerald-500/40 transition-all cursor-pointer"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          session.status === 'completed'
                            ? 'bg-zinc-800 text-zinc-300'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {session.status === 'completed' ? 'Terminée' : 'En cours'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800/70 px-2.5 py-0.5 text-zinc-300">
                        {session.mode === 'coop' ? (
                          <Users className="h-3 w-3" />
                        ) : (
                          <Swords className="h-3 w-3" />
                        )}
                        {MODE_LABELS[session.mode]}
                      </span>
                      {session.is_template && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-300">
                          <Bookmark className="h-3 w-3 fill-current" />
                          Modèle
                        </span>
                      )}
                      <span className="text-zinc-500">
                        {formatShortDate(session.started_at || session.created_at)}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-bold text-zinc-100">{session.title}</h2>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-zinc-500" />
                        {formatHumanDuration(elapsed)} / {formatHumanDuration(session.duration_seconds)}
                      </span>
                      <span>{challenges.length} défis</span>
                      {photosCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-300/90">
                          <Camera className="h-3.5 w-3.5" />
                          {photosCount} photo{photosCount > 1 ? 's' : ''}
                        </span>
                      )}
                      {mvp && mvp.points > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <Trophy className="h-3.5 w-3.5" />
                          MVP : {mvp.profile.display_name}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right score */}
                  <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1 shrink-0">
                    <p className="font-mono-num text-2xl font-bold text-emerald-400">
                      {standings.overallCompletionPct}%
                    </p>
                    <p className="text-xs text-zinc-500">
                      {standings.completedChallengesCount}/{standings.totalChallengeInstances} objectifs
                    </p>
                  </div>
                </div>

                {/* Participants & actions modèles/relance */}
                <div className="mt-4 pt-3.5 border-t border-zinc-800/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-zinc-500 mr-1">
                      Avec :
                    </span>
                    {participants.map((p) => (
                      <div
                        key={p.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950/70 py-1 pl-1 pr-2.5 text-xs text-zinc-200"
                      >
                        <Avatar
                          name={p.profile?.display_name || 'Ami'}
                          src={p.profile?.avatar_url}
                          size="xs"
                        />
                        <span>{p.profile?.display_name || 'Joueur'}</span>
                        {p.team_name && (
                          <span className="text-[10px] text-indigo-300">({p.team_name})</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="shrink-0">
                    <SessionTemplateActions
                      session={session}
                      isHost={isHost}
                      compact
                      onTemplateChange={(next) => handleTemplateChange(session.id, next)}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
