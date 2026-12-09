import { getTodaySummary } from '@/storage/repositories/stats-repo';
import type { BgResponse, MessageResult, OpenDashboardPayload } from '@/types/messaging';
import { isRecord } from '@/utils/is-record';
import { createLogger } from '@/utils/logger';

type FoundationResponse = BgResponse<'PING' | 'OPEN_DASHBOARD' | 'GET_TODAY_SUMMARY'>;

const logger = createLogger('Messaging');
let dashboardQueue = Promise.resolve();

function openDashboard(payload: OpenDashboardPayload): Promise<BgResponse<'OPEN_DASHBOARD'>> {
  const pending = dashboardQueue.then(async () => {
    const baseUrl = chrome.runtime.getURL('dashboard.html');
    const target = new URL(baseUrl);
    if (payload.route) target.searchParams.set('route', payload.route);
    if (payload.sessionId) target.searchParams.set('sessionId', payload.sessionId);

    const tabs = await chrome.tabs.query({});
    const existing = tabs.find((tab) => {
      const url = tab.pendingUrl || tab.url;
      return tab.id !== undefined && url?.split(/[?#]/, 1)[0] === baseUrl;
    });
    if (existing?.id === undefined) {
      const tab = await chrome.tabs.create({ url: target.href, active: true });
      if (tab.id === undefined) throw new Error('浏览器未返回看板标签页编号');
      return { tabId: tab.id };
    }

    const shouldNavigate =
      target.search !== '' && (existing.pendingUrl || existing.url) !== target.href;
    await chrome.tabs.update(existing.id, {
      active: true,
      ...(shouldNavigate && { url: target.href }),
    });
    await chrome.windows.update(existing.windowId, { focused: true });
    return { tabId: existing.id };
  });

  dashboardQueue = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}

async function handleMessage(message: unknown): Promise<MessageResult<FoundationResponse>> {
  if (!isRecord(message) || !isRecord(message.payload)) {
    return { ok: false, error: '消息格式无效' };
  }

  const { type, payload } = message;
  try {
    switch (type) {
      case 'PING':
        if (Object.keys(payload).length === 0) return { ok: true, data: { pong: true } };
        break;
      case 'OPEN_DASHBOARD': {
        const { route, sessionId } = payload;
        if (
          (route === undefined || typeof route === 'string') &&
          (sessionId === undefined || typeof sessionId === 'string')
        ) {
          return { ok: true, data: await openDashboard({ route, sessionId }) };
        }
        break;
      }
      case 'GET_TODAY_SUMMARY':
        if (Object.keys(payload).length === 0) return { ok: true, data: await getTodaySummary() };
        break;
      default:
        return { ok: false, error: '不支持的后台消息' };
    }
    return { ok: false, error: '消息负载无效' };
  } catch {
    logger.warn('Background route failed', type);
    return { ok: false, error: '后台请求失败，请重试' };
  }
}

export function registerBackgroundHandlers(): () => void {
  const onMessage = (
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: MessageResult<FoundationResponse>) => void,
  ): true => {
    void handleMessage(message).then(sendResponse);
    return true;
  };
  chrome.runtime.onMessage.addListener(onMessage);
  return () => chrome.runtime.onMessage.removeListener(onMessage);
}
