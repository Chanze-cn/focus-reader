export function median(values: number[]): number | null {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  const upper = values[middle];
  if (upper === undefined) return null;
  return values.length % 2 === 0 ? ((values[middle - 1] ?? upper) + upper) / 2 : upper;
}
