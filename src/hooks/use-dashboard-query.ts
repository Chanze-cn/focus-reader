import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';

export type QueryState<T> =
  { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; retry: () => void };

export function useDashboardQuery<T>(query: () => Promise<T>): QueryState<T> {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    query: () => Promise<T>;
    attempt: number;
    result: QueryState<T>;
  }>();

  useEffect(() => {
    const subscription = liveQuery(query).subscribe({
      next(data) {
        setSnapshot({ query, attempt, result: { status: 'ready', data } });
      },
      error() {
        setSnapshot({
          query,
          attempt,
          result: { status: 'error', retry: () => setAttempt((current) => current + 1) },
        });
      },
    });
    return () => subscription.unsubscribe();
  }, [query, attempt]);

  return snapshot?.query === query && snapshot.attempt === attempt
    ? snapshot.result
    : { status: 'loading' };
}
