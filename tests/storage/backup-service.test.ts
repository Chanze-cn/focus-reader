import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearReadingHistory,
  countBackupData,
  exportDailyStatsCsv,
  exportFullBackupJson,
  exportSessionsCsv,
  importBackupPayload,
  parseAndValidateBackupJson,
} from '@/storage/backup-service';
import { db } from '@/storage/db';
import { recomputeDailyStat } from '@/storage/repositories/stats-repo';
import {
  adaptBaselineWpm,
  getHistoryResetAt,
  getSettings,
  getSiteRules,
  updateSettings,
  upsertSiteRule,
} from '@/storage/settings-store';
import type { DiagnosticEvent, SiteRule } from '@/types/storage';
import {
  attentionSlice,
  dailyStat,
  READING_DATE,
  readingSession,
} from '../fixtures/reading-records';

const localRule: SiteRule = {
  id: 'manual-docs',
  pattern: '*.example.com/docs/*',
  policy: 'FORCE_ALLOW',
  createdAt: 1,
  note: '读技术文档',
};

function stall(sessionId: string, id: number): DiagnosticEvent {
  return {
    id,
    sessionId,
    offsetMs: 20_000,
    type: 'STALL',
    paragraphIndex: 1,
    paragraphPreview: '一段摘要',
    durationMs: 23_000,
  };
}

async function seed(id: string): Promise<void> {
  await db.sessions.add(readingSession(id));
  await db.attentionSlices.add({ ...attentionSlice(id, 0, 60_000), id: 9 });
  await db.diagnosticEvents.add(stall(id, 7));
  await recomputeDailyStat(READING_DATE);
}

beforeEach(() => db.open());
afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
});

