const wordFormatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
const minuteFormatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });

function nonnegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.floor(nonnegative(durationMs) / 1_000);
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function formatEstimatedDuration(durationMs: number): string {
  const minutes = nonnegative(durationMs) / 60_000;
  return `约 ${minuteFormatter.format(minutes)} 分钟`;
}

export function formatWordCount(words: number): string {
  return wordFormatter.format(nonnegative(words));
}
