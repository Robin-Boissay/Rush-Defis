import type {
  Challenge,
  Friendship,
  Profile,
  ProgressLog,
  ProgressLogReaction,
  Session,
  SessionParticipant,
} from '../types';
import { SESSION_PRESETS } from '../lib/presets';
import { sanitizeFeaturedHighlights } from '../lib/profileHighlights';

export interface DemoDatabase {
  signedInUserId: string | null;
  profiles: Profile[];
  friendships: Friendship[];
  sessions: Session[];
  participants: SessionParticipant[];
  challenges: Challenge[];
  logs: ProgressLog[];
  reactions?: ProgressLogReaction[];
}

const STORAGE_KEY = 'rush_defis_demo_db_v1';
export const DEMO_GUEST_USER_ID = 'demo-user-guest';

function makeDemoPhotoSvg(label: string, accent: string, timeLabel: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#18181b"/>
        <stop offset="100%" stop-color="#09090b"/>
      </linearGradient>
    </defs>
    <rect width="800" height="600" fill="url(#bg)"/>
    <circle cx="650" cy="120" r="180" fill="${accent}" opacity="0.14"/>
    <circle cx="150" cy="480" r="140" fill="#6366f1" opacity="0.12"/>
    <rect x="44" y="44" width="712" height="512" rx="28" fill="none" stroke="#27272a" stroke-width="3"/>
    <rect x="76" y="76" width="160" height="40" rx="20" fill="${accent}" opacity="0.2"/>
    <text x="156" y="102" text-anchor="middle" fill="${accent}" font-family="system-ui, sans-serif" font-size="18" font-weight="700">${timeLabel}</text>
    <text x="400" y="305" text-anchor="middle" fill="#f4f4f5" font-family="system-ui, sans-serif" font-size="38" font-weight="700">${label}</text>
    <text x="400" y="355" text-anchor="middle" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="20">Photo souvenir · RushDéfis</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildInitialDemoDb(): DemoDatabase {
  const now = Date.now();
  const h = 3600 * 1000;
  const d = 24 * h;

  const profiles: Profile[] = [
    {
      id: 'demo-user-me',
      display_name: 'Alex (Toi)',
      avatar_url: null,
      friend_code: 'ALEX#4821',
      email: 'alex@gmail.com',
      featured_highlights: [
        { kind: 'achievement', id: 'reps-2500' },
        { kind: 'stat', id: 'total_reps' },
        { kind: 'stat', id: 'mvp_wins' },
      ],
      created_at: new Date(now - 60 * d).toISOString(),
    },
    {
      id: 'demo-user-lucas',
      display_name: 'Lucas',
      avatar_url: null,
      friend_code: 'LUCAS#1904',
      email: 'lucas@gmail.com',
      featured_highlights: [
        { kind: 'achievement', id: 'squad-10' },
        { kind: 'stat', id: 'total_reps' },
        { kind: 'stat', id: 'total_hours' },
      ],
      created_at: new Date(now - 55 * d).toISOString(),
    },
    {
      id: 'demo-user-emma',
      display_name: 'Emma',
      avatar_url: null,
      friend_code: 'EMMA#7732',
      email: 'emma@gmail.com',
      featured_highlights: [
        { kind: 'achievement', id: 'reps-2500' },
        { kind: 'stat', id: 'avg_completion' },
        { kind: 'stat', id: 'total_timer' },
      ],
      created_at: new Date(now - 50 * d).toISOString(),
    },
    {
      id: 'demo-user-hugo',
      display_name: 'Hugo',
      avatar_url: null,
      friend_code: 'HUGO#3310',
      email: 'hugo@gmail.com',
      featured_highlights: [
        { kind: 'achievement', id: 'veteran-5' },
        { kind: 'stat', id: 'total_sessions' },
        { kind: 'stat', id: 'top_exercise' },
      ],
      created_at: new Date(now - 45 * d).toISOString(),
    },
    {
      id: 'demo-user-chloe',
      display_name: 'Chloé',
      avatar_url: null,
      friend_code: 'CHLOE#5590',
      email: 'chloe@gmail.com',
      featured_highlights: [
        { kind: 'stat', id: 'total_sessions' },
        { kind: 'stat', id: 'total_hours' },
        { kind: 'achievement', id: 'veteran-5' },
      ],
      created_at: new Date(now - 40 * d).toISOString(),
    },
  ];

  const friendships: Friendship[] = [
    {
      id: 'fr-1',
      requester_id: 'demo-user-me',
      addressee_id: 'demo-user-lucas',
      status: 'accepted',
      created_at: new Date(now - 40 * d).toISOString(),
    },
    {
      id: 'fr-2',
      requester_id: 'demo-user-emma',
      addressee_id: 'demo-user-me',
      status: 'accepted',
      created_at: new Date(now - 35 * d).toISOString(),
    },
    {
      id: 'fr-3',
      requester_id: 'demo-user-me',
      addressee_id: 'demo-user-hugo',
      status: 'accepted',
      created_at: new Date(now - 20 * d).toISOString(),
    },
    {
      id: 'fr-4',
      requester_id: 'demo-user-chloe',
      addressee_id: 'demo-user-me',
      status: 'pending',
      created_at: new Date(now - 2 * d).toISOString(),
    },
  ];

  // Session 1 : Active (Marathon 10h en cours depuis 3h20 !)
  const s1Id = 'demo-session-live';
  const s1Start = new Date(now - 3.35 * h).toISOString();
  const marathonPreset = SESSION_PRESETS[0];

  // Session 2 : Terminée il y a 12 jours (Coop 10h)
  const s2Id = 'demo-session-past-1';
  const s2Start = new Date(now - 12 * d).toISOString();
  const s2End = new Date(now - 12 * d + 9.8 * h).toISOString();

  // Session 3 : Terminée il y a 28 jours (Compétitif Équipes 6h)
  const s3Id = 'demo-session-past-2';
  const s3Start = new Date(now - 28 * d).toISOString();
  const s3End = new Date(now - 28 * d + 6 * h).toISOString();

  const sessions: Session[] = [
    {
      id: s1Id,
      host_id: 'demo-user-me',
      title: 'Marathon 10h — Spécial Vacances',
      description: 'Notre liste légendaire : Minecraft, Bedwars, Weeklys, photos toutes les heures et le bloc sport !',
      mode: 'coop',
      status: 'active',
      duration_seconds: 10 * 3600,
      started_at: s1Start,
      paused_at: null,
      ended_at: null,
      elapsed_seconds_before_pause: 0,
      invite_code: '10H0',
      is_template: false,
      created_at: new Date(now - 4 * h).toISOString(),
    },
    {
      id: s2Id,
      host_id: 'demo-user-me',
      title: 'Défi 10h — Édition Automne',
      description: 'Première édition du concept en coop à 4.',
      mode: 'coop',
      status: 'completed',
      duration_seconds: 10 * 3600,
      started_at: s2Start,
      paused_at: null,
      ended_at: s2End,
      elapsed_seconds_before_pause: 0,
      invite_code: 'AUT1',
      is_template: true,
      created_at: new Date(now - 12 * d - h).toISOString(),
    },
    {
      id: s3Id,
      host_id: 'demo-user-lucas',
      title: 'Clash Équipes 6h — Sport & Gaming',
      description: 'Team Alpha vs Team Oméga',
      mode: 'competitive_teams',
      status: 'completed',
      duration_seconds: 6 * 3600,
      started_at: s3Start,
      paused_at: null,
      ended_at: s3End,
      elapsed_seconds_before_pause: 0,
      invite_code: 'CLSH',
      is_template: false,
      created_at: new Date(now - 28 * d - h).toISOString(),
    },
  ];

  const participants: SessionParticipant[] = [
    // Session 1
    { id: 'sp-1', session_id: s1Id, user_id: 'demo-user-me', team_name: null, role: 'host', joined_at: s1Start },
    { id: 'sp-2', session_id: s1Id, user_id: 'demo-user-lucas', team_name: null, role: 'member', joined_at: s1Start },
    { id: 'sp-3', session_id: s1Id, user_id: 'demo-user-emma', team_name: null, role: 'member', joined_at: s1Start },
    { id: 'sp-4', session_id: s1Id, user_id: 'demo-user-hugo', team_name: null, role: 'member', joined_at: s1Start },
    // Session 2
    { id: 'sp-5', session_id: s2Id, user_id: 'demo-user-me', team_name: null, role: 'host', joined_at: s2Start },
    { id: 'sp-6', session_id: s2Id, user_id: 'demo-user-lucas', team_name: null, role: 'member', joined_at: s2Start },
    { id: 'sp-7', session_id: s2Id, user_id: 'demo-user-emma', team_name: null, role: 'member', joined_at: s2Start },
    // Session 3
    { id: 'sp-8', session_id: s3Id, user_id: 'demo-user-me', team_name: 'Team Alpha', role: 'member', joined_at: s3Start },
    { id: 'sp-9', session_id: s3Id, user_id: 'demo-user-emma', team_name: 'Team Alpha', role: 'member', joined_at: s3Start },
    { id: 'sp-10', session_id: s3Id, user_id: 'demo-user-lucas', team_name: 'Team Oméga', role: 'host', joined_at: s3Start },
    { id: 'sp-11', session_id: s3Id, user_id: 'demo-user-hugo', team_name: 'Team Oméga', role: 'member', joined_at: s3Start },
  ];

  const s1Challenges: Challenge[] = marathonPreset.challenges.map((c, idx) => ({
    ...c,
    id: `ch-s1-${idx + 1}`,
    session_id: s1Id,
    exercise_id: c.exercise_id ?? null,
    sort_order: idx,
    created_at: s1Start,
  }));

  const s2Challenges: Challenge[] = marathonPreset.challenges.slice(0, 7).map((c, idx) => ({
    ...c,
    id: `ch-s2-${idx + 1}`,
    session_id: s2Id,
    exercise_id: c.exercise_id ?? null,
    sort_order: idx,
    created_at: s2Start,
  }));

  const s3Challenges: Challenge[] = [
    {
      id: 'ch-s3-1',
      session_id: s3Id,
      exercise_id: null,
      title: '10 wins Bedwars',
      category: 'gaming',
      scope: 'collective',
      type: 'counter',
      target_value: 10,
      unit: 'wins',
      quick_steps: [1, 2],
      points: 200,
      interval_minutes: null,
      sort_order: 0,
      created_at: s3Start,
    },
    {
      id: 'ch-s3-2',
      session_id: s3Id,
      exercise_id: 'pushups',
      title: '250 pompes',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 250,
      unit: 'pompes',
      quick_steps: [10, 20, 30],
      points: 150,
      interval_minutes: null,
      sort_order: 1,
      created_at: s3Start,
    },
    {
      id: 'ch-s3-3',
      session_id: s3Id,
      exercise_id: 'plank',
      title: '10 min gainage',
      category: 'sport',
      scope: 'individual',
      type: 'timer',
      target_value: 600,
      unit: 'min',
      quick_steps: [30, 60],
      points: 150,
      interval_minutes: null,
      sort_order: 2,
      created_at: s3Start,
    },
  ];

  const challenges: Challenge[] = [...s1Challenges, ...s2Challenges, ...s3Challenges];

  const s1StartMs = new Date(s1Start).getTime();
  const s2StartMs = new Date(s2Start).getTime();
  const s3StartMs = new Date(s3Start).getTime();

  const logs: ProgressLog[] = [
    // --- Session 1 (En cours) ---
    {
      id: 'log-1',
      session_id: s1Id,
      challenge_id: 'ch-s1-2', // Top 5 weeklys
      user_id: 'demo-user-emma',
      delta_value: 1,
      slot_index: null,
      note: 'Top 3 au final !',
      photo_path: null,
      created_at: new Date(s1StartMs + 1.1 * h).toISOString(),
      deleted_at: null,
    },
    {
      id: 'log-2',
      session_id: s1Id,
      challenge_id: 'ch-s1-3', // Bedwars
      user_id: 'demo-user-me',
      delta_value: 2,
      slot_index: null,
      note: null,
      photo_path: null,
      created_at: new Date(s1StartMs + 0.6 * h).toISOString(),
      deleted_at: null,
    },
    {
      id: 'log-3',
      session_id: s1Id,
      challenge_id: 'ch-s1-3',
      user_id: 'demo-user-lucas',
      delta_value: 3,
      slot_index: null,
      note: 'Win streak x3',
      photo_path: null,
      created_at: new Date(s1StartMs + 1.8 * h).toISOString(),
      deleted_at: null,
    },
    {
      id: 'log-4',
      session_id: s1Id,
      challenge_id: 'ch-s1-3',
      user_id: 'demo-user-hugo',
      delta_value: 1,
      slot_index: null,
      note: null,
      photo_path: null,
      created_at: new Date(s1StartMs + 2.5 * h).toISOString(),
      deleted_at: null,
    },
    {
      id: 'log-5',
      session_id: s1Id,
      challenge_id: 'ch-s1-4', // 1 photo/h -> H1, H2, H3
      user_id: 'demo-user-me',
      delta_value: 1,
      slot_index: 1,
      note: 'C’est parti pour 10h !',
      photo_path: makeDemoPhotoSvg('Lancement du Marathon', '#10b981', 'HEURE 1 / 10'),
      created_at: new Date(s1StartMs + 0.2 * h).toISOString(),
      deleted_at: null,
    },
    {
      id: 'log-6',
      session_id: s1Id,
      challenge_id: 'ch-s1-4',
      user_id: 'demo-user-emma',
      delta_value: 1,
      slot_index: 2,
      note: 'Pause pompes entre deux games',
      photo_path: makeDemoPhotoSvg('Pause Sport — H2', '#6366f1', 'HEURE 2 / 10'),
      created_at: new Date(s1StartMs + 1.3 * h).toISOString(),
      deleted_at: null,
    },
    {
      id: 'log-7',
      session_id: s1Id,
      challenge_id: 'ch-s1-4',
      user_id: 'demo-user-lucas',
      delta_value: 1,
      slot_index: 3,
      note: 'Nether trouvé sur Minecraft',
      photo_path: makeDemoPhotoSvg('Cap sur le Nether', '#f59e0b', 'HEURE 3 / 10'),
      created_at: new Date(s1StartMs + 2.3 * h).toISOString(),
      deleted_at: null,
    },
    // Pompes (ch-s1-5)
    { id: 'log-8', session_id: s1Id, challenge_id: 'ch-s1-5', user_id: 'demo-user-me', delta_value: 50, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 0.4 * h).toISOString(), deleted_at: null },
    { id: 'log-9', session_id: s1Id, challenge_id: 'ch-s1-5', user_id: 'demo-user-me', delta_value: 40, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 1.7 * h).toISOString(), deleted_at: null },
    { id: 'log-10', session_id: s1Id, challenge_id: 'ch-s1-5', user_id: 'demo-user-me', delta_value: 35, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.9 * h).toISOString(), deleted_at: null },
    { id: 'log-11', session_id: s1Id, challenge_id: 'ch-s1-5', user_id: 'demo-user-lucas', delta_value: 60, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 0.8 * h).toISOString(), deleted_at: null },
    { id: 'log-12', session_id: s1Id, challenge_id: 'ch-s1-5', user_id: 'demo-user-lucas', delta_value: 50, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.1 * h).toISOString(), deleted_at: null },
    { id: 'log-13', session_id: s1Id, challenge_id: 'ch-s1-5', user_id: 'demo-user-emma', delta_value: 80, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 1.5 * h).toISOString(), deleted_at: null },
    { id: 'log-14', session_id: s1Id, challenge_id: 'ch-s1-5', user_id: 'demo-user-hugo', delta_value: 75, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.6 * h).toISOString(), deleted_at: null },
    // Squats (ch-s1-6)
    { id: 'log-15', session_id: s1Id, challenge_id: 'ch-s1-6', user_id: 'demo-user-me', delta_value: 60, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 1.2 * h).toISOString(), deleted_at: null },
    { id: 'log-16', session_id: s1Id, challenge_id: 'ch-s1-6', user_id: 'demo-user-emma', delta_value: 90, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.0 * h).toISOString(), deleted_at: null },
    // Tractions (ch-s1-7)
    { id: 'log-17', session_id: s1Id, challenge_id: 'ch-s1-7', user_id: 'demo-user-me', delta_value: 8, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.2 * h).toISOString(), deleted_at: null },
    { id: 'log-18', session_id: s1Id, challenge_id: 'ch-s1-7', user_id: 'demo-user-lucas', delta_value: 12, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.8 * h).toISOString(), deleted_at: null },
    // Gainage (ch-s1-8, en secondes)
    { id: 'log-19', session_id: s1Id, challenge_id: 'ch-s1-8', user_id: 'demo-user-me', delta_value: 135, slot_index: null, note: 'Série 2m15', photo_path: null, created_at: new Date(s1StartMs + 1.4 * h).toISOString(), deleted_at: null },
    { id: 'log-20', session_id: s1Id, challenge_id: 'ch-s1-8', user_id: 'demo-user-me', delta_value: 120, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.95 * h).toISOString(), deleted_at: null },
    { id: 'log-21', session_id: s1Id, challenge_id: 'ch-s1-8', user_id: 'demo-user-emma', delta_value: 180, slot_index: null, note: '3 min d’un coup !', photo_path: null, created_at: new Date(s1StartMs + 2.4 * h).toISOString(), deleted_at: null },
    // Chaise (ch-s1-9)
    { id: 'log-22', session_id: s1Id, challenge_id: 'ch-s1-9', user_id: 'demo-user-me', delta_value: 150, slot_index: null, note: null, photo_path: null, created_at: new Date(s1StartMs + 2.7 * h).toISOString(), deleted_at: null },

    // --- Session 2 (Passée - Coop 10h) ---
    { id: 'log-p1', session_id: s2Id, challenge_id: 'ch-s2-1', user_id: 'demo-user-lucas', delta_value: 1, slot_index: null, note: 'Ender Dragon tombé à H7 !', photo_path: null, created_at: new Date(s2StartMs + 7.2 * h).toISOString(), deleted_at: null },
    { id: 'log-p2', session_id: s2Id, challenge_id: 'ch-s2-2', user_id: 'demo-user-me', delta_value: 1, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 3.1 * h).toISOString(), deleted_at: null },
    { id: 'log-p3', session_id: s2Id, challenge_id: 'ch-s2-3', user_id: 'demo-user-me', delta_value: 4, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 2.2 * h).toISOString(), deleted_at: null },
    { id: 'log-p4', session_id: s2Id, challenge_id: 'ch-s2-3', user_id: 'demo-user-lucas', delta_value: 4, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 5.4 * h).toISOString(), deleted_at: null },
    { id: 'log-p5', session_id: s2Id, challenge_id: 'ch-s2-3', user_id: 'demo-user-emma', delta_value: 2, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 8.1 * h).toISOString(), deleted_at: null },
    { id: 'log-p6', session_id: s2Id, challenge_id: 'ch-s2-4', user_id: 'demo-user-me', delta_value: 1, slot_index: 1, note: 'Départ !', photo_path: makeDemoPhotoSvg('Édition Automne — H1', '#10b981', 'HEURE 1 / 10'), created_at: new Date(s2StartMs + 0.5 * h).toISOString(), deleted_at: null },
    { id: 'log-p7', session_id: s2Id, challenge_id: 'ch-s2-4', user_id: 'demo-user-emma', delta_value: 1, slot_index: 5, note: 'Mi-parcours', photo_path: makeDemoPhotoSvg('Mi-parcours Automne', '#8b5cf6', 'HEURE 5 / 10'), created_at: new Date(s2StartMs + 4.5 * h).toISOString(), deleted_at: null },
    { id: 'log-p8', session_id: s2Id, challenge_id: 'ch-s2-4', user_id: 'demo-user-me', delta_value: 1, slot_index: 10, note: 'Victoire finale', photo_path: makeDemoPhotoSvg('Fin du Marathon 10h !', '#f59e0b', 'HEURE 10 / 10'), created_at: new Date(s2StartMs + 9.4 * h).toISOString(), deleted_at: null },
    // Pompes S2
    { id: 'log-p9', session_id: s2Id, challenge_id: 'ch-s2-5', user_id: 'demo-user-me', delta_value: 150, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 1.5 * h).toISOString(), deleted_at: null },
    { id: 'log-p10', session_id: s2Id, challenge_id: 'ch-s2-5', user_id: 'demo-user-me', delta_value: 150, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 5.5 * h).toISOString(), deleted_at: null },
    { id: 'log-p11', session_id: s2Id, challenge_id: 'ch-s2-5', user_id: 'demo-user-me', delta_value: 100, slot_index: null, note: '400 validées !', photo_path: null, created_at: new Date(s2StartMs + 8.8 * h).toISOString(), deleted_at: null },
    { id: 'log-p12', session_id: s2Id, challenge_id: 'ch-s2-5', user_id: 'demo-user-lucas', delta_value: 340, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 6.1 * h).toISOString(), deleted_at: null },
    { id: 'log-p13', session_id: s2Id, challenge_id: 'ch-s2-5', user_id: 'demo-user-emma', delta_value: 400, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 9.1 * h).toISOString(), deleted_at: null },
    // Squats & Tractions S2
    { id: 'log-p14', session_id: s2Id, challenge_id: 'ch-s2-6', user_id: 'demo-user-me', delta_value: 250, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 6.4 * h).toISOString(), deleted_at: null },
    { id: 'log-p15', session_id: s2Id, challenge_id: 'ch-s2-6', user_id: 'demo-user-emma', delta_value: 250, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 7.5 * h).toISOString(), deleted_at: null },
    { id: 'log-p16', session_id: s2Id, challenge_id: 'ch-s2-7', user_id: 'demo-user-me', delta_value: 20, slot_index: null, note: null, photo_path: null, created_at: new Date(s2StartMs + 8.2 * h).toISOString(), deleted_at: null },

    // --- Session 3 (Passée - Compétitif Équipes 6h) ---
    { id: 'log-c1', session_id: s3Id, challenge_id: 'ch-s3-1', user_id: 'demo-user-me', delta_value: 6, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 1.8 * h).toISOString(), deleted_at: null },
    { id: 'log-c2', session_id: s3Id, challenge_id: 'ch-s3-1', user_id: 'demo-user-emma', delta_value: 4, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 4.1 * h).toISOString(), deleted_at: null },
    { id: 'log-c3', session_id: s3Id, challenge_id: 'ch-s3-1', user_id: 'demo-user-lucas', delta_value: 5, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 2.6 * h).toISOString(), deleted_at: null },
    { id: 'log-c4', session_id: s3Id, challenge_id: 'ch-s3-1', user_id: 'demo-user-hugo', delta_value: 3, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 5.0 * h).toISOString(), deleted_at: null },
    { id: 'log-c5', session_id: s3Id, challenge_id: 'ch-s3-2', user_id: 'demo-user-me', delta_value: 250, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 3.5 * h).toISOString(), deleted_at: null },
    { id: 'log-c6', session_id: s3Id, challenge_id: 'ch-s3-2', user_id: 'demo-user-emma', delta_value: 220, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 4.8 * h).toISOString(), deleted_at: null },
    { id: 'log-c7', session_id: s3Id, challenge_id: 'ch-s3-2', user_id: 'demo-user-lucas', delta_value: 250, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 4.2 * h).toISOString(), deleted_at: null },
    { id: 'log-c8', session_id: s3Id, challenge_id: 'ch-s3-2', user_id: 'demo-user-hugo', delta_value: 190, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 5.3 * h).toISOString(), deleted_at: null },
    { id: 'log-c9', session_id: s3Id, challenge_id: 'ch-s3-3', user_id: 'demo-user-me', delta_value: 240, slot_index: null, note: '4 min non-stop !', photo_path: null, created_at: new Date(s3StartMs + 2.2 * h).toISOString(), deleted_at: null },
    { id: 'log-c10', session_id: s3Id, challenge_id: 'ch-s3-3', user_id: 'demo-user-me', delta_value: 360, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 5.1 * h).toISOString(), deleted_at: null },
    { id: 'log-c11', session_id: s3Id, challenge_id: 'ch-s3-3', user_id: 'demo-user-lucas', delta_value: 520, slot_index: null, note: null, photo_path: null, created_at: new Date(s3StartMs + 4.9 * h).toISOString(), deleted_at: null },
  ];

  const reactions: ProgressLogReaction[] = [
    {
      id: 'react-1',
      session_id: s1Id,
      log_id: 'log-1',
      user_id: 'demo-user-me',
      emoji: '🏆',
      created_at: new Date(s1StartMs + 1.15 * h).toISOString(),
    },
    {
      id: 'react-2',
      session_id: s1Id,
      log_id: 'log-1',
      user_id: 'demo-user-lucas',
      emoji: '🔥',
      created_at: new Date(s1StartMs + 1.16 * h).toISOString(),
    },
    {
      id: 'react-3',
      session_id: s1Id,
      log_id: 'log-21',
      user_id: 'demo-user-me',
      emoji: '💪',
      created_at: new Date(s1StartMs + 2.45 * h).toISOString(),
    },
    {
      id: 'react-4',
      session_id: s1Id,
      log_id: 'log-21',
      user_id: 'demo-user-hugo',
      emoji: '💪',
      created_at: new Date(s1StartMs + 2.46 * h).toISOString(),
    },
    {
      id: 'react-5',
      session_id: s1Id,
      log_id: 'log-7',
      user_id: 'demo-user-emma',
      emoji: '👏',
      created_at: new Date(s1StartMs + 2.35 * h).toISOString(),
    },
  ];

  return {
    signedInUserId: 'demo-user-me',
    profiles,
    friendships,
    sessions,
    participants,
    challenges,
    logs,
    reactions,
  };
}

