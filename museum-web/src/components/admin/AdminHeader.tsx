import type { ReactNode } from 'react';

interface AdminHeaderProps {
  title: string;
  subtitle: string;
  children?: ReactNode;
}

export function AdminHeader({ title, subtitle, children }: AdminHeaderProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">{title}</h1>
        <p className="mt-1 text-text-secondary">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}