describe('local backup service', () => {
  it('should preview and merge the same export repeatedly without duplicating data', async () => {
    await seed('read');
    await upsertSiteRule(localRule);
    await updateSettings({ theme: 'warm-paper' });
    const original = await exportFullBackupJson();
    const { payload, summary } = parseAndValidateBackupJson('\uFEFF' + JSON.stringify(original));
    expect(summary).toEqual({
      exportedAt: original.exportedAt,
      sessionCount: 1,
      dateRange: { from: READING_DATE, to: READING_DATE },
      siteRuleCount: 1,
    });
    expect(payload).toEqual(original);

    const imports = await Promise.all([
      importBackupPayload(payload, 'MERGE'),
      importBackupPayload(payload, 'MERGE'),
    ]);
    expect(imports).toEqual([
      { importedSessions: 0, skippedDuplicates: 1 },
      { importedSessions: 0, skippedDuplicates: 1 },
    ]);
    expect((await exportFullBackupJson()).data).toEqual(original.data);
    await expect(getSiteRules()).resolves.toEqual([localRule]);
  });

  it('should replace only winning history and rebuild every date without colliding with local row IDs', async () => {
    await seed('independent');
    await db.sessions.add(readingSession('updated', { dateKey: '2026-12-08' }));
    await db.attentionSlices.add(attentionSlice('updated', 0, 50_000));
    await db.diagnosticEvents.add(stall('updated', 8));
    await db.dailyStats.add(dailyStat('2026-12-08'));
    await updateSettings({ theme: 'dark' });
    await upsertSiteRule(localRule);

    const payload = await exportFullBackupJson();
    const updated = readingSession('updated', { readWords: 240, elapsedMs: 330_000 });
    updated.endedAt = updated.startedAt + updated.elapsedMs;
    payload.userSettings.theme = 'warm-paper';
    payload.siteRules = [
      { ...localRule, note: '同编号外部备注' },
      { ...localRule, id: 'other-site', pattern: 'other.example.com', policy: 'BLOCK' },
    ];
    payload.data = {
      sessions: [updated, readingSession('new', { dateKey: '2026-12-10', readWords: 120 })],
      attentionSlices: [
        { ...attentionSlice('updated', 0, 100_000), id: 9 },
        { ...attentionSlice('new', 0, 70_000), id: 1 },
      ],
      diagnosticEvents: [stall('updated', 7)],
      dailyStats: [dailyStat('2026-12-06')],
    };

    await expect(importBackupPayload(payload, 'MERGE')).resolves.toEqual({
      importedSessions: 2,
      skippedDuplicates: 0,
    });
    const exported = await exportFullBackupJson();
    expect(exported.userSettings.theme).toBe('dark');
    expect(exported.siteRules).toEqual([localRule, payload.siteRules[1]]);
    expect(exported.data.sessions).toEqual([
      readingSession('independent'),
      payload.data.sessions[1],
      updated,
    ]);
    expect(exported.data.attentionSlices).toHaveLength(3);
    expect(exported.data.attentionSlices).toContainEqual({
      ...attentionSlice('independent', 0, 60_000),
      id: 9,
    });
    expect(exported.data.attentionSlices).toContainEqual(
      expect.objectContaining({ sessionId: 'updated', endOffsetMs: 100_000 }),
    );
    expect(exported.data.diagnosticEvents).toHaveLength(2);
    expect(exported.data.diagnosticEvents).toContainEqual(stall('independent', 7));
    expect(
      exported.data.dailyStats.map(({ dateKey, totalReadWords }) => [dateKey, totalReadWords]),
    ).toEqual([
      [READING_DATE, 465],
      ['2026-12-10', 120],
    ]);
  });

  it('should restore every current V1 row and preference with REPLACE', async () => {
    await seed('downloaded');
    await updateSettings({ baselineWpm: 275, hudSitePositions: { 'example.com': 'top-right' } });
    await upsertSiteRule(localRule);
    const original = await exportFullBackupJson();

    await db.sessions.add(readingSession('unsaved', { dateKey: '2026-12-10' }));
    await recomputeDailyStat('2026-12-10');
    await updateSettings({ baselineWpm: 450, theme: 'dark' });
    await upsertSiteRule({ ...localRule, id: 'added', pattern: 'example.net', policy: 'BLOCK' });
    await expect(importBackupPayload(original, 'REPLACE')).resolves.toEqual({
      importedSessions: 1,
      skippedDuplicates: 0,
    });
    const restored = await exportFullBackupJson();
    expect({ ...restored, exportedAt: original.exportedAt }).toEqual(original);
  });

  it('should preserve restored preferences when a baseline update from older history is pending', async () => {
    const pendingResetAt = await getHistoryResetAt();
    const incoming = await exportFullBackupJson();
    incoming.userSettings.baselineWpm = 410;
    await importBackupPayload(incoming, 'REPLACE');
    await adaptBaselineWpm(() => 250, pendingResetAt);
    await expect(getSettings()).resolves.toMatchObject({ baselineWpm: 410 });
    await adaptBaselineWpm(() => 420, await getHistoryResetAt());
    await expect(getSettings()).resolves.toMatchObject({ baselineWpm: 420 });
  });

  it('should accept V1 legacy reads without training fields or daily mean and restore preferences on a fresh profile', async () => {
    const original = await exportFullBackupJson();
    const session = readingSession('old');
    const legacy = { ...session, isPacerUsed: undefined, pacerTargetWpm: undefined };
    original.userSettings.theme = 'dark';
    const { payload } = parseAndValidateBackupJson(
      JSON.stringify({
        ...original,
        data: {
          ...original.data,
          sessions: [legacy],
          dailyStats: [dailyStat(READING_DATE)],
        },
      }),
    );
    expect(payload.data.sessions[0]).toEqual(session);
    expect(payload.data.dailyStats[0]).not.toHaveProperty('avgEffectiveWpm');
    await importBackupPayload(payload, 'MERGE');
    await expect(getSettings()).resolves.toMatchObject({ theme: 'dark' });
  });

  it('should reject malformed JSON, invalid fields, duplicate keys and orphaned children before writing', async () => {
    await seed('saved');
    const original = await exportFullBackupJson();
    expect(() => parseAndValidateBackupJson('{')).toThrow('无法读取 JSON');
    expect(() => parseAndValidateBackupJson('{"app":"other"}')).toThrow('备份文件');

    const malformed = structuredClone(original);
    const session = malformed.data.sessions[0]!;
    session.url = 'broken-url';
    expect(() => parseAndValidateBackupJson(JSON.stringify(malformed))).toThrow('备份文件');
    await expect(importBackupPayload(malformed, 'REPLACE')).rejects.toThrow('备份文件');

    malformed.data.sessions[0] = readingSession('saved');
    malformed.data.attentionSlices[0]!.sessionId = 'missing';
    expect(() => parseAndValidateBackupJson(JSON.stringify(malformed))).toThrow('attentionSlices');

    malformed.data.attentionSlices = [];
    malformed.data.sessions.push(readingSession('saved'));
    expect(() => parseAndValidateBackupJson(JSON.stringify(malformed))).toThrow('sessions');
    expect((await exportFullBackupJson()).data).toEqual(original.data);
  });

  it('should roll back all reading tables when a row write or preference write fails', async () => {
    await seed('saved');
    await updateSettings({ baselineWpm: 330 });
    const previous = await exportFullBackupJson();
    const incoming = structuredClone(previous);
    incoming.userSettings.baselineWpm = 650;
    incoming.data.sessions = [readingSession('remote')];
    incoming.data.attentionSlices = [attentionSlice('remote', 0, 20_000)];
    incoming.data.diagnosticEvents = [stall('remote', 1)];

    vi.spyOn(db.diagnosticEvents, 'bulkAdd').mockRejectedValueOnce(new Error('disk error'));
    await expect(importBackupPayload(incoming, 'REPLACE')).rejects.toThrow('disk error');
    vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('settings error'));
    await expect(importBackupPayload(incoming, 'REPLACE')).rejects.toThrow('settings error');

    const after = await exportFullBackupJson();
    expect({ ...after, exportedAt: previous.exportedAt }).toEqual(previous);
    await expect(importBackupPayload(incoming, 'REPLACE')).resolves.toMatchObject({
      importedSessions: 1,
    });
  });

  it('should clear only reading history and export BOM CSV with escaped text', async () => {
    await seed('saved');
    await db.sessions.update('saved', { title: '中文, "引文"\n下一行' });
    await db.sessions.add(readingSession('formula', { title: '=1+2' }));
    await upsertSiteRule(localRule);
    await updateSettings({ theme: 'dark' });

    const sessions = await exportSessionsCsv();
    expect(sessions).toMatch(/^\uFEFFid,title,url,/);
    expect(sessions).toContain('"中文, ""引文""\n下一行"');
    expect(sessions).toContain("'=1+2");
    expect(sessions.endsWith('\r\n')).toBe(true);
    const daily = await exportDailyStatsCsv();
    expect(daily).toMatch(/^\uFEFFdateKey,sessionCount,/);
    expect(daily).toContain(READING_DATE);

    await clearReadingHistory();
    await expect(countBackupData()).resolves.toEqual({ sessionCount: 0, dayCount: 0 });
    await expect(db.attentionSlices.count()).resolves.toBe(0);
    await expect(db.diagnosticEvents.count()).resolves.toBe(0);
    await expect(getSettings()).resolves.toMatchObject({ theme: 'dark' });
    await expect(getSiteRules()).resolves.toEqual([localRule]);
    expect(
      parseAndValidateBackupJson(JSON.stringify(await exportFullBackupJson())).summary.dateRange,
    ).toEqual({ from: null, to: null });
  });

  it('should accept legacy V1 backups without contentMode and round-trip DYNAMIC sessions', async () => {
    await db.sessions.add(readingSession('legacy-static'));
    await db.sessions.add(readingSession('ai-chat', { contentMode: 'DYNAMIC' }));
    await recomputeDailyStat(READING_DATE);

    const exported = await exportFullBackupJson();
    expect(exported.data.sessions.find(({ id }) => id === 'ai-chat')?.contentMode).toBe('DYNAMIC');
    expect(exported.data.sessions.find(({ id }) => id === 'legacy-static')?.contentMode).toBeUndefined();

    const parsed = parseAndValidateBackupJson(JSON.stringify(exported)).payload;
    await clearReadingHistory();
    await importBackupPayload(parsed, 'REPLACE');

    const restored = await exportFullBackupJson();
    expect(restored.data.sessions.find(({ id }) => id === 'ai-chat')?.contentMode).toBe('DYNAMIC');
    expect(
      restored.data.sessions.find(({ id }) => id === 'legacy-static')?.contentMode,
    ).toBeUndefined();
  });
});
