import { useCallback, type ReactElement } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useDashboardQuery } from '@/hooks/use-dashboard-query';
import { getSessionDetail } from '@/storage/repositories/session-repo';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { DashboardPending } from './DashboardStatus';
import { SessionReview } from './SessionReview';

export function SessionDetailPanel({
  sessionId,
  onClose,
}: {
  sessionId: string;
  onClose: () => void;
}): ReactElement {
  const query = useCallback(() => getSessionDetail(sessionId), [sessionId]);
  const result = useDashboardQuery(query);
  let content: ReactElement;
  if (result.status !== 'ready') {
    content = <DashboardPending retry={result.status === 'error' ? result.retry : undefined} />;
  } else if (result.data) {
    content = <SessionReview key={sessionId} detail={result.data} onClose={onClose} />;
  } else {
    content = (
      <Card className="p-6 text-sm text-fr-secondary" role="status">
        这条会话已不存在或尚未保存。
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Button variant="secondary" onClick={onClose}>
        <ArrowLeft className="size-4" aria-hidden="true" /> 返回阅读历史
      </Button>
      {content}
    </div>
  );
}
