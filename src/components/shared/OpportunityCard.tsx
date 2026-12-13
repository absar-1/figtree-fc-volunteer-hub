import React from 'react';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { CapacityIndicator } from '@/components/shared/CapacityIndicator';
import { formatDate, formatTimeRange } from '@/lib/utils';
import type { Opportunity } from '@/types';
import { Calendar, Clock, MapPin, Check, ArrowRight } from 'lucide-react';
import { Link } from 'react-router';

interface OpportunityCardProps {
  opportunity: Opportunity;
  variant?: 'volunteer' | 'coordinator';
  onClaim?: (opp: Opportunity) => void;
  isClaimed?: boolean;
}

export function OpportunityCard({
  opportunity,
  variant = 'volunteer',
  onClaim,
  isClaimed = false,
}: OpportunityCardProps) {
  const isJob = opportunity.type === 'job';
  const flexible = variant === 'volunteer' && Boolean(opportunity.coverage_group_id);
  const effectiveStatus = opportunity.status === 'open' && opportunity.is_understaffed ? 'understaffed' : opportunity.status;
  const isFull = opportunity.status === 'full' || opportunity.remaining_places <= 0;

  return (
    <Card className="flex flex-col h-full bg-surface hover:shadow-md transition-shadow border-border">
      <CardHeader className="p-4 pb-2 space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Badge variant="secondary" className="uppercase tracking-wider text-[10px] font-bold shrink-0">
              {opportunity.type}
            </Badge>
            <span className="text-[11px] font-medium text-foreground-muted px-2 py-0.5 bg-surface-muted rounded whitespace-nowrap truncate max-w-[130px]">
              {opportunity.category}
            </span>
          </div>
          {flexible
            ? <Badge variant="secondary" className="shrink-0 text-[11px]">Flexible</Badge>
            : <StatusBadge status={effectiveStatus} className="shrink-0 text-[11px]" />}
        </div>

        <h3 className="font-semibold text-base text-foreground line-clamp-1">
          {opportunity.title}
        </h3>
      </CardHeader>

      <CardContent className="p-4 pt-1 pb-3 flex-1 flex flex-col justify-between space-y-3">
        {opportunity.requires_approval && (
          <p className="break-words text-xs font-medium text-brand-deep">
            {opportunity.required_badge ? `Skill badge: ${opportunity.required_badge_name ?? opportunity.required_badge}` : 'Coordinator approval required'}
          </p>
        )}
        {opportunity.description && (
          <p className="text-xs text-foreground-muted line-clamp-2 leading-relaxed">
            {opportunity.description}
          </p>
        )}

        <div className="space-y-1.5 text-xs text-foreground-muted bg-surface-hover p-2.5 rounded-md border border-border-muted">
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-brand-primary shrink-0" />
            <span className="font-medium text-foreground">
              {isJob
                ? opportunity.due_date ? `Due ${formatDate(opportunity.due_date)}` : 'Flexible completion'
                : opportunity.start_time ? formatDate(opportunity.start_time) : 'TBD'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0" />
            <span>
              {isJob
                ? `Est. ${opportunity.estimated_minutes || 60} mins`
                : flexible ? 'Choose your coverage time'
                : opportunity.start_time && opportunity.end_time
                ? formatTimeRange(opportunity.start_time, opportunity.end_time)
                : 'Flexible time'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
            <span className="truncate">{opportunity.location?.name || 'Location to be confirmed'}</span>
          </div>
        </div>

        {!flexible && <CapacityIndicator
          filled={opportunity.filled_count}
          required={opportunity.required_volunteers}
          maximum={opportunity.maximum_volunteers}
        />}
      </CardContent>

      <CardFooter className="p-4 pt-0">
        {flexible ? (
          <Button asChild variant="outline" className="w-full text-xs">
            <Link to={`/volunteer/opportunity/${opportunity.id}`}>View coverage times</Link>
          </Button>
        ) : variant === 'volunteer' ? (
          <div className="flex gap-2 w-full">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="flex-1 text-xs h-9"
            >
              <Link to={`/volunteer/opportunity/${opportunity.id}`}>{opportunity.requires_approval && !isClaimed ? 'View application' : 'Details'}</Link>
            </Button>
            {isClaimed ? (
              <Button variant="outline" size="sm" className="flex-1 text-xs h-9 text-success border-success-border bg-success-bg" disabled>
                <Check className="w-3.5 h-3.5 mr-1" /> Claimed
              </Button>
            ) : opportunity.requires_approval ? null : isFull ? (
              <Button variant="secondary" size="sm" className="flex-1 text-xs h-9 text-foreground-muted" disabled>
                Full
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                className="flex-1 text-xs h-9 bg-brand-primary hover:bg-brand-light text-white"
                onClick={() => onClaim?.(opportunity)}
              >
                Claim Shift
              </Button>
            )}
          </div>
        ) : (
          <Button asChild variant="outline" className="w-full text-xs flex items-center justify-between h-9">
            <Link to={`/coordinator/opportunities/${opportunity.id}`}>
              <span>Manage Roster</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
