import 'fake-indexeddb/auto';
import { afterEach, beforeEach, vi } from 'vitest';

type StorageListener = (
  changes: Record<string, chrome.storage.StorageChange>,
  area: string,
) => void;
type MessageListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  respond: (response: unknown) => void,
) => boolean | void;

function createChromeMock() {
  const values = new Map<string, unknown>();
  const storageListeners = new Set<StorageListener>();
  const messageListeners = new Set<MessageListener>();
  const openTabs: chrome.tabs.Tab[] = [];
  const id = 'abcdefghijklmnopabcdefghijklmnop';

  function notify(changes: Record<string, chrome.storage.StorageChange>): void {
    if (Object.keys(changes).length) {
      for (const listener of storageListeners) listener(structuredClone(changes), 'local');
    }
  }

  async function remove(keys: string | string[]): Promise<void> {
    const changes = Object.fromEntries(
      [keys]
        .flat()
        .filter((key) => values.has(key))
        .map((key) => [key, { oldValue: values.get(key) }]),
    );
    for (const key of Object.keys(changes)) values.delete(key);
    notify(changes);
  }

  return {
    storage: {
      local: {
        get: vi.fn(async (keys?: string | string[] | Record<string, unknown> | null) => {
          if (keys == null) return structuredClone(Object.fromEntries(values));
          if (typeof keys === 'string' || Array.isArray(keys)) {
            return structuredClone(
              Object.fromEntries(
                [keys]
                  .flat()
                  .filter((key) => values.has(key))
                  .map((key) => [key, values.get(key)]),
              ),
            );
          }
          return structuredClone(
            Object.fromEntries(
              Object.entries(keys).map(([key, fallback]) => [
                key,
                values.has(key) ? values.get(key) : fallback,
              ]),
            ),
          );
        }),
        set: vi.fn(async (items: Record<string, unknown>) => {
          const changes = Object.fromEntries(
            Object.entries(items).map(([key, newValue]) => [
              key,
              { oldValue: values.get(key), newValue },
            ]),
          );
          for (const [key, value] of Object.entries(items)) values.set(key, structuredClone(value));
          notify(changes);
        }),
        remove: vi.fn(remove),
        clear: vi.fn(() => remove([...values.keys()])),
      },
      onChanged: {
        addListener: (listener: StorageListener) => storageListeners.add(listener),
        removeListener: (listener: StorageListener) => storageListeners.delete(listener),
      },
    },
    runtime: {
      id,
      getURL: (path: string) => new URL(path, `chrome-extension://${id}/`).href,
      onMessage: {
        addListener: (listener: MessageListener) => messageListeners.add(listener),
        removeListener: (listener: MessageListener) => messageListeners.delete(listener),
      },
      sendMessage: vi.fn(
        (message: unknown) =>
          new Promise<unknown>((resolve, reject) => {
            for (const listener of messageListeners) {
              let responded = false;
              const open = listener(structuredClone(message), { id }, (response) => {
                responded = true;
                resolve(structuredClone(response));
              });
              if (open || responded) return;
            }
            reject(new Error('Could not establish connection. Receiving end does not exist.'));
          }),
      ),
    },
    tabs: {
      query: vi.fn(async () => structuredClone(openTabs)),
      create: vi.fn(async (details: chrome.tabs.CreateProperties): Promise<chrome.tabs.Tab> => {
        const tab: chrome.tabs.Tab = {
          id: openTabs.length + 1,
          index: openTabs.length,
          windowId: 1,
          pinned: false,
          active: details.active ?? true,
          highlighted: false,
          incognito: false,
          selected: false,
          discarded: false,
          frozen: false,
          autoDiscardable: true,
          groupId: -1,
          pendingUrl: details.url,
        };
        openTabs.push(tab);
        return structuredClone(tab);
      }),
      update: vi.fn(async (tabId: number, details: chrome.tabs.UpdateProperties) => {
        const tab = openTabs.find((entry) => entry.id === tabId);
        if (!tab) throw new Error('Tab does not exist');
        if (details.url !== undefined) tab.pendingUrl = details.url;
        if (details.active !== undefined) tab.active = details.active;
        return structuredClone(tab);
      }),
      sendMessage: vi.fn(async () => {
        throw new Error('Could not establish connection. Receiving end does not exist.');
      }),
      reload: vi.fn(async () => undefined),
    },
    windows: { update: vi.fn(async () => undefined) },
  };
}

// jsdom 尚未实现 <dialog> 的模态 API，这里补齐最小行为供 ConfirmDialog 测试使用。
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
}

beforeEach(() => {
  vi.stubGlobal('chrome', createChromeMock());
});

afterEach(() => {
  vi.unstubAllGlobals();
});
