import React from 'react';
import { Badge } from '@/components/ui/badge';
import { STATUS_CONFIG, type OpportunityStatus } from '@/lib/constants';
import { CheckCircle2, Clock, AlertTriangle, XCircle, Check } from 'lucide-react';

interface StatusBadgeProps {
  status: OpportunityStatus | 'understaffed';
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] || {
    label: status,
    className: 'bg-surface-muted text-foreground-muted border-border-muted',
  };

  const getIcon = () => {
    switch (status) {
      case 'open':
        return <CheckCircle2 className="w-3.5 h-3.5 mr-1" />;
      case 'understaffed':
        return <AlertTriangle className="w-3.5 h-3.5 mr-1" />;
      case 'full':
        return <Check className="w-3.5 h-3.5 mr-1" />;
      case 'cancelled':
        return <XCircle className="w-3.5 h-3.5 mr-1" />;
      case 'completed':
        return <Clock className="w-3.5 h-3.5 mr-1" />;
      default:
        return null;
    }
  };

  return (
    <Badge
      variant="outline"
      className={`font-medium inline-flex items-center ${config.className} ${className || ''}`}
    >
      {getIcon()}
      {config.label}
    </Badge>
  );
}
