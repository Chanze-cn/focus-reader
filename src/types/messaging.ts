import type { ComprehensionScore, InPageAssistState, LiveSessionSnapshot } from './domain';
import type {
  AttentionSliceInput,
  DiagnosticEventInput,
  ReadingSession,
  TodaySummary,
  UserSettings,
} from './storage';

export type MessageResult<T> = { ok: true; data: T } | { ok: false; error: string };
type EmptyPayload = Record<string, never>;

export interface OpenDashboardPayload {
  route?: string;
  sessionId?: string;
}

export interface SessionHeartbeatPayload {
  sessionId: string;
  counters: Pick<
    ReadingSession,
    | 'elapsedMs'
    | 'tabVisibleMs'
    | 'focusedMs'
    | 'skimmingMs'
    | 'stalledMs'
    | 'distractedMs'
    | 'readWords'
    | 'progressRatio'
    | 'maxScrollRatio'
    | 'regressionCount'
    | 'stallCount'
  >;
  newSlices: AttentionSliceInput[];
  newDiagnostics: DiagnosticEventInput[];
}

interface BgMessageMap {
  PING: { payload: EmptyPayload; response: { pong: true } };
  OPEN_DASHBOARD: { payload: OpenDashboardPayload; response: { tabId: number } };
  GET_TODAY_SUMMARY: { payload: EmptyPayload; response: TodaySummary };
  SESSION_START: {
    payload: { sessionId: string } & Pick<
      ReadingSession,
      | 'url'
      | 'title'
      | 'domain'
      | 'totalWords'
      | 'cjkCharCount'
      | 'latinWordCount'
      | 'estimatedDurationMs'
      | 'triggerMode'
      | 'isPacerUsed'
    >;
    response: { baselineWpm: number; settings: UserSettings };
  };
  SESSION_HEARTBEAT: { payload: SessionHeartbeatPayload; response: null };
  SESSION_SUBMIT_RATING: {
    payload: { sessionId: string; comprehensionScore: ComprehensionScore };
    response: { effectiveWpm: number | null };
  };
  SESSION_END: {
    payload: { sessionId: string; finalHeartbeat?: Omit<SessionHeartbeatPayload, 'sessionId'> };
    response: null;
  };
}

interface ActiveTabStatus {
  isArticle: boolean;
  snapshot: LiveSessionSnapshot | null;
  assist: InPageAssistState;
}

interface TabMessageMap {
  GET_ACTIVE_TAB_STATUS: { payload: EmptyPayload; response: ActiveTabStatus };
  MANUAL_TOGGLE_TRACKING: {
    payload: { action: 'START' | 'PAUSE' | 'RESUME' | 'STOP' };
    response: ActiveTabStatus;
  };
  UPDATE_INPAGE_ASSIST: {
    payload: Partial<Omit<InPageAssistState, 'pacerTargetWpm'>> & { pacerTargetWpm?: number };
    response: InPageAssistState;
  };
}

export type BgMessageType = keyof BgMessageMap;
export type BgRequest<K extends BgMessageType = BgMessageType> = {
  [Type in K]: { type: Type; payload: BgMessageMap[Type]['payload'] };
}[K];
export type BgResponse<K extends BgMessageType> = BgMessageMap[K]['response'];

export type TabMessageType = keyof TabMessageMap;
export type TabRequest<K extends TabMessageType = TabMessageType> = {
  [Type in K]: { type: Type; payload: TabMessageMap[Type]['payload'] };
}[K];
export type TabResponse<K extends TabMessageType> = TabMessageMap[K]['response'];
