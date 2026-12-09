import Dexie from 'dexie';
import type { DailyStat, FocusReaderBackupPayloadV1, ReadingSession } from '@/types/storage';
import { backupSchema } from './backup-schema';
import { db } from './db';
import { withSessionWrite } from './repositories/session-repo';
import { rebuildAllDailyStats } from './repositories/stats-repo';
import { withBackupPreferences } from './settings-store';

export interface BackupPreviewSummary {
  exportedAt: string;
  sessionCount: number;
  dateRange: { from: string | null; to: string | null };
  siteRuleCount: number;
}

interface ImportResult {
  importedSessions: number;
  skippedDuplicates: number;
}

const historyTables = [db.sessions, db.attentionSlices, db.diagnosticEvents, db.dailyStats];

export function exportFullBackupJson(): Promise<FocusReaderBackupPayloadV1> {
  return withBackupPreferences(async ({ userSettings, siteRules }) =>
    db.transaction('r', historyTables, async () => {
      const [sessions, attentionSlices, diagnosticEvents, dailyStats] = await Promise.all([
        db.sessions.toArray(),
        db.attentionSlices.toArray(),
        db.diagnosticEvents.toArray(),
        db.dailyStats.toArray(),
      ]);
      return {
        app: 'focus-reader',
        backupSchemaVersion: 1,
        exportedAt: new Date().toISOString(),
        userSettings,
        siteRules,
        data: {
          sessions: sessions.map((session) => ({
            ...session,
            isPacerUsed: session.isPacerUsed ?? false,
            pacerTargetWpm: session.pacerTargetWpm ?? null,
          })),
          attentionSlices,
          diagnosticEvents,
          dailyStats,
        },
      };
    }),
  );
}

function validateBackup(value: unknown): FocusReaderBackupPayloadV1 {
  const result = backupSchema.safeParse(value);
  if (result.success) return result.data;
  const field = result.error.issues[0]?.path.join('.');
  throw new Error(
    field ? `备份文件中的字段无效或数据不完整（${field}）。` : '这不是有效的清读备份文件。',
  );
}

