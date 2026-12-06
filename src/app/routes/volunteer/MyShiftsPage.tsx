import React, { useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { BoldText } from '@/components/shared/BoldText'
import { CardSkeleton } from '@/components/shared/LoadingSkeleton';
import { useMyShifts } from '@/features/volunteer/useMyShifts';
import { useClaims } from '@/features/claims/useClaims';
import { formatDate, formatTimeRange } from '@/lib/utils';
import type { Claim } from '@/types';
import { Calendar, Clock, MapPin, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';

export function MyShiftsPage() {
  const {
    activeClaims,
    completedClaims,
    cancelledClaims,
    loading,
    error,
    refresh,
  } = useMyShifts();

  const { unclaim, loading: unclaimLoading } = useClaims();

  const [cancellingClaim, setCancellingClaim] = useState<Claim | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCancelConfirm = async () => {
    if (!cancellingClaim) return;

    setErrorMessage(null);
    const res = await unclaim(cancellingClaim.id);
    if (res.success) {
      setNotice(`Withdrawn from "${cancellingClaim.opportunity?.title || 'Shift'}". The coordinator has been notified.`);
      refresh();
      setTimeout(() => setNotice(null), 5000);
    } else {
      setErrorMessage(res.error || 'Failed to withdraw from commitment.');
      setTimeout(() => setErrorMessage(null), 7000);
    }
    setCancellingClaim(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Shifts & Commitments"
        subtitle="Review your upcoming rostered duties and historical volunteer activity"
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refresh()}
            className="text-xs h-8 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
          </Button>
        }
      />

      {notice && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs sm:text-sm font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs sm:text-sm font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Could not load your shifts: {error}</span>
          </span>
          <button
            type="button"
            onClick={() => refresh()}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <Tabs defaultValue="upcoming" className="space-y-4">
          <TabsList className="bg-surface border border-border p-1 w-full sm:w-auto grid grid-cols-3 items-stretch sm:inline-flex">
            <TabsTrigger value="upcoming" className="h-full flex items-center justify-center text-xs font-semibold px-4 leading-none data-[state=active]:bg-brand-primary data-[state=active]:text-white data-[state=active]:shadow-none">
              Upcoming ({activeClaims.length})
            </TabsTrigger>
            <TabsTrigger value="completed" className="h-full flex items-center justify-center text-xs font-semibold px-4 leading-none data-[state=active]:bg-brand-primary data-[state=active]:text-white data-[state=active]:shadow-none">
              Completed ({completedClaims.length})
            </TabsTrigger>
            <TabsTrigger value="cancelled" className="h-full flex items-center justify-center text-xs font-semibold px-4 leading-none data-[state=active]:bg-brand-primary data-[state=active]:text-white data-[state=active]:shadow-none">
              Withdrawn ({cancelledClaims.length})
            </TabsTrigger>
          </TabsList>

          {/* UPCOMING ACTIVE SHIFTS */}
          <TabsContent value="upcoming" className="space-y-3">
            {activeClaims.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No upcoming shifts"
                description="You have not claimed any volunteer opportunities yet. Explore available duties and support Figtree FC!"
                action={
                  <Button asChild variant="default" className="bg-brand-primary text-white text-xs">
                    <Link to="/volunteer">Explore Opportunities</Link>
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeClaims.map((claim) => {
                  const opp = claim.opportunity!;
                  const isJob = opp.type === 'job';
                  return (
                    <Card key={claim.id} className="bg-surface border-border shadow-xs">
                      <CardHeader className="p-4 pb-2 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="uppercase text-[10px] font-bold">
                              {opp.type}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {opp.category}
                            </Badge>
                          </div>
                          <Badge variant="outline" className="bg-success-bg text-success border-success-border text-xs font-medium">
                            Confirmed
                          </Badge>
                        </div>
                        <h3 className="font-semibold text-base text-foreground line-clamp-1">
                          {opp.title}
                        </h3>
                      </CardHeader>

                      <CardContent className="p-4 pt-1 space-y-4">
                        <div className="space-y-1.5 text-xs text-foreground-muted bg-surface-hover p-2.5 rounded-md border border-border-muted">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span className="font-medium text-foreground">
                              {isJob
                                ? opp.due_date ? formatDate(opp.due_date) : 'Flexible completion'
                                : opp.start_time ? formatDate(opp.start_time) : 'TBD'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span>
                              {isJob
                                ? `Est. ${opp.estimated_minutes || 60} mins`
                                : opp.start_time && opp.end_time
                                ? formatTimeRange(opp.start_time, opp.end_time)
                                : 'Flexible'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span>{opp.location?.name || 'Figtree Oval'}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-border">
                          <Button asChild variant="outline" size="sm" className="text-xs">
                            <Link to={`/volunteer/opportunity/${opp.id}`}>
                              View Details
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={unclaimLoading}
                            className="text-xs text-error hover:bg-error-bg hover:text-error"
                            onClick={() => setCancellingClaim(claim)}
                          >
                            Withdraw
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* COMPLETED SHIFTS */}
          <TabsContent value="completed" className="space-y-3">
            {completedClaims.length === 0 ? (
              <EmptyState
                icon={CheckCircle}
                title="No completed duties yet"
                description="Once you complete rostered duties and they are marked completed, they will appear here with your service hours."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {completedClaims.map((claim) => {
                  const opp = claim.opportunity!;
                  const isJob = opp.type === 'job';
                  return (
                    <Card key={claim.id} className="bg-surface border-border shadow-xs">
                      <CardHeader className="p-4 pb-2 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="uppercase text-[10px] font-bold">
                              {opp.type}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {opp.category}
                            </Badge>
                          </div>
                          <Badge variant="outline" className="bg-success-bg text-success border-success-border text-xs font-medium">
                            Completed
                          </Badge>
                        </div>
                        <h3 className="font-semibold text-base text-foreground line-clamp-1">{opp.title}</h3>
                      </CardHeader>
                      <CardContent className="p-4 pt-1 space-y-4">
                        <div className="space-y-1.5 text-xs text-foreground-muted bg-surface-hover p-2.5 rounded-md border border-border-muted">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span className="font-medium text-foreground">
                              {isJob
                                ? opp.due_date ? formatDate(opp.due_date) : 'Flexible completion'
                                : opp.start_time ? formatDate(opp.start_time) : 'TBD'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span>
                              {isJob
                                ? `Est. ${opp.estimated_minutes || 60} mins`
                                : opp.start_time && opp.end_time
                                ? formatTimeRange(opp.start_time, opp.end_time)
                                : 'Flexible'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span>{opp.location?.name || 'Figtree Oval'}</span>
                          </div>
                        </div>

                        <p className="flex items-center gap-1.5 text-[11px] text-success font-medium">
                          <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                          Completed &amp; logged toward club recognition
                        </p>

                        <div className="flex items-center justify-end pt-1 border-t border-border">
                          <Button asChild variant="outline" size="sm" className="text-xs">
                            <Link to={`/volunteer/opportunity/${opp.id}`}>View Details</Link>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* WITHDRAWN SHIFTS */}
          <TabsContent value="cancelled" className="space-y-3">
            {cancelledClaims.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No withdrawn commitments"
                description="Any duties you cancelled or withdrew from will be archived here for record keeping."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {cancelledClaims.map((claim) => {
                  const opp = claim.opportunity!;
                  const isJob = opp.type === 'job';
                  return (
                    <Card key={claim.id} className="bg-surface border-border shadow-xs opacity-80">
                      <CardHeader className="p-4 pb-2 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="uppercase text-[10px] font-bold">
                              {opp.type}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {opp.category}
                            </Badge>
                          </div>
                          <Badge variant="outline" className="bg-surface-muted text-foreground-muted border-border text-xs font-medium">
                            Withdrawn
                          </Badge>
                        </div>
                        <h3 className="font-semibold text-base text-foreground line-clamp-1">{opp.title}</h3>
                      </CardHeader>
                      <CardContent className="p-4 pt-1 space-y-4">
                        <div className="space-y-1.5 text-xs text-foreground-muted bg-surface-hover p-2.5 rounded-md border border-border-muted">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span className="font-medium text-foreground">
                              Withdrawn on {claim.cancelled_at ? formatDate(claim.cancelled_at) : 'a past date'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span>
                              {isJob
                                ? `Est. ${opp.estimated_minutes || 60} mins`
                                : opp.start_time && opp.end_time
                                ? formatTimeRange(opp.start_time, opp.end_time)
                                : 'Flexible'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span>{opp.location?.name || 'Figtree Oval'}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-end pt-1 border-t border-border">
                          <Button asChild variant="outline" size="sm" className="text-xs">
                            <Link to={`/volunteer/opportunity/${opp.id}`}>View Details</Link>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      <ConfirmDialog
        open={!!cancellingClaim}
        onOpenChange={(open) => !open && setCancellingClaim(null)}
        title="Withdraw from Shift"
        description={<BoldText>Are you sure you want to withdraw from <strong>{cancellingClaim?.opportunity?.title}</strong>? The coordinator will be notified and the spot will be offered to the next volunteer on the waitlist (if enabled).</BoldText>}
        confirmLabel="Confirm Withdrawal"
        variant="destructive"
        onConfirm={handleCancelConfirm}
      />
    </div>
  );
}
