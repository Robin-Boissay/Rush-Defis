import { describe, expect, it } from 'vitest';
import type { DemoDatabase } from '../services/demoStore';
import { buildBackupFilename, parseDemoBackup, serializeDemoBackup } from './backup';

function makeSampleDb(): DemoDatabase {
  const now = '2026-12-30T10:00:00.000Z';
  return {
    signedInUserId: 'user-1',
    profiles: [
      {
        id: 'user-1',
        display_name: 'Alex',
        avatar_url: null,
        friend_code: 'ALEX#1234',
        created_at: now,
      },
    ],
    friendships: [],
    sessions: [
      {
        id: 'sess-1',
        host_id: 'user-1',
        title: 'Marathon Test',
        description: null,
        mode: 'coop',
        status: 'active',
        duration_seconds: 36000,
        started_at: now,
        paused_at: null,
        ended_at: null,
        elapsed_seconds_before_pause: 0,
        invite_code: 'RUSH-TEST',
        is_template: false,
        created_at: now,
      },
    ],
    participants: [
      {
        id: 'part-1',
        session_id: 'sess-1',
        user_id: 'user-1',
        team_name: null,
        role: 'host',
        joined_at: now,
      },
    ],
    challenges: [],
    logs: [],
  };
}

describe('backup', () => {
  it('sérialise puis restaure une base démo complète sans perte', () => {
    const db = makeSampleDb();
    const json = serializeDemoBackup(db, new Date('2026-12-30T12:00:00.000Z'));
    const restored = parseDemoBackup(json);

    expect(restored.signedInUserId).toBe('user-1');
    expect(restored.profiles).toHaveLength(1);
    expect(restored.sessions[0].title).toBe('Marathon Test');
    expect(restored.sessions[0].is_template).toBe(false);
  });

  it('fallback sur le premier profil si signedInUserId est absent ou inconnu', () => {
    const db = makeSampleDb();
    db.signedInUserId = 'unknown-id';
    const restored = parseDemoBackup(serializeDemoBackup(db));
    expect(restored.signedInUserId).toBe('user-1');
  });

  it('rejette un JSON corrompu ou issu d’une autre application', () => {
    expect(() => parseDemoBackup('{not-json')).toThrow(/invalide/i);
    expect(() =>
      parseDemoBackup(JSON.stringify({ app: 'other-app', version: 1, data: makeSampleDb() })),
    ).toThrow(/RushDéfis/);
    expect(() =>
      parseDemoBackup(JSON.stringify({ app: 'rush-defis', version: 99, data: makeSampleDb() })),
    ).toThrow(/incompatible/i);
  });

  it('rejette une sauvegarde incomplète ou sans profil', () => {
    const db = makeSampleDb();
    db.profiles = [];
    expect(() => parseDemoBackup(serializeDemoBackup(db))).toThrow(/au moins un profil/i);
    expect(() => parseDemoBackup(JSON.stringify({ profiles: [{ id: 'u1' }] }))).toThrow(
      /incomplète/i,
    );
  });

  it('génère un nom de fichier horodaté propre', () => {
    expect(buildBackupFilename(new Date(2026, 11, 30))).toBe('rushdefis-sauvegarde-2026-12-30.json');
  });
});
