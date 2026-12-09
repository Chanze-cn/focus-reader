import Dexie, { type EntityTable } from 'dexie';
import type { AttentionSlice, DailyStat, DiagnosticEvent, ReadingSession } from '@/types/storage';

export class FocusReaderDB extends Dexie {
  declare sessions: EntityTable<ReadingSession, 'id'>;
  declare attentionSlices: EntityTable<AttentionSlice, 'id'>;
  declare diagnosticEvents: EntityTable<DiagnosticEvent, 'id'>;
  declare dailyStats: EntityTable<DailyStat, 'dateKey'>;

  constructor() {
    super('FocusReaderDB');
    this.version(1).stores({
      sessions: 'id, url, domain, status, startedAt, dateKey, isPacerUsed',
      attentionSlices: '++id, sessionId, [sessionId+startOffsetMs], state',
      diagnosticEvents: '++id, sessionId, type, [sessionId+type]',
      dailyStats: 'dateKey',
    });
  }
}

export const db = new FocusReaderDB();
