import { useState, type ReactElement } from 'react';
import { useDashboardQuery } from '@/hooks/use-dashboard-query';
import {
  clearReadingHistory,
  countBackupData,
  exportDailyStatsCsv,
  exportFullBackupJson,
  exportSessionsCsv,
  importBackupPayload,
  parseAndValidateBackupJson,
} from '@/storage/backup-service';
import { DEFAULT_USER_SETTINGS, updateSettings } from '@/storage/settings-store';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { toDateKey } from '@/utils/date';

function downloadText(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function DataBackupSection(): ReactElement {
  const totals = useDashboardQuery(countBackupData);
  const [preview, setPreview] = useState<ReturnType<typeof parseAndValidateBackupJson>>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function run(operation: () => Promise<string>, failure: string): Promise<void> {
    setBusy(true);
    setStatus('');
    setError('');
    try {
      setStatus(await operation());
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  function downloadCsv(name: string, label: string, rows: () => Promise<string>): void {
    void run(async () => {
      downloadText(
        `focus-reader-${name}-${toDateKey()}.csv`,
        await rows(),
        'text/csv;charset=utf-8',
      );
      return `已生成${label}。`;
    }, `无法导出${label}，请重试。`);
  }

  async function inspect(file: File): Promise<void> {
    setBusy(true);
    setPreview(undefined);
    setError('');
    setStatus('');
    try {
      setPreview(parseAndValidateBackupJson(await file.text()));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法读取备份文件，请重新选择。');
    } finally {
      setBusy(false);
    }
  }

  function restore(mode: 'MERGE' | 'REPLACE'): void {
    if (!preview || busy) return;
    if (
      mode === 'REPLACE' &&
      !window.confirm('全量覆盖会替换当前阅读历史、阅读偏好和站点规则。确认继续？')
    )
      return;
    void run(async () => {
      const { importedSessions, skippedDuplicates } = await importBackupPayload(
        preview.payload,
        mode,
      );
      setPreview(undefined);
      return mode === 'MERGE'
        ? `合并完成，写入 ${importedSessions} 篇，跳过 ${skippedDuplicates} 篇已有会话。`
        : `备份已恢复，共 ${importedSessions} 篇会话。`;
    }, '导入失败，请检查备份文件后重试。');
  }

  const dateSpan = preview?.summary.dateRange;

  return (
    <Card aria-labelledby="backup-heading" className="space-y-5 p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id="backup-heading" className="text-lg font-semibold">
          本地数据备份
        </h2>
        {totals.status === 'ready' && (
          <p className="text-sm text-fr-secondary tabular-nums">
            本机已保存 {totals.data.sessionCount} 篇阅读会话和 {totals.data.dayCount} 天统计
          </p>
        )}
        {totals.status === 'error' && (
          <Button variant="secondary" onClick={totals.retry}>
            重试读取数据统计
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const backup = await exportFullBackupJson();
              downloadText(
                `focus-reader-backup-${toDateKey()}.json`,
                JSON.stringify(backup, null, 2),
                'application/json',
              );
              return '已生成 JSON 备份。';
            }, '无法导出 JSON 备份，请重试。')
          }
        >
          导出完整 JSON 备份
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => downloadCsv('sessions', '阅读会话明细表', exportSessionsCsv)}
        >
          导出会话 CSV
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => downloadCsv('daily', '每日训练趋势表', exportDailyStatsCsv)}
        >
          导出每日统计 CSV
        </Button>
      </div>
      <div className="space-y-3 border-t border-fr-border pt-4">
        <label className="block space-y-2 text-sm font-medium">
          <span className="block">选择 JSON 备份文件</span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            className="block w-full rounded-md text-fr-secondary file:mr-3 file:rounded-md file:border file:border-fr-border file:bg-fr-surface file:px-3 file:py-2 file:text-fr-primary"
            onChange={({ currentTarget }) => {
              const file = currentTarget.files?.[0];
              currentTarget.value = '';
              if (file) void inspect(file);
            }}
          />
        </label>
        {preview && (
          <section
            aria-label="备份预览"
            className="space-y-3 rounded-md border border-fr-border bg-fr-subtle p-4"
          >
            <dl className="grid gap-3 text-sm tabular-nums sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-fr-secondary">导出时间</dt>
                <dd>{new Date(preview.summary.exportedAt).toLocaleString('zh-CN')}</dd>
              </div>
              <div>
                <dt className="text-fr-secondary">阅读会话</dt>
                <dd>{preview.summary.sessionCount} 篇</dd>
              </div>
              <div>
                <dt className="text-fr-secondary">阅读日期</dt>
                <dd>{dateSpan?.from ? `${dateSpan.from} 至 ${dateSpan.to}` : '无阅读记录'}</dd>
              </div>
              <div>
                <dt className="text-fr-secondary">站点规则</dt>
                <dd>{preview.summary.siteRuleCount} 条</dd>
              </div>
            </dl>
            <p className="text-sm text-fr-secondary">
              增量合并按会话编号去重，并保留本机已保存的阅读偏好。
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => restore('MERGE')}>
                增量合并（推荐）
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => restore('REPLACE')}>
                全量覆盖
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setPreview(undefined)}>
                取消导入
              </Button>
            </div>
          </section>
        )}
      </div>
      <div className="space-y-2 border-t border-fr-border pt-4">
        <h3 className="font-medium">重置阅读数据</h3>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('将删除全部阅读历史，并结束已打开文章的当前会话。确认清空？'))
                return;
              void run(async () => {
                await clearReadingHistory();
                return '历史阅读记录已清空。';
              }, '无法清空阅读历史，请重试。');
            }}
          >
            清空全部历史阅读记录
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('将恢复默认阅读与显示偏好。确认继续？')) return;
              void run(async () => {
                await updateSettings(DEFAULT_USER_SETTINGS);
                return '已恢复默认设置。';
              }, '无法恢复默认设置，请重试。');
            }}
          >
            恢复默认设置
          </Button>
        </div>
      </div>
      {busy && (
        <p role="status" className="text-sm text-fr-secondary">
          正在处理本地数据…
        </p>
      )}
      {status && (
        <p role="status" className="text-sm text-fr-secondary tabular-nums">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-fr-secondary">
          {error}
        </p>
      )}
    </Card>
  );
}
