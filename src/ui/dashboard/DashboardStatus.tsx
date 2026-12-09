import { BookOpenText } from 'lucide-react';
import type { ReactElement } from 'react';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';

export function DashboardPending({ retry }: { retry?: () => void }): ReactElement {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
      <p className="text-sm text-fr-secondary" role={retry ? 'alert' : 'status'}>
        {retry ? '暂时无法读取本地阅读数据。' : '正在读取本地阅读数据…'}
      </p>
      {retry && (
        <Button variant="secondary" onClick={retry}>
          重试
        </Button>
      )}
    </Card>
  );
}

export function DashboardEmpty(): ReactElement {
  return (
    <Card className="space-y-3 p-6 sm:p-8">
      <div className="grid size-11 place-items-center rounded-xl bg-fr-focused-soft text-fr-accent">
        <BookOpenText className="size-5" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold">这个时段还没有阅读记录</h2>
      <p className="max-w-[60ch] text-sm text-fr-secondary">
        在浏览器中打开一篇文章并开始阅读。清读记录后，这里会显示你的专注时长与阅读进度。
      </p>
    </Card>
  );
}
