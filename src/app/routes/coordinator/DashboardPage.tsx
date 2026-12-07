import React, { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CapacityIndicator } from '@/components/shared/CapacityIndicator';
import { EmptyState } from '@/components/shared/EmptyState';
import { CardSkeleton } from '@/components/shared/LoadingSkeleton';
import { useCoordinatorOpportunities } from '@/features/coordinator/useCoordinatorOpportunities';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { formatDate, formatTimeRange } from '@/lib/utils';
import {
  AlertTriangle,
  ClipboardList,
  Users,
  Calendar,
  ArrowRight,
  Plus,
  Grid3x3,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { Link } from 'react-router';

interface RecentClaim {
  id: string;
  full_name: string;
  opportunity_title: string;
  claimed_at: string;
}

export function DashboardPage() {
  const { opportunities, loading, error } = useCoordinatorOpportunities();
  const [recentClaims, setRecentClaims] = useState<RecentClaim[]>([]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('claims')
      .select('id, claimed_at, volunteer:profiles(full_name), opportunity:opportunities(title)')
      .eq('status', 'active')
      .order('claimed_at', { ascending: false })
      .limit(6)
      .then(({ data }) => {
        if (data) {
          setRecentClaims(
            (data as any[]).map((c) => ({
              id: c.id,
              full_name: c.volunteer?.full_name || 'Unknown',
              opportunity_title: c.opportunity?.title || 'Opportunity',
              claimed_at: c.claimed_at,
            })),
          );
        }
      });
  }, [loading]);

  const now = Date.now();
  const available = opportunities.filter((o) => o.status === 'open' && Date.parse(o.start_time || o.due_date || '') >= now);
  const understaffed = available.filter((o) => o.is_understaffed);
  const openTotal = available.length;
  const totalGaps = understaffed.reduce((sum, o) => sum + (o.required_volunteers - o.filled_count), 0);
  const upcoming = [...available]
    .sort((a, b) => {
      const aT = new Date(a.start_time || a.due_date || 0).getTime();
      const bT = new Date(b.start_time || b.due_date || 0).getTime();
      return aT - bT;
    })
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coordinator Operations Console"
        subtitle="Live match-day roster health, staffing shortfalls and duty management"
        action={
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline" className="text-xs h-9">
              <Link to="/coordinator/heatmap">
                <Grid3x3 className="w-3.5 h-3.5 mr-1.5" />
                Coverage Heatmap
              </Link>
            </Button>
            <Button asChild size="sm" className="bg-brand-primary hover:bg-brand-light text-white text-xs h-9">
              <Link to="/coordinator/opportunities/new">
                <Plus className="w-3.5 h-3.5 mr-1" />
                New Opportunity
              </Link>
            </Button>
          </div>
        }
      />

      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium">
          Could not load live data: {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="bg-surface border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase font-bold text-warning tracking-wider">Staffing Shortfalls</p>
              <p className="text-2xl sm:text-3xl font-display font-bold text-foreground mt-0.5">{understaffed.length}</p>
              <p className="text-[11px] text-foreground-muted mt-0.5">{totalGaps} unfilled positions</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-warning-bg text-warning flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-surface border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase font-bold text-brand-primary tracking-wider">Active Opportunities</p>
              <p className="text-2xl sm:text-3xl font-display font-bold text-foreground mt-0.5">{openTotal}</p>
              <p className="text-[11px] text-foreground-muted mt-0.5">Jobs & duties published</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-surface border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase font-bold text-success tracking-wider">Confirmed Claims</p>
              <p className="text-2xl sm:text-3xl font-display font-bold text-foreground mt-0.5">
                {opportunities.reduce((s, o) => s + o.filled_count, 0)}
              </p>
              <p className="text-[11px] text-foreground-muted mt-0.5">Active rostered volunteers</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-success-bg text-success flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-surface border-border shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase font-bold text-foreground-muted tracking-wider">Open Shifts</p>
              <p className="text-2xl sm:text-3xl font-display font-bold text-foreground mt-0.5">
                {opportunities.filter((o) => o.status === 'open' && o.remaining_places > 0).length}
              </p>
              <p className="text-[11px] text-foreground-muted mt-0.5">With places available</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-surface-muted text-foreground-muted flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-warning" />
            <h2 className="text-sm font-bold text-brand-deep uppercase tracking-wider">
              Urgent Staffing Shortfalls ({understaffed.length})
            </h2>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <CardSkeleton /><CardSkeleton /><CardSkeleton />
          </div>
        ) : understaffed.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="Fully staffed" description="All open opportunities have met their required volunteer count." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {understaffed.map((opp) => (
              <Card key={opp.id} className="bg-surface border-warning-border shadow-xs flex flex-col justify-between">
                <CardHeader className="p-4 pb-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="warning" className="text-[10px]">
                      Needs {opp.required_volunteers - opp.filled_count} more
                    </Badge>
                    <span className="text-[11px] font-semibold text-foreground-muted">{opp.category}</span>
                  </div>
                  <h3 className="font-semibold text-sm text-foreground line-clamp-1">{opp.title}</h3>
                </CardHeader>
                <CardContent className="p-4 pt-1 space-y-3">
                  <div className="text-xs text-foreground-muted space-y-1 bg-surface-hover p-2 rounded border border-border-muted">
                    <p className="font-medium text-foreground">
                      {opp.start_time ? formatDate(opp.start_time) : opp.due_date ? `Due ${formatDate(opp.due_date)}` : 'TBD'}
                    </p>
                    <p>
                      {opp.start_time && opp.end_time ? formatTimeRange(opp.start_time, opp.end_time) : `Est. ${opp.estimated_minutes || 0}m`} · {opp.location?.name}
                    </p>
                  </div>
                  <CapacityIndicator filled={opp.filled_count} required={opp.required_volunteers} maximum={opp.maximum_volunteers} />
                  <Button asChild size="sm" variant="outline" className="w-full text-xs h-8">
                    <Link to={`/coordinator/opportunities/${opp.id}`}>View & Manage Roster</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-bold text-brand-deep uppercase tracking-wider">Upcoming Jobs & Duties</h2>
          <Card className="bg-surface border-border overflow-hidden">
            {loading ? (
              <div className="p-4"><CardSkeleton /></div>
            ) : upcoming.length === 0 ? (
              <div className="p-6 text-center text-xs text-foreground-muted">No upcoming opportunities.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="p-3">Duty / Job</th>
                      <th className="p-3">Date & Time</th>
                      <th className="p-3">Venue</th>
                      <th className="p-3">Staffing</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {upcoming.map((opp) => (
                      <tr key={opp.id} className="hover:bg-surface-hover transition-colors">
                        <td className="p-3 font-semibold text-foreground">{opp.title}</td>
                        <td className="p-3 text-foreground-muted">
                          {opp.start_time ? formatDate(opp.start_time) : opp.due_date ? `Due ${formatDate(opp.due_date)}` : 'Flexible'}
                        </td>
                        <td className="p-3 text-foreground-muted truncate">{opp.location?.name}</td>
                        <td className="p-3">
                          <span className={`font-medium ${opp.is_understaffed ? 'text-warning' : 'text-success'}`}>
                            {opp.filled_count} / {opp.required_volunteers}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <Button asChild size="sm" variant="ghost" className="text-xs h-7">
                            <Link to={`/coordinator/opportunities/${opp.id}`}>Manage</Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-bold text-brand-deep uppercase tracking-wider">Recent Claim Activity</h2>
          <Card className="bg-surface border-border shadow-xs">
            <CardContent className="p-4 space-y-3">
              {recentClaims.length === 0 ? (
                <p className="text-xs text-foreground-muted text-center py-4">No recent claims.</p>
              ) : (
                recentClaims.map((c) => (
                  <div key={c.id} className="flex items-start gap-2 text-xs">
                    <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {c.full_name} <span className="text-foreground-muted font-normal">claimed</span>
                      </p>
                      <p className="text-foreground-muted truncate">{c.opportunity_title}</p>
                      <p className="text-[10px] text-foreground-subtle">{formatDate(c.claimed_at)}</p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}

