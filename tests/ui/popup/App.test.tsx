// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '~~/entrypoints/popup/App';

afterEach(cleanup);

describe('popup', () => {
  it('should request the dashboard and show actionable feedback when the background is unavailable', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '打开全屏数据看板' }));
    expect((await screen.findByRole('alert')).textContent).toContain('请重试');
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'OPEN_DASHBOARD',
      payload: {},
    });

    const sendMessage: (message: unknown) => Promise<unknown> = chrome.runtime.sendMessage;
    vi.mocked(sendMessage).mockResolvedValueOnce({ ok: true, data: { tabId: 1 } });
    fireEvent.click(screen.getByRole('button', { name: '打开全屏数据看板' }));
    await screen.findByRole('button', { name: '打开全屏数据看板' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
