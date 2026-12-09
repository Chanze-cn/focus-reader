import { getSession, reconcileStaleActiveSessions } from '@/storage/repositories/session-repo';
import { createLogger } from '@/utils/logger';
import { endSession, handleTrackingMessage, type TrackingMessageType } from './tracking-handlers';

const TAB_KEY_PREFIX = 'fr_active_reading_tab:';
const memory = new Map<string, string>();
const logger = createLogger('Tracking');
let pending: Promise<unknown> = Promise.resolve();

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const result = pending.then(work);
  pending = result.catch(() => undefined);
  return result;
}

async function getTabSession(tabId: number): Promise<string | undefined> {
  const key = TAB_KEY_PREFIX + tabId;
  const storage = globalThis.chrome?.storage?.session;
  if (!storage) return memory.get(key);
  const id: unknown = (await storage.get(key))[key];
  return typeof id === 'string' ? id : undefined;
}

async function rememberTabSession(tabId: number, sessionId: string): Promise<void> {
  const key = TAB_KEY_PREFIX + tabId;
  const storage = globalThis.chrome?.storage?.session;
  if (storage) await storage.set({ [key]: sessionId });
  else memory.set(key, sessionId);
}

async function forgetTabSession(tabId: number): Promise<void> {
  const key = TAB_KEY_PREFIX + tabId;
  const storage = globalThis.chrome?.storage?.session;
  if (storage) await storage.remove(key);
  else memory.delete(key);
}

export function trackTabMessage(
  type: TrackingMessageType,
  payload: Record<string, unknown>,
  sender: chrome.runtime.MessageSender,
): ReturnType<typeof handleTrackingMessage> {
  const tabId = sender.tab?.id;
  const { sessionId } = payload;
  if (tabId === undefined || typeof sessionId !== 'string') {
    return handleTrackingMessage(type, payload, sender);
  }
  return serialize(async () => {
    const response = await handleTrackingMessage(type, payload, sender);
    if (!response.ok) return response;
    if (type === 'SESSION_START' || type === 'SESSION_HEARTBEAT') {
      const trackedId = await getTabSession(tabId);
      if (trackedId !== sessionId) {
        const session = await getSession(sessionId);
        if (session && session.status !== 'COMPLETED') {
          // A delayed heartbeat from an earlier SPA document must not displace its successor.
          const tracked = trackedId === undefined ? undefined : await getSession(trackedId);
          if (
            !tracked ||
            tracked.status === 'COMPLETED' ||
            session.startedAt >= tracked.startedAt
          ) {
            await rememberTabSession(tabId, sessionId);
          }
        }
      }
    } else if (type === 'SESSION_END' && (await getTabSession(tabId)) === sessionId) {
      await forgetTabSession(tabId);
    }
    return response;
  });
}

export function reconcileClosedTabSessions(): Promise<void> {
  return serialize(async () => {
    const tabs = await chrome.tabs.query({});
    const ids = await Promise.all(
      tabs.flatMap(({ id }) => (id === undefined ? [] : [getTabSession(id)])),
    );
    const activeIds = new Set(ids.filter((id): id is string => id !== undefined));
    await reconcileStaleActiveSessions(undefined, undefined, activeIds);
  });
}

export function registerTrackingLifecycle(): void {
  chrome.tabs.onRemoved.addListener((tabId) => {
    void serialize(async () => {
      const sessionId = await getTabSession(tabId);
      if (sessionId === undefined) return;
      await endSession({ sessionId });
      await forgetTabSession(tabId);
    }).catch(() => logger.warn('Could not settle a closed tab'));
  });
  const reconcile = (): void => {
    void reconcileClosedTabSessions().catch(() =>
      logger.warn('Could not reconcile stale sessions'),
    );
  };
  chrome.runtime.onStartup.addListener(reconcile);
  chrome.runtime.onInstalled.addListener(reconcile);
}
