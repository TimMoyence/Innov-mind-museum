'use client';

import { KnownNetworks } from '@/components/admin/KnownNetworks';
import { useAuth } from '@/lib/auth';

export default function UsersPage() {
  const { user: viewer } = useAuth();
  return viewer?.role === 'super_admin' ? <KnownNetworks /> : null;
}
