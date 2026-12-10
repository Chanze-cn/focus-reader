import { BackupFileField } from './BackupFileField';
import { AlertBanner } from '@/ui/primitives/AlertBanner';
import { ConfirmDialog } from '@/ui/primitives/ConfirmDialog';
import { useRef, useState, type ReactElement } from 'react';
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

const prompts = {
  replace: {
    title: '全量覆盖',
    description: '备份将替换本机的阅读历史、阅读偏好和站点规则。',
    confirm: '确认覆盖',
  },
  clear: {
    title: '清空阅读历史',
    description: '将删除全部阅读历史，并结束已打开文章的当前会话。',
    confirm: '确认清空',
  },
  reset: { title: '恢复默认设置', description: '将恢复默认阅读与显示偏好。', confirm: '确认恢复' },
} as const;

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
  const [file, setFile] = useState<File>();
  const [confirmation, setConfirmation] = useState<'replace' | 'clear' | 'reset'>();
  const [inspecting, setInspecting] = useState(false);
  const generation = useRef(0);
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
    const current = ++generation.current;
    setFile(file);
    setInspecting(true);
    setPreview(undefined);
    setError('');
    setStatus('');
    try {
      if (!/\.json$/i.test(file.name)) throw new Error('请选择扩展名为 .json 的备份文件。');
      if (!file.size) throw new Error('备份文件为空，请重新选择。');
      const content = await file.text();
      if (current === generation.current) setPreview(parseAndValidateBackupJson(content));
    } catch (reason) {
      if (current !== generation.current) return;
      setError(reason instanceof Error ? reason.message : '无法读取备份文件，请重新选择。');
    } finally {
      if (current === generation.current) setInspecting(false);
    }
  }

  function restore(mode: 'MERGE' | 'REPLACE'): void {
    if (!preview || busy) return;
    void run(async () => {
      const { importedSessions, skippedDuplicates } = await importBackupPayload(
        preview.payload,
        mode,
      );
      setPreview(undefined);
      setFile(undefined);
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
          disabled={busy || inspecting}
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
          disabled={busy || inspecting}
          onClick={() => downloadCsv('sessions', '阅读会话明细表', exportSessionsCsv)}
        >
          导出会话 CSV
        </Button>
        <Button
          variant="secondary"
          disabled={busy || inspecting}
          onClick={() => downloadCsv('daily', '每日训练趋势表', exportDailyStatsCsv)}
        >
          导出每日统计 CSV
        </Button>
      </div>
      <div className="space-y-3 border-t border-fr-border pt-4">
        <BackupFileField
          file={file}
          disabled={busy || !!confirmation}
          onFile={(file) => void inspect(file)}
        />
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
              <Button disabled={busy || inspecting} onClick={() => restore('MERGE')}>
                增量合并（推荐）
              </Button>
              <Button
                variant="secondary"
                disabled={busy || inspecting}
                onClick={() => setConfirmation('replace')}
              >
                全量覆盖
              </Button>
              <Button
                variant="secondary"
                disabled={busy || inspecting}
                onClick={() => {
                  setPreview(undefined);
                  setFile(undefined);
                }}
              >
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
            disabled={busy || inspecting}
            onClick={() => setConfirmation('clear')}
          >
            清空全部历史阅读记录
          </Button>
          <Button
            variant="secondary"
            disabled={busy || inspecting}
            onClick={() => setConfirmation('reset')}
          >
            恢复默认设置
          </Button>
        </div>
      </div>
      {confirmation && (
        <ConfirmDialog
          open
          title={prompts[confirmation].title}
          description={prompts[confirmation].description}
          confirmLabel={prompts[confirmation].confirm}
          tone="warning"
          onCancel={() => setConfirmation(undefined)}
          onConfirm={() => {
            setConfirmation(undefined);
            if (confirmation === 'replace') restore('REPLACE');
            if (confirmation === 'clear')
              void run(async () => {
                await clearReadingHistory();
                return '历史阅读记录已清空。';
              }, '无法清空阅读历史，请重试。');
            if (confirmation === 'reset')
              void run(async () => {
                await updateSettings(DEFAULT_USER_SETTINGS);
                return '已恢复默认设置。';
              }, '无法恢复默认设置，请重试。');
          }}
        />
      )}
      {(busy || inspecting) && <AlertBanner tone="info">正在处理本地数据…</AlertBanner>}
      {status && <AlertBanner tone="success">{status}</AlertBanner>}
      {error && <AlertBanner tone="warning">{error}</AlertBanner>}
    </Card>
  );
}
