import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useState } from 'react';
import { useParams, Link } from 'react-router';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { CapacityIndicator } from '@/components/shared/CapacityIndicator';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { NoticeDialog } from '@/components/shared/NoticeDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FootballLoader } from '@/components/shared/FootballLoader';
import { useCoordinatorOpportunities } from '@/features/coordinator/useCoordinatorOpportunities';
import { useRoster } from '@/features/coordinator/useRoster';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { formatDate, formatTime, formatTimeRange } from '@/lib/utils';
import { buildCsv } from '@/lib/business-rules';
import { ArrowLeft, UserX, CheckCircle, Pencil, XCircle, CheckCheck } from 'lucide-react';
import { useEffect } from 'react';

export function CoordinatorOpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { opportunities, loading, error: loadError, setStatus, refresh: refreshOpportunity } = useCoordinatorOpportunities();
  const {
    claims, loading: rosterLoading, error: rosterError, attendanceHistory, historyUnavailable,
    removeClaim, recordAttendance, refresh: refreshRoster,
  } = useRoster(id);
  const opportunity = opportunities.find((o) => o.id === id);

  const [removeClaimId, setRemoveClaimId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'complete' | null>(null);
  const [completionNotice, setCompletionNotice] = useState<{ title: string; message: string; variant: 'info' | 'success' } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [waitlistCount, setWaitlistCount] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);
  const [attendanceClock, setAttendanceClock] = useState(() => Date.now());
  const attendanceReference = opportunity?.type === 'duty' ? opportunity.start_time : opportunity?.due_date;
  const attendanceOpensAt = Date.parse(attendanceReference ?? '') - 60 * 60 * 1000;

  useEffect(() => {
    if ((opportunity?.status !== 'open' && opportunity?.status !== 'full') || !Number.isFinite(attendanceOpensAt)) return;
    if (attendanceClock >= attendanceOpensAt) return;
    const timer = window.setTimeout(() => setAttendanceClock(Date.now()), Math.min(60_000, Math.max(0, attendanceOpensAt - Date.now())));
    return () => window.clearTimeout(timer);
  }, [attendanceClock, attendanceOpensAt, opportunity?.status]);

  useEffect(() => {
    if (!isSupabaseConfigured || !id) return;
    supabase
      .from('waitlist_entries')
      .select('id', { count: 'exact', head: true })
      .eq('opportunity_id', id)
      .eq('status', 'waiting')
      .then(({ count }) => setWaitlistCount(count || 0));
  }, [id, loading]);

  if (loading) {
    return <div className="max-w-3xl mx-auto"><FootballLoader /></div>;
  }

  if (!opportunity) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
          <Link to="/coordinator/opportunities"><ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunities</Link>
        </Button>
        <ErrorDialog message={loadError ? 'Could not load the opportunity.' : 'This opportunity does not exist or may have been removed.'}
          retry={loadError ? refreshOpportunity : undefined} />
      </div>
    );
  }

  const rosterClaims = opportunity.status === 'cancelled' ? [] : claims.filter((c) => c.status !== 'cancelled');
  const canRecordAttendance = opportunity.status === 'completed'
    ? opportunity.type === 'job' || Date.parse(opportunity.end_time ?? '') <= Date.now()
    : (opportunity.status === 'open' || opportunity.status === 'full') && Date.now() >= attendanceOpensAt;
  const attendanceLabels = { attended: 'Attended', no_show: 'No show', legacy_credit: 'Previously credited' } as const;
  const saveAttendance = async (claimId: string, attendance: 'attended' | 'no_show') => {
    setActionLoading(true);
    setErrorMessage(null);
    try {
      setErrorMessage(await recordAttendance(claimId, attendance));
    } catch {
      setErrorMessage('Could not save attendance. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };
  const isClosed = opportunity.status === 'cancelled' || opportunity.status === 'completed';
  const requestCompletion = () => {
    const isDuty = opportunity.type === 'duty';
    const deadline = isDuty ? opportunity.end_time : opportunity.due_date;
    const deadlineLabel = isDuty ? 'end time' : 'due time';
    if (!deadline || !Number.isFinite(Date.parse(deadline))) {
      setCompletionNotice({ title: 'Set the opportunity time first', message: `Edit this opportunity and set its ${deadlineLabel} before marking it complete.`, variant: 'info' });
    } else if (Date.parse(deadline) > Date.now()) {
      setCompletionNotice({ title: 'Too early to mark complete', message: `You can mark this opportunity complete after ${formatDate(deadline)} at ${formatTime(deadline)} (Sydney time).`, variant: 'info' });
    } else {
      setConfirmAction('complete');
    }
  };
  const exportRoster = () => {
    const csv = buildCsv(
      ['Opportunity', 'Date and time', 'Location', 'Volunteer', 'Status', 'Attendance'],
      claims.map((claim) => [
        opportunity.title,
        opportunity.start_time && opportunity.end_time
          ? `${formatDate(opportunity.start_time)} ${formatTimeRange(opportunity.start_time, opportunity.end_time)}`
          : opportunity.due_date ? formatDate(opportunity.due_date) : '',
        opportunity.location?.name ?? '',
        claim.volunteer_name,
        claim.status,
        opportunity.status !== 'cancelled' && claim.status !== 'cancelled' && claim.attendance ? attendanceLabels[claim.attendance] : '',
      ]),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'figtree-fc-roster.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRemoveConfirm = async () => {
    if (!removeClaimId) return;
    const res = await removeClaim(removeClaimId);
    if (res.success) {
      setToast('Volunteer removed from this roster. An email notification has been queued.');
      setTimeout(() => setToast(null), 4000);
    } else {
      setErrorMessage(res.error || 'Failed to remove volunteer.');

    }
    setRemoveClaimId(null);
  };

  const handleStatusConfirm = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    const nextStatus = confirmAction === 'cancel' ? 'cancelled' : 'completed';
    const res = await setStatus(opportunity.id, nextStatus);
    setActionLoading(false);
    if (res.success) {
      if (nextStatus === 'completed') {
        setCompletionNotice({ title: 'Opportunity completed', message: 'You can now record volunteer attendance on the roster.', variant: 'success' });
        await refreshRoster();
      } else {
        setToast('Opportunity cancelled.');
        setTimeout(() => setToast(null), 4000);
      }
    } else {
      setErrorMessage(res.error || 'Failed to update status.');

    }
    setConfirmAction(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
          <Link to="/coordinator/opportunities">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunities
          </Link>
        </Button>
      </div>

      <PageHeader
        title={opportunity.title}
        subtitle={`${opportunity.type.toUpperCase()} · ${opportunity.category} · ${opportunity.location?.name}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={rosterLoading || !!rosterError} onClick={exportRoster}>
              Export roster CSV
            </Button>
            <Button asChild variant="outline" size="sm" className="text-xs h-8">
              <Link to={`/coordinator/opportunities/${opportunity.id}/edit`}>
                <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
              </Link>
            </Button>
            {!isClosed && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-8"
                  disabled={actionLoading}
                  onClick={requestCompletion}
                >
                  <CheckCheck className="w-3.5 h-3.5 mr-1.5" /> Mark complete
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  className="text-xs h-8"
                  disabled={actionLoading}
                  onClick={() => setConfirmAction('cancel')}
                >
                  <XCircle className="w-3.5 h-3.5 mr-1.5" /> Cancel
                </Button>
              </>
            )}
          </div>
        }
      />

      {toast && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs sm:text-sm font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      <ErrorDialog message={errorMessage} onDismiss={() => setErrorMessage(null)} />
      {completionNotice && <NoticeDialog open onClose={() => setCompletionNotice(null)} {...completionNotice} />}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-surface border-border shadow-xs md:col-span-2">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">Duty Specifications</CardTitle>
              <StatusBadge status={opportunity.status === 'open' && opportunity.is_understaffed ? 'understaffed' : opportunity.status} />
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-4 text-xs">
            <p className="text-foreground leading-relaxed whitespace-pre-line">{opportunity.description || 'No description provided.'}</p>
            <div className="grid grid-cols-2 gap-3 p-3 bg-surface-hover rounded border border-border-muted">
              <div>
                <span className="text-foreground-muted block">Date</span>
                <span className="font-semibold text-foreground">
                  {opportunity.start_time ? formatDate(opportunity.start_time) : opportunity.due_date ? formatDate(opportunity.due_date) : 'TBD'}
                </span>
              </div>
              <div>
                <span className="text-foreground-muted block">Time</span>
                <span className="font-semibold text-foreground">
                  {opportunity.start_time && opportunity.end_time ? formatTimeRange(opportunity.start_time, opportunity.end_time) : `${opportunity.estimated_minutes || 0}m est.`}
                </span>
              </div>
              <div>
                <span className="text-foreground-muted block">Category</span>
                <span className="font-semibold text-foreground">{opportunity.category}</span>
              </div>
              <div>
                <span className="text-foreground-muted block">Venue</span>
                <span className="font-semibold text-foreground truncate">{opportunity.location?.name}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-surface border-border shadow-xs">
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-sm font-semibold">Staffing Health</CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3">
            <CapacityIndicator filled={opportunity.filled_count} required={opportunity.required_volunteers} maximum={opportunity.maximum_volunteers} />
            <p className="text-[11px] text-foreground-muted">
              Target minimum: <strong>{opportunity.required_volunteers}</strong> volunteers. Maximum cap: <strong>{opportunity.maximum_volunteers}</strong>.
            </p>
            {opportunity.enable_waitlist && (
              <p className="text-[11px] text-info font-medium">{waitlistCount} on waitlist</p>
            )}
          </CardContent>
        </Card>
      </div>

      {actionLoading && <FootballLoader label="Updating the roster…" className="py-4" />}
      {opportunity.requires_approval && !isClosed && (
        <Card className="bg-surface border-border shadow-xs">
          <CardHeader>
            <CardTitle className="text-sm">Restricted opportunity applications</CardTitle>
            <CardDescription>Volunteers apply first. Approving an application books an available place for the volunteer.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild size="sm" variant="outline">
              <Link to={`/coordinator/skill-badges?opportunity=${opportunity.id}`}>Review applications</Link>
            </Button>
          </CardContent>
        </Card>
      )}
      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">Roster ({rosterClaims.length})</CardTitle>
            <CardDescription className="text-xs">
              {opportunity.status === 'cancelled'
                ? 'This opportunity was cancelled. No attendance is required.'
                : canRecordAttendance ? 'Mark each booking attended or no show. The 90-day history counts reviewed, completed bookings.'
                : Number.isFinite(attendanceOpensAt)
                  ? `Attendance opens ${formatDate(new Date(attendanceOpensAt))} at ${formatTime(new Date(attendanceOpensAt))} (Sydney time).`
                  : 'Set a scheduled time to record attendance before completion.'}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {rosterLoading ? (
            <div className="p-4"><FootballLoader /></div>
          ) : rosterError ? (
            <ErrorDialog message="Could not load the roster." retry={refreshRoster} />
          ) : rosterClaims.length === 0 ? (
            <div className="p-8 text-center text-xs text-foreground-muted">No volunteers have claimed this position yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3">Volunteer</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Claimed Date</th>
                    <th className="p-3">Status / Attendance</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rosterClaims.map((claim) => (
                    <tr key={claim.id} className="hover:bg-surface-hover">
                      <td className="p-3">
                        <p className="font-semibold text-foreground">{claim.volunteer_name}</p>
                        <p className={`mt-1 text-[11px] ${attendanceHistory[claim.volunteer_id]?.no_show ? 'font-medium text-error' : 'text-foreground-muted'}`}>
                          {attendanceHistory[claim.volunteer_id]
                            ? `Last 90 days: ${attendanceHistory[claim.volunteer_id].attended} attended · ${attendanceHistory[claim.volunteer_id].no_show} no-show`
                            : historyUnavailable ? 'Attendance history unavailable' : 'No reviewed bookings in the last 90 days'}
                        </p>
                      </td>
                      <td className="p-3 text-foreground-muted">{claim.volunteer_email || '—'}</td>
                      <td className="p-3 text-foreground-muted">{formatDate(claim.claimed_at)}</td>
                      <td className="p-3">
                        <Badge variant={claim.attendance === 'no_show' ? 'error' : claim.status === 'active' || claim.attendance === 'attended' ? 'success' : 'outline'} className="text-[10px]">
                          {claim.attendance ? attendanceLabels[claim.attendance] : claim.status === 'active' ? 'Active' : 'Attendance pending'}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          {claim.status === 'active' && <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs text-error hover:bg-error-bg hover:text-error h-7"
                            onClick={() => setRemoveClaimId(claim.id)}
                          >
                            <UserX className="w-3.5 h-3.5 mr-1" /> Remove
                          </Button>}
                          {canRecordAttendance && (
                            <>
                              <Button size="sm" variant="outline" disabled={actionLoading || claim.attendance === 'attended'}
                                onClick={() => void saveAttendance(claim.id, 'attended')}>Mark attended</Button>
                              <Button size="sm" variant="outline" disabled={actionLoading || claim.attendance === 'no_show'}
                                onClick={() => void saveAttendance(claim.id, 'no_show')}>Mark no show</Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!removeClaimId}
        onOpenChange={(open) => !open && setRemoveClaimId(null)}
        title="Remove Volunteer"
        description="Are you sure you want to remove this volunteer from the roster? They will receive an email notification."
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={handleRemoveConfirm}
      />

      <ConfirmDialog
        open={!!confirmAction}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={confirmAction === 'cancel' ? 'Cancel Opportunity' : 'Mark Completed'}
        description={
          confirmAction === 'cancel'
            ? 'This will cancel the opportunity and its active bookings, and queue an email to booked volunteers. Cancelled bookings do not count as no-shows.'
            : 'This will close the opportunity. Record each volunteer’s attendance on the roster to credit their session.'
        }
        confirmLabel={confirmAction === 'cancel' ? 'Cancel Opportunity' : 'Mark Completed'}
        variant={confirmAction === 'cancel' ? 'destructive' : 'default'}
        onConfirm={handleStatusConfirm}
      />
    </div>
  );
}
