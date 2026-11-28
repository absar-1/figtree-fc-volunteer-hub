import React from 'react';
import { cn } from '@/lib/utils';
import { Users } from 'lucide-react';

interface CapacityIndicatorProps {
  filled: number;
  required: number;
  maximum: number;
  className?: string;
  showBar?: boolean;
}

export function CapacityIndicator({
  filled,
  required,
  maximum,
  className,
  showBar = true,
}: CapacityIndicatorProps) {
  const isUnderstaffed = filled < required;
  const isFull = filled >= maximum;
  const percent = Math.min(100, Math.round((filled / maximum) * 100));

  let colorClasses = 'text-foreground-muted';
  let barColorClass = 'bg-brand-primary';

  if (isFull) {
    colorClasses = 'text-info font-medium';
    barColorClass = 'bg-info';
  } else if (isUnderstaffed) {
    colorClasses = 'text-warning font-medium';
    barColorClass = filled === 0 ? 'bg-error' : 'bg-warning';
  } else {
    colorClasses = 'text-success font-medium';
    barColorClass = 'bg-success';
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-foreground-muted font-medium">
          <Users className="w-3.5 h-3.5" />
          <span>Staffing</span>
        </span>
        <span className={colorClasses}>
          {filled} of {maximum} filled {isUnderstaffed && filled < required && `(${required - filled} needed)`}
        </span>
      </div>
      {showBar && (
        <div className="h-1.5 w-full bg-surface-muted rounded-full overflow-hidden">
          <div
            className={cn('h-full transition-all duration-300 rounded-full', barColorClass)}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}
