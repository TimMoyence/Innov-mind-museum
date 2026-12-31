import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

const keptTokens = new Map<string, string>();

export function useLinkToken(page: string): string | null {
  const searchParams = useSearchParams();
  const [token] = useState(() => searchParams.get('token') ?? keptTokens.get(page) ?? null);

  useEffect(() => {
    if (token) keptTokens.set(page, token);
    window.history.replaceState(null, '', window.location.pathname);
  }, [page, token]);

  return token;
}
