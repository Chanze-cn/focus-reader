import type {
  BgMessageType,
  BgRequest,
  BgResponse,
  MessageResult,
  TabMessageType,
  TabRequest,
  TabResponse,
} from '@/types/messaging';
import { isRecord } from '@/utils/is-record';

async function send<T>(deliver: () => Promise<unknown>): Promise<MessageResult<T>> {
  try {
    const response = await deliver();
    if (isRecord(response)) {
      if (response.ok === true && Object.hasOwn(response, 'data')) {
        // The receiving route owns the message-specific response contract.
        return { ok: true, data: response.data as T };
      }
      if (response.ok === false && typeof response.error === 'string') {
        return { ok: false, error: response.error };
      }
    }
    return { ok: false, error: '消息响应格式无效' };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '发送扩展消息失败' };
  }
}

export function sendToBackground<K extends BgMessageType>(
  msg: BgRequest<K>,
): Promise<MessageResult<BgResponse<K>>> {
  return send(async () => {
    const runtime = globalThis.chrome?.runtime;
    if (!runtime?.sendMessage) throw new Error('扩展后台不可用');
    return runtime.sendMessage(msg);
  });
}

export function sendToTab<K extends TabMessageType>(
  tabId: number,
  msg: TabRequest<K>,
): Promise<MessageResult<TabResponse<K>>> {
  return send(async () => {
    const tabs = globalThis.chrome?.tabs;
    if (!tabs?.sendMessage) throw new Error('标签页通信不可用');
    return tabs.sendMessage(tabId, msg);
  });
}
