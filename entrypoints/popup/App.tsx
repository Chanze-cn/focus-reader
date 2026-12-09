import { useState, type ReactElement } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { sendToBackground } from '@/messaging/bus';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';

export function App(): ReactElement {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function openDashboard(): Promise<void> {
    setPending(true);
    setError('');
    const result = await sendToBackground({ type: 'OPEN_DASHBOARD', payload: {} });
    if (!result.ok) setError('暂时无法打开数据看板，请重试。');
    setPending(false);
  }

  return (
    <main className="w-[360px] space-y-4 bg-fr-app p-4">
      <header className="flex items-center gap-3">
        <img src="/icon/mark.svg" alt="" className="size-9" />
        <h1 className="text-lg font-semibold">
          清读 <span className="ml-1 text-sm font-medium text-fr-secondary">FocusReader</span>
        </h1>
      </header>
      <Card aria-label="数据看板">
        <Button
          className="w-full justify-between"
          onClick={() => void openDashboard()}
          disabled={pending}
        >
          {pending ? '正在打开看板…' : '打开全屏数据看板'}
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </Button>
        {error && (
          <p role="alert" className="mt-2 text-sm text-fr-secondary">
            {error}
          </p>
        )}
      </Card>
    </main>
  );
}
