const TRACKING_PARAMETERS = new Set(['spm', 'from', 'fbclid', 'gclid']);

export function normalizeArticleUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return value;

  url.hash = '';
  for (const name of new Set(url.searchParams.keys())) {
    const lower = name.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMETERS.has(lower)) {
      url.searchParams.delete(name);
    }
  }
  return url.href;
}