export function parseAndValidateBackupJson(rawJson: string): {
  payload: FocusReaderBackupPayloadV1;
  summary: BackupPreviewSummary;
} {
  let value: unknown;
  try {
    value = JSON.parse(rawJson.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('无法读取 JSON，文件可能已损坏。');
  }
  const payload = validateBackup(value);
  let from: string | null = null;
  let to: string | null = null;
  for (const { dateKey } of payload.data.sessions) {
    if (from === null || dateKey < from) from = dateKey;
    if (to === null || dateKey > to) to = dateKey;
  }
  return {
    payload,
    summary: {
      exportedAt: payload.exportedAt,
      sessionCount: payload.data.sessions.length,
      dateRange: { from, to },
      siteRuleCount: payload.siteRules.length,
    },
  };
}

function isNewer(incoming: ReadingSession, local: ReadingSession): boolean {
  const incomingEnd = incoming.endedAt ?? incoming.startedAt + incoming.elapsedMs;
  const localEnd = local.endedAt ?? local.startedAt + local.elapsedMs;
  if (incomingEnd !== localEnd) return incomingEnd > localEnd;
  const incomingReadingMs = incoming.focusedMs + incoming.skimmingMs;
  const localReadingMs = local.focusedMs + local.skimmingMs;
  if (incomingReadingMs !== localReadingMs) return incomingReadingMs > localReadingMs;
  return incoming.status === 'COMPLETED' && local.status !== 'COMPLETED';
}

async function mergeHistory(data: FocusReaderBackupPayloadV1['data']): Promise<ImportResult> {
  const existing = await db.sessions.bulkGet(data.sessions.map(({ id }) => id));
  const selected = data.sessions.filter((session, index) => {
    const local = existing[index];
    return !local || isNewer(session, local);
  });
  const ids = selected.map(({ id }) => id);
  const imported = new Set(ids);
  if (ids.length) {
    await db.sessions.bulkPut(selected);
    await db.attentionSlices.where('sessionId').anyOf(ids).delete();
    await db.diagnosticEvents.where('sessionId').anyOf(ids).delete();
    const slices = data.attentionSlices
      .filter(({ sessionId }) => imported.has(sessionId))
      .map((row) => ({ ...row, id: undefined }));
    const events = data.diagnosticEvents
      .filter(({ sessionId }) => imported.has(sessionId))
      .map((row) => ({ ...row, id: undefined }));
    await db.attentionSlices.bulkAdd(slices);
    await db.diagnosticEvents.bulkAdd(events);
  }
  await rebuildAllDailyStats();
  return {
    importedSessions: selected.length,
    skippedDuplicates: data.sessions.length - selected.length,
  };
}

async function clearHistory(): Promise<void> {
  await Promise.all(historyTables.map((table) => table.clear()));
}

export function clearReadingHistory(): Promise<void> {
  return withBackupPreferences((_, save) =>
    withSessionWrite(async () => {
      const historyResetAt = Date.now();
      await clearHistory();
      await Dexie.waitFor(save({ historyResetAt }));
    }),
  );
}

export async function importBackupPayload(
  payload: FocusReaderBackupPayloadV1,
  mode: 'MERGE' | 'REPLACE',
): Promise<ImportResult> {
  const { data, userSettings, siteRules } = validateBackup(payload);
  return withBackupPreferences((local, save) =>
    withSessionWrite(async () => {
      if (mode === 'MERGE') {
        const result = await mergeHistory(data);
        const localRuleIds = new Set(local.siteRules.map(({ id }) => id));
        const added = siteRules.filter(({ id }) => !localRuleIds.has(id));
        if (added.length || !local.hasSavedSettings) {
          await Dexie.waitFor(
            save({
              ...(added.length > 0 && { siteRules: [...local.siteRules, ...added] }),
              ...(!local.hasSavedSettings && { userSettings }),
            }),
          );
        }
        return result;
      }

      const historyResetAt = Date.now();
      await clearHistory();
      await db.sessions.bulkAdd(data.sessions);
      await db.attentionSlices.bulkAdd(data.attentionSlices);
      await db.diagnosticEvents.bulkAdd(data.diagnosticEvents);
      await db.dailyStats.bulkAdd(data.dailyStats);
      await Dexie.waitFor(save({ userSettings, siteRules, historyResetAt }));
      return { importedSessions: data.sessions.length, skippedDuplicates: 0 };
    }),
  );
}

export function countBackupData(): Promise<{ sessionCount: number; dayCount: number }> {
  return db.transaction('r', db.sessions, db.dailyStats, async () => {
    const [sessionCount, dayCount] = await Promise.all([
      db.sessions.count(),
      db.dailyStats.count(),
    ]);
    return { sessionCount, dayCount };
  });
}

function csvField(value: unknown): string {
  if (value == null) return '';
  let text = String(value);
  // Spreadsheet apps may evaluate article titles or URLs as formulas.
  if (typeof value === 'string' && /^(?:\s*[=+\-@]|\t|\r|\n)/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csv<T>(columns: readonly (keyof T)[], rows: T[]): string {
  const lines = rows.map((row) => columns.map((column) => csvField(row[column])).join(','));
  return `\uFEFF${[columns.join(','), ...lines].join('\r\n')}\r\n`;
}

const SESSION_COLUMNS = [
  'id',
  'title',
  'url',
  'domain',
  'dateKey',
  'startedAt',
  'endedAt',
  'status',
  'triggerMode',
  'totalWords',
  'cjkCharCount',
  'latinWordCount',
  'baselineWpmAtStart',
  'estimatedDurationMs',
  'elapsedMs',
  'tabVisibleMs',
  'focusedMs',
  'skimmingMs',
  'stalledMs',
  'distractedMs',
  'focusRate',
  'readWords',
  'focusedReadWords',
  'progressRatio',
  'maxScrollRatio',
  'rawWpm',
  'focusedWpm',
  'comprehensionScore',
  'effectiveWpm',
  'regressionCount',
  'stallCount',
  'tabSwitchCount',
  'isPacerUsed',
  'pacerTargetWpm',
] as const satisfies readonly (keyof ReadingSession)[];

const DAILY_COLUMNS = [
  'dateKey',
  'sessionCount',
  'completedCount',
  'totalReadWords',
  'totalTabVisibleMs',
  'totalFocusedMs',
  'avgFocusRate',
  'medianFocusedWpm',
  'medianEffectiveWpm',
  'avgEffectiveWpm',
  'totalRegressions',
  'regressionsPer1kWords',
  'pacerSessionCount',
] as const satisfies readonly (keyof DailyStat)[];

export async function exportSessionsCsv(): Promise<string> {
  return csv(SESSION_COLUMNS, await db.sessions.orderBy('startedAt').toArray());
}

export async function exportDailyStatsCsv(): Promise<string> {
  return csv(DAILY_COLUMNS, await db.dailyStats.toArray());
}
