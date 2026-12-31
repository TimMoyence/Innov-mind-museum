import { AlertBanner } from '@/components/ui/AlertBanner';
import { Spinner } from '@/components/ui/Spinner';

interface LoadStateProps {
  loading: boolean;
  error: string | null;
}

export function LoadState({ loading, error }: LoadStateProps) {
  return (
    <>
      {error && <AlertBanner variant="error" message={error} className="mt-4" />}
      {loading && (
        <div className="mt-12 flex justify-center">
          <Spinner />
        </div>
      )}
    </>
  );
}
