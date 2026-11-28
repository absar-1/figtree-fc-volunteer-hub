import React from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, action, className }: PageHeaderProps) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-border', className)}>
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-semibold tracking-wide text-brand-deep uppercase">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-foreground-muted mt-0.5">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}