export function loadDemoDb(): DemoDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = buildInitialDemoDb();
      saveDemoDb(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as DemoDatabase;
    if (Array.isArray(parsed.profiles)) {
      parsed.profiles = parsed.profiles.map((p) => ({
        ...p,
        featured_highlights: sanitizeFeaturedHighlights(p.featured_highlights),
      }));
    }
    if (Array.isArray(parsed.sessions)) {
      parsed.sessions = parsed.sessions.map((s) => ({
        ...s,
        is_template: Boolean(s.is_template),
      }));
    }
    if (Array.isArray(parsed.challenges)) {
      parsed.challenges = parsed.challenges.map((ch) => ({
        ...ch,
        exercise_id: ch.exercise_id ?? null,
        points: ch.type === 'photo_periodic' ? 0 : ch.points,
      }));
    }
    if (!Array.isArray(parsed.reactions)) {
      parsed.reactions = [];
    }
    return parsed;
  } catch {
    const seeded = buildInitialDemoDb();
    saveDemoDb(seeded);
    return seeded;
  }
}

export function saveDemoDb(db: DemoDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  window.dispatchEvent(new CustomEvent('rush-defis-demo-update'));
}

export function resetDemoDb(): DemoDatabase {
  const seeded = buildInitialDemoDb();
  saveDemoDb(seeded);
  return seeded;
}
