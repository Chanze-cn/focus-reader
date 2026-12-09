import { useEffect, useState, type ReactElement } from 'react';
import { sendToBackground } from '@/messaging/bus';
import type { MessageResult } from '@/types/messaging';
import type { TodaySummary } from '@/types/storage';
import { Card } from '@/ui/primitives/Card';

const formatNumber = new Intl.NumberFormat('zh-CN');

export function TodayOverview(): ReactElement {
  const [result, setResult] = useState<MessageResult<TodaySummary> | null>(null);

  useEffect(() => {
    let mounted = true;
    void sendToBackground({ type: 'GET_TODAY_SUMMARY', payload: {} }).then((reply) => {
      if (mounted) setResult(reply);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const summary = result?.ok ? result.data : null;
  return (
    <Card aria-labelledby="today-heading" className="space-y-4 p-6">
      <h2 id="today-heading" className="text-base font-semibold">
        今日阅读
      </h2>
      {summary ? (
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-fr-secondary">专注时长</dt>
            <dd className="text-xl font-semibold tabular-nums">
              {formatNumber.format(Math.floor(summary.totalFocusedMs / 60_000))} 分钟
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fr-secondary">已读字数</dt>
            <dd className="text-xl font-semibold tabular-nums">
              {formatNumber.format(summary.totalReadWords)} 字
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fr-secondary">平均有效字速</dt>
            <dd className="text-xl font-semibold tabular-nums">
              {summary.avgEffectiveWpm === null
                ? '暂无记录'
                : `${formatNumber.format(summary.avgEffectiveWpm)} 字/分`}
            </dd>
          </div>
        </dl>
      ) : (
        <p role="status" className="text-sm text-fr-secondary">
          {result ? '暂时无法读取今日阅读数据。' : '正在读取今日阅读数据…'}
        </p>
      )}
    </Card>
  );
}
