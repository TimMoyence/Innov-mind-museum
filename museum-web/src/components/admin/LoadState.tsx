import { AlertBanner } from '@/components/ui/AlertBanner';
import { Spinner } from '@/components/ui/Spinner';
import { useAdminDict } from '@/lib/admin-dictionary';

interface LoadStateProps {
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      type="button"
      onClick={onRetry}
      className="mt-2 rounded-lg px-4 py-2 text-sm font-medium text-primary-600 hover:bg-primary-50"
    >
      {useAdminDict().common.retry}
    </button>
  );
}

export function LoadState({ loading, error, onRetry }: LoadStateProps) {
  return (
    <>
      <AlertBanner variant="error" message={error} className="mt-4" />
      {error !== null && onRetry && <RetryButton onRetry={onRetry} />}
      {loading && (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      )}
    </>
  );
}
