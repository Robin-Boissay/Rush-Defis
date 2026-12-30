import type { DemoDatabase } from '../services/demoStore';

export const DEMO_BACKUP_VERSION = 1;

export interface DemoBackupPayload {
  app: 'rush-defis';
  version: number;
  exported_at: string;
  data: DemoDatabase;
}

export function serializeDemoBackup(db: DemoDatabase, now = new Date()): string {
  const payload: DemoBackupPayload = {
    app: 'rush-defis',
    version: DEMO_BACKUP_VERSION,
    exported_at: now.toISOString(),
    data: db,
  };
  return JSON.stringify(payload, null, 2);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasValidStringId(item: unknown): boolean {
  return isObject(item) && typeof item.id === 'string' && item.id.trim().length > 0;
}

export function parseDemoBackup(rawJson: string): DemoDatabase {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Fichier JSON invalide : impossible de le lire.');
  }

  if (!isObject(parsed)) {
    throw new Error('Format de sauvegarde non reconnu.');
  }

  // Accepte soit l'enveloppe officielle { app, version, data }, soit un objet DemoDatabase brut
  const candidate =
    parsed.app === 'rush-defis' && isObject(parsed.data) ? parsed.data : parsed;

  if (parsed.app !== undefined && parsed.app !== 'rush-defis') {
    throw new Error('Cette sauvegarde ne provient pas de RushDéfis.');
  }

  if (
    parsed.version !== undefined &&
    (typeof parsed.version !== 'number' || parsed.version > DEMO_BACKUP_VERSION)
  ) {
    throw new Error('Version de sauvegarde incompatible avec cette version de l’application.');
  }

  const requiredArrays = [
    'profiles',
    'friendships',
    'sessions',
    'participants',
    'challenges',
    'logs',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(candidate[key])) {
      throw new Error(`Sauvegarde incomplète : champ « ${key} » manquant ou invalide.`);
    }
    if (!candidate[key].every(hasValidStringId)) {
      throw new Error(`Sauvegarde corrompue : identifiant invalide dans « ${key} ».`);
    }
  }

  const profiles = candidate.profiles as DemoDatabase['profiles'];
  if (profiles.length === 0) {
    throw new Error('La sauvegarde doit contenir au moins un profil.');
  }

  const signedInRaw = candidate.signedInUserId;
  const signedInUserId =
    typeof signedInRaw === 'string' && profiles.some((p) => p.id === signedInRaw)
      ? signedInRaw
      : profiles[0].id;

  const sessions = (candidate.sessions as DemoDatabase['sessions']).map((s) => ({
    ...s,
    is_template: Boolean(s.is_template),
  }));

  return {
    signedInUserId,
    profiles,
    friendships: candidate.friendships as DemoDatabase['friendships'],
    sessions,
    participants: candidate.participants as DemoDatabase['participants'],
    challenges: candidate.challenges as DemoDatabase['challenges'],
    logs: candidate.logs as DemoDatabase['logs'],
  };
}

export function buildBackupFilename(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `rushdefis-sauvegarde-${yyyy}-${mm}-${dd}.json`;
}
